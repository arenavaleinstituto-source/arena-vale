import type { Metadata } from 'next';
import { TopoPagina } from '@/components/midia/TopoPagina';
import { CartoesModalidades } from '@/components/home/Modalidades';
import { CircuitoModalidades } from '@/components/home/CircuitoModalidades';
import { buscarModalidades } from '@/lib/midia/modalidades-busca';
import { SeuCampeonato } from '@/components/home/SeuCampeonato';
import { lerConfigSite } from '@/lib/midia/config';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Modalidades | ARENA VALE',
  description: 'Futsal, Futebol Society, Basquete, Vôlei e mais: campeonatos, agenda e notícias de cada esporte.',
};

/** Página Modalidades (spec Fase 3, seção 8): o circuito dos esportes e os cartões das modalidades cadastradas. */
export default async function ModalidadesPage() {
  const [lista, config] = await Promise.all([buscarModalidades(), lerConfigSite()]);
  return (
    <main className="w-full overflow-x-clip bg-av-preto text-av-branco">
      <TopoPagina chapeu="Esportes" titulo="Modalidades" subtitulo="Campeonatos, agenda e notícias de cada esporte." />
      <section className="faixa">
        <div className="dentro">
          <CircuitoModalidades modalidades={lista} />
          <CartoesModalidades lista={lista} />
        </div>
      </section>
      <SeuCampeonato whatsapp={config.whatsapp} alt />
    </main>
  );
}
