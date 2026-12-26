import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { montarStory } from '@/lib/imagem/story';
import { storiesProntos } from '@/lib/instagram/portas';
import { AGENDA_SEM_STORY, ehAgendaEsportiva } from '@/lib/midia/agenda-esportiva';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * GET /api/instagram/story/imagem?id=… — a imagem do Story da notícia publicada (a mesma do botão de Story, com a borda),
 * A agenda esportiva tem mais de uma: `pagina` (a partir de 1) escolhe qual, e o cabeçalho x-paginas diz quantas são.
 * Serve para o STORY COM LINK do painel: a pessoa posta pelo celular e põe o adesivo de link (só coordenação).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: 'Entre de novo no painel.' }, { status: 401 });
  const { data: staff } = await supabase.rpc('is_staff');
  if (staff !== true) return NextResponse.json({ erro: 'Sem permissão.' }, { status: 403 });

  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ erro: 'Notícia não informada.' }, { status: 400 });

  const admin = createAdminClient();
  const { data: n } = await admin.from('noticias').select('status, titulo, aba, imagem_url').eq('id', id).single();
  if (!n) return NextResponse.json({ erro: 'Notícia não encontrada.' }, { status: 404 });
  if (n.status !== 'publicado') return NextResponse.json({ erro: 'Publique a notícia antes.' }, { status: 400 });
  if (!n.imagem_url) return NextResponse.json({ erro: 'A notícia não tem foto.' }, { status: 400 });

  try {
    const prontos = await storiesProntos(admin, n.imagem_url);
    if (prontos.length) {
      const pagina = Math.min(prontos.length, Math.max(1, Number(req.nextUrl.searchParams.get('pagina')) || 1));
      const r = await fetch(prontos[pagina - 1]);
      if (!r.ok) throw new Error(`story ${r.status}`);
      return new NextResponse(await r.arrayBuffer(), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-paginas': String(prontos.length) } });
    }
    if (ehAgendaEsportiva(n.titulo)) return NextResponse.json({ erro: AGENDA_SEM_STORY }, { status: 422 });
    const foto = await fetch(n.imagem_url);
    if (!foto.ok) throw new Error(`foto ${foto.status}`);
    const jpeg = await montarStory(new Uint8Array(await foto.arrayBuffer()), { titulo: n.titulo, aba: n.aba });
    return new NextResponse(Buffer.from(jpeg), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' } });
  } catch (e) {
    console.error('[instagram] falha ao montar a imagem do Story', e);
    return NextResponse.json({ erro: 'Não deu para montar a imagem.' }, { status: 500 });
  }
}
