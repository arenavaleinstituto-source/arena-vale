import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { soDigitos } from '@/lib/atletas/cpf';
import { faltasDoPedido, lerPedido } from '@/lib/inscricao/pedido';

const MAX_POR_HORA = 3;

/**
 * POST /api/inscricoes — pedido de inscrição da página /inscricao.
 * Grava com a service role (o público não escreve na tabela) e aparece no painel, aba Inscrições.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const corpo = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  // Campo escondido na página: só robô preenche.
  if (corpo && typeof corpo.site === 'string' && corpo.site) return NextResponse.json({ ok: true });

  const p = lerPedido(corpo);
  const faltas = faltasDoPedido(p);
  if (faltas.length) return NextResponse.json({ ok: false, faltas }, { status: 400 });

  const admin = createAdminClient();
  const umaHora = new Date(Date.now() - 3_600_000).toISOString();
  const { data: recentes, error: erroBusca } = await admin
    .from('solicitacoes_inscricao')
    .select('id')
    .eq('responsavel_telefone', p.telefone)
    .gte('created_at', umaHora)
    .limit(MAX_POR_HORA);
  if (!erroBusca && (recentes?.length ?? 0) >= MAX_POR_HORA) {
    return NextResponse.json({ ok: false, faltas: ['Já recebemos inscrições com este WhatsApp há pouco. Tente de novo mais tarde.'] }, { status: 429 });
  }

  const { error } = await admin.from('solicitacoes_inscricao').insert({
    equipe_nome: p.equipe,
    cidade: p.cidade,
    modalidade: p.modalidade,
    categoria: p.categoria,
    responsavel_nome: p.responsavel,
    responsavel_cpf: soDigitos(p.documento),
    responsavel_telefone: p.telefone,
    responsavel_email: p.email || null,
    campeonato_id: p.campeonatoId,
    atletas: p.atletas,
    autorizacao_responsavel: true,
    status: 'pendente',
  });
  if (error) return NextResponse.json({ ok: false, faltas: ['Não consegui gravar a inscrição agora. Tente de novo em alguns minutos.'] }, { status: 500 });
  return NextResponse.json({ ok: true });
}
