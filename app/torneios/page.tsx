import type { Metadata } from 'next';
import { ListaDeEventos, type FiltrosDaLista } from '@/components/campeonatos/ListaDeEventos';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Torneios | ARENA VALE',
  description: 'Os torneios da ARENA VALE: chave principal, chave dos perdedores, jogos e regulamento.',
};

type Props = { searchParams: Promise<FiltrosDaLista> };

/** /torneios — lista dos torneios liberados no site. */
export default async function TorneiosPage({ searchParams }: Props) {
  return ListaDeEventos({ tipo: 'torneio', sp: await searchParams });
}
