import Link from 'next/link';
import type { ResumoCampeonato } from '@/lib/campeonatos/busca';
import { caminhoDoEvento } from '@/lib/campeonatos/caminho';
import { EscudoCampeonato } from './EscudoCampeonato';

/** Classe do contêiner das linhas de eventos (/campeonatos, /torneios e a seção de campeonatos de uma modalidade). */
export const LISTA_DE_EVENTOS = 'grid border-t border-av-linha';

/**
 * Moldura 4:3 da arte de divulgação (240 px no computador, largura total no celular).
 * Sem arte, mostra o escudo no centro: a lista fica alinhada com e sem arte.
 */
export function MolduraDaArte({ campeonato, className = '' }: { campeonato: { nome: string; logo_url: string | null; capa_url: string | null }; className?: string }) {
  return (
    <div className={`relative grid aspect-[4/3] w-full shrink-0 place-items-center overflow-hidden rounded-xl border border-av-linha bg-av-grafite-2 sm:w-60 ${className}`}>
      {campeonato.capa_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- arte enviada pelo painel, guardada no Storage
        <img src={campeonato.capa_url} alt={`Arte de divulgação de ${campeonato.nome}`} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <EscudoCampeonato campeonato={campeonato} tamanho={112} />
      )}
    </div>
  );
}

/** Linha da lista de campeonatos e torneios: arte (ou escudo) à esquerda; modalidade · ano, nome e fase à direita. */
export function CartaoCampeonato({ c, nomeModalidade }: { c: ResumoCampeonato; nomeModalidade?: string }) {
  const modalidade = nomeModalidade ?? c.modalidade ?? '';
  return (
    <Link href={caminhoDoEvento(c)} className="group flex flex-col gap-4 border-b border-av-linha py-5 outline-none sm:flex-row sm:items-center sm:gap-8">
      <MolduraDaArte
        campeonato={c}
        className="motion-safe:transition-colors group-hover:border-av-vermelho group-focus-visible:border-av-vermelho group-focus-visible:ring-2 group-focus-visible:ring-av-vermelho"
      />
      <div className="grid min-w-0 justify-items-start gap-2 text-left">
        <span className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-cinza">{[modalidade, c.categoria, c.ano].filter(Boolean).join(' · ')}</span>
        <strong className="break-words [overflow-wrap:anywhere] font-display text-2xl font-extrabold uppercase leading-tight sm:text-3xl">{c.nome}</strong>
        {c.encerrado ? (
          <span className="rounded-full border border-av-linha px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider text-av-cinza">Encerrado</span>
        ) : (
          c.fase_atual && <span className="rounded-full bg-av-vermelho px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider text-white">{c.fase_atual}</span>
        )}
      </div>
    </Link>
  );
}
