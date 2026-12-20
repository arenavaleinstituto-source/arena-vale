/**
 * Regras da recompra do torneio (dupla eliminação). Funções puras (sem banco).
 *
 * - Pode fazer recompra quem foi eliminado (segunda derrota) numa rodada da chave dos perdedores
 *   até `ate_rodada`, e ainda não tem recompra ativa. Uma por time.
 * - As vagas são os jogos de "Repescagem": cada um junta um vencedor da rodada `ate_rodada` e um
 *   time que pagou. Quem pagou é sorteado nas vagas, evitando (se der) o time que acabou de eliminá-lo.
 */
import { embaralhar } from './gerar';
import { FASE, rodadaDosPerdedores } from './dupla';
import type { JogoCalc, Regulamento } from './tipos';
import { decidirConfronto } from './vagas';

export type Elegivel = { time: string; jogoId: string; rodada: number; eliminadoPor: string };
export type VagaDeRecompra = { indice: number; jogoId: string; adversario: string | null };

/** Número da final dos perdedores: a maior "Rodada N" + 1. Não conta fases, porque com folgas a Rodada 1 pode não ter jogos. */
function totalDosPerdedores(jogos: JogoCalc[]): number {
  const rodadas = jogos.map((j) => Number(j.fase?.match(/^Perdedores: Rodada (\d+)$/)?.[1])).filter((r) => Number.isInteger(r));
  return rodadas.length ? Math.max(...rodadas) + 1 : 1;
}

/** Jogos da chave dos perdedores até a rodada da recompra, pela ordem. */
function jogosDaJanela(jogos: JogoCalc[], ate: number): (JogoCalc & { rodadaPerdedores: number })[] {
  const total = totalDosPerdedores(jogos);
  return jogos
    .map((j) => ({ ...j, rodadaPerdedores: rodadaDosPerdedores(j.fase, total) ?? Infinity }))
    .filter((j) => j.rodadaPerdedores <= ate)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
}

export function elegiveisParaRecompra(jogos: JogoCalc[], r: Regulamento, jaFizeram: Set<string>): Elegivel[] {
  if (r.forma.tipo !== 'dupla_eliminacao' || !r.forma.recompra) return [];
  const saida: Elegivel[] = [];
  for (const j of jogosDaJanela(jogos, r.forma.recompra.ate_rodada)) {
    const d = decidirConfronto([j], r);
    if (!d || jaFizeram.has(d.perdedor)) continue;
    saida.push({ time: d.perdedor, jogoId: j.id, rodada: j.rodadaPerdedores, eliminadoPor: d.vencedor });
  }
  return saida;
}

export function vagasDeRecompra(jogos: JogoCalc[]): VagaDeRecompra[] {
  return jogos
    .filter((j) => j.fase === FASE.repescagem)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
    .map((j, i) => ({ indice: j.vaga_visitante?.tipo === 'recompra' ? j.vaga_visitante.indice : i + 1, jogoId: j.id, adversario: j.casa }));
}

/** Todos os jogos dos perdedores até a rodada da recompra já têm vencedor? */
export function rodadaDaRecompraTerminou(jogos: JogoCalc[], r: Regulamento): boolean {
  if (r.forma.tipo !== 'dupla_eliminacao' || !r.forma.recompra) return false;
  const ate = r.forma.recompra.ate_rodada;
  const janela = jogosDaJanela(jogos, ate);
  return janela.length > 0 && janela.every((j) => decidirConfronto([j], r) !== null);
}

/**
 * Sorteia quem pagou nas vagas da repescagem. Devolve um time_id por vaga ('' = vaga vazia).
 * Tenta evitar que alguém enfrente quem acabou de eliminá-lo; se não houver jeito, sorteia mesmo assim.
 */
export function sortearRecompra(
  pagas: string[],
  vagas: { indice: number; adversario: string | null }[],
  eliminadoPor: Map<string, string>,
  aleatorio: () => number,
): string[] {
  const times = embaralhar(pagas, aleatorio).slice(0, vagas.length);
  const lugares = embaralhar(vagas.map((_, i) => i), aleatorio);
  const saida = vagas.map(() => '');
  const conflito = (t: string, i: number) => vagas[i].adversario !== null && eliminadoPor.get(t) === vagas[i].adversario;

  const encaixar = (k: number): boolean => {
    if (k === times.length) return true;
    for (const i of lugares) {
      if (saida[i] || conflito(times[k], i)) continue;
      saida[i] = times[k];
      if (encaixar(k + 1)) return true;
      saida[i] = '';
    }
    return false;
  };
  if (encaixar(0)) return saida;
  saida.fill('');
  times.forEach((t, k) => {
    saida[lugares[k]] = t;
  });
  return saida;
}
