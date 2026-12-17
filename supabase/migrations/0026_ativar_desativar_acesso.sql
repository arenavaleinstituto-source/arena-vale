-- 0026 — Ativar/desativar o acesso de quem é da equipe, sem perder cargo nem vínculos.
-- Idempotente: pode rodar mais de uma vez.
--  • Desativado: `cargo_atual()` devolve null e `is_staff()` false, então todas as
--    políticas e funções por cargo negam na hora, mesmo com a sessão aberta.
--  • Coordenador: só o dono ativa/desativa. Demais cargos: qualquer coordenador ativo.
--  • O acesso do dono nunca é desativado.

alter table public.profiles add column if not exists bloqueado boolean not null default false;

-- ─── cargo só vale com o acesso ativo ───────────────────────────────
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'coordenador' and not bloqueado);
$$;

create or replace function public.cargo_atual()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and not bloqueado;
$$;

-- ─── ninguém mexe no bloqueio direto na tabela ──────────────────────
create or replace function public.proteger_cargo()
returns trigger language plpgsql as $$
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;
  if new.role is distinct from old.role
     and coalesce(current_setting('arena.permitir_cargo', true), '') <> 'on' then
    raise exception 'O cargo só pode ser alterado pela coordenação.';
  end if;
  if new.email is distinct from old.email then
    raise exception 'O e-mail da conta não pode ser alterado por aqui.';
  end if;
  if new.bloqueado is distinct from old.bloqueado then
    raise exception 'O acesso só pode ser ativado ou desativado pela coordenação.';
  end if;
  return new;
end;
$$;
drop trigger if exists tr_proteger_cargo on public.profiles;
create trigger tr_proteger_cargo
  before update of role, email, bloqueado on public.profiles
  for each row execute function public.proteger_cargo();

-- Quem sai da equipe fica sem cargo; o bloqueio não tem mais o que segurar.
create or replace function public.limpar_bloqueio_sem_cargo()
returns trigger language plpgsql as $$
begin
  if new.role = 'autenticado' then
    new.bloqueado := false;
  end if;
  return new;
end;
$$;
drop trigger if exists tr_limpar_bloqueio_sem_cargo on public.profiles;
create trigger tr_limpar_bloqueio_sem_cargo
  before update of role on public.profiles
  for each row execute function public.limpar_bloqueio_sem_cargo();

-- ─── botão Ativar/Desativar ─────────────────────────────────────────
-- A mensagem para quem não é o dono é a mesma em qualquer coordenador (não revela quem é o dono).
create or replace function public.definir_acesso(perfil uuid, ativo boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  cargo_alvo public.user_role;
begin
  if not public.is_staff() then
    raise exception 'Só a coordenação ativa ou desativa acessos.';
  end if;
  if ativo is null then
    raise exception 'Informe se o acesso fica ativo.';
  end if;
  select role into cargo_alvo from public.profiles where id = perfil;
  if not found or cargo_alvo not in ('coordenador', 'moderador', 'capitao', 'delegado') then
    raise exception 'Essa pessoa não faz parte da equipe.';
  end if;
  if cargo_alvo = 'coordenador' and not public.is_proprietario() then
    raise exception 'Só a coordenação principal ativa ou desativa coordenadores.';
  end if;
  if exists (select 1 from public.proprietario where profile_id = perfil) then
    raise exception 'Este acesso não pode ser desativado.';
  end if;
  update public.profiles set bloqueado = not ativo where id = perfil;
end;
$$;
revoke execute on function public.definir_acesso(uuid, boolean) from public, anon;
grant execute on function public.definir_acesso(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
