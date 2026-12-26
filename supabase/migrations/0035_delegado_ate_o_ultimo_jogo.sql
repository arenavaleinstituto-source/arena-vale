-- 0035 — O delegado mantém o acesso até finalizar o último jogo dele.
-- Idempotente: pode rodar mais de uma vez.
--  • Ao finalizar um jogo, o cargo só sai se não houver outro jogo dele por fazer
--    (agendado, ao vivo ou adiado; finalizado e cancelado não contam).
--  • O jogo já finalizado fica fechado para o delegado, mesmo com o cargo mantido:
--    placar, situação, gols e cartões. Correção continua com a coordenação.
set lock_timeout = '5s';

-- Função "stable": ao finalizar, ela ainda enxerga o jogo como estava antes, e a gravação passa.
create or replace function public.is_delegado_do_jogo(p_jogo_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cargo_atual() = 'delegado'
     and exists (
       select 1 from public.jogos
        where id = p_jogo_id and delegado_id = auth.uid() and status is distinct from 'finalizado'
     );
$$;

create or replace function public.bloquear_delegado_ao_finalizar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'finalizado'
     and (old.status is distinct from 'finalizado')
     and new.delegado_id is not null then
    -- Trava o perfil: dois jogos finalizados ao mesmo tempo não deixam o acesso aberto.
    perform 1 from public.profiles where id = new.delegado_id for update;
    if not exists (
      select 1 from public.jogos
       where delegado_id = new.delegado_id and id <> new.id
         and status not in ('finalizado', 'cancelado')
    ) then
      update public.profiles set role = 'autenticado' where id = new.delegado_id and role = 'delegado';
    end if;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
