import type { Metadata } from 'next';
import { createPublicClient } from '@/lib/supabase/server';
import GaleriaDestaques from '@/components/GaleriaDestaques';
import { TopoPagina } from '@/components/midia/TopoPagina';
import { buscarDestaques } from '@/lib/content';

export const revalidate = 60;
export const metadata: Metadata = {
  title: 'Atletas em Destaque | ARENA VALE',
  description: 'Os talentos, artilheiros e protagonistas das competições da Arena Vale.',
};

/** Atletas em destaque: só os cadastrados no painel. Sem nenhum, a página avisa, nunca inventa atleta. */
export default async function AtletasDestaquesPage() {
  const { destaques } = await buscarDestaques(createPublicClient());
  return (
    <main className="w-full overflow-x-clip bg-av-preto text-av-branco">
      <TopoPagina chapeu="Galeria oficial" titulo="Atletas em destaque" subtitulo="Os talentos, artilheiros e protagonistas das competições da Arena Vale." />
      <div className="mx-auto grid w-full max-w-7xl gap-8 px-5 py-10">
        {destaques.length === 0 ? (
          <p className="panel text-center text-av-cinza">Os atletas em destaque aparecem aqui assim que a coordenação escolher os primeiros.</p>
        ) : (
          <GaleriaDestaques destaques={destaques} />
        )}
      </div>
    </main>
  );
}
