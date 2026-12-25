import { linhasDoTexto } from './lista';

/** Lê a lista no próprio aparelho: o arquivo, com os CPFs, nunca é enviado nem guardado. */
export const TIPOS_DE_LISTA = '.xlsx,.docx,.pdf,.csv,.txt';
const LIMITE = 5 * 1024 * 1024;
const LIMITE_ABERTO = 30 * 1024 * 1024;

/** Erro com texto pronto para a tela. */
export class ErroDaLista extends Error {}

export async function lerArquivo(arquivo: File): Promise<string[][]> {
  if (arquivo.size > LIMITE) throw new ErroDaLista('O arquivo passa de 5 MB. Envie só a lista de atletas, sem fotos.');
  const tipo = arquivo.name.toLowerCase().split('.').pop() ?? '';
  if (tipo === 'xls') throw new ErroDaLista('Este Excel é de um formato antigo. Abra o arquivo, use Salvar como, escolha .xlsx e envie de novo.');
  if (tipo === 'doc') throw new ErroDaLista('Este Word é de um formato antigo. Abra o arquivo, use Salvar como, escolha .docx e envie de novo.');
  if (/^(jpe?g|png|webp|heic|gif)$/.test(tipo)) throw new ErroDaLista('Foto não dá para ler. Envie Excel, Word, PDF ou texto, ou cole a lista.');
  if (!['xlsx', 'docx', 'pdf', 'csv', 'txt'].includes(tipo)) throw new ErroDaLista('Envie um arquivo de Excel, Word, PDF ou texto.');
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  try {
    if (tipo === 'xlsx') return await lerExcel(bytes);
    if (tipo === 'docx') return await lerWord(bytes);
    if (tipo === 'pdf') return await lerPdf(bytes);
    return linhasDoTexto(decodificar(bytes));
  } catch (e) {
    if (e instanceof ErroDaLista) throw e;
    if ((e as Error)?.name === 'PasswordException') throw new ErroDaLista('Este PDF tem senha. Envie um sem senha ou cole a lista.');
    throw new ErroDaLista('Não consegui abrir este arquivo. Salve de novo ou cole a lista.');
  }
}

/** O Excel brasileiro salva CSV sem ser em UTF-8. */
function decodificar(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

async function abrirPacote(bytes: Uint8Array, querido: RegExp): Promise<Record<string, Document>> {
  const { unzipSync, strFromU8 } = await import('fflate');
  let total = 0;
  const partes = unzipSync(bytes, {
    filter: (f) => {
      if (!querido.test(f.name)) return false;
      total += f.originalSize;
      if (total > LIMITE_ABERTO) throw new ErroDaLista('O arquivo é grande demais. Envie só a lista de atletas.');
      return true;
    },
  });
  return Object.fromEntries(Object.entries(partes).map(([nome, b]) => [nome, new DOMParser().parseFromString(strFromU8(b), 'application/xml')]));
}

const marcas = (no: Document | Element, nome: string) => Array.from(no.getElementsByTagNameNS('*', nome));
const textos = (no: Element) => marcas(no, 't').filter((t) => (t.parentNode as Element).localName !== 'rPh').map((t) => t.textContent ?? '').join('');

async function lerExcel(bytes: Uint8Array): Promise<string[][]> {
  const pacote = await abrirPacote(bytes, /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/i);
  const comuns = pacote['xl/sharedStrings.xml'] ? marcas(pacote['xl/sharedStrings.xml'], 'si').map(textos) : [];
  const folhas = Object.keys(pacote)
    .filter((n) => /worksheets/i.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
    .map((n) => marcas(pacote[n], 'row').map((linha) => lerLinhaExcel(linha, comuns)));
  // A primeira folha que tem alguma coisa: as outras podem ser de outro time.
  return folhas.find((f) => f.some((l) => l.some((c) => c.trim()))) ?? [];
}

function lerLinhaExcel(linha: Element, comuns: string[]): string[] {
  const celulas: string[] = [];
  marcas(linha, 'c').forEach((c, i) => {
    const letras = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
    const coluna = letras ? [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : i;
    if (coluna > 200) return;
    const tipo = c.getAttribute('t');
    const valor = marcas(c, 'v')[0]?.textContent ?? '';
    // Número grande pode vir como 5.2998224725E10.
    const numero = valor !== '' && Number.isFinite(Number(valor)) ? String(Number(valor)) : valor;
    celulas[coluna] = tipo === 's' ? (comuns[Number(valor)] ?? '') : tipo === 'inlineStr' ? textos(c) : tipo === 'str' ? valor : tipo === 'e' ? '' : numero;
  });
  return Array.from(celulas, (c) => c ?? '');
}

async function lerWord(bytes: Uint8Array): Promise<string[][]> {
  const doc = (await abrirPacote(bytes, /^word\/document\.xml$/i))['word/document.xml'];
  if (!doc) throw new ErroDaLista('Não consegui abrir este arquivo. Salve de novo ou cole a lista.');
  const linhas: string[][] = [];
  const dentroDe = (no: Element, nome: string) => {
    for (let p = no.parentElement; p; p = p.parentElement) if (p.localName === nome) return true;
    return false;
  };
  for (const no of marcas(doc, '*')) {
    if (no.localName === 'tr') linhas.push(marcas(no, 'tc').map((tc) => marcas(tc, 'p').map((p) => textoWord(p).replace(/\n/g, ' ')).join(' ')));
    else if (no.localName === 'p' && !dentroDe(no, 'tr')) linhas.push(...linhasDoTexto(textoWord(no)));
  }
  return linhas;
}

function textoWord(p: Element): string {
  return marcas(p, '*')
    .map((n) => (n.localName === 't' ? (n.textContent ?? '') : n.localName === 'tab' && n.parentElement?.localName === 'r' ? '\t' : n.localName === 'br' ? '\n' : ''))
    .join('');
}

async function lerPdf(bytes: Uint8Array): Promise<string[][]> {
  const { extractTextItems } = await import('unpdf');
  const { items } = await extractTextItems(bytes);
  const linhas = items.flatMap((pagina) => juntarLinhas(pagina.map((i) => ({ texto: i.str, x: i.x, y: i.y, largura: i.width, altura: i.height || i.fontSize }))));
  if (!linhas.some((l) => l.some((c) => c.trim()))) throw new ErroDaLista('Este PDF é uma imagem escaneada, sem texto para ler. Envie em Excel ou cole a lista.');
  return linhas;
}

type Pedaco = { texto: string; x: number; y: number; largura: number; altura: number };

/** O PDF guarda pedaços soltos com a posição: junta os da mesma altura e separa em células onde há um vão grande. */
export function juntarLinhas(pedacos: Pedaco[]): string[][] {
  const linhas: Pedaco[][] = [];
  for (const p of pedacos.filter((x) => x.texto.trim()).sort((a, b) => b.y - a.y)) {
    const atual = linhas.at(-1);
    if (atual && Math.abs(atual[0].y - p.y) < Math.max(p.altura, 6) * 0.5) atual.push(p);
    else linhas.push([p]);
  }
  return linhas.map((linha) => {
    linha.sort((a, b) => a.x - b.x);
    let texto = '';
    linha.forEach((p, i) => {
      const antes = linha[i - 1];
      const vao = antes ? p.x - (antes.x + antes.largura) : 0;
      texto += (i === 0 ? '' : vao > Math.max(p.altura, 6) * 1.2 ? ' ; ' : vao > 1 ? ' ' : '') + p.texto;
    });
    // Uma célula só: no PDF as colunas não são confiáveis, vale a leitura linha a linha.
    return [texto];
  });
}
