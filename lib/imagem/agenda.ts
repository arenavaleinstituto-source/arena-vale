import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { acharDivisorias, acharLinhas, brilho, pareceTabela } from './tabela';

/**
 * Agenda esportiva no visual da ARENA VALE (modelo aprovado pelo proprietário em 25/12/2026).
 * Nada é lido nem redigitado: as letras de cada célula são recortadas da própria tabela
 * e postas, na mesma ordem, sobre o nosso fundo. Assim nenhum horário ou canal pode mudar.
 */
const W = 1080;
const MARGEM = 56;
const VERMELHO = [255, 42, 57] as const;
const BRANCO = [255, 255, 255] as const;
const PRATA = [215, 216, 220] as const;
/** Horário, campeonato, jogo e canal. */
const CORES = [BRANCO, VERMELHO, BRANCO, PRATA] as const;
/** Medidas na escala da tabela, que costuma vir com 658 px de largura. */
const VAO = 16;
const FOLGA = 8;

const FONTE_FORTE = path.join(process.cwd(), 'public', 'fontes', 'BarlowCondensed-Bold.ttf');
const FONTE_MEDIA = path.join(process.cwd(), 'public', 'fontes', 'BarlowCondensed-Medium.ttf');
const LOGO = path.join(process.cwd(), 'public', 'logo-prata.png');

/** "SÁBADO, 26/12", tirado da legenda; só a parte que estiver escrita nela. */
export function dataDaAgenda(titulo: string): string {
  const dia = titulo.match(/(segunda|ter[cç]a|quarta|quinta|sexta)([\s-]+feira)?|s[aá]bado|domingo/i)?.[0];
  const data = titulo.match(/\b(\d{1,2}\/\d{1,2})(?:\/\d{2,4})?\b/)?.[1];
  return [dia?.toLocaleUpperCase('pt-BR'), data].filter(Boolean).join(', ');
}

async function texto(conteudo: string, cor: string, px: number, forte: boolean, espaco: number) {
  const png = await sharp({
    text: {
      text: `<span foreground="${cor}" letter_spacing="${Math.round(espaco * 1024)}">${conteudo}</span>`,
      font: `${forte ? 'Barlow Condensed Bold' : 'Barlow Condensed Medium'} ${px}px`,
      fontfile: forte ? FONTE_FORTE : FONTE_MEDIA,
      dpi: 72,
      rgba: true,
    },
  })
    .png()
    .toBuffer();
  const { width: w = 0, height: h = 0 } = await sharp(png).metadata();
  return { png, w, h };
}

/** As quatro colunas, entre as divisórias. null quando a tabela não tem exatamente quatro. */
function acharColunas(divisoria: boolean[]): [number, number][] | null {
  const w = divisoria.length;
  const colunas: [number, number][] = [];
  let x0 = -1;
  for (let x = 0; x <= w; x++) {
    const dentro = x < w && !divisoria[x];
    if (dentro && x0 < 0) x0 = x;
    if (!dentro && x0 >= 0) {
      if (x - x0 > w * 0.05) colunas.push([x0, x]);
      x0 = -1;
    }
  }
  return colunas.length === CORES.length ? colunas : null;
}

/** Acha as linhas e o lugar das letras de cada célula. null quando a imagem não é a tabela que conhecemos. */
async function abrirTabela(bytes: Uint8Array) {
  const { data: px, info } = await sharp(bytes).rotate().flatten({ background: '#ffffff' }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  if (channels !== 3) return null;
  const linhas = acharLinhas(px, w, h);
  if (!pareceTabela(px, w, linhas)) return null;
  const colunas = acharColunas(acharDivisorias(px, w, linhas));
  if (!colunas) return null;

  // Quanto cada pixel é letra (0 a 1), pela diferença para o fundo da sua linha.
  const tinta = (l: (typeof linhas)[number], x: number, y: number, reforco = 1.9) => {
    const i = (y * w + x) * 3;
    const base = brilho(...l.fundo);
    const escuro = (base - brilho(px[i], px[i + 1], px[i + 2])) / base;
    return escuro < 0.1 ? 0 : Math.min(1, (escuro - 0.1) * reforco);
  };
  const celulas = linhas.map((l) =>
    colunas.map(([c0, c1]) => {
      let x0 = c1;
      let x1 = c0;
      for (let y = l.y0 + 2; y < l.y1 - 2; y++)
        for (let x = c0 + 2; x < c1 - 2; x++)
          if (tinta(l, x, y) > 0.35) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x + 1);
          }
      // Um pixel a mais de cada lado guarda a beirada suave da letra.
      return x1 > x0 ? { x0: x0 - 1, x1: x1 + 1 } : null;
    }),
  );
  // Toda linha tem horário, jogo e canal: faltando um, a tabela foi mal entendida.
  if (celulas.some((c) => !c[0] || !c[2] || !c[3])) return null;
  return { linhas, celulas, tinta };
}

/** Os canais de internet vêm em cinza na tabela: um reforço para não sumirem no fundo escuro. */
const reforcoDa = (coluna: number) => (coluna === CORES.length - 1 ? 2.6 : 1.9);

const DEGRADE = '<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080A12"/><stop offset=".45" stop-color="#171B27"/><stop offset="1" stop-color="#080A12"/></linearGradient></defs>';

/** Todos os jogos numa imagem só, para a notícia do site. null: quem chama usa o jeito antigo. */
export async function montarAgenda(bytes: Uint8Array, titulo: string): Promise<Uint8Array | null> {
  const tabela = await abrirTabela(bytes);
  if (!tabela) return null;
  const { linhas, celulas, tinta } = tabela;

  const larguras = CORES.map((_, c) => Math.max(0, ...celulas.map((l) => (l[c] ? l[c]!.x1 - l[c]!.x0 : 0))));
  const lw = larguras.reduce((s, n) => s + n, 0) + VAO * (CORES.length - 1);
  const alturas = linhas.map((l) => l.y1 - l.y0 + FOLGA);
  const lh = alturas.reduce((s, n) => s + n, 0);
  const esquerda = larguras.map((_, c) => larguras.slice(0, c).reduce((s, n) => s + n + VAO, 0));

  // Camada só com as letras, já nas cores e lugares novos, ainda no tamanho da tabela.
  const letras = Buffer.alloc(lw * lh * 4);
  for (let y = 0; y < lh; y++)
    for (let x = 0; x < lw; x++) {
      const c = esquerda.findLastIndex((e) => x >= e - VAO / 2);
      letras.set(CORES[Math.max(0, c)], (y * lw + x) * 4);
    }
  let topo = 0;
  const divisas: number[] = [];
  linhas.forEach((l, n) => {
    divisas.push(topo);
    celulas[n].forEach((cel, c) => {
      if (!cel) return;
      // Canal encostado à direita; o resto, à esquerda.
      const destino = c === CORES.length - 1 ? lw - (cel.x1 - cel.x0) : esquerda[c];
      for (let y = l.y0 + 2; y < l.y1 - 1; y++)
        for (let x = cel.x0; x < cel.x1; x++)
          letras[((topo + FOLGA / 2 + y - l.y0) * lw + destino + x - cel.x0) * 4 + 3] = Math.round(255 * tinta(l, x, y, reforcoDa(c)));
    });
    topo += alturas[n];
  });

  const util = W - MARGEM * 2;
  const escala = util / lw;
  const altTabela = Math.round(lh * escala);
  const quando = dataDaAgenda(titulo);
  const [camada, logo, t1, t2, slogan] = await Promise.all([
    sharp(letras, { raw: { width: lw, height: lh, channels: 4 } }).resize(util, altTabela, { kernel: 'lanczos3', fit: 'fill' }).png().toBuffer(),
    sharp(await readFile(LOGO)).resize({ height: 120 }).png().toBuffer({ resolveWithObject: true }),
    texto('AGENDA ESPORTIVA', '#FFFFFF', 112, true, 1),
    quando ? texto(quando, '#D7D8DC', 42, true, 5) : null,
    texto('O PALCO DO ESPORTE É AQUI.', '#B7B8BC', 28, false, 6),
  ]);

  let y = 56;
  const pecas: OverlayOptions[] = [];
  const centro = (input: Buffer, largura: number, altura: number, vao: number) => {
    pecas.push({ input, top: y, left: Math.round((W - largura) / 2) });
    y += altura + vao;
  };
  centro(logo.data, logo.info.width, logo.info.height, 34);
  centro(t1.png, t1.w, t1.h, 24);
  if (t2) centro(t2.png, t2.w, t2.h, 0);
  y += 44;
  const inicio = y;
  pecas.push({ input: camada, top: inicio, left: MARGEM });
  y += altTabela + 48;
  centro(slogan.png, slogan.w, slogan.h, 56);

  const tracos = divisas.map((d) => `<rect x="${MARGEM}" y="${Math.round(inicio + d * escala)}" width="${util}" height="1" fill="#343A4B"/>`).join('');
  const fundo = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}">${DEGRADE}<rect width="${W}" height="${y}" fill="url(#f)"/>${tracos}</svg>`,
  );
  return new Uint8Array(await sharp(fundo).composite(pecas).flatten({ background: '#080A12' }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer());
}

/** Limite de jogos em cada Story (pedido do proprietário em 26/12/2026): o que passar vai para o próximo. */
export const JOGOS_POR_STORY = 8;

/** Quantos jogos vão em cada Story, divididos por igual: 20 viram 7, 7 e 6, e não 8, 8 e 4. */
export function dividirJogos(total: number, limite = JOGOS_POR_STORY): number[] {
  const partes = Math.ceil(total / limite);
  return Array.from({ length: partes }, (_, i) => Math.floor(total / partes) + (i < total % partes ? 1 : 0));
}

const H = 1920;
/** O Instagram cobre o alto e o pé do Story: tudo fica entre 250 e 1700. */
const STORY = { logo: 256, lista: 610, fimDaLista: 1620, slogan: 1660 };
/** Altura de uma linha de texto na tabela original. */
const TEXTO = 22;
/** Maior espaço a mais em cada jogo, na escala da tabela. */
const RESPIRO = 45;

/**
 * A agenda em Stories (1080 x 1920), na mesma ordem da tabela. Cada jogo tem o campeonato
 * pequeno em cima e os times embaixo, com o horário à esquerda e o canal à direita.
 */
export async function montarStories(bytes: Uint8Array, titulo: string): Promise<Uint8Array[] | null> {
  const tabela = await abrirTabela(bytes);
  if (!tabela) return null;
  const { linhas, celulas, tinta } = tabela;

  // Recorta uma célula: a altura de uma linha de texto ou, quando há duas, a linha toda.
  const recorte = (n: number, c: number) => {
    const cel = celulas[n][c];
    if (!cel) return null;
    const l = linhas[n];
    const [a, b] = [l.y0 + 2, l.y1 - 1];
    let y0 = b;
    let y1 = a;
    for (let y = a; y < b; y++)
      for (let x = cel.x0; x < cel.x1; x++)
        if (tinta(l, x, y) > 0.35) {
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y + 1);
        }
    if (y1 - y0 <= TEXTO) {
      const meio = (l.y0 + l.y1) / 2;
      y0 = Math.max(a, Math.min(y0, Math.round(meio - TEXTO / 2)));
      y1 = Math.min(b, Math.max(y1, y0 + TEXTO));
    }
    return { ...cel, y0, y1, w: cel.x1 - cel.x0, h: y1 - y0 };
  };
  const jogos = linhas.map((_, n) => {
    const [hora, camp, jogo, canal] = CORES.map((_, c) => recorte(n, c));
    const meio = (camp?.h ?? 0) + jogo!.h;
    return { n, hora: hora!, camp, jogo: jogo!, canal: canal!, meio, h: Math.max(meio, hora!.h, canal!.h) + 8 };
  });
  const larg = (f: (j: (typeof jogos)[number]) => number) => Math.max(...jogos.map(f));
  const wHora = larg((j) => j.hora.w);
  const minimo = wHora + VAO + larg((j) => Math.max(j.camp?.w ?? 0, j.jogo.w)) + VAO + larg((j) => j.canal.w);

  const grupos: (typeof jogos)[] = [];
  for (const q of dividirJogos(jogos.length)) grupos.push(jogos.slice(grupos.flat().length, grupos.flat().length + q));
  const util = W - MARGEM * 2;
  const espaco = STORY.fimDaLista - STORY.lista;
  // A mesma escala em todos, para as letras não mudarem de tamanho de um Story para o outro.
  const escala = Math.min(util / minimo, ...grupos.map((g) => espaco / g.reduce((s, j) => s + j.h, 0)));
  const lw = Math.floor(util / escala);
  // O espaço que sobra é repartido entre os jogos, igual em todos os Stories (com teto, para poucos jogos não ficarem soltos).
  const respiro = Math.min(...grupos.map((g) => (espaco / escala - g.reduce((s, j) => s + j.h, 0)) / g.length));
  for (const j of jogos) j.h += Math.max(0, Math.min(RESPIRO, Math.floor(respiro)));

  const [logo, t1, slogan] = await Promise.all([
    sharp(await readFile(LOGO)).resize({ height: 120 }).png().toBuffer({ resolveWithObject: true }),
    texto('AGENDA ESPORTIVA', '#FFFFFF', 112, true, 1),
    texto('O PALCO DO ESPORTE É AQUI.', '#B7B8BC', 28, false, 6),
  ]);
  const quando = dataDaAgenda(titulo);
  const t2 = quando ? await texto(quando, '#D7D8DC', 42, true, 5) : null;

  return Promise.all(
    grupos.map(async (g) => {
      const lh = g.reduce((s, j) => s + j.h, 0);
      const letras = Buffer.alloc(lw * lh * 4);
      const divisas: number[] = [];
      let topo = 0;
      for (const j of g) {
        divisas.push(topo);
        const centro = (alt: number) => topo + Math.round((j.h - alt) / 2);
        const por = (r: NonNullable<ReturnType<typeof recorte>>, c: number, x0: number, y0: number) => {
          for (let y = 0; y < r.h; y++)
            for (let x = 0; x < r.w; x++) {
              const p = ((y0 + y) * lw + x0 + x) * 4;
              letras.set(CORES[c], p);
              letras[p + 3] = Math.round(255 * tinta(linhas[j.n], r.x0 + x, r.y0 + y, reforcoDa(c)));
            }
        };
        por(j.hora, 0, 0, centro(j.hora.h));
        if (j.camp) por(j.camp, 1, wHora + VAO, centro(j.meio));
        por(j.jogo, 2, wHora + VAO, centro(j.meio) + (j.camp?.h ?? 0));
        por(j.canal, 3, lw - j.canal.w, centro(j.canal.h));
        topo += j.h;
      }
      const camada = await sharp(letras, { raw: { width: lw, height: lh, channels: 4 } }).resize(util, Math.round(lh * escala), { kernel: 'lanczos3', fit: 'fill' }).png().toBuffer();

      const meio = (w: number) => Math.round((W - w) / 2);
      const topoTitulo = STORY.logo + logo.info.height + 30;
      const pecas: OverlayOptions[] = [
        { input: logo.data, top: STORY.logo, left: meio(logo.info.width) },
        { input: t1.png, top: topoTitulo, left: meio(t1.w) },
        { input: camada, top: STORY.lista, left: MARGEM },
        { input: slogan.png, top: STORY.slogan, left: meio(slogan.w) },
      ];
      if (t2) pecas.push({ input: t2.png, top: topoTitulo + t1.h + 22, left: meio(t2.w) });
      const tracos = divisas.map((d) => `<rect x="${MARGEM}" y="${Math.round(STORY.lista + d * escala)}" width="${util}" height="1" fill="#343A4B"/>`).join('');
      const fundo = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${DEGRADE}<rect width="${W}" height="${H}" fill="url(#f)"/>${tracos}</svg>`);
      return new Uint8Array(await sharp(fundo).composite(pecas).flatten({ background: '#080A12' }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer());
    }),
  );
}
