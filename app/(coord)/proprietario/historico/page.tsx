import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { lerCargo } from '@/lib/auth/cargo';
import { Historico } from '@/components/proprietario/Historico';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ARENA VALE', robots: { index: false, follow: false } };

/** Histórico da equipe. Mesma defesa da Gestão da equipe: proxy + checagem aqui + RLS (só o dono lê). */
export default async function HistoricoPage() {
  const { ehDono } = await lerCargo(await createClient());
  if (!ehDono) notFound();

  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-5 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-widest text-[#ff6b73]">Acesso restrito</p>
          <h1 className="text-4xl font-black uppercase tracking-tight text-white">Histórico</h1>
        </div>
        <Link href="/proprietario" className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-black uppercase tracking-wider text-white hover:border-[#e50914]">
          ← Gestão da equipe
        </Link>
      </div>
      <p className="text-sm text-white/60">Quem entrou e o que cada um mudou, do mais recente para o mais antigo. Só você vê esta página, e ninguém consegue editar nem apagar pelo site.</p>
      <Historico />
    </main>
  );
}
