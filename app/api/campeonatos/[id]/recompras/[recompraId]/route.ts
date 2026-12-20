import { NextResponse } from 'next/server';
import { UUID_RE } from '@/lib/midia/galeria';
import { mexerNaRecompra } from '@/lib/campeonatos/servico';
import { acessoDaCoordenacao, erro, responder } from '../acesso';

export const dynamic = 'force-dynamic';

/** POST /api/campeonatos/[id]/recompras/[recompraId] — `acao: 'pagar'` (conferido no banco) ou `'cancelar'`. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string; recompraId: string }> }): Promise<NextResponse> {
  const { id, recompraId } = await ctx.params;
  const a = await acessoDaCoordenacao(id);
  if ('resposta' in a) return a.resposta;
  if (!UUID_RE.test(recompraId)) return erro(400, 'Recompra inválida.');
  const corpo = ((await req.json().catch(() => null)) ?? {}) as { acao?: unknown };
  if (corpo.acao !== 'pagar' && corpo.acao !== 'cancelar') return erro(400, 'Ação inválida.');
  const acao = corpo.acao;
  return responder(() => mexerNaRecompra(id, recompraId, acao, a.portas), `${acao} a recompra`);
}
