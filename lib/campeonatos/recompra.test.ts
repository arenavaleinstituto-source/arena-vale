import { describe, expect, it } from 'vitest';
import { daFase, lancar, lancarFase, mudarJogo, type Cenario, torneioDeTeste } from './dupla-cenario';
import { aleatorioComSemente } from './gerar';
import { elegiveisParaRecompra, rodadaDaRecompraTerminou, sortearRecompra, vagasDeRecompra } from './recompra';
import { rodadasPossiveisDaRecompra } from './dupla';

const RECOMPRA = { valor: 30, ate_rodada: 2 };
function ate(fases: string[]): Cenario {
  let c = torneioDeTeste(8, RECOMPRA);
  for (const f of fases) c = lancarFase(c, f);
  return c;
}
const ATE_L1 = ['Principal: Rodada 1', 'Perdedores: Rodada 1'];
const ATE_L2 = [...ATE_L1, 'Principal: Rodada 2', 'Perdedores: Rodada 2'];

describe('elegiveisParaRecompra', () => {
  it('eliminado na Perdedores: Rodada 1 pode fazer recompra', () => {
    const c = ate(ATE_L1);
    const l1 = daFase(c, 'Perdedores: Rodada 1');
    expect(elegiveisParaRecompra(c.jogos, c.r, new Set())).toEqual(
      l1.map((j) => ({ time: j.visitante, jogoId: j.id, rodada: 1, eliminadoPor: j.casa })),
    );
  });

  it('quem perdeu só na principal não aparece', () => {
    const c = ate(ATE_L1);
    const perdeuNaPrincipal = daFase(c, 'Principal: Rodada 1').map((j) => j.visitante);
    const elegiveis = elegiveisParaRecompra(c.jogos, c.r, new Set()).map((e) => e.time);
    const venceramL1 = daFase(c, 'Perdedores: Rodada 1').map((j) => j.casa);
    for (const t of venceramL1) expect(elegiveis).not.toContain(t);
    expect(perdeuNaPrincipal.filter((t) => t !== null && elegiveis.includes(t))).toHaveLength(2);
  });

  it('eliminado depois da rodada da recompra não pode', () => {
    let c = ate(ATE_L2);
    c = { ...c, sorteios: { recompra: ['', ''] } };
    for (const j of daFase(c, 'Repescagem')) c = mudarJogo(c, j.id, { status: 'cancelado' });
    const [l3] = daFase(c, 'Perdedores: Rodada 3');
    expect(l3.casa && l3.visitante).toBeTruthy();
    c = lancarFase(c, 'Perdedores: Rodada 3');
    const elegiveis = elegiveisParaRecompra(c.jogos, c.r, new Set()).map((e) => e.time);
    expect(elegiveis).toHaveLength(4);
    expect(elegiveis).not.toContain(l3.visitante);
  });

  it('quem já fez recompra não aparece', () => {
    const c = ate(ATE_L1);
    const [primeiro] = elegiveisParaRecompra(c.jogos, c.r, new Set());
    expect(elegiveisParaRecompra(c.jogos, c.r, new Set([primeiro.time])).map((e) => e.time)).not.toContain(primeiro.time);
  });

  it('torneio sem recompra não tem elegíveis', () => {
    let c = torneioDeTeste(8);
    for (const f of ATE_L1) c = lancarFase(c, f);
    expect(elegiveisParaRecompra(c.jogos, c.r, new Set())).toEqual([]);
  });
});

describe('vagasDeRecompra e rodadaDaRecompraTerminou', () => {
  it('2 vagas, com o adversário já definido depois da rodada', () => {
    const antes = ate(ATE_L1);
    expect(vagasDeRecompra(antes.jogos).map((v) => [v.indice, v.adversario])).toEqual([[1, null], [2, null]]);
    const depois = ate(ATE_L2);
    const repescagens = daFase(depois, 'Repescagem');
    expect(vagasDeRecompra(depois.jogos)).toEqual(repescagens.map((j, i) => ({ indice: i + 1, jogoId: j.id, adversario: j.casa })));
  });

  it('só termina quando todos os jogos da rodada têm vencedor', () => {
    expect(rodadaDaRecompraTerminou(ate(ATE_L1).jogos, ate(ATE_L1).r)).toBe(false);
    let c = ate([...ATE_L1, 'Principal: Rodada 2']);
    const [um] = daFase(c, 'Perdedores: Rodada 2');
    c = lancarFase(c, 'Perdedores: Rodada 2', (j) => j.id !== um.id);
    expect(rodadaDaRecompraTerminou(c.jogos, c.r)).toBe(true);
    const meio = { ...c, jogos: c.jogos.map((j) => (j.id === um.id ? { ...j, status: 'agendado' } : j)) };
    expect(rodadaDaRecompraTerminou(meio.jogos, meio.r)).toBe(false);
  });
});

describe('sortearRecompra', () => {
  const vagas = [{ indice: 1, adversario: 'W1' }, { indice: 2, adversario: 'W2' }];
  const aleatorios = [() => 0, () => 0.999, ...[1, 2, 3, 4, 5, 6].map(aleatorioComSemente)];

  it('evita enfrentar quem eliminou', () => {
    const eliminadoPor = new Map([['A', 'W1'], ['B', 'X']]);
    for (const a of aleatorios) expect(sortearRecompra(['A', 'B'], vagas, eliminadoPor, a)).toEqual(['B', 'A']);
  });

  it('com menos pagas deixa vaga vazia', () => {
    for (const a of aleatorios) {
      const r = sortearRecompra(['A'], vagas, new Map(), a);
      expect([...r].sort()).toEqual(['', 'A']);
    }
  });

  it('sem saída, sorteia mesmo assim', () => {
    const r = sortearRecompra(['A', 'B'], vagas, new Map([['A', 'W1'], ['B', 'W1']]), () => 0);
    expect([...r].sort()).toEqual(['A', 'B']);
    expect(r[1]).not.toBe('');
  });
});

describe('recompra com folgas (5, 6, 7, 9, 12 times), em cada rodada que o painel oferece', () => {
  const rodadaDe = (fase: string | null) => Number(fase?.match(/^Perdedores: Rodada (\d+)$/)?.[1] ?? NaN);
  for (const n of [5, 6, 7, 9, 12]) {
    for (const ateRodada of rodadasPossiveisDaRecompra(n)) {
      it(`${n} times, até a Rodada ${ateRodada}: alguém pode fazer recompra e dá para fechar sem jogar a final dos perdedores`, () => {
        let c = torneioDeTeste(n, { valor: 30, ate_rodada: ateRodada });
        for (let volta = 0; volta < 40 && !rodadaDaRecompraTerminou(c.jogos, c.r); volta++) {
          const j = c.jogos
            .filter((x) => x.status === 'agendado' && x.casa && x.visitante)
            .find((x) => x.fase?.startsWith('Principal: ') || rodadaDe(x.fase) <= ateRodada);
          if (!j) break;
          c = lancar(c, j.id, true);
        }
        expect(rodadaDaRecompraTerminou(c.jogos, c.r)).toBe(true);
        expect(elegiveisParaRecompra(c.jogos, c.r, new Set()).length).toBeGreaterThan(0);
        expect(vagasDeRecompra(c.jogos).length).toBeGreaterThan(0);
        expect(daFase(c, 'Perdedores: Final').every((j) => j.status !== 'finalizado')).toBe(true);
      });
    }
  }
});
