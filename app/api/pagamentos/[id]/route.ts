import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/pagamentos/<id> — quem paga avisa "já paguei". Só muda de aberta para informada:
 * a confirmação é da coordenação, depois de ver o dinheiro no banco.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ ok: false }, { status: 404 });
  const { data, error } = await createAdminClient()
    .from('cobrancas')
    .update({ status: 'informada', informada_em: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'aberta')
    .select('id');
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  return NextResponse.json({ ok: (data?.length ?? 0) > 0 });
}
