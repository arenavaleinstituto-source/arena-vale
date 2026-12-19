import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { pintarTabela } from './tabela';

const ALT = 27;
/** Cabeçalho escuro + linhas coloridas separadas por 1 px claro, cada uma com um "texto" preto e um cinza. */
async function tabela(cores: string[]) {
  const w = 600;
  const h = ALT * (cores.length + 1);
  const linhas = cores
    .map((c, i) => {
      const y = ALT * (i + 1);
      return `<rect x="0" y="${y + 1}" width="${w}" height="${ALT - 1}" fill="${c}"/><rect x="100" y="${y + 8}" width="60" height="12" fill="#000"/><rect x="400" y="${y + 8}" width="60" height="12" fill="#666"/>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#fff"/><rect width="${w}" height="${ALT}" fill="#222a32"/><rect x="200" y="8" width="200" height="12" fill="#fff"/>${linhas}</svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer());
}
async function leitor(bytes: Uint8Array) {
  const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (x: number, y: number) => Array.from(data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3));
}
const claro = (c: number[]) => Math.min(...c) > 200;
const escuro = (c: number[]) => Math.max(...c) < 60;
const vermelho = (c: number[]) => c[0] > 160 && c[1] < 70 && c[2] < 70;

describe('pintarTabela', () => {
  it('repinta as linhas de duas em duas: brancas, vermelhas e pretas, com o texto legível em cada uma', async () => {
    const saida = await pintarTabela(await tabela(['#abcf8f', '#abcf8f', '#ffff80', '#ffffff', '#d9d9d9', '#f4b084']));
    expect(saida).not.toBeNull();
    const cor = await leitor(saida!);
    const fundo = [claro, claro, vermelho, vermelho, escuro, escuro];
    const texto = [escuro, escuro, claro, claro, claro, claro];
    for (let i = 0; i < 6; i++) {
      const y = ALT * (i + 1) + 14;
      expect(fundo[i](cor(300, y)), `fundo da linha ${i + 1}: ${cor(300, y)}`).toBe(true);
      expect(texto[i](cor(130, y)), `texto da linha ${i + 1}: ${cor(130, y)}`).toBe(true);
    }
  });

  it('não mexe no cabeçalho, onde fica o @ de quem fez a tabela', async () => {
    const entrada = await tabela(['#abcf8f', '#ffff80', '#d9d9d9', '#f4b084']);
    const [antes, depois] = [await leitor(entrada), await leitor((await pintarTabela(entrada))!)];
    for (const x of [20, 300, 550]) depois(x, 13).forEach((v, i) => expect(Math.abs(v - antes(x, 13)[i])).toBeLessThan(12));
  });

  it('linha cheia de texto não é cortada em duas', async () => {
    const base = await tabela(['#abcf8f', '#abcf8f', '#ffff80', '#ffff80', '#d9d9d9', '#f4b084']);
    // Texto em metade da largura da 2ª linha.
    const letras = Array.from({ length: 60 }, (_, i) => `<rect x="${i * 10}" y="0" width="5" height="12" fill="#000"/>`).join('');
    const cheia = await sharp(base).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="12">${letras}</svg>`), top: ALT * 2 + 8, left: 0 }]).jpeg({ quality: 92 }).toBuffer();
    const cor = await leitor((await pintarTabela(new Uint8Array(cheia)))!);
    [claro, claro, vermelho, vermelho, escuro, escuro].forEach((fundo, i) => {
      const y = ALT * (i + 1) + 5;
      expect(fundo(cor(300, y)), `linha ${i + 1}: ${cor(300, y)}`).toBe(true);
    });
  });

  it('foto (cheia de cores variadas) devolve null', async () => {
    const ruido = Buffer.from(Array.from({ length: 60 * 60 * 3 }, (_, i) => (i * 7919 + (i >> 3) * 104729) % 256));
    const foto = await sharp(ruido, { raw: { width: 60, height: 60, channels: 3 } }).resize(600, 600).jpeg().toBuffer();
    expect(await pintarTabela(new Uint8Array(foto))).toBeNull();
  });

  it('imagem que não é tabela devolve null', async () => {
    const lisa = await sharp({ create: { width: 600, height: 600, channels: 3, background: '#2080ff' } }).jpeg().toBuffer();
    expect(await pintarTabela(new Uint8Array(lisa))).toBeNull();
  });
});
