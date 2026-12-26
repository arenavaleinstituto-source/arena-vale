import sharp from 'sharp';

type Cor = readonly [number, number, number];
type Linha = { y0: number; y1: number; fundo: Cor };

/** Cores das linhas, na ordem em que se repetem. `reforco` engrossa os textos cinza para não sumirem. */
const ESTILOS: readonly { fundo: Cor; texto: Cor; reforco: number }[] = [
  { fundo: [255, 255, 255], texto: [11, 11, 12], reforco: 1.8 },
  { fundo: [200, 10, 20], texto: [255, 255, 255], reforco: 2 },
  { fundo: [17, 17, 19], texto: [255, 255, 255], reforco: 1.8 },
];
/** Quantas linhas seguidas levam a mesma cor. */
const LINHAS_POR_COR = 2;
const DIVISORIA: Cor = [120, 120, 126];

export const brilho = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const distancia = (a: Cor, b: Cor) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
// Float32Array ordena números bem mais rápido que um array comum.
const quantil = (v: ArrayLike<number>, q: number) => Float32Array.from(v).sort()[Math.floor(v.length * q)];

/** Onde termina o cabeçalho (fundo escuro, encostado no topo). 0 quando não há. */
function fimDoCabecalho(px: Buffer, w: number, h: number): number {
  const escura = (y: number) => quantil(Array.from({ length: w }, (_, x) => brilho(px[(y * w + x) * 3], px[(y * w + x) * 3 + 1], px[(y * w + x) * 3 + 2])), 0.3) < 90;
  let y = 0;
  while (y < 4 && !escura(y)) y++; // borda clara fina no topo
  if (!escura(y)) return 0;
  while (y < h && escura(y)) y++;
  return y;
}

/**
 * Acha as linhas abaixo do cabeçalho. Entre uma e outra há um traço fino mais claro
 * ou, quando uma delas é branca, só a troca da cor de fundo.
 */
export function acharLinhas(px: Buffer, w: number, h: number): Linha[] {
  const inicio = fimDoCabecalho(px, w, h);
  // O texto é mais escuro que o fundo e ocupa a parte baixa: 70% já é a cor do fundo.
  const cor: Cor[] = Array.from({ length: h }, (_, y) => {
    const canal = (c: number) => quantil(Array.from({ length: w }, (_, x) => px[(y * w + x) * 3 + c]), 0.7);
    return [canal(0), canal(1), canal(2)] as const;
  });
  // As medidas acompanham o tamanho da imagem (a tabela costuma vir com 658 px de largura).
  const alturaMinima = Math.max(8, Math.round((w * 12) / 658));
  const vao = Math.max(3, Math.round((w * 4) / 658));
  // Nenhuma letra atravessa o limite entre duas linhas: ali quase toda a largura é clara.
  const semTexto = Array.from({ length: h }, (_, y) => {
    const baixo = quantil(Array.from({ length: w }, (_, x) => brilho(px[(y * w + x) * 3], px[(y * w + x) * 3 + 1], px[(y * w + x) * 3 + 2])), 0.19);
    return baixo > brilho(...cor[y]) * 0.88;
  });
  const em = (y: number) => cor[Math.min(h - 1, Math.max(inicio, y))];
  // Quanto a linha de pixels y é mais clara que as vizinhas, coluna por coluna. A mediana
  // só sobe quando o traço atravessa a tabela; o ruído da compressão se anula.
  const traco = (y: number) => {
    if (y - vao < inicio || y + vao >= h) return 0;
    const sobra = (c: number) =>
      quantil(Array.from({ length: w }, (_, x) => px[(y * w + x) * 3 + c] - Math.max(px[((y - vao) * w + x) * 3 + c], px[((y + vao) * w + x) * 3 + c])), 0.5);
    const canais = [sobra(0), sobra(1), sobra(2)];
    // Se algum canal escurece, é a transição entre duas cores, e não um traço.
    return Math.min(...canais) < -6 ? 0 : Math.max(...canais);
  };
  // O segundo termo marca o ponto exato da troca, e não o começo da transição.
  const troca = (y: number) => {
    const total = distancia(em(y - vao), em(y + vao));
    return total < 20 ? 0 : total + 2 * distancia(em(y - 1), em(y + 1));
  };

  const candidatos = (sinal: (y: number) => number, minimo: number) =>
    Array.from({ length: h - inicio }, (_, i) => inicio + i)
      .filter((y) => semTexto[y])
      .map((y) => ({ y, forca: sinal(y) }))
      .filter((p) => p.forca >= minimo)
      .sort((a, b) => b.forca - a.forca || a.y - b.y);
  // Traço nítido vale mais que troca de cor (que também reage ao lado de um traço);
  // traço fraco vale menos, porque pode ser sujeira da compressão.
  const tracos = candidatos(traco, 8);
  const sinais = [...tracos.filter((t) => t.forca >= 14), ...candidatos(troca, 20), ...tracos];

  // Do sinal mais confiável para o menos, sem deixar nenhuma linha mais baixa que o mínimo.
  const cortar = (minima: number) => {
    const limites = [inicio, h];
    for (const { y } of sinais) if (limites.every((l) => Math.abs(l - y) >= minima)) limites.push(y);
    return limites.sort((a, b) => a - b);
  };
  // As linhas têm quase todas a mesma altura: acha a típica e refaz sem aceitar linhas baixas demais.
  const primeira = cortar(alturaMinima);
  const tipica = quantil(primeira.slice(1).map((y, i) => y - primeira[i]), 0.5);
  const limites = cortar(Math.max(alturaMinima, tipica * 0.75));
  return limites.slice(1).map((y1, i) => {
    const y0 = limites[i];
    const meio = cor.slice(y0 + 3, y1 - 3);
    const canal = (c: number) => quantil(meio.map((m) => m[c]), 0.5);
    return { y0, y1, fundo: [canal(0), canal(1), canal(2)] as const };
  });
}

/** Tabela de verdade: várias linhas de altura parecida, claras e de fundo liso. */
export function pareceTabela(px: Buffer, w: number, linhas: Linha[]): boolean {
  if (linhas.length < 4) return false;
  const tipica = quantil(linhas.map((l) => l.y1 - l.y0), 0.5);
  return linhas.every((l) => {
    if (l.y1 - l.y0 > tipica * 2.5 || brilho(...l.fundo) < 110) return false;
    let lisos = 0;
    for (let i = l.y0 * w * 3; i < l.y1 * w * 3; i += 3) if (distancia([px[i], px[i + 1], px[i + 2]], l.fundo) < 30) lisos++;
    return lisos / ((l.y1 - l.y0) * w) > 0.5;
  });
}

/** Colunas de pixels que são divisória: mais claras que o fundo em quase todas as linhas coloridas. */
export function acharDivisorias(px: Buffer, w: number, linhas: Linha[]): boolean[] {
  const coloridas = linhas.filter((l) => brilho(...l.fundo) < 235);
  return Array.from({ length: w }, (_, x) => {
    let claros = 0;
    let total = 0;
    for (const l of coloridas) {
      const base = brilho(...l.fundo);
      for (let y = l.y0 + 3; y < l.y1 - 3; y++, total++) {
        const i = (y * w + x) * 3;
        if (brilho(px[i], px[i + 1], px[i + 2]) > base + (255 - base) * 0.4) claros++;
      }
    }
    return total > 0 && claros / total > 0.8;
  });
}

/**
 * Repinta a tabela da agenda com as cores da ARENA VALE: duas linhas brancas,
 * duas vermelhas e duas pretas, com um traço fino entre elas. O cabeçalho (fundo escuro, com o @ de quem fez a tabela) não é alterado.
 * Devolve null quando a imagem não parece uma tabela, para quem chama usar a original.
 */
export async function pintarTabela(bytes: Uint8Array): Promise<Uint8Array | null> {
  const { data: px, info } = await sharp(bytes).rotate().flatten({ background: '#ffffff' }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  if (channels !== 3) return null;

  const linhas = acharLinhas(px, w, h);
  if (!pareceTabela(px, w, linhas)) return null;
  const divisoria = acharDivisorias(px, w, linhas);

  const saida = Buffer.from(px);
  linhas.forEach((l, n) => {
    const { fundo, texto, reforco } = ESTILOS[Math.floor(n / LINHAS_POR_COR) % ESTILOS.length];
    const base = brilho(...l.fundo);
    for (let y = l.y0; y < l.y1; y++) {
      // Na beirada sobra um pouco da cor da linha vizinha: só o que é bem escuro é texto.
      const ruido = y - l.y0 < 3 || l.y1 - y <= 3 ? 0.4 : 0.08;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        const escuro = (base - brilho(px[i], px[i + 1], px[i + 2])) / base;
        const t = escuro < ruido ? 0 : Math.min(1, (escuro - 0.08) * reforco);
        for (let c = 0; c < 3; c++) saida[i + c] = divisoria[x] || (n > 0 && y === l.y0) ? DIVISORIA[c] : Math.round(fundo[c] + (texto[c] - fundo[c]) * t);
      }
    }
  });
  return new Uint8Array(await sharp(saida, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer());
}
