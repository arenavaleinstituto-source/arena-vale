import { describe, expect, it } from 'vitest';
import { avisoWhatsApp, faltasDoPedido, lerPedido } from './pedido';

const bruto = {
  equipe: '  Leões   do Vale ', modalidade: 'Futsal', categoria: 'Livre', cidade: 'Blumenau', responsavel: 'Ana Souza',
  documento: '529.982.247-25', telefone: '(47) 99999-0000', email: '', termo: true, extra: 'x',
  atletas: [{ nome: 'Um', camisa: '9', posicao: 'Ala', documento: '' }, { nome: ' ' }],
};

describe('pedido de inscrição', () => {
  it('limpa os campos e tira atleta sem nome', () => {
    const p = lerPedido(bruto);
    expect(p.equipe).toBe('Leões do Vale');
    expect(p.telefone).toBe('47999990000');
    expect(p.atletas).toHaveLength(1);
    expect(p).not.toHaveProperty('extra');
    expect(faltasDoPedido(p)).toEqual([]);
  });

  it('aponta tudo o que falta', () => {
    expect(faltasDoPedido(lerPedido(null))).toHaveLength(9);
    expect(faltasDoPedido(lerPedido({ ...bruto, documento: '111.111.111-11' }))).toEqual(['O CPF do responsável não é válido. Confira os números.']);
    expect(faltasDoPedido(lerPedido({ ...bruto, atletas: [{ nome: 'Um', documento: '52998224724' }] }))).toEqual(['O CPF de Um não é válido.']);
  });

  it('campeonato só entra se for um id de verdade', () => {
    expect(lerPedido({ ...bruto, campeonatoId: 'qualquer' }).campeonatoId).toBeNull();
  });

  it('o aviso do WhatsApp não leva CPF', () => {
    expect(avisoWhatsApp(lerPedido(bruto))).not.toMatch(/529/);
  });
});
