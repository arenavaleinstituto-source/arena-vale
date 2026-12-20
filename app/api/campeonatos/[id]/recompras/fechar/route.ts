import { NextResponse } from 'next/server';
import { fecharRecompras } from '@/lib/campeonatos/servico';
import { acessoDaCoordenacao, responder } from '../acesso';

export const dynamic = 'force-dynamic';

/** Sorteio com o gerador do sistema (não dá para prever nem repetir). */
function aleatorioSeguro(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

/** POST /api/campeonatos/[id]/recompras/fechar — fecha as recompras e sorteia a repescagem (definitivo). */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const a = await acessoDaCoordenacao(id);
  if ('resposta' in a) return a.resposta;
  return responder(() => fecharRecompras(id, a.portas, { aleatorio: aleatorioSeguro, agora: new Date() }), 'fechar as recompras');
}
