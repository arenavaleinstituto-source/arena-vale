import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Grava a arte de divulgação do campeonato no bucket `campeonatos` (pasta `capas/`), do jeito que veio:
 * o navegador já reduziu a imagem. Devolve o endereço público.
 */
export async function guardarCapa(admin: SupabaseClient, id: string, arquivo: Blob): Promise<string> {
  // Date.now() no nome: o navegador não mostra a arte antiga do cache.
  const caminho = `capas/${id}-${Date.now()}.jpg`;
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const { error } = await admin.storage.from('campeonatos').upload(caminho, bytes, { contentType: arquivo.type || 'image/jpeg', upsert: true });
  if (error) throw new Error(error.message);
  return admin.storage.from('campeonatos').getPublicUrl(caminho).data.publicUrl;
}
