import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { UUID_RE } from '@/lib/midia/galeria';
import { SEM_PACOTE } from '@/lib/campeonatos/pacote';
import { cargoDaSessao } from '@/lib/auth/cargo';
import { portasCampeonato } from '@/lib/campeonatos/portas';
import { sortear } from '@/lib/campeonatos/servico';
import { lerSorteio } from '@/lib/campeonatos/sorteio';
import type { Sorteios } from '@/lib/campeonatos/tipos';

export const dynamic = 'force-dynamic';

function erro(status: number, mensagem: string) {
  return NextResponse.json({ ok: false, erro: mensagem }, { status });
}

/** Sorteio com o gerador do sistema (não dá para prever nem repetir). */
function aleatorioSeguro(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

/**
 * GET /api/campeonatos/[id]/sorteio — o sorteio das chaves já foi feito? Quem assiste na página pergunta de tempos em tempos.
 * O RLS só mostra campeonato liberado no site (ou, para a equipe dele, também o escondido).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return erro(400, 'Campeonato inválido.');
  const supabase = await createClient();
  const { data } = await supabase.from('campeonatos').select('ordem_sorteio').eq('id', id).maybeSingle();
  if (!data) return erro(404, 'Campeonato não encontrado.');
  const feito = lerSorteio((data as { ordem_sorteio: Sorteios | null }).ordem_sorteio);
  return NextResponse.json({ ok: true, feito: Boolean(feito), ordem: feito?.ordem ?? [], em: feito?.em ?? null }, { headers: { 'Cache-Control': 'no-store' } });
}

type Corpo = { cabecas?: unknown; refazer?: unknown };

/** POST /api/campeonatos/[id]/sorteio — faz o sorteio (vale o primeiro). Refazer: só a coordenação. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return erro(400, 'Campeonato inválido.');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return erro(401, 'Entre de novo no painel.');
  const { data: pode } = await supabase.rpc('pode_editar_campeonato', { c: id });
  if (pode !== true) return erro(403, 'Sem permissão.');
  const { data: organiza } = await supabase.rpc('pode_organizar_campeonato', { c: id });
  if (organiza !== true) return erro(403, SEM_PACOTE);

  const corpo = ((await req.json().catch(() => null)) ?? {}) as Corpo;
  const refazer = corpo.refazer === true;
  if (refazer && (await cargoDaSessao(supabase)).cargo !== 'coordenador') return erro(403, 'Só a coordenação da ARENA VALE pode refazer o sorteio.');
  const cabecas = Array.isArray(corpo.cabecas) ? corpo.cabecas.filter((c): c is string => typeof c === 'string' && UUID_RE.test(c)) : [];

  try {
    const r = await sortear(id, portasCampeonato(createAdminClient(user.id)), { cabecas, aleatorio: aleatorioSeguro, refazer, agora: new Date() });
    if ('erro' in r) return erro(400, r.erro);
    return NextResponse.json({ ok: true, ordem: r.ordem, em: r.em, avisos: r.avisos });
  } catch (e) {
    console.error('[campeonatos] falha no sorteio', e);
    return erro(500, 'Não consegui fazer o sorteio.');
  }
}
