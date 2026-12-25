import { describe, expect, it } from 'vitest';
import { buscarCampeonatoPorSlug, faseAtual } from './busca';

describe('faseAtual', () => {
  it('é a fase do primeiro jogo não encerrado, pela ordem', () => {
    expect(faseAtual([
      { fase: 'Semifinal', ordem: 2, status: 'agendado', rodada: null },
      { fase: 'Quartas de final', ordem: 1, status: 'finalizado', rodada: null },
      { fase: 'Final', ordem: 3, status: 'agendado', rodada: null },
    ])).toBe('Semifinal');
  });
  it('nos pontos corridos mostra a rodada', () => {
    expect(faseAtual([{ fase: 'Pontos corridos', ordem: 1, status: 'agendado', rodada: 4 }])).toBe('Rodada 4');
  });
  it('jogo antigo (sem ordem, fase "fase_grupos") nunca mostra o nome cru do banco', () => {
    expect(faseAtual([{ fase: 'fase_grupos', ordem: null, status: 'agendado', rodada: 3 }])).toBe('Rodada 3');
    expect(faseAtual([{ fase: 'fase_grupos', ordem: null, status: 'agendado', rodada: null }])).toBeNull();
  });
  it('tudo encerrado → sem fase atual', () => {
    expect(faseAtual([{ fase: 'Final', ordem: 1, status: 'finalizado', rodada: null }])).toBeNull();
  });
});

describe('buscarCampeonatoPorSlug', () => {
  it('não pede a arte de divulgação: a página do evento não a usa e segue de pé mesmo sem a migração 0032', async () => {
    const pedidas: string[] = [];
    const sb = {
      from: () => ({
        select: (colunas: string) => {
          pedidas.push(colunas);
          return { eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) };
        },
      }),
    };
    await buscarCampeonatoPorSlug('copa-x', sb as never);
    expect(pedidas).toHaveLength(1);
    expect(pedidas[0]).not.toContain('capa_url');
  });
});
