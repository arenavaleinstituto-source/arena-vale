import Link from 'next/link';
import { TopoPagina } from '@/components/midia/TopoPagina';
import { Faixa } from '@/components/midia/Faixa';
import { SeuCampeonato } from '@/components/home/SeuCampeonato';
import { CartaoCampeonato } from '@/components/campeonatos/CartaoCampeonato';
import { buscarCampeonatosPublicos } from '@/lib/campeonatos/busca';
import { buscarModalidades } from '@/lib/midia/modalidades-busca';
import { lerConfigSite } from '@/lib/midia/config';
import type { TipoEvento } from '@/lib/campeonatos/tipos';

export type FiltrosDaLista = { situacao?: string; modalidade?: string };

const TEXTOS: Record<TipoEvento, { base: string; titulo: string; subtitulo: string; nenhumEncerrado: string; emBreve: string }> = {
  campeonato: {
    base: '/campeonatos',
    titulo: 'Campeonatos',
    subtitulo: 'Classificação, chave, jogos e regulamento de cada campeonato.',
    nenhumEncerrado: 'Nenhum campeonato encerrado ainda.',
    emBreve: 'Em breve os primeiros campeonatos.',
  },
  torneio: {
    base: '/torneios',
    titulo: 'Torneios',
    subtitulo: 'Chave principal, chave dos perdedores, jogos e regulamento de cada torneio.',
    nenhumEncerrado: 'Nenhum torneio encerrado ainda.',
    emBreve: 'Em breve os primeiros torneios.',
  },
};

const ABA = 'rounded-full border px-4 py-2 font-rotulo text-sm font-bold uppercase tracking-wider';

/** Lista pública dos campeonatos (/campeonatos) ou dos torneios (/torneios) liberados no site. */
export async function ListaDeEventos({ tipo, sp }: { tipo: TipoEvento; sp: FiltrosDaLista }) {
  const t = TEXTOS[tipo];
  const encerrados = sp.situacao === 'encerrados';
  const modalidade = sp.modalidade ?? '';
  const [todos, modalidades, config] = await Promise.all([buscarCampeonatosPublicos(tipo), buscarModalidades(), lerConfigSite()]);
  const nomes = new Map(modalidades.map((m) => [m.slug, m.nome]));
  const lista = todos.filter((c) => c.encerrado === encerrados && (!modalidade || c.modalidade === modalidade));
  const link = (s: 'andamento' | 'encerrados') => `${t.base}?situacao=${s}${modalidade ? `&modalidade=${modalidade}` : ''}`;

  return (
    <main className="w-full overflow-x-clip bg-av-preto text-av-branco">
      <TopoPagina chapeu="ARENA VALE" titulo={t.titulo} subtitulo={t.subtitulo} />
      <Faixa id="lista" titulo={encerrados ? 'Encerrados' : 'Em andamento'}>
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Link href={link('andamento')} aria-current={!encerrados ? 'page' : undefined} className={`${ABA} ${!encerrados ? 'border-av-vermelho bg-av-vermelho text-white' : 'border-av-linha text-av-cinza'}`}>
            Em andamento
          </Link>
          <Link href={link('encerrados')} aria-current={encerrados ? 'page' : undefined} className={`${ABA} ${encerrados ? 'border-av-vermelho bg-av-vermelho text-white' : 'border-av-linha text-av-cinza'}`}>
            Encerrados
          </Link>
          <form method="get" action={t.base} className="ml-auto flex items-center gap-2">
            <input type="hidden" name="situacao" value={encerrados ? 'encerrados' : 'andamento'} />
            <select name="modalidade" defaultValue={modalidade} aria-label="Filtrar por modalidade" className="rounded-full border border-av-linha bg-[#08080a] px-4 py-2 text-sm text-av-branco outline-none focus:border-av-vermelho">
              <option value="">Todas as modalidades</option>
              {modalidades.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.nome}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-leve">
              Filtrar
            </button>
          </form>
        </div>
        {lista.length === 0 ? (
          <p className="vazio">{encerrados ? t.nenhumEncerrado : t.emBreve}</p>
        ) : (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {lista.map((c) => (
              <CartaoCampeonato key={c.id} c={c} nomeModalidade={c.modalidade ? nomes.get(c.modalidade) : undefined} />
            ))}
          </div>
        )}
      </Faixa>
      <Faixa id="destaques" titulo="Atletas Destaques" subtitulo="Os atletas que mais brilharam nos campeonatos da ARENA VALE." alt>
        <Link href="/atletasdestaques" className="av-btn forte">
          Ver os Atletas Destaques
        </Link>
      </Faixa>
      <SeuCampeonato whatsapp={config.whatsapp} />
    </main>
  );
}
