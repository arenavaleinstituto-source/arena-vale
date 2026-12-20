import { NextResponse } from 'next/server';
import { UUID_RE } from '@/lib/midia/galeria';
import { registrarRecompra, situacaoDasRecompras } from '@/lib/campeonatos/servico';
import { acessoDaCoordenacao, erro, responder } from './acesso';

export const dynamic = 'force-dynamic';

/** GET /api/campeonatos/[id]/recompras — situação das recompras do torneio (só a coordenação). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const a = await acessoDaCoordenacao(id);
  if ('resposta' in a) return a.resposta;
  return responder(async () => {
    const s = await situacaoDasRecompras(id, a.portas);
    return 'erro' in s ? s : { situacao: s };
  }, 'ler as recompras');
}

/** POST /api/campeonatos/[id]/recompras — registra a recompra de um time eliminado e cria a cobrança Pix. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const a = await acessoDaCoordenacao(id);
  if ('resposta' in a) return a.resposta;
  const corpo = ((await req.json().catch(() => null)) ?? {}) as { time_id?: unknown };
  if (typeof corpo.time_id !== 'string' || !UUID_RE.test(corpo.time_id)) return erro(400, 'Time inválido.');
  const timeId = corpo.time_id;
  return responder(() => registrarRecompra(id, timeId, a.portas), 'registrar a recompra');
}
