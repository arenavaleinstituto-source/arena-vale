/**
 * Torneio em dupla eliminação: o time só sai depois de perder duas vezes. Funções puras (sem banco).
 *
 * - CHAVE PRINCIPAL: quem ainda não perdeu. CHAVE DOS PERDEDORES: quem perdeu uma vez.
 * - Com recompra, logo depois da rodada `ate_rodada` dos perdedores há a "Repescagem": cada vencedor
 *   daquela rodada enfrenta um time que pagou para voltar (vaga `recompra`).
 * - Final: campeão da principal (sempre mandante) × campeão dos perdedores. Se o visitante vencer,
 *   os dois estão com uma derrota e jogam o "Final: jogo extra".
 * - Times que não fecham a chave (5, 6, 7…) ganham folga: confronto com folga não vira jogo.
 */
import { semeadura } from './chave';
import type { FormaDisputa, JogoGerado, Sorteios, Vaga } from './tipos';

type FormaDupla = Extract<FormaDisputa, { tipo: 'dupla_eliminacao' }>;

export const FASE = { repescagem: 'Repescagem', final: 'Final', extra: 'Final: jogo extra' } as const;

/** Onde fica o sorteio da repescagem em `ordem_sorteio`: um time_id por vaga, '' = vaga que ninguém comprou. */
export const CHAVE_RECOMPRA = 'recompra';
export const CHAVE_RECOMPRA_EM = 'recompra:em';
export const recompraFechada = (s: Sorteios | null | undefined): boolean => Array.isArray(s?.[CHAVE_RECOMPRA]);

export const MIN_TIMES = 4;
export const MAX_TIMES = 64;

const potencia = (n: number): number => {
  let p = 1;
  while (p < n) p *= 2;
  return p;
};
const rodadasDaPrincipal = (n: number): number => Math.log2(potencia(Math.max(n, 2)));

export const fasePrincipal = (rodada: number, total: number): string => (rodada === total ? 'Principal: Final' : `Principal: Rodada ${rodada}`);
export const fasePerdedores = (rodada: number, total: number): string => (rodada === total ? 'Perdedores: Final' : `Perdedores: Rodada ${rodada}`);

export type LadoDaFase = 'principal' | 'perdedores' | 'repescagem' | 'final';

export function ladoDaFase(fase: string | null): LadoDaFase | null {
  if (!fase) return null;
  if (fase.startsWith('Principal: ')) return 'principal';
  if (fase.startsWith('Perdedores: ')) return 'perdedores';
  if (fase === FASE.repescagem) return 'repescagem';
  if (fase === FASE.final || fase === FASE.extra) return 'final';
  return null;
}

/** Número da rodada da chave dos perdedores ('Perdedores: Final' = `total`), ou null se a fase é de outra chave. */
export function rodadaDosPerdedores(fase: string | null, total: number): number | null {
  if (fase === 'Perdedores: Final') return total;
  const m = fase?.match(/^Perdedores: Rodada (\d+)$/);
  return m ? Number(m[1]) : null;
}

/** Quantas rodadas tem a chave dos perdedores com N times: 2(k−1). */
export const rodadasDosPerdedores = (nTimes: number): number => 2 * (rodadasDaPrincipal(nTimes) - 1);

/**
 * Rodadas da chave dos perdedores que a recompra pode usar como limite. Com folgas (5, 6, 9 a 12 times…)
 * a Rodada 1 dos perdedores fica sem jogos: ninguém seria eliminado nela, então ela fica de fora.
 * A final dos perdedores nunca entra (a repescagem vem antes dela).
 */
export function rodadasPossiveisDaRecompra(nTimes: number): number[] {
  const total = rodadasDosPerdedores(nTimes);
  const g = gerarDupla(
    Array.from({ length: nTimes }, (_, i) => `t${i + 1}`),
    { tipo: 'dupla_eliminacao', desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3, recompra: null },
  );
  if ('erro' in g) return [];
  const comJogos = g.jogos.map((j) => rodadaDosPerdedores(j.fase, total)).filter((r): r is number => r !== null);
  const primeira = Math.min(...comJogos);
  return Array.from({ length: Math.max(total - primeira, 0) }, (_, i) => primeira + i);
}

/** Até onde a recompra vale por padrão: a metade da chave dos perdedores (k−1). */
export const rodadaPadraoDaRecompra = (nTimes: number): number => rodadasDaPrincipal(nTimes) - 1;

type Entrada = { time: string } | { vaga: Vaga } | { folga: true };
const FOLGA: Entrada = { folga: true };
const ehFolga = (e: Entrada): boolean => 'folga' in e;

export function gerarDupla(sementes: string[], forma: FormaDupla): { jogos: JogoGerado[] } | { erro: string } {
  const n = sementes.length;
  if (n < MIN_TIMES || n > MAX_TIMES) return { erro: `O torneio precisa de ${MIN_TIMES} a ${MAX_TIMES} times.` };
  const k = rodadasDaPrincipal(n);
  const totalPerdedores = rodadasDosPerdedores(n);
  const recompra = forma.recompra;
  if (recompra && recompra.ate_rodada >= totalPerdedores) return { erro: 'A recompra precisa valer até antes da final dos perdedores.' };
  if (recompra) {
    const possiveis = rodadasPossiveisDaRecompra(n);
    if (!possiveis.includes(recompra.ate_rodada)) {
      return { erro: `Com este número de times, a Rodada ${recompra.ate_rodada} dos perdedores não tem jogos. Escolha a recompra até a Rodada ${possiveis[0]} ou depois.` };
    }
  }

  const jogos: JogoGerado[] = [];
  let ordem = 1;
  const lado = (e: Entrada) => ('time' in e ? { time: e.time, vaga: null } : { time: null, vaga: 'vaga' in e ? e.vaga : null });

  /** Grava o jogo (se não há folga) e devolve o que segue: vencedor e perdedor. */
  const confronto = (fase: string, a: Entrada, b: Entrada): { vencedor: Entrada; perdedor: Entrada } => {
    if (ehFolga(a) && ehFolga(b)) return { vencedor: FOLGA, perdedor: FOLGA };
    if (ehFolga(a)) return { vencedor: b, perdedor: FOLGA };
    if (ehFolga(b)) return { vencedor: a, perdedor: FOLGA };
    const casa = lado(a);
    const fora = lado(b);
    const o = ordem++;
    jogos.push({ ordem: o, fase, rodada: null, grupo: null, casa: casa.time, visitante: fora.time, vaga_casa: casa.vaga, vaga_visitante: fora.vaga, volta_de: null });
    return { vencedor: { vaga: { tipo: 'vencedor', jogo: o } }, perdedor: { vaga: { tipo: 'perdedor', jogo: o } } };
  };

  const rodada = (fase: string, pares: [Entrada, Entrada][]) => {
    const r = pares.map(([a, b]) => confronto(fase, a, b));
    return { vencedores: r.map((x) => x.vencedor), perdedores: r.map((x) => x.perdedor) };
  };
  const dois = (lista: Entrada[]): [Entrada, Entrada][] => {
    const pares: [Entrada, Entrada][] = [];
    for (let i = 0; i < lista.length; i += 2) pares.push([lista[i], lista[i + 1]]);
    return pares;
  };

  let indiceRecompra = 0;
  const depoisDaRodadaDosPerdedores = (r: number, vivos: Entrada[]): Entrada[] => {
    if (!recompra || r !== recompra.ate_rodada) return vivos;
    return vivos.map((e) => {
      if (ehFolga(e)) return e;
      indiceRecompra += 1;
      return confronto(FASE.repescagem, e, { vaga: { tipo: 'recompra', indice: indiceRecompra } }).vencedor;
    });
  };

  /** Ordem em que os perdedores da principal caem: invertida (e metades trocadas) para evitar reencontro cedo. */
  const ordemDeQueda = (lista: Entrada[], j: number): Entrada[] => {
    if (j % 2 === 1) return [...lista].reverse();
    const meio = lista.length / 2;
    return lista.length > 1 ? [...lista.slice(meio), ...lista.slice(0, meio)] : lista;
  };

  // Principal, rodada 1: posições da semeadura padrão; sementes além de N são folgas (enfrentam as primeiras).
  const P = 2 ** k;
  const inicio: Entrada[] = semeadura(P).map((s) => (s <= n ? { time: sementes[s - 1] } : FOLGA));
  const p1 = rodada(fasePrincipal(1, k), dois(inicio));
  let vivosPrincipal = p1.vencedores;

  // Perdedores, rodada 1: os perdedores da principal, dois a dois.
  let vivosPerdedores = depoisDaRodadaDosPerdedores(1, rodada(fasePerdedores(1, totalPerdedores), dois(p1.perdedores)).vencedores);

  for (let r = 2; r <= k; r++) {
    const pr = rodada(fasePrincipal(r, k), dois(vivosPrincipal));
    vivosPrincipal = pr.vencedores;
    const j = r - 1;
    const queda = ordemDeQueda(pr.perdedores, j);
    const par = 2 * j;
    vivosPerdedores = depoisDaRodadaDosPerdedores(
      par,
      rodada(fasePerdedores(par, totalPerdedores), vivosPerdedores.map((e, i) => [e, queda[i]] as [Entrada, Entrada])).vencedores,
    );
    if (r < k) {
      const impar = 2 * j + 1;
      vivosPerdedores = depoisDaRodadaDosPerdedores(impar, rodada(fasePerdedores(impar, totalPerdedores), dois(vivosPerdedores)).vencedores);
    }
  }

  const final = confronto(FASE.final, vivosPrincipal[0], vivosPerdedores[0]);
  confronto(FASE.extra, final.vencedor, final.perdedor);
  return { jogos };
}
