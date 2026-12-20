import { describe, expect, it } from 'vitest';
import { aleatorioComSemente, gerarJogos, sortearGrupos } from './gerar';
import { anotarSorteio, fazerSorteio, lerSorteio, montarRevelacao, precisaDeSorteio } from './sorteio';
import { MATA_PADRAO, sugestaoEscolhida, sugestoesDeForma } from './sugestoes';
import type { FormaDisputa } from './tipos';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
const grupos = (g: number, montagem: 'sorteio' | 'sorteio_cabecas' | 'manual' = 'sorteio'): FormaDisputa => ({
  tipo: 'grupos_mata_mata', grupos: g, passam_por_grupo: 2, melhores_extras: 0, montagem, ida_volta_grupos: false, mata: MATA_PADRAO,
});
const mata = (chave: 'sorteio' | 'manual' = 'sorteio'): FormaDisputa => ({ tipo: 'mata_mata', mata: { ...MATA_PADRAO, chave } });

describe('precisaDeSorteio', () => {
  it('só grupos sorteados e chave sorteada pedem sorteio', () => {
    expect(precisaDeSorteio(grupos(2))).toBe(true);
    expect(precisaDeSorteio(grupos(2, 'sorteio_cabecas'))).toBe(true);
    expect(precisaDeSorteio(grupos(2, 'manual'))).toBe(false);
    expect(precisaDeSorteio(mata())).toBe(true);
    expect(precisaDeSorteio(mata('manual'))).toBe(false);
    expect(precisaDeSorteio({ tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null })).toBe(false);
  });
});

describe('lerSorteio / anotarSorteio', () => {
  it('guarda a ordem e a hora sem apagar os sorteios de desempate', () => {
    const s = anotarSorteio({ 'grupo:A': ['x', 'y'] }, ['t2', 't1'], '2026-12-19T15:00:00.000Z');
    expect(s['grupo:A']).toEqual(['x', 'y']);
    expect(lerSorteio(s)).toEqual({ ordem: ['t2', 't1'], em: '2026-12-19T15:00:00.000Z' });
  });

  it('sem sorteio das chaves devolve null', () => {
    expect(lerSorteio({})).toBeNull();
    expect(lerSorteio({ chaves: [] })).toBeNull();
    expect(lerSorteio(null)).toBeNull();
  });
});

describe('fazerSorteio', () => {
  it('grupos: mesma divisão do sorteio antigo e cada time uma vez', () => {
    const t = ids(8);
    const r = fazerSorteio(grupos(2), t, [], aleatorioComSemente(7));
    if ('erro' in r || !r.grupos) throw new Error('sem grupos');
    expect([...r.ordem].sort()).toEqual([...t].sort());
    expect(r.grupos).toEqual(sortearGrupos(t, 2, [], aleatorioComSemente(7)));
    expect(r.grupos.A).toHaveLength(4);
    expect(r.grupos.B).toHaveLength(4);
  });

  it('cabeças de chave saem primeiro, uma em cada grupo', () => {
    const r = fazerSorteio(grupos(2, 'sorteio_cabecas'), ids(8), ['t5', 't8'], aleatorioComSemente(3));
    if ('erro' in r || !r.grupos) throw new Error('sem grupos');
    expect(r.ordem.slice(0, 2).sort()).toEqual(['t5', 't8']);
    expect([r.grupos.A.includes('t5'), r.grupos.B.includes('t5')]).toContain(true);
    expect(r.grupos.A.filter((x) => x === 't5' || x === 't8')).toHaveLength(1);
  });

  it('mata-mata: a ordem sorteada é a chave', () => {
    const r = fazerSorteio(mata(), ids(8), [], aleatorioComSemente(11));
    if ('erro' in r) throw new Error(r.erro);
    expect(r.sementes).toEqual(r.ordem);
    expect([...r.ordem].sort()).toEqual(ids(8).sort());
  });

  it('recusa forma sem sorteio e grupos demais', () => {
    expect(fazerSorteio(mata('manual'), ids(4), [], Math.random)).toEqual({ erro: 'Esta forma de disputa não tem sorteio.' });
    expect(fazerSorteio(grupos(5), ids(4), [], Math.random)).toEqual({ erro: 'Há mais grupos do que times.' });
  });
});

describe('montarRevelacao', () => {
  it('grupos: cada time sorteado vai para o grupo da vez (A, B, A, B...)', () => {
    const r = montarRevelacao(grupos(2), ['a', 'b', 'c', 'd']);
    expect(r).toEqual({ tipo: 'grupos', grupos: ['A', 'B'], destinos: [{ time: 'a', grupo: 'A' }, { time: 'b', grupo: 'B' }, { time: 'c', grupo: 'A' }, { time: 'd', grupo: 'B' }] });
  });

  it('mata-mata com 8: mostra os mesmos confrontos que o gerador grava', () => {
    const ordem = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const r = montarRevelacao(mata(), ordem);
    if (!r || r.tipo !== 'chave') throw new Error('sem revelação');
    expect(r.fase).toBe('Quartas de final');
    expect(r.jogos).toBe(4);
    const g = gerarJogos(mata(), ordem, { sementes: ordem, aleatorio: () => 0 });
    if ('erro' in g) throw new Error(g.erro);
    const primeiro = g.jogos[0];
    const casa = r.destinos.find((d) => d.time === primeiro.casa);
    const fora = r.destinos.find((d) => d.time === primeiro.visitante);
    expect(casa).toMatchObject({ jogo: 0, lado: 'casa' });
    expect(fora).toMatchObject({ jogo: 0, lado: 'visitante' });
  });

  it('mata-mata com 6: dois passam direto e quatro jogam a preliminar', () => {
    const r = montarRevelacao(mata(), ['a', 'b', 'c', 'd', 'e', 'f']);
    if (!r || r.tipo !== 'chave') throw new Error('sem revelação');
    expect(r.destinos.filter((d) => d.jogo === null)).toHaveLength(2);
    expect(r.jogos).toBe(2);
  });
});

describe('sugestoesDeForma', () => {
  it('8 times: pontos corridos, com semifinal, 2 grupos de 4 e mata-mata', () => {
    const s = sugestoesDeForma(8);
    expect(s.map((x) => x.titulo)).toEqual([
      'Pontos corridos',
      'Pontos corridos + semifinal',
      '2 grupos de 4 + semifinal',
      '2 grupos de 4 + final',
      'Mata-mata',
    ]);
    expect(s.find((x) => x.id === 'corridos')?.jogos).toBe(28);
    expect(s.find((x) => x.titulo === '2 grupos de 4 + semifinal')?.jogos).toBe(15);
    expect(s.find((x) => x.id === 'mata')?.jogos).toBe(7);
  });

  it('16 times: no máximo 3 jeitos com grupos, começando pelos grupos de 4', () => {
    const s = sugestoesDeForma(16).filter((x) => x.forma.tipo === 'grupos_mata_mata');
    expect(s).toHaveLength(3);
    expect(s[0].titulo).toBe('4 grupos de 4 + quartas de final');
  });

  it('número quebrado de times: grupos de tamanhos diferentes e mata-mata com preliminar', () => {
    const s = sugestoesDeForma(10);
    expect(s.some((x) => x.titulo === '2 grupos de 5 + semifinal')).toBe(true);
    expect(s.find((x) => x.id === 'mata')?.detalhe).toContain('fase preliminar');
    expect(sugestoesDeForma(7).some((x) => x.titulo.startsWith('2 grupos de 3 ou 4'))).toBe(true);
  });

  it('poucos times ou número inválido', () => {
    expect(sugestoesDeForma(2).map((x) => x.id)).toEqual(['corridos']);
    expect(sugestoesDeForma(0)).toEqual([]);
    expect(sugestoesDeForma(4).map((x) => x.id)).toEqual(['corridos', 'corridos-final', 'mata']);
  });

  it('todas as sugestões geram jogos de verdade', () => {
    for (let n = 2; n <= 32; n++) {
      for (const s of sugestoesDeForma(n)) {
        const r = gerarJogos(s.forma, ids(n), { aleatorio: () => 0.3 });
        expect('erro' in r, `${n} times: ${s.titulo}`).toBe(false);
      }
    }
  });

  it('marca a sugestão igual à forma escolhida, sem ligar para a ordem das opções', () => {
    const s = sugestoesDeForma(8);
    const g = s.find((x) => x.titulo === '2 grupos de 4 + semifinal')!;
    const mesmaForma = JSON.parse(JSON.stringify(g.forma)) as FormaDisputa;
    expect(sugestaoEscolhida(s, mesmaForma)).toBe(g.id);
    expect(sugestaoEscolhida(s, { ...g.forma, ida_volta_grupos: true } as FormaDisputa)).toBeNull();
  });
});

describe('sorteio do torneio (dupla eliminação)', () => {
  const dupla: FormaDisputa = { tipo: 'dupla_eliminacao', desempate: MATA_PADRAO.desempate, sets_melhor_de: 3, recompra: null };

  it('torneio sempre pede sorteio e a ordem sorteada é a chave', () => {
    expect(precisaDeSorteio(dupla)).toBe(true);
    const r = fazerSorteio(dupla, ids(8), [], aleatorioComSemente(3));
    if ('erro' in r) throw new Error(r.erro);
    expect(r.sementes).toEqual(r.ordem);
  });

  it('6 times: dois passam direto e quatro jogam a 1ª rodada da principal', () => {
    const r = montarRevelacao(dupla, ['a', 'b', 'c', 'd', 'e', 'f']);
    if (!r || r.tipo !== 'chave') throw new Error('sem revelação');
    expect(r.fase).toBe('Principal: Rodada 1');
    expect(r.jogos).toBe(2);
    expect(r.destinos.filter((d) => d.jogo === null).map((d) => d.time)).toEqual(['a', 'b']);
  });
});

