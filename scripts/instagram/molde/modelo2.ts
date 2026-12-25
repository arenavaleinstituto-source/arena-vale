import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Molde do "modelo 2" (prévias aprovadas pelo dono em 24/12/2026: capa-v3 e feed-v2).
 * Devolve a página pronta; quem fotografa é o Edge (scripts/instagram/edge.ts).
 * Story e capa do Reels: 1080x1920, tudo entre y=260 e y=1660. Feed: 1080x1350.
 */
export type DadosModelo2 = {
  aba: 'arena' | 'mundo';
  parte1: string;
  parte2: string;
  apoio: string;
  pe: string;
  /** Caminho da foto no computador. */
  fotoArquivo: string;
};

export type Formato = 'story' | 'feed';

const PASTA = path.join(process.cwd(), 'scripts', 'instagram', 'molde');
const url = (arquivo: string) => pathToFileURL(arquivo).href;

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** CAIXA ALTA, "Society" no lugar de "Futebol 7" e escapado. */
const texto = (t: string) => escapar(t.replace(/futebol\s*7/gi, 'Society').replace(/\s+/g, ' ').trim().toLocaleUpperCase('pt-BR'));

function tamanhoParte1(t: string, formato: Formato): number {
  const n = t.length;
  if (n <= 9) return formato === 'feed' ? 176 : 190;
  if (n <= 12) return 150;
  if (n <= 16) return 120;
  return 96;
}

function tamanhoParte2(t: string): number {
  const n = t.length;
  if (n <= 16) return 82;
  if (n <= 22) return 68;
  return 56;
}

/** Posições de cada formato, copiadas das prévias aprovadas. */
const LUGAR = {
  story: { h: 1920, feixe: -500, foto: 560, mascara: '0,#000 24%,#000 50%,transparent 64%', sombra: [1150, 1420, 1600], canto: 190, chamada: 290, sub: 1268, filete: 1330, leia: 1376, logo: 1452, altLogo: 124, slogan: 1600 },
  feed: { h: 1350, feixe: -700, foto: 350, mascara: '0,#000 16%,#000 40%,transparent 52%', sombra: [860, 1060, 1200], canto: 40, chamada: 84, sub: 958, filete: 1016, leia: 1056, logo: 1112, altLogo: 108, slogan: 1240 },
} as const;

/**
 * Roda no Edge depois das letras carregarem (scripts/instagram/edge.ts): diminui a letra até o título
 * caber inteiro, sem cortar palavra. Devolve o aviso se nem na menor letra couber.
 */
const ALTURA_TITULO = 440;
const AJUSTAR = `window.__ajustar = () => {
  const bloco = document.querySelector('.titulo'), t1 = document.querySelector('.t1'), t2 = document.querySelector('.t2');
  const tam = (e) => parseFloat(getComputedStyle(e).fontSize);
  while (t1.scrollWidth > t1.clientWidth && tam(t1) > 64) t1.style.fontSize = (tam(t1) - 2) + 'px';
  if (t1.scrollWidth > t1.clientWidth) return 'A primeira parte do título não cabe na arte. Encurte-a.';
  while (t2 && bloco.offsetHeight > ${ALTURA_TITULO} && tam(t2) > 40) t2.style.fontSize = (tam(t2) - 2) + 'px';
  if (bloco.offsetHeight > ${ALTURA_TITULO}) return 'O título não cabe na arte. Encurte a segunda parte.';
  return '';
};`;

export function htmlModelo2(d: DadosModelo2, formato: Formato): string {
  const L = LUGAR[formato];
  const p1 = texto(d.parte1);
  const p2 = texto(d.parte2);
  const selo = d.aba === 'mundo' ? 'ESPORTE MUNDIAL' : 'NOTÍCIAS DO VALE';
  const fonte = (nome: string, arquivo: string, peso: string) =>
    `@font-face{font-family:'${nome}';src:url('${url(path.join(PASTA, 'fontes', arquivo))}');font-weight:${peso}}`;
  // Linha única que nunca passa da moldura (940px), com reticências só como última defesa.
  const linha = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:940px;left:70px;right:70px;margin:0 auto';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${fonte('Anton', 'Anton-Regular.ttf', '400')}
${fonte('Cinzel', 'Cinzel-Variavel.ttf', '400 900')}
${fonte('Montserrat', 'Montserrat-Variavel.ttf', '100 900')}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:${L.h}px;overflow:hidden;background:#080A12}
.c{position:relative;width:1080px;height:${L.h}px;overflow:hidden;background:radial-gradient(ellipse 70% 40% at 50% 50%,#1E222E 0%,#0A0C14 60%,#080A12 100%)}
.feixe{position:absolute;width:260px;height:2600px;top:${L.feixe}px;transform:rotate(28deg);background:linear-gradient(90deg,transparent,rgba(113,9,18,.85),transparent);filter:blur(6px)}
.f1{right:-60px}.f2{right:-260px;width:120px;opacity:.7}.f3{right:180px;width:40px;opacity:.45}
.foto{position:absolute;left:0;top:${L.foto}px;width:1080px;height:1521px;background:url('${url(d.fotoArquivo)}') center top/cover;-webkit-mask-image:linear-gradient(180deg,transparent ${L.mascara})}
.sombra{position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,10,18,0) 0,rgba(8,10,18,0) ${L.sombra[0]}px,rgba(8,10,18,.92) ${L.sombra[1]}px,#080A12 ${L.sombra[2]}px)}
.canto{position:absolute;width:90px;height:90px;border:4px solid #8a8d96}
.c1{left:70px;top:${L.canto}px;border-right:0;border-bottom:0}
.c2{right:70px;top:${L.canto}px;border-left:0;border-bottom:0;border-color:#ED0C1C}
.c3{left:70px;bottom:${L.canto}px;border-right:0;border-top:0;border-color:#ED0C1C}
.c4{right:70px;bottom:${L.canto}px;border-left:0;border-top:0}
/* Borda fina ligando os quatro cantos (só no Story, pedido do proprietário em 25/12/2026). */
.borda{position:absolute;left:70px;right:70px;top:${L.canto}px;bottom:${L.canto}px;border:2px solid rgba(183,184,188,.45)}
.chamada{position:absolute;top:${L.chamada}px;left:50%;transform:translateX(-50%);background:#ED0C1C;color:#fff;font:700 34px/1 Montserrat;letter-spacing:.22em;padding:16px 26px 16px 34px;white-space:nowrap}
.titulo{position:absolute;top:${L.chamada + 76}px;left:70px;right:70px;text-align:center}
.t1{color:#fff;font:400 ${tamanhoParte1(p1, formato)}px/1.1 Anton;letter-spacing:.01em;text-shadow:0 6px 30px rgba(0,0,0,.6);white-space:nowrap;overflow:hidden}
.t2{margin-top:12px;color:#ED0C1C;font:900 ${tamanhoParte2(p2)}px/1.15 Cinzel;letter-spacing:.04em;text-shadow:0 4px 24px rgba(0,0,0,.8)}
.sub{position:absolute;top:${L.sub}px;text-align:center;color:#fff;font:700 38px/1.1 Montserrat;letter-spacing:.16em;text-shadow:0 3px 18px rgba(0,0,0,.9);${linha}}
.filete{position:absolute;top:${L.filete}px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:22px}
.filete i{display:block;width:150px;height:3px;background:#ED0C1C}
.filete b{display:block;width:16px;height:16px;background:#ED0C1C;transform:rotate(45deg)}
.leia{position:absolute;top:${L.leia}px;width:100%;text-align:center;color:#B7B8BC;font:600 21px/1 Montserrat;letter-spacing:.26em}
.logo{position:absolute;top:${L.logo}px;left:50%;transform:translateX(-50%);height:${L.altLogo}px}
.slogan{position:absolute;top:${L.slogan}px;width:100%;text-align:center;color:#B7B8BC;font:600 26px/1 Montserrat;letter-spacing:.42em}
</style></head><body><div class="c">
<div class="feixe f1"></div><div class="feixe f2"></div><div class="feixe f3"></div>
<div class="foto"></div><div class="sombra"></div>
${formato === 'story' ? '<div class="borda"></div>' : ''}<div class="canto c1"></div><div class="canto c2"></div><div class="canto c3"></div><div class="canto c4"></div>
<div class="chamada">${selo}</div>
<div class="titulo"><div class="t1">${p1}</div>${p2 ? `<div class="t2">${p2}</div>` : ''}</div>
${d.apoio.trim() ? `<div class="sub">${texto(d.apoio)}</div>` : ''}
<div class="filete"><i></i><b></b><i></i></div>
<div class="leia">${escapar(d.pe)}</div>
<img class="logo" src="${url(path.join(PASTA, 'logo-prata.png'))}">
<div class="slogan">O PALCO DO ESPORTE É AQUI.</div>
</div><script>${AJUSTAR}</script></body></html>`;
}
