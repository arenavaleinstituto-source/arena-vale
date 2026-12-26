import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { dataDaAgenda, dividirJogos, montarAgenda, montarStories } from './agenda';
import { carimbarLogoAcima } from './marca';

const ALT = 27;
/** Tabela como a que chega ao robô: cabeçalho escuro, linhas coloridas e divisórias brancas entre as colunas. */
async function tabela(divisorias: number[], semCanalNaLinha = -1) {
  const cores = ['#abcf8f', '#ffff80', '#abcf8f', '#d9d9d9', '#f4b084', '#abcf8f'];
  const w = 658;
  const h = ALT * (cores.length + 1);
  const linhas = cores
    .map((c, i) => {
      const y = ALT * (i + 1);
      const canal = i === semCanalNaLinha ? '' : `<rect x="560" y="${y + 8}" width="50" height="12" fill="#666"/>`;
      return `<rect y="${y + 1}" width="${w}" height="${ALT - 1}" fill="${c}"/><rect x="10" y="${y + 8}" width="50" height="12"/><rect x="100" y="${y + 8}" width="120" height="12"/><rect x="300" y="${y + 8}" width="150" height="12"/>${canal}`;
    })
    .join('');
  const colunas = divisorias.map((x) => `<rect x="${x}" y="${ALT}" width="2" height="${h}" fill="#fff"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#fff"/><rect width="${w}" height="${ALT}" fill="#222a32"/>${linhas}${colunas}</svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 95 }).toBuffer());
}
const QUATRO = [70, 256, 508];

describe('dataDaAgenda', () => {
  it('tira o dia e a data da legenda', () => {
    expect(dataDaAgenda('A agenda esportiva deste SÁBADO (26/12/2026)')).toBe('SÁBADO, 26/12');
    expect(dataDaAgenda('Agenda esportiva quinta-feira')).toBe('QUINTA-FEIRA');
    expect(dataDaAgenda('Agenda esportiva')).toBe('');
  });
});

describe('Stories da agenda', () => {
  it('nunca passa de 8 jogos por Story e divide por igual', () => {
    expect(dividirJogos(8)).toEqual([8]);
    expect(dividirJogos(9)).toEqual([5, 4]);
    expect(dividirJogos(20)).toEqual([7, 7, 6]);
    expect(dividirJogos(23)).toEqual([8, 8, 7]);
  });

  it('sai em 1080 x 1920; tabela desconhecida devolve null', async () => {
    const stories = await montarStories(await tabela(QUATRO), 'Agenda esportiva');
    expect(stories).toHaveLength(1);
    const m = await sharp(stories![0]).metadata();
    expect([m.width, m.height]).toEqual([1080, 1920]);
    expect(await montarStories(await tabela([256, 508]), '')).toBeNull();
  });
});

describe('montarAgenda', () => {
  it('refaz a tabela em fundo escuro, com o campeonato em vermelho e o canal à direita', async () => {
    const saida = await montarAgenda(await tabela(QUATRO), 'Agenda esportiva de SÁBADO (26/12/2026)');
    expect(saida).not.toBeNull();
    const { data, info } = await sharp(saida!).raw().toBuffer({ resolveWithObject: true });
    expect(info.width).toBe(1080);
    const cor = (x: number, y: number) => Array.from(data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3));
    expect(Math.max(...cor(5, 5))).toBeLessThan(40);
    // Na faixa da tabela, conta os blocos de "texto" encostados em cada margem.
    const blocos = (x: number) => {
      let n = 0;
      let dentro = false;
      for (let y = 400; y < info.height - 100; y++) {
        const claro = Math.min(...cor(x, y)) > 110;
        if (claro && !dentro) n++;
        dentro = claro;
      }
      return n;
    };
    expect(blocos(70)).toBe(6); // horários
    expect(blocos(1080 - 70)).toBe(6); // canais
    let vermelhos = 0;
    for (let y = 400; y < info.height - 100; y++) for (let x = 0; x < 1080; x += 4) {
      const c = cor(x, y);
      if (c[0] > 200 && c[1] < 90) vermelhos++;
    }
    expect(vermelhos).toBeGreaterThan(500);
  });

  it('não inventa: com número de colunas diferente ou canal faltando, devolve null', async () => {
    expect(await montarAgenda(await tabela([256, 508]), '')).toBeNull();
    expect(await montarAgenda(await tabela(QUATRO, 2), '')).toBeNull();
  });

  it('sem reconhecer a tabela, o robô segue com o jeito antigo', async () => {
    const antiga = await sharp(await carimbarLogoAcima(await tabela([256, 508]))).metadata();
    expect(antiga.width).toBe(658);
    const nova = await sharp(await carimbarLogoAcima(await tabela(QUATRO))).metadata();
    expect(nova.width).toBe(1080);
  });
});
