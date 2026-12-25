import { describe, expect, it } from 'vitest';
import { extrairRascunhoWA, TITULO_PADRAO, type WaMessage } from './extrair';

const msg = (body: string): WaMessage => ({ id: 'wamid.1', from: '5547900000000', timestamp: '0', type: 'text', text: { body } });

describe('extrairRascunhoWA: título', () => {
  it('usa a primeira linha, sem hashtag nem emoji no começo', () => {
    const r = extrairRascunhoWA(msg('#Futebol: 🔴 O STJD puniu o clube\nMais detalhes.'));
    expect(r.titulo).toBe('O STJD puniu o clube');
  });

  it('primeira linha só de emojis não vira título: usa a primeira linha com texto', () => {
    const r = extrairRascunhoWA(msg('🚨🚨🚨🚨\n\nO Al-Ittihad quer Luiz Henrique.\nO clube russo pede 40 milhões.'));
    expect(r.titulo).toBe('O Al-Ittihad quer Luiz Henrique.');
    expect(r.descricao).toBe('O clube russo pede 40 milhões.');
  });

  it('mensagem só de emojis fica com o título padrão', () => {
    expect(extrairRascunhoWA(msg('🚨🚨')).titulo).toBe(TITULO_PADRAO);
  });
});
