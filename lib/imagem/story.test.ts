import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { montarStory } from './story';

const fotoVermelha = async () =>
  new Uint8Array(await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#ff2020' } }).jpeg().toBuffer());

/** Quantos pixels quase brancos há numa faixa da imagem (onde o texto branco aparece). */
async function brancosNaFaixa(img: Uint8Array, y0: number, y1: number): Promise<number> {
  const { data, info } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i] > 230 && data[i + 1] > 230 && data[i + 2] > 230) n++;
    }
  return n;
}

describe('montarStory', () => {
  it('foto deitada vira imagem em pé 1080x1920 (JPEG), foto inteira no meio', async () => {
    const saida = await montarStory(await fotoVermelha());
    const meta = await sharp(saida).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1920]);
    const { data, info } = await sharp(saida).raw().toBuffer({ resolveWithObject: true });
    const cor = (x: number, y: number) => data[(y * info.width + x) * info.channels];
    expect(cor(540, 960)).toBeGreaterThan(200); // meio: a foto, vermelha e nítida
    expect(cor(540, 60)).toBeLessThan(200); // topo: fundo desfocado e escurecido
  });

  it('com título, escreve o texto em cima da foto, abaixo da barra do Instagram', async () => {
    const semTexto = await montarStory(await fotoVermelha());
    const comTexto = await montarStory(await fotoVermelha(), { titulo: 'Arena Vale abre as inscrições da Copa de Verão', aba: 'arena' });
    expect(await brancosNaFaixa(semTexto, 250, 700)).toBe(0);
    expect(await brancosNaFaixa(comTexto, 250, 700)).toBeGreaterThan(2000);
    expect(await brancosNaFaixa(comTexto, 0, 230)).toBe(0); // nada atrás do nome do perfil
    const meta = await sharp(comTexto).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1920]);
  });

  it('com título, tem a borda do modelo 2: cantos prata e vermelho ligados por uma linha fina, e a foto fica dentro dela', async () => {
    const saida = await montarStory(await fotoVermelha(), { titulo: 'Arena Vale abre as inscrições', aba: 'arena' });
    const { data, info } = await sharp(saida).raw().toBuffer({ resolveWithObject: true });
    const rgb = (x: number, y: number) => {
      const i = (y * info.width + x) * info.channels;
      return [data[i], data[i + 1], data[i + 2]];
    };
    const [r1, g1, b1] = rgb(120, 192); // canto de cima à esquerda: prata
    expect(Math.min(r1, g1, b1)).toBeGreaterThan(110);
    expect(Math.abs(r1 - b1)).toBeLessThan(30);
    const [r2, g2] = rgb(960, 192); // canto de cima à direita: vermelho
    expect(r2).toBeGreaterThan(180);
    expect(g2).toBeLessThan(80);
    const linha = rgb(71, 960); // linha fina da esquerda, no meio da altura
    const fora = rgb(40, 960); // fora da borda: só o fundo escuro
    expect(linha[1]).toBeGreaterThan(fora[1] + 40);
    expect(linha[2]).toBeGreaterThan(fora[2] + 40);
  });

  it('título enorme continua cabendo e a foto aparece no meio', async () => {
    const titulo = 'Uma notícia com um título muito comprido que não para nunca '.repeat(4);
    const saida = await montarStory(await fotoVermelha(), { titulo, aba: 'mundo' });
    const { data, info } = await sharp(saida).raw().toBuffer({ resolveWithObject: true });
    const cor = (x: number, y: number) => data[(y * info.width + x) * info.channels];
    expect(cor(540, 1100)).toBeGreaterThan(200); // a foto vermelha ainda aparece
  });
});
