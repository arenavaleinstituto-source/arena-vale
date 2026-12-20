-- 0027 — O que faltava no site. Idempotente: pode rodar mais de uma vez.
--  1) gols e cartões com o nome do atleta (o delegado do jogo também registra)
--  2) súmula: liberar, assinar (capitães), contestar e validar, com código de conferência real
--  3) inscrições: recusar com motivo, reenviar e pedidos da página /inscricao
--  4) apagar time do cadastro (só sem jogos)
--  5) torcedor: curtir e comentar notícias (comentário passa pela coordenação)
--  6) pagamentos por Pix (cobranças conferidas pela coordenação)
set lock_timeout = '5s';

-- ─── 1) gols e cartões ──────────────────────────────────────────────
alter table public.eventos_jogo alter column minuto drop not null;
alter table public.eventos_jogo add column if not exists jogador_nome text;
alter table public.eventos_jogo add column if not exists contra boolean not null default false;
alter table public.eventos_jogo drop constraint if exists eventos_jogo_minuto_check;
alter table public.eventos_jogo add constraint eventos_jogo_minuto_check check (minuto between 0 and 200) not valid;
-- Apagar o atleta não apaga o gol: o nome fica guardado em jogador_nome.
alter table public.eventos_jogo drop constraint if exists eventos_jogo_jogador_id_fkey;
alter table public.eventos_jogo add constraint eventos_jogo_jogador_id_fkey
  foreign key (jogador_id) references public.jogadores(id) on delete set null;
create index if not exists idx_eventos_jogador on public.eventos_jogo (jogador_id);

-- O time precisa ser do jogo e o atleta precisa ser do time.
create or replace function public.conferir_evento_jogo()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  j record;
begin
  -- Atleta apagado do cadastro: o banco limpa jogador_id e o nome continua.
  if tg_op = 'UPDATE' and old.jogador_id is not null and new.jogador_id is null and new.jogador_nome is not distinct from old.jogador_nome then
    return new;
  end if;
  select campeonato_id, time_casa_id, time_visitante_id into j from public.jogos where id = new.jogo_id;
  if new.time_id is not null and new.time_id is distinct from j.time_casa_id and new.time_id is distinct from j.time_visitante_id then
    raise exception 'Este time não está neste jogo.';
  end if;
  if new.jogador_id is not null then
    if not exists (
      select 1 from public.inscricao_atletas ia join public.inscricoes i on i.id = ia.inscricao_id
       where ia.jogador_id = new.jogador_id and i.time_id = new.time_id and i.campeonato_id = j.campeonato_id
    ) and not exists (select 1 from public.jogadores where id = new.jogador_id and time_id = new.time_id) then
      raise exception 'Este atleta não está no elenco do time.';
    end if;
    select nome into new.jogador_nome from public.jogadores where id = new.jogador_id;
  end if;
  return new;
end $$;
drop trigger if exists tr_conferir_evento_jogo on public.eventos_jogo;
create trigger tr_conferir_evento_jogo
  before insert or update on public.eventos_jogo
  for each row execute function public.conferir_evento_jogo();

-- Só aparece o que é de jogo que a pessoa pode ver (campeonato escondido continua escondido).
drop policy if exists eventos_leitura on public.eventos_jogo;
create policy eventos_leitura on public.eventos_jogo for select
  using (exists (select 1 from public.jogos j where j.id = jogo_id));
drop policy if exists eventos_delegado_insere on public.eventos_jogo;
create policy eventos_delegado_insere on public.eventos_jogo for insert
  with check (public.is_delegado_do_jogo(jogo_id));
drop policy if exists eventos_delegado_apaga on public.eventos_jogo;
create policy eventos_delegado_apaga on public.eventos_jogo for delete
  using (public.is_delegado_do_jogo(jogo_id));

-- ─── 2) súmula ──────────────────────────────────────────────────────
alter table public.sumulas add column if not exists assinada_casa_em timestamptz;
alter table public.sumulas add column if not exists assinada_casa_por uuid references public.profiles(id) on delete set null;
alter table public.sumulas add column if not exists assinada_visitante_em timestamptz;
alter table public.sumulas add column if not exists assinada_visitante_por uuid references public.profiles(id) on delete set null;
alter table public.sumulas add column if not exists motivo_contestacao text;

-- Código de conferência: muda se qualquer dado do jogo mudar.
create or replace function public.hash_da_sumula(p_jogo uuid, p_arbitro text, p_observacoes text)
returns text language sql stable security definer set search_path = public as $$
  select encode(sha256(convert_to(jsonb_build_object(
    'jogo', j.id, 'data', j.data, 'local', j.local,
    'casa', tc.nome, 'visitante', tv.nome,
    'placar', jsonb_build_array(j.placar_casa, j.placar_visitante),
    'penaltis', jsonb_build_array(j.penaltis_casa, j.penaltis_visitante),
    'wo', j.wo, 'arbitro', p_arbitro, 'observacoes', p_observacoes,
    'eventos', coalesce((select jsonb_agg(jsonb_build_array(e.tipo, e.minuto, e.jogador_nome, e.time_id, e.contra) order by e.created_at, e.id)
                           from public.eventos_jogo e where e.jogo_id = j.id), '[]'::jsonb)
  )::text, 'UTF8')), 'hex')
  from public.jogos j
  left join public.times tc on tc.id = j.time_casa_id
  left join public.times tv on tv.id = j.time_visitante_id
  where j.id = p_jogo;
$$;

-- Gravação direta na tabela só serve para rascunho: assinatura e validação passam pelas funções abaixo.
create or replace function public.sumula_direta_e_rascunho()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;
  new.status := 'rascunho';
  new."capitão_casa_nome" := null;
  new."capitão_visitante_nome" := null;
  new.assinada_casa_em := null;
  new.assinada_casa_por := null;
  new.assinada_visitante_em := null;
  new.assinada_visitante_por := null;
  new.validada_por := null;
  new.validada_em := null;
  return new;
end $$;
drop trigger if exists tr_sumula_direta_e_rascunho on public.sumulas;
create trigger tr_sumula_direta_e_rascunho
  before insert or update on public.sumulas
  for each row execute function public.sumula_direta_e_rascunho();

create or replace function public.reabrir_sumula(p_jogo uuid)
returns void language sql security definer set search_path = public as $$
  update public.sumulas
     set status = 'rascunho', "capitão_casa_nome" = null, "capitão_visitante_nome" = null,
         assinada_casa_em = null, assinada_casa_por = null, assinada_visitante_em = null, assinada_visitante_por = null,
         validada_por = null, validada_em = null
   where jogo_id = p_jogo and status <> 'rascunho';
$$;
revoke all on function public.reabrir_sumula(uuid) from public, anon, authenticated;

-- Mudou o placar, um gol ou um cartão: as assinaturas deixam de valer.
create or replace function public.reabrir_sumula_do_jogo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.placar_casa is distinct from old.placar_casa or new.placar_visitante is distinct from old.placar_visitante
     or new.penaltis_casa is distinct from old.penaltis_casa or new.penaltis_visitante is distinct from old.penaltis_visitante
     or new.wo is distinct from old.wo or new.time_casa_id is distinct from old.time_casa_id
     or new.time_visitante_id is distinct from old.time_visitante_id then
    perform public.reabrir_sumula(new.id);
  end if;
  return new;
end $$;
drop trigger if exists tr_reabrir_sumula_do_jogo on public.jogos;
create trigger tr_reabrir_sumula_do_jogo
  after update on public.jogos
  for each row execute function public.reabrir_sumula_do_jogo();

create or replace function public.reabrir_sumula_do_evento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Atleta apagado do cadastro não muda o que foi assinado (o nome continua igual).
  if tg_op = 'UPDATE' and new.jogador_nome is not distinct from old.jogador_nome and new.tipo = old.tipo
     and new.minuto is not distinct from old.minuto and new.time_id is not distinct from old.time_id and new.contra = old.contra then
    return null;
  end if;
  perform public.reabrir_sumula(coalesce(new.jogo_id, old.jogo_id));
  return null;
end $$;
drop trigger if exists tr_reabrir_sumula_do_evento on public.eventos_jogo;
create trigger tr_reabrir_sumula_do_evento
  after insert or update or delete on public.eventos_jogo
  for each row execute function public.reabrir_sumula_do_evento();

create or replace function public.salvar_sumula(p_jogo uuid, p_arbitro text default null, p_observacoes text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_arbitro text := nullif(btrim(coalesce(p_arbitro, '')), '');
  v_obs text := nullif(btrim(coalesce(p_observacoes, '')), '');
begin
  if not (public.is_staff() or public.is_moderador_do_jogo(p_jogo)) then
    raise exception 'Sem permissão.';
  end if;
  insert into public.sumulas (jogo_id, hash_conteudo, status, arbitro_nome, observacoes, criada_por)
  values (p_jogo, public.hash_da_sumula(p_jogo, v_arbitro, v_obs), 'rascunho', v_arbitro, v_obs, auth.uid())
  on conflict (jogo_id) do update
     set arbitro_nome = excluded.arbitro_nome, observacoes = excluded.observacoes,
         hash_conteudo = excluded.hash_conteudo, motivo_contestacao = null;
  perform public.reabrir_sumula(p_jogo);
end $$;

create or replace function public.liberar_sumula(p_jogo uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  j record;
begin
  if not (public.is_staff() or public.is_moderador_do_jogo(p_jogo)) then
    raise exception 'Sem permissão.';
  end if;
  select status, time_casa_id, time_visitante_id into j from public.jogos where id = p_jogo;
  if j.status is distinct from 'finalizado' then
    raise exception 'Finalize o jogo antes de pedir as assinaturas.';
  end if;
  if not exists (select 1 from public.sumulas where jogo_id = p_jogo) then
    raise exception 'Salve a súmula antes de pedir as assinaturas.';
  end if;
  perform public.reabrir_sumula(p_jogo);
  update public.sumulas
     set status = 'pendente_assinatura', motivo_contestacao = null,
         hash_conteudo = public.hash_da_sumula(p_jogo, arbitro_nome, observacoes)
   where jogo_id = p_jogo;
end $$;

create or replace function public.assinar_sumula(p_jogo uuid, p_nome text)
returns void language plpgsql security definer set search_path = public as $$
declare
  s record;
  j record;
begin
  if char_length(btrim(coalesce(p_nome, ''))) < 5 then
    raise exception 'Escreva o seu nome completo para assinar.';
  end if;
  select time_casa_id, time_visitante_id into j from public.jogos where id = p_jogo;
  if not (public.is_capitao_do_time(j.time_casa_id) or public.is_capitao_do_time(j.time_visitante_id)) then
    raise exception 'Só os capitães dos dois times assinam.';
  end if;
  select * into s from public.sumulas where jogo_id = p_jogo for update;
  if s.status is distinct from 'pendente_assinatura' then
    raise exception 'Esta súmula não está aberta para assinatura.';
  end if;
  if public.is_capitao_do_time(j.time_casa_id) and s.assinada_casa_em is null then
    update public.sumulas set "capitão_casa_nome" = left(btrim(p_nome), 80), assinada_casa_em = now(), assinada_casa_por = auth.uid() where id = s.id;
  elsif public.is_capitao_do_time(j.time_visitante_id) and s.assinada_visitante_em is null then
    update public.sumulas set "capitão_visitante_nome" = left(btrim(p_nome), 80), assinada_visitante_em = now(), assinada_visitante_por = auth.uid() where id = s.id;
  else
    raise exception 'Você já assinou esta súmula.';
  end if;
end $$;

create or replace function public.contestar_sumula(p_jogo uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  j record;
begin
  select time_casa_id, time_visitante_id into j from public.jogos where id = p_jogo;
  if not (public.is_capitao_do_time(j.time_casa_id) or public.is_capitao_do_time(j.time_visitante_id)) then
    raise exception 'Só os capitães dos dois times contestam.';
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Explique o que está errado na súmula.';
  end if;
  update public.sumulas set status = 'contestada', motivo_contestacao = left(btrim(p_motivo), 500)
   where jogo_id = p_jogo and status = 'pendente_assinatura';
  if not found then
    raise exception 'Esta súmula não está aberta para assinatura.';
  end if;
end $$;

-- Sem as duas assinaturas, só a coordenação valida (capitão que não apareceu, por exemplo).
create or replace function public.validar_sumula(p_jogo uuid, p_sem_assinaturas boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  s record;
begin
  if not (public.is_staff() or public.is_moderador_do_jogo(p_jogo)) then
    raise exception 'Sem permissão.';
  end if;
  select * into s from public.sumulas where jogo_id = p_jogo for update;
  if s.status is distinct from 'pendente_assinatura' then
    raise exception 'Peça as assinaturas antes de validar.';
  end if;
  if (s.assinada_casa_em is null or s.assinada_visitante_em is null) and not (p_sem_assinaturas and public.is_staff()) then
    raise exception 'Falta a assinatura de um dos capitães.';
  end if;
  update public.sumulas set status = 'validada', validada_por = auth.uid(), validada_em = now() where id = s.id;
end $$;

drop policy if exists sumulas_leitura on public.sumulas;
create policy sumulas_leitura on public.sumulas for select using (
  status = 'validada' or public.is_staff() or public.is_moderador_do_jogo(jogo_id)
  or exists (select 1 from public.jogos j where j.id = jogo_id
              and (public.is_capitao_do_time(j.time_casa_id) or public.is_capitao_do_time(j.time_visitante_id)))
);

-- ─── 3) inscrições ──────────────────────────────────────────────────
-- O motivo fica à parte porque `inscricoes` é de leitura pública.
create table if not exists public.inscricao_recusas (
  inscricao_id uuid primary key references public.inscricoes(id) on delete cascade,
  motivo text not null check (char_length(motivo) between 3 and 500),
  recusada_por uuid references public.profiles(id) on delete set null,
  recusada_em timestamptz not null default now()
);
alter table public.inscricao_recusas enable row level security;
drop policy if exists inscricao_recusas_leitura on public.inscricao_recusas;
create policy inscricao_recusas_leitura on public.inscricao_recusas for select
  using (public.pode_mexer_inscricao(inscricao_id));

create or replace function public.decidir_inscricao(p_inscricao uuid, p_aprovar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_camp uuid;
begin
  select campeonato_id into v_camp from public.inscricoes where id = p_inscricao;
  if v_camp is null or not public.pode_editar_campeonato(v_camp) then
    raise exception 'Sem permissão.';
  end if;
  if p_aprovar then
    delete from public.inscricao_recusas where inscricao_id = p_inscricao;
    update public.inscricoes set status = 'aprovada', approved_at = now(), approved_by = auth.uid() where id = p_inscricao;
    return;
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Escreva o motivo da recusa.';
  end if;
  if exists (select 1 from public.jogos j join public.inscricoes i on i.campeonato_id = j.campeonato_id
              where i.id = p_inscricao and i.time_id in (j.time_casa_id, j.time_visitante_id)) then
    raise exception 'Este time já tem jogos neste campeonato.';
  end if;
  insert into public.inscricao_recusas (inscricao_id, motivo, recusada_por)
  values (p_inscricao, left(btrim(p_motivo), 500), auth.uid())
  on conflict (inscricao_id) do update set motivo = excluded.motivo, recusada_por = excluded.recusada_por, recusada_em = now();
  update public.inscricoes set status = 'recusada', approved_at = null, approved_by = null where id = p_inscricao;
end $$;

create or replace function public.reenviar_inscricao(p_inscricao uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.inscricoes i where i.id = p_inscricao and public.is_capitao_do_time(i.time_id)) then
    raise exception 'Sem permissão.';
  end if;
  update public.inscricoes set status = 'pendente', submitted_at = now() where id = p_inscricao and status = 'recusada';
  if not found then
    raise exception 'Esta inscrição não foi recusada.';
  end if;
  delete from public.inscricao_recusas where inscricao_id = p_inscricao;
end $$;

-- Pedidos da página /inscricao (a página grava pelo servidor; ninguém escreve direto na tabela).
alter table public.solicitacoes_inscricao alter column responsavel_email drop not null;
alter table public.solicitacoes_inscricao add column if not exists modalidade text;
alter table public.solicitacoes_inscricao add column if not exists motivo_recusa text;
alter table public.solicitacoes_inscricao add column if not exists time_id uuid references public.times(id) on delete set null;
alter table public.solicitacoes_inscricao add column if not exists respondida_por uuid references public.profiles(id) on delete set null;
alter table public.solicitacoes_inscricao add column if not exists respondida_em timestamptz;
drop policy if exists solicitacoes_insere on public.solicitacoes_inscricao;

create or replace function public.aprovar_solicitacao(p_solicitacao uuid, p_campeonato uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.solicitacoes_inscricao%rowtype;
  a jsonb;
  v_time uuid;
  v_insc uuid;
  v_jogador uuid;
  v_cpf text;
  v_num int;
  v_nome text;
  incluidos int := 0;
  pulados int := 0;
begin
  if not public.is_staff() then
    raise exception 'Sem permissão.';
  end if;
  select * into s from public.solicitacoes_inscricao where id = p_solicitacao for update;
  if not found then
    raise exception 'Pedido não encontrado.';
  end if;
  if s.status <> 'pendente' then
    raise exception 'Este pedido já foi respondido.';
  end if;
  if not exists (select 1 from public.campeonatos where id = p_campeonato) then
    raise exception 'Escolha o campeonato.';
  end if;
  insert into public.times (nome, sigla, cidade)
  values (btrim(s.equipe_nome), upper(left(coalesce(nullif(btrim(s.equipe_sigla), ''), regexp_replace(s.equipe_nome, '[^[:alnum:]]', '', 'g'), 'TIME'), 4)), s.cidade)
  returning id into v_time;
  insert into public.inscricoes (campeonato_id, time_id, categoria, status, approved_at, approved_by)
  values (p_campeonato, v_time, s.categoria, 'aprovada', now(), auth.uid())
  returning id into v_insc;

  for a in select * from jsonb_array_elements(s.atletas) loop
    v_nome := btrim(coalesce(a->>'nome', ''));
    continue when v_nome = '';
    v_cpf := regexp_replace(coalesce(a->>'documento', ''), '[^0-9]', '', 'g');
    if length(v_cpf) <> 11 then v_cpf := null; end if;
    v_num := nullif(left(regexp_replace(coalesce(a->>'camisa', ''), '[^0-9]', '', 'g'), 3), '')::int;
    v_jogador := null;
    if v_cpf is not null then
      select id into v_jogador from public.jogadores where regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g') = v_cpf limit 1;
    end if;
    if v_jogador is null then
      insert into public.jogadores (nome, cpf, posicao, numero_camisa, time_id)
      values (left(v_nome, 80), v_cpf, nullif(btrim(coalesce(a->>'posicao', '')), ''), v_num, v_time)
      returning id into v_jogador;
    end if;
    -- Vale quem inscreveu primeiro: atleta já inscrito por outro time fica de fora.
    insert into public.inscricao_atletas (inscricao_id, campeonato_id, jogador_id, numero_camisa, posicao)
    values (v_insc, p_campeonato, v_jogador, v_num, nullif(btrim(coalesce(a->>'posicao', '')), ''))
    on conflict (campeonato_id, jogador_id) do nothing;
    if found then incluidos := incluidos + 1; else pulados := pulados + 1; end if;
  end loop;

  update public.solicitacoes_inscricao
     set status = 'aprovada', campeonato_id = p_campeonato, time_id = v_time, respondida_por = auth.uid(), respondida_em = now()
   where id = s.id;
  return jsonb_build_object('time_id', v_time, 'incluidos', incluidos, 'pulados', pulados);
end $$;

create or replace function public.recusar_solicitacao(p_solicitacao uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'Sem permissão.';
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Escreva o motivo da recusa.';
  end if;
  update public.solicitacoes_inscricao
     set status = 'recusada', motivo_recusa = left(btrim(p_motivo), 500), respondida_por = auth.uid(), respondida_em = now()
   where id = p_solicitacao and status = 'pendente';
  if not found then
    raise exception 'Este pedido já foi respondido.';
  end if;
end $$;

-- ─── 4) apagar time ─────────────────────────────────────────────────
create or replace function public.apagar_time(p_time uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'Só a coordenação apaga times.';
  end if;
  if exists (select 1 from public.jogos where p_time in (time_casa_id, time_visitante_id)) then
    raise exception 'Este time já tem jogos e não pode ser apagado.';
  end if;
  -- O capitão continua convidado e pode cadastrar a equipe de novo.
  update public.time_capitaes set time_id = null where time_id = p_time;
  update public.financeiro_movimentacoes set time_id = null where time_id = p_time;
  delete from public.inscricao_atletas ia using public.inscricoes i where i.id = ia.inscricao_id and i.time_id = p_time;
  -- Vão junto os atletas só deste time; quem está no elenco de outro time continua no cadastro.
  delete from public.jogadores j where j.time_id = p_time
     and not exists (select 1 from public.inscricao_atletas ia where ia.jogador_id = j.id);
  delete from public.times where id = p_time;
  if not found then
    raise exception 'Time não encontrado.';
  end if;
end $$;

-- ─── 5) curtidas e comentários ──────────────────────────────────────
create table if not exists public.noticia_curtidas (
  noticia_id uuid not null references public.noticias(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (noticia_id, profile_id)
);
alter table public.noticia_curtidas enable row level security;

create table if not exists public.noticia_comentarios (
  id uuid primary key default gen_random_uuid(),
  noticia_id uuid not null references public.noticias(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  autor_nome text not null,
  texto text not null check (char_length(texto) between 2 and 500),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  created_at timestamptz not null default now()
);
create index if not exists idx_comentarios_noticia on public.noticia_comentarios (noticia_id, status, created_at desc);
create index if not exists idx_comentarios_autor on public.noticia_comentarios (profile_id, created_at desc);
alter table public.noticia_comentarios enable row level security;
-- O público lê pela função (sem o id de quem escreveu); a tabela é da coordenação.
drop policy if exists noticia_comentarios_staff on public.noticia_comentarios;
create policy noticia_comentarios_staff on public.noticia_comentarios for all
  using (public.is_staff()) with check (public.is_staff());

create or replace function public.noticia_no_ar(p_noticia uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.noticias where id = p_noticia and ativo and status = 'publicado');
$$;

create or replace function public.curtidas_da_noticia(p_noticia uuid)
returns table (total int, minha boolean) language sql stable security definer set search_path = public as $$
  select count(*)::int, coalesce(bool_or(profile_id = auth.uid()), false)
    from public.noticia_curtidas where noticia_id = p_noticia and public.noticia_no_ar(p_noticia);
$$;

create or replace function public.curtir_noticia(p_noticia uuid, p_curtir boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.cargo_atual() is null then
    raise exception 'Entre na sua conta para curtir.';
  end if;
  if not public.noticia_no_ar(p_noticia) then
    raise exception 'Notícia não encontrada.';
  end if;
  if p_curtir then
    insert into public.noticia_curtidas (noticia_id, profile_id) values (p_noticia, auth.uid()) on conflict do nothing;
  else
    delete from public.noticia_curtidas where noticia_id = p_noticia and profile_id = auth.uid();
  end if;
end $$;

create or replace function public.comentarios_da_noticia(p_noticia uuid)
returns table (id uuid, autor_nome text, texto text, status text, created_at timestamptz, meu boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.autor_nome, c.texto, c.status, c.created_at, coalesce(c.profile_id = auth.uid(), false)
    from public.noticia_comentarios c
   where c.noticia_id = p_noticia and public.noticia_no_ar(p_noticia)
     and (c.status = 'aprovado' or (c.status = 'pendente' and c.profile_id = auth.uid()))
   order by c.created_at desc
   limit 200;
$$;

-- Devolve a situação: 'aprovado' (coordenação) ou 'pendente' (demais, até a coordenação liberar).
create or replace function public.comentar_noticia(p_noticia uuid, p_texto text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_texto text := btrim(coalesce(p_texto, ''));
  v_status text := case when public.is_staff() then 'aprovado' else 'pendente' end;
begin
  if public.cargo_atual() is null then
    raise exception 'Entre na sua conta para comentar.';
  end if;
  if not public.noticia_no_ar(p_noticia) then
    raise exception 'Notícia não encontrada.';
  end if;
  if char_length(v_texto) < 2 or char_length(v_texto) > 500 then
    raise exception 'O comentário precisa ter de 2 a 500 letras.';
  end if;
  if (select count(*) from public.noticia_comentarios where profile_id = auth.uid() and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Você comentou muitas vezes. Espere alguns minutos.';
  end if;
  insert into public.noticia_comentarios (noticia_id, profile_id, autor_nome, texto, status)
  select p_noticia, p.id, left(p.full_name, 60), v_texto, v_status from public.profiles p where p.id = auth.uid();
  return v_status;
end $$;

create or replace function public.apagar_meu_comentario(p_comentario uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.noticia_comentarios where id = p_comentario and profile_id = auth.uid();
  if not found then
    raise exception 'Comentário não encontrado.';
  end if;
end $$;

-- ─── 6) pagamentos por Pix ──────────────────────────────────────────
-- A chave fica fora de `site_config` (leitura pública): só aparece para quem tem o link da cobrança.
create table if not exists public.pagamento_config (
  id text primary key default 'main' check (id = 'main'),
  pix_chave text,
  pix_nome text,
  pix_cidade text,
  updated_at timestamptz not null default now()
);
alter table public.pagamento_config enable row level security;
drop policy if exists pagamento_config_staff on public.pagamento_config;
create policy pagamento_config_staff on public.pagamento_config for all
  using (public.is_staff()) with check (public.is_staff());

create table if not exists public.cobrancas (
  id uuid primary key default gen_random_uuid(),
  descricao text not null check (char_length(descricao) between 3 and 120),
  pagador_nome text not null check (char_length(pagador_nome) between 2 and 120),
  valor numeric(10,2) not null check (valor > 0),
  status text not null default 'aberta' check (status in ('aberta', 'informada', 'paga', 'cancelada')),
  solicitacao_id uuid references public.solicitacoes_inscricao(id) on delete set null,
  criada_por uuid references public.profiles(id) on delete set null default auth.uid(),
  informada_em timestamptz,
  paga_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_cobrancas_status on public.cobrancas (status, created_at desc);
alter table public.cobrancas enable row level security;
drop policy if exists cobrancas_staff on public.cobrancas;
create policy cobrancas_staff on public.cobrancas for all
  using (public.is_staff()) with check (public.is_staff());

-- ─── quem pode chamar cada função ───────────────────────────────────
do $$
declare
  f text;
begin
  foreach f in array array[
    'hash_da_sumula(uuid, text, text)', 'salvar_sumula(uuid, text, text)', 'liberar_sumula(uuid)', 'assinar_sumula(uuid, text)',
    'contestar_sumula(uuid, text)', 'validar_sumula(uuid, boolean)', 'decidir_inscricao(uuid, boolean, text)', 'reenviar_inscricao(uuid)',
    'aprovar_solicitacao(uuid, uuid)', 'recusar_solicitacao(uuid, text)', 'apagar_time(uuid)', 'noticia_no_ar(uuid)',
    'curtidas_da_noticia(uuid)', 'curtir_noticia(uuid, boolean)', 'comentarios_da_noticia(uuid)', 'comentar_noticia(uuid, text)', 'apagar_meu_comentario(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'salvar_sumula(uuid, text, text)', 'liberar_sumula(uuid)', 'assinar_sumula(uuid, text)', 'contestar_sumula(uuid, text)',
    'validar_sumula(uuid, boolean)', 'decidir_inscricao(uuid, boolean, text)', 'reenviar_inscricao(uuid)', 'aprovar_solicitacao(uuid, uuid)',
    'recusar_solicitacao(uuid, text)', 'apagar_time(uuid)', 'curtidas_da_noticia(uuid)', 'curtir_noticia(uuid, boolean)',
    'comentarios_da_noticia(uuid)', 'comentar_noticia(uuid, text)', 'apagar_meu_comentario(uuid)'
  ] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  grant execute on function public.curtidas_da_noticia(uuid) to anon;
  grant execute on function public.comentarios_da_noticia(uuid) to anon;
end $$;

notify pgrst, 'reload schema';
