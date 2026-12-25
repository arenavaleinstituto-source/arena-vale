import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { UUID_RE } from '@/lib/midia/galeria';
import { lerArquivoDoFormulario } from '@/lib/imagem/receber-escudo';
import { formatoDaArte, guardarCapa } from '@/lib/imagem/receber-capa';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function erro(status: number, mensagem: string) {
  return NextResponse.json({ ok: false, erro: mensagem }, { status });
}

/** Login + permissão de editar o campeonato (coordenação ou moderador dele): devolve o id de quem pediu ou a resposta de erro. */
async function autorizar(id: string): Promise<{ userId: string } | { resposta: NextResponse }> {
  if (!UUID_RE.test(id)) return { resposta: erro(400, 'Campeonato inválido.') };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { resposta: erro(401, 'Entre de novo no painel.') };
  const { data: pode } = await supabase.rpc('pode_editar_campeonato', { c: id });
  if (pode !== true) return { resposta: erro(403, 'Sem permissão.') };
  return { userId: user.id };
}

/** POST /api/campeonatos/[id]/capa (multipart: arquivo) — grava a arte de divulgação que aparece na lista de eventos. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const quem = await autorizar(id);
  if ('resposta' in quem) return quem.resposta;

  const lido = lerArquivoDoFormulario(await req.formData().catch(() => null));
  if ('erro' in lido) return erro(400, lido.erro);
  const bytes = new Uint8Array(await lido.arquivo.arrayBuffer());
  const formato = formatoDaArte(bytes);
  if (!formato) return erro(400, 'A arte precisa ser JPG, PNG ou WEBP.');

  try {
    const admin = createAdminClient(quem.userId);
    const url = await guardarCapa(admin, id, bytes, formato);
    const { error } = await admin.from('campeonatos').update({ capa_url: url }).eq('id', id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, url });
  } catch (e) {
    console.error('[campeonatos] falha ao guardar a arte de divulgação', e);
    return erro(500, 'Não consegui guardar a arte.');
  }
}

/** DELETE /api/campeonatos/[id]/capa — tira a arte (a lista volta a mostrar o escudo). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const quem = await autorizar(id);
  if ('resposta' in quem) return quem.resposta;

  try {
    const { error } = await createAdminClient(quem.userId).from('campeonatos').update({ capa_url: null }).eq('id', id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[campeonatos] falha ao tirar a arte de divulgação', e);
    return erro(500, 'Não consegui tirar a arte.');
  }
}
