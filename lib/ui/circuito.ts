/**
 * Arte "circuito" da seção Modalidades: geometria pura (sem DOM, sem canvas).
 *
 * Tudo é calculado em "unidades de arte" de um layout fixo (largo 1600×900 para
 * telas largas, alto 1080×1920 para celular); o componente só escala para o
 * tamanho real. As trilhas saem de um sorteio com semente, então o desenho é
 * sempre o mesmo e o servidor e o navegador concordam nas posições.
 */
import type { Icone } from './icones-modalidades';

export type Ponto = [number, number];

export interface ModalidadeArte {
  nome: string;
  icone: Icone;
}

/** Ordem horária, começando no topo da elipse. */
export const ARTE_MODALIDADES: readonly ModalidadeArte[] = [
  { nome: 'Futebol', icone: 'futebol' },
  { nome: 'Basquete', icone: 'basquete' },
  { nome: 'Boxe', icone: 'boxe' },
  { nome: 'Natação', icone: 'natacao' },
  { nome: 'Futsal', icone: 'futsal' },
  { nome: 'Judô', icone: 'judo' },
  { nome: 'Vôlei', icone: 'volei' },
  { nome: 'Handebol', icone: 'handebol' },
  { nome: 'Futebol Society', icone: 'society' },
  { nome: 'Vôlei de praia', icone: 'voleiPraia' },
  { nome: 'Tênis', icone: 'tenis' },
];

export type NomeLayout = 'largo' | 'alto';

export interface Layout {
  /** Tamanho da arte, em unidades. */
  w: number;
  h: number;
  /** Centro e raios da elipse onde ficam as bandeirinhas. */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Largura de uma bandeirinha (hexágono). */
  selo: number;
  /** Largura da logo e altura do centro do bloco logo + frase. */
  logo: number;
  marcaY: number;
  /** Raio (x, y) onde começam as trilhas que saem do centro. */
  inicioX: number;
  inicioY: number;
}

export const LAYOUTS: Record<NomeLayout, Layout> = {
  largo: { w: 1600, h: 900, cx: 800, cy: 440, rx: 620, ry: 310, selo: 150, logo: 440, marcaY: 450, inicioX: 300, inicioY: 175 },
  alto: { w: 1080, h: 1920, cx: 540, cy: 940, rx: 400, ry: 752, selo: 184, logo: 520, marcaY: 960, inicioX: 300, inicioY: 260 },
};

/**
 * Posições das bandeirinhas, já calculadas e arredondadas (simétricas). Ficam fixas
 * para o servidor e o navegador escreverem exatamente o mesmo HTML: recalcular com
 * seno/cosseno em cada lado dá diferenças de décimos e quebra a hidratação.
 * O teste confere que batem com `posicoesNaElipse` para cada layout.
 */
export const POSICOES_SELOS: Record<NomeLayout, readonly Ponto[]> = {
  largo: [[800, 130], [1070, 161], [1319, 271], [1406, 507], [1200, 677], [936, 742], [664, 742], [400, 677], [194, 507], [281, 271], [530, 161]],
  alto: [[540, 188], [803, 374], [917, 690], [937, 1025], [874, 1354], [694, 1634], [386, 1634], [206, 1354], [143, 1025], [163, 690], [277, 374]],
};

/** Sorteio reproduzível (mulberry32): mesma semente, mesma sequência em [0, 1). */
export function criarSorteio(semente: number): () => number {
  let s = semente | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `n` pontos na elipse, a partir do topo, em sentido horário, com arcos iguais entre eles. */
export function posicoesNaElipse(n: number, cx: number, cy: number, rx: number, ry: number): { x: number; y: number }[] {
  const AMOSTRAS = 4000;
  const pts: Ponto[] = [];
  for (let k = 0; k <= AMOSTRAS; k++) {
    const t = (k / AMOSTRAS) * Math.PI * 2;
    pts.push([cx + rx * Math.sin(t), cy - ry * Math.cos(t)]);
  }
  const acc = [0];
  for (let k = 1; k <= AMOSTRAS; k++) acc.push(acc[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const total = acc[AMOSTRAS];
  const saida: { x: number; y: number }[] = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const alvo = (total * i) / n;
    while (acc[k] < alvo) k++;
    saida.push({ x: pts[k][0], y: pts[k][1] });
  }
  return saida;
}

export function comprimento(pts: readonly Ponto[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return total;
}

/** O ponto a `s` unidades do início do caminho (preso às pontas). */
export function pontoNaTrilha(pts: readonly Ponto[], s: number): Ponto {
  if (s <= 0) return [pts[0][0], pts[0][1]];
  let resto = s;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const d = Math.hypot(bx - ax, by - ay);
    if (resto <= d) {
      const f = d === 0 ? 0 : resto / d;
      return [ax + (bx - ax) * f, ay + (by - ay) * f];
    }
    resto -= d;
  }
  const ult = pts[pts.length - 1];
  return [ult[0], ult[1]];
}

/** O pedaço do caminho entre as distâncias `a` e `b` (com as quinas no meio). Vazio se não houver. */
export function trechoDaTrilha(pts: readonly Ponto[], a: number, b: number): Ponto[] {
  const total = comprimento(pts);
  const ini = Math.max(0, a), fim = Math.min(total, b);
  if (fim <= ini) return [];
  const saida: Ponto[] = [pontoNaTrilha(pts, ini)];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc > ini && acc < fim) saida.push([pts[i][0], pts[i][1]]);
  }
  saida.push(pontoNaTrilha(pts, fim));
  return saida;
}

export interface Trilha {
  pts: Ponto[];
  len: number;
  /** Bandeirinha onde o conector termina. */
  selo?: number;
  /** Trilha mais grossa e brilhante (só nas que saem do centro). */
  forte?: boolean;
}

export interface Circuito {
  layout: Layout;
  selos: { x: number; y: number }[];
  chips: { x: number; y: number; w: number; h: number }[];
  fundo: Trilha[];
  radiais: Trilha[];
  conectores: Trilha[];
  faiscas: { x: number; y: number; r: number; alpha: number; vermelha: boolean }[];
}

const DIRECOES: Ponto[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([a, b]) => {
  const n = Math.hypot(a, b);
  return [a / n, b / n];
});
const direcaoMaisProxima = (dx: number, dy: number) => (((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8);

const trilha = (pts: Ponto[], extra: Partial<Trilha> = {}): Trilha => ({ pts, len: comprimento(pts), ...extra });

/** Gera o desenho inteiro do circuito para um layout. */
export function gerarCircuito(nome: NomeLayout, semente = 20261210): Circuito {
  const L = LAYOUTS[nome];
  const sorteio = criarSorteio(semente);
  const escolher = <T,>(lista: readonly T[]) => lista[Math.floor(sorteio() * lista.length)];
  // Densidade proporcional à área (referência: o layout alto).
  const fator = (L.w * L.h) / (1080 * 1920);
  const qtd = (n: number) => Math.round(n * fator);
  const dentro = (x: number, y: number) => x > -30 && x < L.w + 30 && y > -30 && y < L.h + 30;

  const selos = POSICOES_SELOS[nome].map(([x, y]) => ({ x, y }));

  const chips = Array.from({ length: qtd(70) }, () => ({
    x: sorteio() * L.w, y: sorteio() * L.h, w: 30 + sorteio() * 70, h: 18 + sorteio() * 50,
  }));

  // Malha fina de fundo
  const fundo: Trilha[] = [];
  for (let i = 0; i < qtd(320); i++) {
    let x = Math.round((sorteio() * L.w) / 16) * 16, y = Math.round((sorteio() * L.h) / 16) * 16;
    let d = escolher([0, 2, 4, 6]);
    const pts: Ponto[] = [[x, y]];
    const passos = 3 + Math.floor(sorteio() * 5);
    for (let k = 0; k < passos; k++) {
      const len = 16 * (2 + Math.floor(sorteio() * 5));
      x += DIRECOES[d][0] * len; y += DIRECOES[d][1] * len;
      pts.push([x, y]);
      if (!dentro(x, y)) break;
      if (sorteio() < 0.55) d = (d + escolher([1, -1]) + 8) % 8;
    }
    fundo.push(trilha(pts));
  }

  // Trilhas que saem do centro para as bordas
  const radiais: Trilha[] = [];
  const nRadiais = Math.round(120 * Math.sqrt(fator));
  for (let i = 0; i < nRadiais; i++) {
    const a = (i / nRadiais) * Math.PI * 2 + sorteio() * 0.03;
    let x = L.cx + Math.cos(a) * (L.inicioX + sorteio() * 40);
    let y = L.marcaY + Math.sin(a) * (L.inicioY + sorteio() * 40);
    let d = direcaoMaisProxima(Math.cos(a), Math.sin(a));
    const pts: Ponto[] = [[x, y]];
    for (let k = 0; k < 9; k++) {
      const len = 18 * (2 + Math.floor(sorteio() * 5));
      x += DIRECOES[d][0] * len; y += DIRECOES[d][1] * len;
      pts.push([x, y]);
      if (!dentro(x, y)) break;
      d = sorteio() < 0.4 ? (d + escolher([1, -1]) + 8) % 8 : direcaoMaisProxima(x - L.cx, y - L.marcaY);
    }
    radiais.push(trilha(pts, { forte: sorteio() < 0.35 }));
  }

  // Barramento triplo do centro até cada bandeirinha: um trecho diagonal e outro reto
  const conectores: Trilha[] = [];
  selos.forEach(({ x, y }, i) => {
    const a = Math.atan2(y - L.marcaY, x - L.cx);
    const nx = -Math.sin(a), ny = Math.cos(a);
    const recuo = L.selo * 0.52;
    for (const off of [-12, 0, 12]) {
      const sx = L.cx + Math.cos(a) * L.inicioX * 0.95 + nx * off;
      const sy = L.marcaY + Math.sin(a) * L.inicioY * 0.95 + ny * off;
      const ex = x - Math.cos(a) * recuo + nx * off;
      const ey = y - Math.sin(a) * recuo + ny * off;
      const dx = ex - sx, dy = ey - sy;
      const m = Math.min(Math.abs(dx), Math.abs(dy));
      const meio: Ponto = [sx + Math.sign(dx) * m, sy + Math.sign(dy) * m];
      conectores.push(trilha([[sx, sy], meio, [ex, ey]], { selo: i }));
    }
  });

  const faiscas = Array.from({ length: qtd(160) }, () => ({
    x: sorteio() * L.w, y: sorteio() * L.h, r: 0.8 + sorteio() * 2.2, alpha: 0.4 + sorteio() * 0.6, vermelha: sorteio() < 0.12,
  }));

  return { layout: L, selos, chips, fundo, radiais, conectores, faiscas };
}
