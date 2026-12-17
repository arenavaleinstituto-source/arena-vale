import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * POST /api/noticias/atualizar — só a coordenação. Descarta as cópias prontas das páginas
 * que mostram notícias, para a publicação aparecer já na próxima visita.
 */
export async function POST(): Promise<NextResponse> {
  const supabase = await createClient();
  const { data: staff } = await supabase.rpc('is_staff');
  if (staff !== true) return NextResponse.json({ ok: false }, { status: 403 });

  revalidatePath('/');
  revalidatePath('/noticias');
  revalidatePath('/noticias/[id]', 'page');
  revalidatePath('/projetosocial');
  revalidatePath('/modalidades/[slug]', 'page');
  return NextResponse.json({ ok: true });
}
