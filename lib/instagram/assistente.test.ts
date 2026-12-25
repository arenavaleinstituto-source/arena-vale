import { describe, expect, it } from 'vitest';
import {
  LIMITE_DIA,
  bitrateDoReels,
  dividirTitulo,
  limparHashtags,
  montarLegenda,
  peDaImagem,
  postagensDoDestino,
  slugArquivo,
  vagasDoDia,
} from './assistente';

describe('limite do dia', () => {
  it('soma o assistente e o botão do painel, sem passar de 40', () => {
    expect(LIMITE_DIA).toBe(40);
    expect(vagasDoDia(30, 5)).toBe(5);
    expect(vagasDoDia(45, 0)).toBe(0);
  });

  it('OS DOIS gasta duas postagens', () => {
    expect(postagensDoDestino('os-dois')).toBe(2);
    expect(postagensDoDestino('story')).toBe(1);
    expect(postagensDoDestino('feed')).toBe(1);
    expect(postagensDoDestino('site')).toBe(0);
  });
});

describe('pé da imagem', () => {
  it('texto com 3 parágrafos é completo', () => {
    expect(peDaImagem('a\n\nb\n\nc')).toBe('NOTÍCIA COMPLETA EM ARENAVALE.COM.BR');
  });
  it('texto curto leva só o endereço', () => {
    expect(peDaImagem('curto')).toBe('ARENAVALE.COM.BR');
  });
  it('600 letras sem parágrafo também é completo', () => {
    expect(peDaImagem('x'.repeat(600))).toBe('NOTÍCIA COMPLETA EM ARENAVALE.COM.BR');
  });
});

describe('título em duas partes', () => {
  it('divide sem mudar palavras', () => {
    expect(dividirTitulo('Convocado para a seleção')).toEqual({ parte1: 'CONVOCADO', parte2: 'PARA A SELEÇÃO' });
  });
  it('uma palavra vai toda na primeira parte', () => {
    expect(dividirTitulo('Gol')).toEqual({ parte1: 'GOL', parte2: '' });
  });
  it('duas palavras curtas ficam juntas na primeira parte', () => {
    expect(dividirTitulo('Vale vence o clássico de domingo').parte1).toBe('VALE VENCE');
  });
});

describe('hashtags', () => {
  it('limpa, tira repetidas e põe #arenavale primeiro', () => {
    expect(limparHashtags(['Futebol', '#futebol', 'São Paulo', 'arenavale'])).toEqual(['#arenavale', '#futebol', '#saopaulo']);
  });
  it('nunca passa de 30', () => {
    expect(limparHashtags(Array.from({ length: 40 }, (_, i) => `tag${i}`))).toHaveLength(30);
  });
  it('sempre tem #arenavale, mesmo sem pedir', () => {
    expect(limparHashtags(['society'])).toEqual(['#arenavale', '#society']);
  });
});

describe('legenda do feed', () => {
  it('cabe em 2.200 letras e mantém fonte, pé e hashtags', () => {
    const legenda = montarLegenda({
      titulo: 'Convocado para a seleção',
      apoio: 'Atacante do Vale · Society',
      paragrafos: Array.from({ length: 6 }, (_, i) => `${i} ${'palavra '.repeat(62)}`.trim()),
      fonte: 'ge',
      hashtags: ['#arenavale', '#society'],
    });
    expect(legenda.length).toBeLessThanOrEqual(2200);
    expect(legenda).toContain('Fonte: ge');
    expect(legenda).toContain('Notícia completa em arenavale.com.br');
    expect(legenda.endsWith('#arenavale #society')).toBe(true);
    expect(legenda).not.toMatch(/palavr$/m);
  });
  it('sem fonte não escreve a linha da fonte', () => {
    expect(montarLegenda({ titulo: 'Gol', paragrafos: ['Um gol.'], fonte: null, hashtags: ['#arenavale'] })).not.toContain('Fonte:');
  });
});

describe('vídeo do Reels', () => {
  it('vídeo curto usa a qualidade máxima', () => {
    expect(bitrateDoReels(5)).toBe(4000);
  });
  it('vídeo de 61 s baixa a qualidade para caber', () => {
    expect(bitrateDoReels(61)).toBeLessThanOrEqual(2700);
  });
  it('vídeo e som cabem em 20 MB', () => {
    for (const s of [10, 30, 61]) expect(((bitrateDoReels(s) + 128) * 1000 * s) / 8).toBeLessThan(20 * 1024 * 1024);
  });
});

describe('nome de arquivo', () => {
  it('sem acento, sem símbolo, com hífens', () => {
    expect(slugArquivo('Ação & Reação: 2x1!')).toBe('acao-reacao-2x1');
  });
  it('até 60 letras', () => {
    expect(slugArquivo('a '.repeat(80)).length).toBeLessThanOrEqual(60);
  });
});
