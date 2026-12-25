-- 0034 — Valor dos patrocinadores e pasta privada de atletas só para a coordenação.
-- Idempotente: pode rodar mais de uma vez.
--  • Ninguém lê patrocinadores.valor_mensal pela API (nem visitante, nem logado);
--    a coordenação lê pela função valores_dos_patrocinadores().
--  • Só a coordenação envia arquivos para a pasta "atletas-privado".
-- Coluna nova em patrocinadores precisa entrar na lista do grant abaixo para o site ler.
set lock_timeout = '5s';

revoke select on public.patrocinadores from anon, authenticated;
grant select (id, nome, cota, logo_url, logo_initials, logo_cor, categoria, descricao, site_url, ativo,
              vigencia_inicio, vigencia_fim, created_by, created_at, updated_at)
  on public.patrocinadores to anon, authenticated;

create or replace function public.valores_dos_patrocinadores() returns table (id uuid, valor_mensal numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.is_staff() is not true then
    raise exception 'Sem permissão.';
  end if;
  return query select p.id, p.valor_mensal from public.patrocinadores p;
end $$;
revoke all on function public.valores_dos_patrocinadores() from public, anon;
grant execute on function public.valores_dos_patrocinadores() to authenticated;

-- Somava os valores para qualquer visitante; nenhuma tela usa.
revoke all on function public.get_receita_mensal() from public, anon, authenticated;

drop policy if exists "atletas_private_insert_authenticated" on storage.objects;
drop policy if exists atletas_private_insert_staff on storage.objects;
create policy atletas_private_insert_staff on storage.objects for insert to authenticated
  with check (bucket_id = 'atletas-privado' and public.is_staff());

notify pgrst, 'reload schema';
