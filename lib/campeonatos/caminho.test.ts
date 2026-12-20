import { describe, expect, it } from 'vitest';
import { caminhoDoEvento } from './caminho';

describe('caminhoDoEvento', () => {
  it('torneio vai para /torneios e campeonato para /campeonatos', () => {
    expect(caminhoDoEvento({ tipo: 'torneio', slug: 'verao' })).toBe('/torneios/verao');
    expect(caminhoDoEvento({ tipo: 'campeonato', slug: 'copa' })).toBe('/campeonatos/copa');
  });
});
