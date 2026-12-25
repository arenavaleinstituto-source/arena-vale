import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { portasAssistente } from './portas';

/** Banco de mentira em que toda consulta volta com erro. */
function bancoQueFalha(): SupabaseClient {
  const consulta: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'in', 'gte', 'order', 'range', 'maybeSingle']) consulta[m] = () => consulta;
  consulta.then = (ok: (v: unknown) => unknown) => ok({ data: null, error: { message: 'banco fora do ar' } });
  return { from: () => consulta } as unknown as SupabaseClient;
}

describe('portasAssistente com o banco falhando', () => {
  it('"já foi postado?" não responde "não" quando a consulta falha', async () => {
    await expect(portasAssistente(bancoQueFalha(), 'testes').jaPostado('n1')).rejects.toThrow(/banco fora do ar/);
  });

  it('a notícia não vira "não encontrada" quando a consulta falha', async () => {
    await expect(portasAssistente(bancoQueFalha(), 'testes').noticia('n1')).rejects.toThrow(/banco fora do ar/);
  });
});
