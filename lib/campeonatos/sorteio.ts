/**
 * Sorteio das chaves, feito pelo site e guardado: vale o primeiro. Funções puras (sem banco).
 * O resultado fica em `campeonatos.ordem_sorteio` (o mesmo lugar dos sorteios de desempate),
 * nas chaves `chaves` (os times na ordem em que saíram) e `chaves:em` (quando foi feito).
 */
import { embaralhar, gerarJogos, gruposDaOrdem, ordemDoSorteioDeGrupos } from './gerar';
import type { FormaDisputa, Sorteios } from './tipos';

export const CHAVE_SORTEIO = 'chaves';
export const CHAVE_SORTEIO_EM = 'chaves:em';

export type SorteioFeito = { ordem: string[]; em: string | null };

/** A forma de disputa pede que o site sorteie os grupos ou a chave? */
export function precisaDeSorteio(forma: FormaDisputa): boolean {
  if (forma.tipo === 'grupos_mata_mata') return forma.montagem === 'sorteio' || forma.montagem === 'sorteio_cabecas';
  if (forma.tipo === 'mata_mata') return forma.mata.chave === 'sorteio';
  return forma.tipo === 'dupla_eliminacao';
}

export function lerSorteio(sorteios: Sorteios | null | undefined): SorteioFeito | null {
  const ordem = sorteios?.[CHAVE_SORTEIO];
  if (!Array.isArray(ordem) || !ordem.length) return null;
  const em = sorteios?.[CHAVE_SORTEIO_EM]?.[0];
  return { ordem: ordem.map(String), em: typeof em === 'string' ? em : null };
}

/** Os sorteios do campeonato com o das chaves anotado (os de desempate continuam). */
export function anotarSorteio(sorteios: Sorteios, ordem: string[], em: string): Sorteios {
  return { ...sorteios, [CHAVE_SORTEIO]: ordem, [CHAVE_SORTEIO_EM]: [em] };
}

export type ResultadoSorteio =
  | { ordem: string[]; grupos: Record<string, string[]>; sementes?: undefined }
  | { ordem: string[]; sementes: string[]; grupos?: undefined }
  | { erro: string };

/** Faz o sorteio: a ordem em que os times saem e o que ela decide (os grupos ou a chave). */
export function fazerSorteio(forma: FormaDisputa, times: string[], cabecas: string[], aleatorio: () => number): ResultadoSorteio {
  if (!precisaDeSorteio(forma)) return { erro: 'Esta forma de disputa não tem sorteio.' };
  if (times.length < 2) return { erro: 'São necessários pelo menos 2 times.' };
  if (forma.tipo === 'grupos_mata_mata') {
    if (forma.grupos > times.length) return { erro: 'Há mais grupos do que times.' };
    const ordem = ordemDoSorteioDeGrupos(times, forma.grupos, forma.montagem === 'sorteio_cabecas' ? cabecas : [], aleatorio);
    return { ordem, grupos: gruposDaOrdem(ordem, forma.grupos) };
  }
  const ordem = embaralhar(times, aleatorio);
  return { ordem, sementes: ordem };
}

/** Onde cada time sorteado vai parar, para mostrar o sorteio acontecendo. */
export type Revelacao =
  | { tipo: 'grupos'; destinos: { time: string; grupo: string }[]; grupos: string[] }
  | { tipo: 'chave'; destinos: { time: string; jogo: number | null; lado: 'casa' | 'visitante' | null }[]; jogos: number; fase: string };

export function montarRevelacao(forma: FormaDisputa, ordem: string[]): Revelacao | null {
  if (forma.tipo === 'grupos_mata_mata') {
    const g = Math.max(1, Math.min(forma.grupos, ordem.length));
    const grupos = gruposDaOrdem(ordem, g);
    const letras = Object.keys(grupos);
    const grupoDe = new Map(letras.flatMap((l) => grupos[l].map((t) => [t, l] as const)));
    return { tipo: 'grupos', grupos: letras, destinos: ordem.map((time) => ({ time, grupo: grupoDe.get(time) ?? letras[0] })) };
  }
  if (forma.tipo === 'mata_mata' || forma.tipo === 'dupla_eliminacao') {
    // A chave de verdade, montada com a mesma ordem: assim o sorteio mostra os confrontos que valem.
    const r = gerarJogos(forma, ordem, { sementes: ordem, aleatorio: () => 0 });
    if ('erro' in r) return null;
    const primeiros = r.jogos.filter((j) => j.volta_de === null && j.casa && j.visitante);
    const fase = primeiros[0]?.fase ?? '';
    const daFase = primeiros.filter((j) => j.fase === fase);
    const lugar = new Map<string, { jogo: number; lado: 'casa' | 'visitante' }>();
    daFase.forEach((j, i) => {
      lugar.set(j.casa as string, { jogo: i, lado: 'casa' });
      lugar.set(j.visitante as string, { jogo: i, lado: 'visitante' });
    });
    return {
      tipo: 'chave',
      fase,
      jogos: daFase.length,
      destinos: ordem.map((time) => ({ time, jogo: lugar.get(time)?.jogo ?? null, lado: lugar.get(time)?.lado ?? null })),
    };
  }
  return null;
}
