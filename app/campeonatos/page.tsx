import type { Metadata } from 'next';
import { ListaDeEventos, type FiltrosDaLista } from '@/components/campeonatos/ListaDeEventos';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Campeonatos | ARENA VALE',
  description: 'Os campeonatos da ARENA VALE: classificação, chave, jogos e regulamento.',
};

type Props = { searchParams: Promise<FiltrosDaLista> };

/** /campeonatos — lista dos campeonatos liberados no site. */
export default async function CampeonatosPage({ searchParams }: Props) {
  return ListaDeEventos({ tipo: 'campeonato', sp: await searchParams });
}
