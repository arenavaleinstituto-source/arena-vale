import { describe, expect, it } from 'vitest';
import { artilharia, cartoes, descreverEvento, type EventoJogo } from './artilharia';

const ev = (x: Partial<EventoJogo>): EventoJogo => ({ id: 'e', tipo: 'gol', minuto: null, time_id: 't1', jogador_id: null, jogador_nome: null, contra: false, ...x });

describe('artilharia', () => {
  it('soma por atleta, divide a posição no empate e ignora gol contra e sem nome', () => {
    const linhas = artilharia([
      ev({ jogador_id: 'a', jogador_nome: 'Ana' }),
      ev({ jogador_id: 'a', jogador_nome: 'Ana' }),
      ev({ jogador_id: 'b', jogador_nome: 'Bia' }),
      ev({ jogador_id: 'c', jogador_nome: 'Cris' }),
      ev({ contra: true }),
      ev({}),
      ev({ tipo: 'cartao_amarelo', jogador_id: 'b', jogador_nome: 'Bia' }),
    ]);
    expect(linhas.map((l) => [l.posicao, l.nome, l.gols])).toEqual([[1, 'Ana', 2], [2, 'Bia', 1], [2, 'Cris', 1]]);
  });

  it('cartões: vermelho vem antes do amarelo', () => {
    const linhas = cartoes([
      ev({ tipo: 'cartao_amarelo', jogador_id: 'a', jogador_nome: 'Ana' }),
      ev({ tipo: 'cartao_amarelo', jogador_id: 'a', jogador_nome: 'Ana' }),
      ev({ tipo: 'cartao_vermelho', jogador_id: 'b', jogador_nome: 'Bia' }),
    ]);
    expect(linhas.map((l) => [l.nome, l.amarelos, l.vermelhos])).toEqual([['Bia', 0, 1], ['Ana', 2, 0]]);
  });

  it('descreve o evento', () => {
    expect(descreverEvento(ev({ minuto: 12, jogador_nome: 'Ana' }))).toBe("12' Ana");
    expect(descreverEvento(ev({ contra: true }))).toBe('Gol contra');
    expect(descreverEvento(ev({}))).toBe('Atleta não informado');
  });
});
