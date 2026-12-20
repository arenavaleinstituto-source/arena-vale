/**
 * Só para testes: monta um torneio de dupla eliminação em memória e lança resultados,
 * aplicando as vagas como o `recalcular` faria. Nenhum código do site importa este arquivo.
 */
import { gerarDupla } from './dupla';
import { regulamentoPadrao } from './regulamento';
import type { FormaDisputa, JogoCalc, OpcoesRecompra, Regulamento, Sorteios } from './tipos';
import { resolverVagas } from './vagas';

export type Cenario = { jogos: JogoCalc[]; r: Regulamento; sorteios: Sorteios };

export function torneioDeTeste(n: number, recompra: OpcoesRecompra | null = null): Cenario {
  const forma: FormaDisputa = { tipo: 'dupla_eliminacao', desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3, recompra };
  const g = gerarDupla(Array.from({ length: n }, (_, i) => `t${i + 1}`), forma);
  if ('erro' in g) throw new Error(g.erro);
  const jogos: JogoCalc[] = g.jogos.map((j) => ({
    id: `j${j.ordem}`, ordem: j.ordem, fase: j.fase, grupo: null, rodada: null, casa: j.casa, visitante: j.visitante, status: 'agendado',
    placar_casa: null, placar_visitante: null, penaltis_casa: null, penaltis_visitante: null, wo: null, parciais: null,
    vaga_casa: j.vaga_casa, vaga_visitante: j.vaga_visitante, vaga_manual: false, jogo_volta_de: null,
  }));
  return resolver({ jogos, r: regulamentoPadrao('gols', forma), sorteios: {} });
}

/** Aplica as vagas (uma passada basta: os jogos são percorridos pela ordem). */
export function resolver(c: Cenario): Cenario {
  const { atualizar } = resolverVagas(c.jogos, c.r, { geral: [] }, c.sorteios);
  const novo = new Map(atualizar.map((a) => [a.id, a]));
  return { ...c, jogos: c.jogos.map((j) => (novo.has(j.id) ? { ...j, casa: novo.get(j.id)!.casa, visitante: novo.get(j.id)!.visitante } : j)) };
}

export const daFase = (c: Cenario, fase: string): JogoCalc[] => c.jogos.filter((j) => j.fase === fase);

/** Finaliza o jogo `id` (1×0 para quem vence) e resolve as vagas. */
export function lancar(c: Cenario, id: string, ganhaCasa: boolean): Cenario {
  const jogos = c.jogos.map((j) => (j.id === id ? { ...j, status: 'finalizado', placar_casa: ganhaCasa ? 1 : 0, placar_visitante: ganhaCasa ? 0 : 1 } : j));
  return resolver({ ...c, jogos });
}

/** Lança todos os jogos de uma fase (casa vence, a não ser que `ganhaCasa` diga outra coisa). */
export function lancarFase(c: Cenario, fase: string, ganhaCasa: (j: JogoCalc, i: number) => boolean = () => true): Cenario {
  let atual = c;
  daFase(c, fase).forEach((j, i) => {
    atual = lancar(atual, j.id, ganhaCasa(j, i));
  });
  return atual;
}

export function mudarJogo(c: Cenario, id: string, p: Partial<JogoCalc>): Cenario {
  return resolver({ ...c, jogos: c.jogos.map((j) => (j.id === id ? { ...j, ...p } : j)) });
}
