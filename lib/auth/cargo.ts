import type { SupabaseClient } from '@supabase/supabase-js';
import { cargoDoBanco, type Cargo } from './rotas';

/**
 * Cargo da sessão, direto do banco. `cargo_atual()` devolve null para quem está
 * com o acesso desativado (0026); em erro, a pessoa fica sem cargo.
 */
export async function cargoDaSessao(supabase: SupabaseClient): Promise<{ cargo: Cargo; desativado: boolean }> {
  const { data, error } = await supabase.rpc('cargo_atual');
  return { cargo: cargoDoBanco((data as string | null) ?? 'autenticado'), desativado: !error && data === null };
}

export type QuemEsta = { cargo: Cargo; ehDono: boolean; userId: string | null };

/**
 * Lê o cargo de quem está logado, sempre pelo banco (nunca por cookie ou
 * localStorage). `ehDono` vem de `is_proprietario()`, que só é true para o dono.
 */
export async function lerCargo(supabase: SupabaseClient): Promise<QuemEsta> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { cargo: 'visitante', ehDono: false, userId: null };

  const [{ cargo }, { data: dono }] = await Promise.all([
    cargoDaSessao(supabase),
    supabase.rpc('is_proprietario'),
  ]);
  return { cargo, ehDono: dono === true, userId: user.id };
}
