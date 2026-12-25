import { describe, expect, it } from 'vitest';
import { htmlModelo2, type DadosModelo2 } from './modelo2';

const base: DadosModelo2 = {
  aba: 'mundo',
  parte1: 'CONVOCADO',
  parte2: 'PARA A SELEÇÃO',
  apoio: 'ATACANTE DO VALE · SOCIETY',
  pe: 'ARENAVALE.COM.BR',
  fotoArquivo: 'C:\\fotos\\foto.jpg',
};

describe('molde do modelo 2', () => {
  it('escapa o texto', () => {
    const html = htmlModelo2({ ...base, parte1: 'A&B <C>' }, 'story');
    expect(html).toContain('A&amp;B &lt;C&gt;');
    expect(html).not.toContain('<C>');
  });

  it('selo pela editoria', () => {
    expect(htmlModelo2(base, 'story')).toContain('ESPORTE MUNDIAL');
    expect(htmlModelo2({ ...base, aba: 'arena' }, 'story')).toContain('NOTÍCIAS DO VALE');
  });

  it('pé recebido e slogan', () => {
    const html = htmlModelo2({ ...base, pe: 'NOTÍCIA COMPLETA EM ARENAVALE.COM.BR' }, 'feed');
    expect(html).toContain('NOTÍCIA COMPLETA EM ARENAVALE.COM.BR');
    expect(html).toContain('O PALCO DO ESPORTE É AQUI.');
  });

  it('tamanho pelo formato', () => {
    expect(htmlModelo2(base, 'story')).toContain('width:1080px;height:1920px');
    expect(htmlModelo2(base, 'feed')).toContain('width:1080px;height:1350px');
  });

  it('letra diminui com título comprido', () => {
    expect(htmlModelo2({ ...base, parte1: 'X'.repeat(20) }, 'story')).toMatch(/\.t1\{[^}]*96px/);
    expect(htmlModelo2({ ...base, parte1: 'X'.repeat(8) }, 'story')).toMatch(/\.t1\{[^}]*190px/);
    expect(htmlModelo2({ ...base, parte2: 'Y'.repeat(30) }, 'story')).toMatch(/\.t2\{[^}]*56px/);
  });

  it('segunda parte comprida quebra em até duas linhas, sem cortar palavra', () => {
    const html = htmlModelo2({ ...base, parte2: 'NA FINAL DE DOMINGO EM POMERODE' }, 'story');
    const t2 = html.match(/\.t2\{[^}]*\}/)![0];
    expect(t2).not.toContain('nowrap');
    expect(t2).toContain('-webkit-line-clamp:2');
  });

  it('as duas partes do título ficam juntas, uma logo abaixo da outra', () => {
    const html = htmlModelo2(base, 'story');
    expect(html).toMatch(/<div class="titulo"><div class="t1">CONVOCADO<\/div><div class="t2">PARA A SELEÇÃO<\/div><\/div>/);
  });

  it('nunca escreve Futebol 7', () => {
    const html = htmlModelo2({ ...base, apoio: 'Final do Futebol 7' }, 'story');
    expect(html).not.toMatch(/futebol\s*7/i);
    expect(html).toContain('FINAL DO SOCIETY');
  });

  it('foto e letras pelo endereço do arquivo', () => {
    const html = htmlModelo2(base, 'story');
    expect(html).toContain('file:///C:/fotos/foto.jpg');
    expect(html).toContain('Anton-Regular.ttf');
  });
});
