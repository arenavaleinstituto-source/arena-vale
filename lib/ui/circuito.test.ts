import { describe, expect, it } from 'vitest';
import {
  ARTE_MODALIDADES,
  LAYOUTS,
  POSICOES_SELOS,
  comprimento,
  criarSorteio,
  gerarCircuito,
  pontoNaTrilha,
  posicoesNaElipse,
  trechoDaTrilha,
} from './circuito';

describe('arte das modalidades', () => {
  it('tem as 11 modalidades da arte (sem skate), em ordem horária a partir do topo', () => {
    expect(ARTE_MODALIDADES.map((m) => m.nome)).toEqual([
      'Futebol', 'Basquete', 'Boxe', 'Natação', 'Futsal',
      'Judô', 'Vôlei', 'Handebol', 'Futebol Society', 'Vôlei de praia', 'Tênis',
    ]);
  });
});

describe('posicoesNaElipse', () => {
  it('começa no topo e reparte a elipse em arcos iguais', () => {
    const pts = posicoesNaElipse(12, 500, 500, 400, 700);
    expect(pts).toHaveLength(12);
    expect(pts[0].x).toBeCloseTo(500, 0);
    expect(pts[0].y).toBeCloseTo(-200, 0);
    // o de baixo fica no ponto mais baixo (simetria)
    expect(pts[6].x).toBeCloseTo(500, 0);
    expect(pts[6].y).toBeCloseTo(1200, 0);
    // vizinhos à mesma distância (aprox.: corda de arcos iguais)
    const d = pts.map((p, i) => Math.hypot(pts[(i + 1) % 12].x - p.x, pts[(i + 1) % 12].y - p.y));
    expect(Math.max(...d) - Math.min(...d)).toBeLessThan(25);
  });

  it('as bandeirinhas cabem dentro de cada layout', () => {
    for (const l of Object.values(LAYOUTS)) {
      for (const p of posicoesNaElipse(ARTE_MODALIDADES.length, l.cx, l.cy, l.rx, l.ry)) {
        expect(p.x - l.selo / 2).toBeGreaterThanOrEqual(0);
        expect(p.x + l.selo / 2).toBeLessThanOrEqual(l.w);
        expect(p.y - l.selo * 0.56).toBeGreaterThanOrEqual(0);
        expect(p.y + l.selo * 0.56 + 60).toBeLessThanOrEqual(l.h);
      }
    }
  });
});

describe('POSICOES_SELOS', () => {
  it('a tabela fixa bate com a elipse de cada layout (até 2 unidades)', () => {
    for (const [nome, l] of Object.entries(LAYOUTS) as [keyof typeof LAYOUTS, (typeof LAYOUTS)['largo']][]) {
      const calc = posicoesNaElipse(ARTE_MODALIDADES.length, l.cx, l.cy, l.rx, l.ry);
      expect(POSICOES_SELOS[nome]).toHaveLength(ARTE_MODALIDADES.length);
      POSICOES_SELOS[nome].forEach(([x, y], i) => {
        expect(Math.abs(x - calc[i].x)).toBeLessThanOrEqual(2);
        expect(Math.abs(y - calc[i].y)).toBeLessThanOrEqual(2);
      });
    }
  });
});

describe('criarSorteio', () => {
  it('mesma semente, mesma sequência; números em [0, 1)', () => {
    const a = criarSorteio(42), b = criarSorteio(42);
    const sa = Array.from({ length: 50 }, a), sb = Array.from({ length: 50 }, b);
    expect(sa).toEqual(sb);
    expect(sa.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(criarSorteio(43)()).not.toBe(sa[0]);
  });
});

describe('trilhas', () => {
  const linha: [number, number][] = [[0, 0], [100, 0], [100, 50]];

  it('comprimento soma os trechos', () => {
    expect(comprimento(linha)).toBe(150);
  });

  it('pontoNaTrilha anda pelo caminho e para nas pontas', () => {
    expect(pontoNaTrilha(linha, 50)).toEqual([50, 0]);
    expect(pontoNaTrilha(linha, 125)).toEqual([100, 25]);
    expect(pontoNaTrilha(linha, -10)).toEqual([0, 0]);
    expect(pontoNaTrilha(linha, 999)).toEqual([100, 50]);
  });

  it('trechoDaTrilha devolve o pedaço entre duas distâncias, com as quinas', () => {
    expect(trechoDaTrilha(linha, 80, 120)).toEqual([[80, 0], [100, 0], [100, 20]]);
    expect(trechoDaTrilha(linha, 200, 300)).toEqual([]);
  });
});

describe('gerarCircuito', () => {
  it('é reproduzível e liga o centro a cada bandeirinha', () => {
    const a = gerarCircuito('largo'), b = gerarCircuito('largo');
    expect(a).toEqual(b);
    expect(a.selos).toHaveLength(11);
    expect(a.conectores).toHaveLength(11 * 3);
    // cada conector termina perto da sua bandeirinha
    for (const c of a.conectores) {
      const fim = c.pts[c.pts.length - 1];
      const s = a.selos[c.selo!];
      expect(Math.hypot(fim[0] - s.x, fim[1] - s.y)).toBeLessThan(LAYOUTS.largo.selo);
    }
  });

  it('layouts diferentes geram desenhos diferentes', () => {
    expect(gerarCircuito('alto').selos[0]).not.toEqual(gerarCircuito('largo').selos[0]);
  });
});
