// @vitest-environment node
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { fotografarHtml } from '../edge';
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

  it('borda ligando os quatro cantos só no Story', () => {
    const story = htmlModelo2(base, 'story');
    expect(story).toContain('<div class="borda"></div>');
    expect(story).toMatch(/\.borda\{[^}]*left:70px;right:70px;top:190px;bottom:190px/);
    expect(htmlModelo2(base, 'feed')).not.toContain('class="borda"');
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

  it('segunda parte comprida quebra em linhas, sem cortar palavra', () => {
    const html = htmlModelo2({ ...base, parte2: 'NA FINAL DE DOMINGO EM POMERODE' }, 'story');
    const t2 = html.match(/\.t2\{[^}]*\}/)![0];
    expect(t2).not.toContain('nowrap');
    expect(html).toContain('window.__ajustar');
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

const LONGO = 'DEPOIS DE TRÊS TEMPORADAS FORA O ATACANTE VOLTA PARA DISPUTAR A FINAL DO ESTADUAL NO SÁBADO';

describe('título longo', () => {
  it('não corta palavras com reticências nem limite de linhas', () => {
    const html = htmlModelo2({ ...base, parte2: LONGO }, 'story');
    const css = (classe: string) => html.match(new RegExp(`\\.${classe}\\{[^}]*\\}`))?.[0] ?? '';
    expect(css('t1')).not.toContain('ellipsis');
    expect(css('t2')).not.toContain('line-clamp');
  });

  const foto = path.join(process.cwd(), 'scripts', 'instagram', 'molde', 'logo-prata.png');

  it('no Edge: um título de 90 letras cabe diminuindo a letra', async () => {
    const jpg = await fotografarHtml(htmlModelo2({ ...base, parte2: LONGO, fotoArquivo: foto }, 'feed'), 1080, 1350);
    expect(jpg.length).toBeGreaterThan(1000);
  }, 60000);

  it('no Edge: um título que não cabe de jeito nenhum para com aviso claro', async () => {
    const enorme = `${LONGO} ${LONGO} ${LONGO} ${LONGO}`;
    await expect(fotografarHtml(htmlModelo2({ ...base, parte2: enorme, fotoArquivo: foto }, 'story'), 1080, 1920)).rejects.toThrow(/não cabe/);
  }, 60000);
});
