-- 0028 — Histórico: quem entrou e quem mudou o quê, em ordem de horário.
-- Idempotente: pode rodar mais de uma vez. Não depende da 0027.
--  • Só os gatilhos gravam; pelo site ninguém altera nem apaga (nem a service role).
--  • Só o dono lê.
--  • Nome, e-mail e cargo ficam copiados na linha: ela continua legível se a pessoa
--    sair da equipe ou o campeonato for apagado.
--  • Falha ao anotar nunca impede a entrada nem a mudança (vira aviso no log do banco).
--  • As rotas do servidor usam a service role e dizem quem pediu no cabeçalho
--    `x-arena-autor` (createAdminClient(autorId)); ele só vale vindo da service role.
set lock_timeout = '5s';

create table if not exists public.historico (
  id bigint generated always as identity primary key,
  quando timestamptz not null default clock_timestamp(),
  pessoa_id uuid, -- sem chave estrangeira: a linha sobrevive à conta
  pessoa_nome text,
  pessoa_email text,
  pessoa_cargo text,
  origem text not null default 'site' check (origem in ('site', 'automatico', 'banco')),
  tipo text not null,
  acao text not null,
  campeonato_id uuid,
  campeonato_nome text,
  alvo text,
  mudancas jsonb not null default '{}'
);
create index if not exists idx_historico_quando on public.historico (quando desc);
create index if not exists idx_historico_pessoa on public.historico (pessoa_id, id desc);
create index if not exists idx_historico_campeonato on public.historico (campeonato_id, id desc);

alter table public.historico enable row level security;
revoke all on table public.historico from public, anon, authenticated, service_role;
grant select on table public.historico to authenticated;
drop policy if exists historico_so_o_dono_le on public.historico;
create policy historico_so_o_dono_le on public.historico for select using (public.is_proprietario());

-- ─── apoio ──────────────────────────────────────────────────────────
create or replace function public.historico_nome(p_tabela text, p_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select case p_tabela
    when 'times' then (select nome from public.times where id = p_id)
    when 'jogadores' then (select nome from public.jogadores where id = p_id)
    when 'campeonatos' then (select nome from public.campeonatos where id = p_id)
    when 'profiles' then (select coalesce(nullif(btrim(full_name), ''), email) from public.profiles where id = p_id)
  end;
$$;

-- "Jogo 7: Azul x Verde"
create or replace function public.historico_jogo(j jsonb)
returns text language sql stable security definer set search_path = public as $$
  select coalesce('Jogo ' || (j->>'ordem') || ': ', '')
    || coalesce(nullif(j->>'nome_casa_custom', ''), public.historico_nome('times', (j->>'time_casa_id')::uuid), 'A definir')
    || ' x '
    || coalesce(nullif(j->>'nome_visitante_custom', ''), public.historico_nome('times', (j->>'time_visitante_id')::uuid), 'A definir');
$$;

create or replace function public.historico_gravar(
  p_tipo text, p_acao text, p_campeonato uuid, p_campeonato_nome text, p_alvo text, p_mudancas jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_papel text := nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role';
  v_pessoa uuid := auth.uid();
  v_autor text;
begin
  if v_pessoa is null and v_papel = 'service_role' then
    v_autor := nullif(current_setting('request.headers', true), '')::jsonb->>'x-arena-autor';
    if v_autor ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then
      v_pessoa := v_autor::uuid;
    end if;
  end if;
  insert into public.historico (pessoa_id, pessoa_nome, pessoa_email, pessoa_cargo, origem, tipo, acao, campeonato_id, campeonato_nome, alvo, mudancas)
  select v_pessoa, p.full_name, p.email, p.role::text,
         case when v_pessoa is not null then 'site' when v_papel is not null then 'automatico' else 'banco' end,
         p_tipo, p_acao, p_campeonato, coalesce(p_campeonato_nome, public.historico_nome('campeonatos', p_campeonato)), p_alvo, coalesce(p_mudancas, '{}')
    from (select 1) um left join public.profiles p on p.id = v_pessoa;
end $$;

-- ─── uma linha por registro mudado ──────────────────────────────────
-- Consequências automáticas (outro gatilho, o que é apagado junto) ficam de fora: vale a ação da pessoa.
create or replace function public.anotar_historico()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_antes jsonb := '{}';
  v_depois jsonb := '{}';
  v_linha jsonb;
  v_jogo jsonb;
  v_campos text[];
  v_campo text;
  v_tabela text;
  a jsonb;
  d jsonb;
  v_mudancas jsonb := '{}';
  v_camp uuid;
  v_camp_nome text;
  v_alvo text;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  if tg_op <> 'INSERT' then v_antes := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_depois := to_jsonb(new); end if;
  v_linha := case when tg_op = 'DELETE' then v_antes else v_depois end;

  v_campos := case tg_table_name
    when 'campeonatos' then array['nome', 'ano', 'modalidade', 'categoria', 'formato', 'status', 'data_inicio', 'data_fim', 'descricao', 'logo_url', 'slug', 'visivel', 'regulamento', 'ordem_sorteio', 'fases_destravadas']
    when 'jogos' then array['data', 'local', 'fase', 'rodada', 'grupo', 'time_casa_id', 'time_visitante_id', 'nome_casa_custom', 'nome_visitante_custom', 'placar_casa', 'placar_visitante', 'penaltis_casa', 'penaltis_visitante', 'wo', 'parciais', 'status', 'arbitro', 'delegado_id']
    when 'times' then array['nome', 'sigla', 'cidade', 'escudo_url', 'escudo_cor']
    when 'inscricoes' then array['status', 'time_id', 'categoria', 'valor_pago']
    when 'inscricao_atletas' then array['jogador_id', 'numero_camisa', 'posicao']
    when 'sumulas' then array['status', 'arbitro_nome', 'observacoes', 'motivo_contestacao', 'assinada_casa_em', 'assinada_visitante_em']
    when 'eventos_jogo' then array['tipo', 'jogador_nome', 'time_id', 'minuto', 'contra']
    when 'time_capitaes' then array['time_id']
    when 'profiles' then array['role', 'bloqueado']
    else '{}'::text[]
  end;

  -- O gol não tem nome próprio: ao lançar ou apagar, guarda os dados dele.
  if tg_op = 'UPDATE' or tg_table_name = 'eventos_jogo' then
    foreach v_campo in array v_campos loop
      a := coalesce(v_antes->v_campo, 'null');
      d := coalesce(v_depois->v_campo, 'null');
      continue when a = d;
      v_tabela := case v_campo
        when 'time_casa_id' then 'times' when 'time_visitante_id' then 'times' when 'time_id' then 'times'
        when 'jogador_id' then 'jogadores' when 'delegado_id' then 'profiles' end;
      if v_tabela is not null then
        a := coalesce(to_jsonb(public.historico_nome(v_tabela, (a#>>'{}')::uuid)), 'null');
        d := coalesce(to_jsonb(public.historico_nome(v_tabela, (d#>>'{}')::uuid)), 'null');
        continue when a = d; -- o registro ligado foi apagado do cadastro
      end if;
      v_mudancas := v_mudancas || jsonb_build_object(v_campo, jsonb_build_object('antes', a, 'depois', d));
    end loop;
    if v_mudancas ?| array['placar_casa', 'placar_visitante'] then
      v_mudancas := (v_mudancas - 'placar_casa' - 'placar_visitante') || jsonb_build_object('placar', jsonb_build_object(
        'antes', coalesce(v_antes->>'placar_casa', '-') || 'x' || coalesce(v_antes->>'placar_visitante', '-'),
        'depois', coalesce(v_depois->>'placar_casa', '-') || 'x' || coalesce(v_depois->>'placar_visitante', '-')));
    end if;
    if tg_op = 'UPDATE' and v_mudancas = '{}' then
      return null;
    end if;
  end if;

  if tg_table_name in ('sumulas', 'eventos_jogo') then
    select to_jsonb(j) into v_jogo from public.jogos j where j.id = (v_linha->>'jogo_id')::uuid;
    v_camp := (v_jogo->>'campeonato_id')::uuid;
    v_alvo := public.historico_jogo(v_jogo);
  elsif tg_table_name = 'jogos' then
    v_camp := (v_linha->>'campeonato_id')::uuid;
    v_alvo := public.historico_jogo(v_linha);
  elsif tg_table_name = 'campeonatos' then
    v_camp := (v_linha->>'id')::uuid;
    v_camp_nome := v_linha->>'nome';
    v_alvo := v_camp_nome;
  elsif tg_table_name = 'times' then
    v_alvo := v_linha->>'nome';
  elsif tg_table_name = 'profiles' then
    v_alvo := coalesce(nullif(btrim(v_linha->>'full_name'), ''), v_linha->>'email');
  else
    v_camp := (v_linha->>'campeonato_id')::uuid;
    v_alvo := case tg_table_name
      when 'inscricoes' then public.historico_nome('times', (v_linha->>'time_id')::uuid)
      when 'inscricao_atletas' then public.historico_nome('jogadores', (v_linha->>'jogador_id')::uuid)
      else public.historico_nome('profiles', (v_linha->>'profile_id')::uuid)
    end;
  end if;

  -- Foi junto com o que a pessoa apagou (campeonato, jogo, time ou conta): já há uma linha para isso.
  if v_alvo is null
     or (tg_table_name in ('sumulas', 'eventos_jogo') and v_jogo is null)
     or (tg_table_name <> 'campeonatos' and v_camp is not null and not exists (select 1 from public.campeonatos where id = v_camp)) then
    return null;
  end if;

  perform public.historico_gravar(tg_table_name::text, case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'mudou' else 'apagou' end,
                                  v_camp, v_camp_nome, v_alvo, v_mudancas);
  return null;
exception when others then
  raise warning 'historico (%): %', tg_table_name, sqlerrm;
  return null;
end $$;

-- ─── criar/apagar em lote vira uma linha só ("40 jogos", "12 atletas") ─
create or replace function public.anotar_historico_lote()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_acao text := case tg_op when 'INSERT' then 'criou' else 'apagou' end;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  if tg_table_name = 'jogos' then
    for r in
      select (x.l->>'campeonato_id')::uuid as campeonato_id, count(*) as n, (array_agg(x.l))[1] as um
        from (select to_jsonb(linhas) as l from linhas) x
       where exists (select 1 from public.campeonatos c where c.id = (x.l->>'campeonato_id')::uuid)
       group by 1
    loop
      perform public.historico_gravar('jogos', v_acao, r.campeonato_id, null,
        case when r.n = 1 then public.historico_jogo(r.um) else r.n || ' jogos' end, jsonb_build_object('quantidade', r.n));
    end loop;
  else
    for r in
      select (x.l->>'campeonato_id')::uuid as campeonato_id, (x.l->>'inscricao_id')::uuid as inscricao_id, count(*) as n, (array_agg(x.l))[1] as um
        from (select to_jsonb(linhas) as l from linhas) x
       where exists (select 1 from public.campeonatos c where c.id = (x.l->>'campeonato_id')::uuid)
         and exists (select 1 from public.inscricoes i where i.id = (x.l->>'inscricao_id')::uuid)
       group by 1, 2
    loop
      perform public.historico_gravar('inscricao_atletas', v_acao, r.campeonato_id, null,
        case when r.n = 1 then coalesce(public.historico_nome('jogadores', (r.um->>'jogador_id')::uuid), 'Atleta') else r.n || ' atletas' end
          || coalesce(' (' || (select t.nome from public.inscricoes i join public.times t on t.id = i.time_id where i.id = r.inscricao_id) || ')', ''),
        jsonb_build_object('quantidade', r.n));
    end loop;
  end if;
  return null;
exception when others then
  raise warning 'historico em lote (%): %', tg_table_name, sqlerrm;
  return null;
end $$;

-- O nome "tr_anotar…" roda antes de tr_bloquear_delegado_ao_finalizar (ordem alfabética):
-- o cargo anotado é o que a pessoa tinha ao finalizar o jogo.
do $$
declare
  t text;
begin
  foreach t in array array['campeonatos', 'times', 'inscricoes', 'sumulas', 'eventos_jogo', 'campeonato_moderadores', 'time_capitaes'] loop
    execute format('drop trigger if exists tr_anotar_historico on public.%I', t);
    execute format('create trigger tr_anotar_historico after insert or update or delete on public.%I for each row execute function public.anotar_historico()', t);
  end loop;
  foreach t in array array['jogos', 'inscricao_atletas'] loop
    execute format('drop trigger if exists tr_anotar_historico on public.%I', t);
    execute format('create trigger tr_anotar_historico after update on public.%I for each row execute function public.anotar_historico()', t);
    execute format('drop trigger if exists tr_anotar_historico_criou on public.%I', t);
    execute format('create trigger tr_anotar_historico_criou after insert on public.%I referencing new table as linhas for each statement execute function public.anotar_historico_lote()', t);
    execute format('drop trigger if exists tr_anotar_historico_apagou on public.%I', t);
    execute format('create trigger tr_anotar_historico_apagou after delete on public.%I referencing old table as linhas for each statement execute function public.anotar_historico_lote()', t);
  end loop;
end $$;
drop trigger if exists tr_anotar_historico on public.profiles;
create trigger tr_anotar_historico
  after update of role, bloqueado on public.profiles
  for each row execute function public.anotar_historico();

-- ─── entradas (senha ou link de e-mail), só de quem é da equipe ─────
create or replace function public.anotar_entrada()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.historico (pessoa_id, pessoa_nome, pessoa_email, pessoa_cargo, tipo, acao)
  select p.id, p.full_name, p.email, p.role::text, 'entrada', case when p.bloqueado then 'entrou_desativado' else 'entrou' end
    from public.profiles p
   where p.id = new.id and p.role::text in ('coordenador', 'moderador', 'capitao', 'delegado');
  return null;
exception when others then
  raise warning 'historico (entrada): %', sqlerrm;
  return null;
end $$;
drop trigger if exists tr_anotar_entrada on auth.users;
create trigger tr_anotar_entrada
  after update of last_sign_in_at on auth.users
  for each row when (new.last_sign_in_at is distinct from old.last_sign_in_at)
  execute function public.anotar_entrada();

-- ─── opções dos filtros da tela ─────────────────────────────────────
create or replace function public.historico_filtros()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_proprietario() then
    raise exception 'Sem permissão.';
  end if;
  return jsonb_build_object(
    'pessoas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome) order by x.nome), '[]')
                  from (select distinct on (pessoa_id) pessoa_id as id, coalesce(nullif(btrim(pessoa_nome), ''), pessoa_email, 'Conta apagada') as nome
                          from public.historico where pessoa_id is not null order by pessoa_id, id desc) x),
    'campeonatos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome) order by x.nome), '[]')
                      from (select distinct on (campeonato_id) campeonato_id as id, coalesce(campeonato_nome, 'Campeonato') as nome
                              from public.historico where campeonato_id is not null order by campeonato_id, id desc) x));
end $$;

-- Ninguém chama as funções de gravação pelo site (senão daria para forjar uma linha).
revoke all on function public.historico_nome(text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.historico_jogo(jsonb) from public, anon, authenticated, service_role;
revoke all on function public.historico_gravar(text, text, uuid, text, text, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.anotar_historico() from public, anon, authenticated, service_role;
revoke all on function public.anotar_historico_lote() from public, anon, authenticated, service_role;
revoke all on function public.anotar_entrada() from public, anon, authenticated, service_role;
revoke all on function public.historico_filtros() from public, anon, service_role;
grant execute on function public.historico_filtros() to authenticated;

notify pgrst, 'reload schema';
