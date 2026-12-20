-- 0030: pacote "Organização" por campeonato ou torneio.
-- Com o pacote ligado, o moderador do cliente monta a forma de disputa, faz o sorteio e gera os jogos.
-- Desligado, só a coordenação da ARENA VALE organiza; o site público mostra tudo do mesmo jeito.
-- Só a coordenação liga ou desliga (trigger proteger_campeonato). Idempotente.

-- ─── 1) coluna ──────────────────────────────────────────────────────
-- Os que já existem ficam com o pacote ligado (nada muda para eles); os novos nascem desligados.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'campeonatos' and column_name = 'organizacao'
  ) then
    alter table public.campeonatos add column organizacao boolean not null default true;
  end if;
end $$;
alter table public.campeonatos alter column organizacao set default false;

-- ─── 2) quem pode organizar ─────────────────────────────────────────
create or replace function public.pode_organizar_campeonato(c uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff()
      or (public.is_moderador_do_campeonato(c)
          and coalesce((select organizacao from public.campeonatos where id = c), false));
$$;
revoke all on function public.pode_organizar_campeonato(uuid) from public, anon;
grant execute on function public.pode_organizar_campeonato(uuid) to authenticated;

-- Criar jogo é organizar: sem o pacote, o moderador não cria jogos.
drop policy if exists jogos_insere_staff on public.jogos;
create policy jogos_insere_staff on public.jogos for insert with check (public.pode_organizar_campeonato(campeonato_id));

-- ─── 3) só a ARENA VALE liga ou desliga o pacote ────────────────────
create or replace function public.proteger_campeonato()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_staff() or current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;
  if new.visivel is distinct from old.visivel
     or new.slug is distinct from old.slug
     or new.fases_destravadas is distinct from old.fases_destravadas
     or new.organizacao is distinct from old.organizacao
     or new.created_by is distinct from old.created_by then
    raise exception 'Só a ARENA VALE muda isso.';
  end if;
  return new;
end $$;

-- ─── 4) histórico: anota quando o pacote é ligado ou desligado ──────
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
    when 'campeonatos' then array['nome', 'ano', 'modalidade', 'categoria', 'formato', 'status', 'data_inicio', 'data_fim', 'descricao', 'logo_url', 'slug', 'visivel', 'regulamento', 'ordem_sorteio', 'fases_destravadas', 'organizacao', 'tipo']
    when 'jogos' then array['data', 'local', 'fase', 'rodada', 'grupo', 'time_casa_id', 'time_visitante_id', 'nome_casa_custom', 'nome_visitante_custom', 'placar_casa', 'placar_visitante', 'penaltis_casa', 'penaltis_visitante', 'wo', 'parciais', 'status', 'arbitro', 'delegado_id']
    when 'times' then array['nome', 'sigla', 'cidade', 'escudo_url', 'escudo_cor']
    when 'inscricoes' then array['status', 'time_id', 'categoria', 'valor_pago']
    when 'inscricao_atletas' then array['jogador_id', 'numero_camisa', 'posicao']
    when 'sumulas' then array['status', 'arbitro_nome', 'observacoes', 'motivo_contestacao', 'assinada_casa_em', 'assinada_visitante_em']
    when 'eventos_jogo' then array['tipo', 'jogador_nome', 'time_id', 'minuto', 'contra']
    when 'time_capitaes' then array['time_id']
    when 'profiles' then array['role', 'bloqueado']
    when 'recompras' then array['status', 'cobranca_id']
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
      when 'recompras' then public.historico_nome('times', (v_linha->>'time_id')::uuid)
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
revoke all on function public.anotar_historico() from public, anon, authenticated, service_role;
