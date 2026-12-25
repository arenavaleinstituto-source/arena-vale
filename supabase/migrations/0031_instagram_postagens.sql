-- 0031 — Registro do assistente do Instagram (spec 2026-12-24-agente-instagram-design.md).
-- Idempotente: pode rodar mais de uma vez.
--  • Uma linha por destino de cada notícia: postado, pulado, ensaio (banco TESTES) ou erro.
--  • Serve para o limite de 40 postagens por dia e para saber o que já foi feito.
--  • Só a coordenação lê; só o servidor (service role) grava.

create table if not exists public.instagram_postagens (
  id uuid primary key default gen_random_uuid(),
  noticia_id uuid not null references public.noticias (id) on delete cascade,
  destino text not null,
  modelo smallint not null,
  decisao text not null,
  instagram_id text,
  erro text,
  feito_em timestamptz not null default now()
);

alter table public.instagram_postagens drop constraint if exists instagram_postagens_destino_check;
alter table public.instagram_postagens add constraint instagram_postagens_destino_check check (destino in ('story', 'feed', 'reels'));
alter table public.instagram_postagens drop constraint if exists instagram_postagens_modelo_check;
alter table public.instagram_postagens add constraint instagram_postagens_modelo_check check (modelo in (1, 2));
alter table public.instagram_postagens drop constraint if exists instagram_postagens_decisao_check;
alter table public.instagram_postagens add constraint instagram_postagens_decisao_check check (decisao in ('postado', 'pulado', 'ensaio', 'erro'));

create index if not exists idx_instagram_postagens_dia on public.instagram_postagens (decisao, feito_em desc);
create index if not exists idx_instagram_postagens_noticia on public.instagram_postagens (noticia_id);

alter table public.instagram_postagens enable row level security;

drop policy if exists instagram_postagens_leitura on public.instagram_postagens;
create policy instagram_postagens_leitura on public.instagram_postagens for select to authenticated using (public.is_staff());
