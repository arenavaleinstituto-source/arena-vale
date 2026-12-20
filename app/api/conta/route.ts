import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';

/** DELETE /api/conta — o torcedor apaga a própria conta, com curtidas e comentários. Conta da equipe só sai pela coordenação. */
export async function DELETE(): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: 'Entre de novo na sua conta.' }, { status: 401 });
  const { data: cargo } = await supabase.rpc('cargo_atual');
  if (cargo !== 'autenticado') return NextResponse.json({ erro: 'Esta conta é da equipe. Fale com a coordenação.' }, { status: 403 });
  const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ erro: 'Não consegui apagar a conta agora. Tente de novo.' }, { status: 500 });
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
