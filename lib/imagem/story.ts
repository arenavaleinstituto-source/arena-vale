import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const W = 1080;
const H = 1920;
const MARGEM = 70;
/** O Instagram cobre o alto (nome do perfil) e o pé (caixa de resposta) do Story: o texto fica entre os dois. */
const TOPO = 250;
const PE = 1700;

const VERMELHO = '#ED0C1C';
const PRATA = '#B7B8BC';
const FONTE_FORTE = path.join(process.cwd(), 'public', 'fontes', 'BarlowCondensed-Bold.ttf');
const FONTE_MEDIA = path.join(process.cwd(), 'public', 'fontes', 'BarlowCondensed-Medium.ttf');

/** O Story não tem legenda na API do Instagram: o texto da notícia vai escrito na própria imagem. */
export type TextoStory = { titulo: string; aba?: string | null };

let logoCache: Buffer | null = null;
async function logo(): Promise<Buffer> {
  logoCache ??= await readFile(path.join(process.cwd(), 'public', 'logo-transparente.png'));
  return logoCache;
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Texto em PNG transparente, com a fonte do site embutida (o servidor pode não ter fontes instaladas). */
async function texto(conteudo: string, cor: string, px: number, forte: boolean, largura: number, espaco = 0): Promise<{ png: Buffer; w: number; h: number }> {
  const png = await sharp({
    text: {
      text: `<span foreground="${cor}" letter_spacing="${Math.round(espaco * 1024)}">${escapar(conteudo)}</span>`,
      font: `${forte ? 'Barlow Condensed Bold' : 'Barlow Condensed Medium'} ${px}px`,
      fontfile: forte ? FONTE_FORTE : FONTE_MEDIA,
      width: largura,
      align: 'centre',
      wrap: 'word',
      dpi: 72,
      rgba: true,
    },
  })
    .png()
    .toBuffer();
  const { width = 0, height = 0 } = await sharp(png).metadata();
  return { png, w: width, h: height };
}

/** Título em CAIXA ALTA: diminui a letra até caber em ALTURA_TITULO; se nem assim couber, corta no fim com reticências. */
const ALTURA_TITULO = 420;
async function titulo(t: string) {
  const largura = W - MARGEM * 2;
  const limpo = t.replace(/\s+/g, ' ').trim().toLocaleUpperCase('pt-BR');
  for (const px of [104, 92, 80, 70, 62]) {
    const r = await texto(limpo, '#FFFFFF', px, true, largura);
    if (r.h <= ALTURA_TITULO) return r;
  }
  const palavras = limpo.split(' ');
  while (palavras.length > 1) {
    palavras.pop();
    const r = await texto(`${palavras.join(' ')}…`, '#FFFFFF', 62, true, largura);
    if (r.h <= ALTURA_TITULO) return r;
  }
  return texto(limpo.slice(0, 40), '#FFFFFF', 62, true, largura);
}

/** Selo da editoria: faixa vermelha com o nome em branco, em CAIXA ALTA espaçada. */
async function selo(aba: string | null | undefined) {
  const nome = aba === 'mundo' ? 'ESPORTE MUNDIAL' : 'NOTÍCIAS DO VALE';
  const t = await texto(nome, '#FFFFFF', 34, true, W, 3);
  const w = t.w + 48;
  const h = t.h + 20;
  const faixa = await sharp({ create: { width: w, height: h, channels: 4, background: VERMELHO } })
    .composite([{ input: t.png, left: 24, top: 10 }])
    .png()
    .toBuffer();
  return { png: faixa, w, h };
}

/**
 * Imagem em pé para o Story (1080x1920, JPEG): a foto inteira e ela mesma, desfocada e escura, no fundo.
 * Com o texto da notícia: selo da editoria e título no alto, a foto no meio e, no pé, a logo e o endereço do site.
 */
export async function montarStory(bytes: Uint8Array, conteudo?: TextoStory): Promise<Uint8Array> {
  const fonte = await sharp(bytes).rotate().toBuffer();
  const fundo = await sharp(fonte).resize(W, H, { fit: 'cover' }).blur(40).modulate({ brightness: conteudo ? 0.35 : 0.45 }).toBuffer();

  if (!conteudo?.titulo.trim()) {
    const frente = await sharp(fonte).resize(W, Math.round(H * 0.78), { fit: 'inside' }).toBuffer();
    const { width = W, height = H } = await sharp(frente).metadata();
    const saida = await sharp(fundo)
      .composite([{ input: frente, left: Math.round((W - width) / 2), top: Math.round((H - height) / 2) }])
      .jpeg({ quality: 88 })
      .toBuffer();
    return new Uint8Array(saida);
  }

  const [s, t, site] = await Promise.all([selo(conteudo.aba), titulo(conteudo.titulo), texto('LEIA EM ARENAVALE.COM.BR', PRATA, 36, false, W, 4)]);
  const altLogo = 120;
  const largLogo = Math.round((altLogo * 591) / 266);
  const marca = await sharp(await logo()).resize(largLogo, altLogo).png().toBuffer();

  const topoSelo = TOPO;
  const topoTitulo = topoSelo + s.h + 28;
  const topoLogo = PE - altLogo;
  const topoSite = topoLogo - 24 - site.h;
  // A foto ocupa o espaço que sobra entre o título e o endereço do site.
  const topoFoto = topoTitulo + t.h + 48;
  const altFoto = Math.max(200, topoSite - 48 - topoFoto);
  const frente = await sharp(fonte).resize(W, altFoto, { fit: 'inside' }).toBuffer();
  const { width = W, height = altFoto } = await sharp(frente).metadata();

  const saida = await sharp(fundo)
    .composite([
      { input: s.png, left: Math.round((W - s.w) / 2), top: topoSelo },
      { input: t.png, left: Math.round((W - t.w) / 2), top: topoTitulo },
      { input: frente, left: Math.round((W - width) / 2), top: topoFoto + Math.round((altFoto - height) / 2) },
      { input: site.png, left: Math.round((W - site.w) / 2), top: topoSite },
      { input: marca, left: Math.round((W - largLogo) / 2), top: topoLogo },
    ])
    .jpeg({ quality: 88 })
    .toBuffer();
  return new Uint8Array(saida);
}
