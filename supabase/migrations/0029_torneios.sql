-- 0029 — Torneios: dupla eliminação com chave dos perdedores e recompra.
-- Idempotente: pode rodar mais de uma vez. Depende da 0023 (campeonatos), 0027 (cobrancas) e 0028 (historico).
--  • campeonatos.tipo: 'campeonato' (o que já existe) ou 'torneio'. O nome `categoria` já é usado (ex.: "Livre").
--  • Torneio sempre usa a forma 'dupla_eliminacao', e só torneio usa essa forma.
--  • recompras: só a coordenação vê e mexe. Se está paga, quem diz é a cobrança Pix ligada.
set lock_timeout = '5s';

-- ─── 1) campeonato ou torneio ───────────────────────────────────────
alter table public.campeonatos add column if not exists tipo text not null default 'campeonato';
alter table public.campeonatos drop constraint if exists campeonatos_tipo_check;
alter table public.campeonatos add constraint campeonatos_tipo_check check (tipo in ('campeonato', 'torneio'));
alter table public.campeonatos drop constraint if exists campeonatos_tipo_forma_check;
alter table public.campeonatos add constraint campeonatos_tipo_forma_check check (
  regulamento is null or regulamento->'forma' is null
  or ((tipo = 'torneio') = coalesce(regulamento->'forma'->>'tipo' = 'dupla_eliminacao', false))
);
create index if not exists idx_campeonatos_tipo on public.campeonatos (tipo);

-- ─── 2) criar campeonato ou torneio pelo painel ─────────────────────
drop function if exists public.criar_campeonato(text, int, text, text);
create or replace function public.criar_campeonato(p_nome text, p_ano int, p_modalidade text default null, p_categoria text default null, p_tipo text default 'campeonato')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  cargo public.user_role := public.cargo_atual();
  novo uuid;
begin
  if cargo is null or cargo not in ('moderador', 'coordenador') then
    raise exception 'Sem permissão para criar campeonato.';
  end if;
  if coalesce(btrim(p_nome), '') = '' then
    raise exception 'Informe o nome do campeonato.';
  end if;
  if coalesce(p_tipo, '') not in ('campeonato', 'torneio') then
    raise exception 'Tipo inválido: escolha campeonato ou torneio.';
  end if;
  insert into public.campeonatos (nome, ano, modalidade, categoria, tipo, visivel, created_by)
  values (btrim(p_nome), p_ano, nullif(btrim(coalesce(p_modalidade, '')), ''), nullif(btrim(coalesce(p_categoria, '')), ''), p_tipo, false, auth.uid())
  returning id into novo;
  if cargo = 'moderador' then
    insert into public.campeonato_moderadores (profile_id, campeonato_id) values (auth.uid(), novo);
  end if;
  return novo;
end $$;
revoke all on function public.criar_campeonato(text, int, text, text, text) from public, anon;
grant execute on function public.criar_campeonato(text, int, text, text, text) to authenticated;

-- ─── 3) recompras ───────────────────────────────────────────────────
create table if not exists public.recompras (
  id uuid primary key default gen_random_uuid(),
  campeonato_id uuid not null references public.campeonatos(id) on delete cascade,
  time_id uuid not null references public.times(id) on delete cascade,
  cobranca_id uuid references public.cobrancas(id) on delete set null,
  status text not null default 'ativa',
  criada_por uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.recompras drop constraint if exists recompras_status_check;
alter table public.recompras add constraint recompras_status_check check (status in ('ativa', 'cancelada'));
create unique index if not exists recompras_uma_ativa on public.recompras (campeonato_id, time_id) where status = 'ativa';
create index if not exists idx_recompras_campeonato on public.recompras (campeonato_id);
alter table public.recompras enable row level security;
drop policy if exists recompras_staff on public.recompras;
create policy recompras_staff on public.recompras for all
  using (public.is_staff()) with check (public.is_staff());
grant select, insert, update, delete on table public.recompras to authenticated;

-- ─── 4) histórico: o tipo do campeonato e as recompras ──────────────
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
    when 'campeonatos' then array['nome', 'ano', 'modalidade', 'categoria', 'formato', 'status', 'data_inicio', 'data_fim', 'descricao', 'logo_url', 'slug', 'visivel', 'regulamento', 'ordem_sorteio', 'fases_destravadas', 'tipo']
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

drop trigger if exists tr_anotar_historico on public.recompras;
create trigger tr_anotar_historico after insert or update or delete on public.recompras
  for each row execute function public.anotar_historico();
revoke all on function public.anotar_historico() from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
