import type { SupabaseClient } from '@supabase/supabase-js';

export type FormatoArte = { tipo: 'image/jpeg' | 'image/png' | 'image/webp'; extensao: 'jpg' | 'png' | 'webp' };

const comeca = (b: Uint8Array, assinatura: number[], desde = 0) => assinatura.every((x, i) => b[desde + i] === x);

/**
 * Formato da arte pelos primeiros bytes do arquivo, nunca pelo tipo que o navegador declarou:
 * só JPG, PNG e WEBP. Um SVG (que pode levar código) ou qualquer outra coisa dá null.
 */
export function formatoDaArte(b: Uint8Array): FormatoArte | null {
  if (comeca(b, [0xff, 0xd8, 0xff])) return { tipo: 'image/jpeg', extensao: 'jpg' };
  if (comeca(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { tipo: 'image/png', extensao: 'png' };
  if (comeca(b, [0x52, 0x49, 0x46, 0x46]) && comeca(b, [0x57, 0x45, 0x42, 0x50], 8)) return { tipo: 'image/webp', extensao: 'webp' };
  return null;
}

/** Grava a arte de divulgação no bucket `campeonatos` (pasta `capas/`), com o tipo conferido. Devolve o endereço público. */
export async function guardarCapa(admin: SupabaseClient, id: string, bytes: Uint8Array, formato: FormatoArte): Promise<string> {
  // Date.now() no nome: o navegador não mostra a arte antiga do cache.
  const caminho = `capas/${id}-${Date.now()}.${formato.extensao}`;
  const { error } = await admin.storage.from('campeonatos').upload(caminho, bytes, { contentType: formato.tipo, upsert: true });
  if (error) throw new Error(error.message);
  return admin.storage.from('campeonatos').getPublicUrl(caminho).data.publicUrl;
}
