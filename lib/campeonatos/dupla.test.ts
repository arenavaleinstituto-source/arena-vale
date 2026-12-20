import { describe, expect, it } from 'vitest';
import {
  FASE, fasePerdedores, fasePrincipal, gerarDupla, ladoDaFase, recompraFechada, rodadaDosPerdedores, rodadaPadraoDaRecompra, rodadasDosPerdedores, rodadasPossiveisDaRecompra,
} from './dupla';
import { aleatorioComSemente, gerarJogos } from './gerar';
import { ajustesDaDupla, podioDaDupla } from './dupla-andamento';
import { daFase, lancar, lancarFase, mudarJogo, torneioDeTeste, type Cenario } from './dupla-cenario';
import type { FormaDisputa, JogoGerado, Vaga } from './tipos';

type Dupla = Extract<FormaDisputa, { tipo: 'dupla_eliminacao' }>;
const DESEMPATE = { prorrogacao: false, gol_fora: false, final: 'penaltis' as const };
const forma = (recompra: Dupla['recompra'] = null): Dupla => ({ tipo: 'dupla_eliminacao', desempate: DESEMPATE, sets_melhor_de: 3, recompra });
const times = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

function gerar(n: number, f: Dupla = forma()): JogoGerado[] {
  const r = gerarDupla(times(n), f);
  if ('erro' in r) throw new Error(r.erro);
  return r.jogos;
}

const ehPerdedores = (j: JogoGerado) => ladoDaFase(j.fase) === 'perdedores';
const lados = (j: JogoGerado) => [j.vaga_casa, j.vaga_visitante];

/** Joga o torneio todo: `ganhaCasa` decide cada jogo. Devolve os confrontos (pares de times) por jogo. */
function simular(jogos: JogoGerado[], ganhaCasa: (j: JogoGerado) => boolean) {
  const resultado = new Map<number, { vencedor: string; perdedor: string }>();
  const pares = new Map<number, [string, string]>();
  const time = (t: string | null, v: Vaga | null): string => {
    if (t) return t;
    if (!v || (v.tipo !== 'vencedor' && v.tipo !== 'perdedor')) throw new Error(`vaga sem time: ${JSON.stringify(v)}`);
    const r = resultado.get(v.jogo);
    if (!r) throw new Error(`jogo ${v.jogo} ainda não jogado`);
    return v.tipo === 'vencedor' ? r.vencedor : r.perdedor;
  };
  for (const j of jogos) {
    if (j.fase === FASE.repescagem || j.fase === FASE.extra) continue;
    const casa = time(j.casa, j.vaga_casa);
    const fora = time(j.visitante, j.vaga_visitante);
    pares.set(j.ordem, [casa, fora]);
    resultado.set(j.ordem, ganhaCasa(j) ? { vencedor: casa, perdedor: fora } : { vencedor: fora, perdedor: casa });
  }
  return pares;
}

describe('nomes das fases', () => {
  it('última rodada de cada chave se chama Final', () => {
    expect(fasePrincipal(1, 3)).toBe('Principal: Rodada 1');
    expect(fasePrincipal(3, 3)).toBe('Principal: Final');
    expect(fasePerdedores(2, 4)).toBe('Perdedores: Rodada 2');
    expect(fasePerdedores(4, 4)).toBe('Perdedores: Final');
  });

  it('ladoDaFase e rodadaDosPerdedores leem o nome', () => {
    expect(ladoDaFase('Principal: Rodada 2')).toBe('principal');
    expect(ladoDaFase('Perdedores: Final')).toBe('perdedores');
    expect(ladoDaFase('Repescagem')).toBe('repescagem');
    expect(ladoDaFase('Final')).toBe('final');
    expect(ladoDaFase('Final: jogo extra')).toBe('final');
    expect(ladoDaFase('Semifinal')).toBeNull();
    expect(rodadaDosPerdedores('Perdedores: Rodada 3', 4)).toBe(3);
    expect(rodadaDosPerdedores('Perdedores: Final', 4)).toBe(4);
    expect(rodadaDosPerdedores('Principal: Rodada 1', 4)).toBeNull();
  });

  it('rodadas dos perdedores e rodada padrão da recompra', () => {
    expect([4, 5, 8, 9, 16].map(rodadasDosPerdedores)).toEqual([2, 4, 4, 6, 6]);
    expect([4, 8, 16].map(rodadaPadraoDaRecompra)).toEqual([1, 2, 3]);
  });
});

describe('gerarDupla', () => {
  it('4 times: 6 jogos e final com extra', () => {
    const jogos = gerar(4);
    expect(jogos.map((j) => j.fase)).toEqual([
      'Principal: Rodada 1', 'Principal: Rodada 1', 'Perdedores: Rodada 1', 'Principal: Final', 'Perdedores: Final', 'Final', 'Final: jogo extra',
    ]);
    const final = jogos.find((j) => j.fase === FASE.final) as JogoGerado;
    const extra = jogos.find((j) => j.fase === FASE.extra) as JogoGerado;
    expect(extra.vaga_casa).toEqual({ tipo: 'vencedor', jogo: final.ordem });
    expect(extra.vaga_visitante).toEqual({ tipo: 'perdedor', jogo: final.ordem });
    const campeaoDaPrincipal = jogos.find((j) => j.fase === 'Principal: Final') as JogoGerado;
    expect(final.vaga_casa).toEqual({ tipo: 'vencedor', jogo: campeaoDaPrincipal.ordem });
  });

  it('total de jogos reais é 2N−2', () => {
    for (let n = 4; n <= 20; n++) {
      const reais = gerar(n).filter((j) => j.fase !== FASE.repescagem && j.fase !== FASE.extra);
      expect(reais.length, `${n} times`).toBe(2 * n - 2);
    }
  });

  it('nenhum jogo com folga', () => {
    for (let n = 4; n <= 20; n++) {
      const jogos = gerar(n, forma({ valor: 30, ate_rodada: rodadasPossiveisDaRecompra(n)[0] }));
      const ordens = new Set(jogos.map((j) => j.ordem));
      for (const j of jogos) {
        expect(Boolean(j.casa || j.vaga_casa), `${n} times, jogo ${j.ordem}`).toBe(true);
        expect(Boolean(j.visitante || j.vaga_visitante), `${n} times, jogo ${j.ordem}`).toBe(true);
        for (const v of lados(j)) if (v && (v.tipo === 'vencedor' || v.tipo === 'perdedor')) expect(ordens.has(v.jogo)).toBe(true);
      }
    }
  });

  it('dependências vêm antes', () => {
    for (const n of [4, 7, 8, 13, 16]) {
      for (const j of gerar(n, forma({ valor: 30, ate_rodada: rodadasPossiveisDaRecompra(n)[0] }))) {
        for (const v of lados(j)) if (v && (v.tipo === 'vencedor' || v.tipo === 'perdedor')) expect(v.jogo).toBeLessThan(j.ordem);
      }
    }
  });

  it('cada time cai uma vez na chave dos perdedores', () => {
    for (const n of [8, 16]) {
      const jogos = gerar(n);
      const usos = jogos.filter(ehPerdedores).flatMap(lados).filter((v): v is Extract<Vaga, { tipo: 'perdedor' }> => v?.tipo === 'perdedor');
      for (const p of jogos.filter((j) => ladoDaFase(j.fase) === 'principal')) {
        expect(usos.filter((v) => v.jogo === p.ordem).length, `${n} times, jogo ${p.ordem}`).toBe(1);
      }
    }
  });

  it('sem reencontro imediato', () => {
    const padroes: ((j: JogoGerado) => boolean)[] = [() => true, () => false, (j) => j.ordem % 2 === 0];
    for (let s = 1; s <= 20; s++) {
      const sorte = aleatorioComSemente(s);
      padroes.push(() => sorte() < 0.5);
    }
    for (const n of [8, 16]) {
      const jogos = gerar(n);
      for (const ganha of padroes) {
        const pares = simular(jogos, ganha);
        const jaSeEnfrentaram = new Set<string>();
        for (const j of jogos) {
          const par = pares.get(j.ordem);
          if (!par) continue;
          const chave = [...par].sort().join('×');
          if (j.fase === 'Perdedores: Rodada 2') expect(jaSeEnfrentaram.has(chave), `${n} times, jogo ${j.ordem}`).toBe(false);
          jaSeEnfrentaram.add(chave);
        }
      }
    }
  });

  it('todo time joga ao menos 2 vezes e o campeão sai da final', () => {
    for (const n of [5, 6, 8, 11]) {
      const jogos = gerar(n);
      const pares = simular(jogos, () => true);
      const jogou = new Map<string, number>();
      for (const [a, b] of pares.values()) for (const t of [a, b]) jogou.set(t, (jogou.get(t) ?? 0) + 1);
      expect(jogou.size).toBe(n);
      for (const [t, q] of jogou) expect(q, `${n} times, ${t}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('repescagem depois da rodada da recompra', () => {
    const jogos = gerar(8, forma({ valor: 50, ate_rodada: 2 }));
    const fases = jogos.map((j) => j.fase);
    const repescagens = jogos.filter((j) => j.fase === FASE.repescagem);
    expect(repescagens.map((j) => j.vaga_visitante)).toEqual([{ tipo: 'recompra', indice: 1 }, { tipo: 'recompra', indice: 2 }]);
    expect(fases.indexOf(FASE.repescagem)).toBe(fases.lastIndexOf('Perdedores: Rodada 2') + 1);
    const terceira = jogos.filter((j) => j.fase === 'Perdedores: Rodada 3');
    const ordensRepescagem = new Set(repescagens.map((j) => j.ordem));
    const usaRepescagem = terceira.flatMap(lados).filter((v) => v?.tipo === 'vencedor' && ordensRepescagem.has(v.jogo));
    expect(usaRepescagem).toHaveLength(2);
  });

  it('sem recompra não há repescagem', () => {
    expect(gerar(8).some((j) => j.fase === FASE.repescagem)).toBe(false);
  });

  it('recusa menos de 4 e mais de 64 times', () => {
    expect(gerarDupla(times(3), forma())).toEqual({ erro: 'O torneio precisa de 4 a 64 times.' });
    expect(gerarDupla(times(65), forma())).toEqual({ erro: 'O torneio precisa de 4 a 64 times.' });
  });

  it('recusa recompra na final dos perdedores', () => {
    expect(gerarDupla(times(8), forma({ valor: 30, ate_rodada: 4 }))).toEqual({ erro: 'A recompra precisa valer até antes da final dos perdedores.' });
  });

  it('5 times: folgas não viram jogo', () => {
    const jogos = gerar(5);
    const primeira = jogos.filter((j) => j.fase === 'Principal: Rodada 1');
    expect(primeira.map((j) => [j.casa, j.visitante].sort())).toEqual([['t4', 't5']]);
    const segunda = jogos.filter((j) => j.fase === 'Principal: Rodada 2').flatMap((j) => [j.casa, j.visitante]);
    expect(segunda.filter(Boolean).sort()).toEqual(['t1', 't2', 't3']);
  });
});

describe('gerarJogos com dupla eliminação', () => {
  it('usa a ordem do sorteio e confere os times', () => {
    const r = gerarJogos(forma(), times(4), { sementes: times(4), aleatorio: () => 0 });
    expect('jogos' in r && r.jogos).toHaveLength(7);
    expect(gerarJogos(forma(), times(4), { sementes: ['t1', 't2', 't3', 'x'], aleatorio: () => 0 })).toEqual({ erro: 'A chave não bate com os times inscritos.' });
  });
});

describe('final com jogo extra', () => {
  /** 4 times até a Final: casa vence tudo. */
  const ateFinal = (): Cenario => {
    let c = torneioDeTeste(4);
    for (const f of ['Principal: Rodada 1', 'Perdedores: Rodada 1', 'Principal: Final', 'Perdedores: Final']) c = lancarFase(c, f);
    return c;
  };
  const extraDe = (c: Cenario) => daFase(c, FASE.extra)[0];
  const finalDe = (c: Cenario) => daFase(c, FASE.final)[0];

  it('ajustesDaDupla cancela o extra quando o mandante vence a Final', () => {
    const c = lancar(ateFinal(), 'j6', true);
    expect(finalDe(c).id).toBe('j6');
    expect(ajustesDaDupla(c.jogos, c.r)).toEqual({ cancelar: [extraDe(c).id], reabrir: [], avisos: [] });
  });

  it('reabre o extra quando o visitante vence', () => {
    let c = lancar(ateFinal(), 'j6', false);
    c = mudarJogo(c, extraDe(c).id, { status: 'cancelado' });
    expect(ajustesDaDupla(c.jogos, c.r)).toEqual({ cancelar: [], reabrir: [extraDe(c).id], avisos: [] });
    const semCancelar = lancar(ateFinal(), 'j6', false);
    expect(ajustesDaDupla(semCancelar.jogos, semCancelar.r)).toEqual({ cancelar: [], reabrir: [], avisos: [] });
  });

  it('reabre quando a Final volta a não ter resultado', () => {
    let c = mudarJogo(ateFinal(), 'j7', { status: 'cancelado' });
    expect(ajustesDaDupla(c.jogos, c.r).reabrir).toEqual(['j7']);
    c = mudarJogo(c, 'j6', { status: 'agendado' });
    expect(ajustesDaDupla(c.jogos, c.r).reabrir).toEqual(['j7']);
  });

  it('só avisa se o extra já começou', () => {
    let c = lancar(ateFinal(), 'j6', false);
    c = mudarJogo(c, 'j7', { status: 'ao_vivo', placar_casa: 0, placar_visitante: 0 });
    c = mudarJogo(c, 'j6', { placar_casa: 2, placar_visitante: 0 });
    const a = ajustesDaDupla(c.jogos, c.r);
    expect(a.cancelar).toEqual([]);
    expect(a.avisos).toEqual(['O jogo extra da final já começou, mas agora o campeão da chave principal venceu a Final. Confira os resultados.']);
  });

  it('podioDaDupla', () => {
    expect(podioDaDupla(ateFinal().jogos, ateFinal().r)).toBeNull();
    const c = lancar(ateFinal(), 'j6', true);
    const f = finalDe(c);
    const terceiro = daFase(c, 'Perdedores: Final')[0];
    expect(podioDaDupla(c.jogos, c.r)).toEqual({ campeao: f.casa, vice: f.visitante, terceiro: terceiro.visitante });
    let virada = lancar(ateFinal(), 'j6', false);
    expect(podioDaDupla(virada.jogos, virada.r)).toBeNull();
    virada = lancar(virada, 'j7', false);
    const e = extraDe(virada);
    expect(podioDaDupla(virada.jogos, virada.r)).toEqual({ campeao: e.visitante, vice: e.casa, terceiro: terceiro.visitante });
  });

  it('recompraFechada olha a chave gravada', () => {
    expect(recompraFechada({})).toBe(false);
    expect(recompraFechada({ recompra: ['', ''] })).toBe(true);
  });
});


describe('rodadas possíveis da recompra', () => {
  const formaCom = (ate: number): Dupla => ({ tipo: 'dupla_eliminacao', desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3, recompra: { valor: 30, ate_rodada: ate } });
  const times = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

  it('com 8 times vale da Rodada 1 à 3; com 5, 6, 9 e 12 a Rodada 1 dos perdedores não tem jogos e fica de fora', () => {
    expect(rodadasPossiveisDaRecompra(8)).toEqual([1, 2, 3]);
    expect(rodadasPossiveisDaRecompra(5)).toEqual([2, 3]);
    expect(rodadasPossiveisDaRecompra(6)).toEqual([2, 3]);
    expect(rodadasPossiveisDaRecompra(9)).toEqual([2, 3, 4, 5]);
    expect(rodadasPossiveisDaRecompra(12)).toEqual([2, 3, 4, 5]);
    expect(rodadasPossiveisDaRecompra(7)).toEqual([1, 2, 3]);
  });

  it('a rodada padrão está sempre entre as possíveis', () => {
    for (let n = 4; n <= 40; n++) expect(rodadasPossiveisDaRecompra(n)).toContain(rodadaPadraoDaRecompra(n));
  });

  it('gerar recusa uma rodada sem jogos na chave dos perdedores', () => {
    expect(gerarDupla(times(5), formaCom(1))).toEqual({ erro: 'Com este número de times, a Rodada 1 dos perdedores não tem jogos. Escolha a recompra até a Rodada 2 ou depois.' });
    expect('jogos' in gerarDupla(times(5), formaCom(2))).toBe(true);
  });
});
