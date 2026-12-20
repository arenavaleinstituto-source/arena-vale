import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { UUID_RE } from '@/lib/midia/galeria';
import { portasCampeonato, type PortasCampeonato } from '@/lib/campeonatos/portas';

export function erro(status: number, mensagem: string) {
  return NextResponse.json({ ok: false, erro: mensagem }, { status });
}

/**
 * Recompra envolve dinheiro: só a coordenação (is_staff). Devolve as portas com a service role
 * em nome de quem pediu (para o Histórico), ou a resposta de erro pronta.
 */
export async function acessoDaCoordenacao(id: string): Promise<{ portas: PortasCampeonato } | { resposta: NextResponse }> {
  if (!UUID_RE.test(id)) return { resposta: erro(400, 'Torneio inválido.') };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { resposta: erro(401, 'Entre de novo no painel.') };
  const { data: staff } = await supabase.rpc('is_staff');
  if (staff !== true) return { resposta: erro(403, 'Só a coordenação da ARENA VALE cuida das recompras.') };
  return { portas: portasCampeonato(createAdminClient(user.id)) };
}

/** Roda a ação do serviço: erro de regra → 400 com a mensagem; falha inesperada → 500. */
export async function responder<T extends object>(acao: () => Promise<T | { erro: string }>, contexto: string): Promise<NextResponse> {
  try {
    const r = await acao();
    if ('erro' in r && typeof r.erro === 'string') return erro(400, r.erro);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    console.error(`[torneios] falha ao ${contexto}`, e);
    return erro(500, 'Não consegui concluir. Tente de novo.');
  }
}
