import type { Metadata } from 'next';
import { PaginaDoEvento, tituloDoEvento } from '@/components/campeonatos/PaginaDoEvento';

// A pré-visualização lê a sessão de quem está logado: a página é sempre montada na hora.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ aba?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: await tituloDoEvento((await params).slug, '/campeonatos') };
}

export default async function CampeonatoPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return PaginaDoEvento({ slug, aba: sp.aba, base: '/campeonatos' });
}
