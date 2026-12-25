import { cpfValido, formatarCpf, soDigitos } from './cpf';

/** Atleta lido de uma lista (planilha, documento ou texto colado). CPF já no formato 000.000.000-00 quando completo. */
export type AtletaLido = { nome: string; cpf: string; numero: number | null; posicao: string | null };

export type SituacaoLida = 'pronto' | 'sem-nome' | 'cpf-invalido' | 'repetido' | 'ja-no-time';

type Colunas = { nome: number; cpf: number; numero: number; posicao: number };

const limpo = (v: string | undefined) => (v ?? '').replace(/[\s\u00a0\u200b-\u200f\u2060\ufeff]+/g, ' ').trim();
const semAcento = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Título ou rótulo solto, que não é atleta. */
const TITULO = /^(lista|relacao|time|equipe|elenco|atletas?|jogador(es)?|nomes?|cpfs?|campeonato|copa|torneio|categoria|modalidade|capitao|tecnico|telefone|contato|total|n[o°º.]*|data)\b/;

/** Planilha tira o zero da frente do CPF: devolve se, com ele, o número fecha. */
function completarCpf(v: string): string {
  const d = soDigitos(v);
  if (d.length >= 8 && d.length < 11 && cpfValido(d.padStart(11, '0'))) return d.padStart(11, '0');
  return d;
}
const mostrarCpf = (d: string) => (d.length <= 11 ? formatarCpf(d) : d);

function lerNumero(v: string): number | null {
  const m = limpo(v).match(/^\D{0,4}(\d{1,2})(?:[.,]0+)?$/);
  return m ? Number(m[1]) : null;
}

function acharColunas(linha: string[]): Colunas | null {
  const c = linha.map((x) => semAcento(limpo(x)));
  const cpf = c.findIndex((x) => /\bcpf\b/.test(x) && x.length <= 30);
  const nome = c.findIndex((x, i) => i !== cpf && /^(nome|atleta|jogador)/.test(x) && x.length <= 40);
  if (cpf < 0 || nome < 0) return null;
  // Rótulos com o valor junto ("Nome: João" | "CPF: 529...") não são cabeçalho.
  if (linha.some((x) => soDigitos(x).length >= 8)) return null;
  const outra = (re: RegExp) => c.findIndex((x, i) => i !== cpf && i !== nome && re.test(x));
  return { cpf, nome, numero: outra(/camisa|^num|^n[o°º.]*$/), posicao: outra(/^posi/) };
}

/** Acha o CPF no meio do texto. Prefere um que feche a conta (telefone também tem 11 números). */
function acharCpf(texto: string): { trecho: string; digitos: string } | null {
  const achados = [...texto.matchAll(/(?<!\d)\d{3}[. ]?\d{3}[. ]?\d{3}[-–./ ]{0,3}\d{2}(?!\d)/g)].map((m) => m[0]);
  const valido = achados.find((a) => cpfValido(a));
  if (valido) return { trecho: valido, digitos: soDigitos(valido) };
  const curto = [...texto.matchAll(/(?<!\d)\d{8,10}(?!\d)/g)].map((m) => m[0]).find((a) => completarCpf(a).length === 11);
  if (curto) return { trecho: curto, digitos: completarCpf(curto) };
  const rotulado = texto.match(/cpf\D{0,6}(\d[\d.\-– ]{3,}\d)/i)?.[1];
  const trecho = rotulado ?? achados[0] ?? texto.match(/(?<!\d)\d{3}\.\d{3}\.\d{2,3}(?:-\d{0,3})?(?!\d)/)?.[0] ?? texto.match(/(?<!\d)\d{9,12}(?!\d)/)?.[0];
  return trecho ? { trecho, digitos: soDigitos(trecho) } : null;
}

/** Lê uma linha solta: "1. João da Silva - 529.982.247-25 - camisa 10". */
function lerTexto(texto: string): AtletaLido | null {
  const cpf = acharCpf(texto);
  let resto = cpf ? texto.replace(cpf.trecho, ' ; ') : texto;
  const camisa = resto.match(/camisa\s*(?:n[º°o.]*\s*)?[:#-]?\s*(\d{1,2})(?!\d)/i);
  if (camisa) resto = resto.replace(camisa[0], ' ; ');
  const partes = resto
    .replace(/\b(c\.?p\.?f\.?|nome completo|nome|atleta|jogador)\b\s*[:.]?/gi, ' ; ')
    .split(/[;,|\t:()]|\s[-–—]\s|\s[-–—]|[-–—]\s/)
    .map((p) => limpo(p.replace(/\S*\d\S*/g, ' ').replace(/^[^\p{L}]+|[^\p{L}.]+$/gu, '')));
  const nome = partes.find((p) => (p.match(/\p{L}/gu) ?? []).length >= 2) ?? '';
  if (!cpf && !nome) return null;
  return { nome, cpf: cpf ? mostrarCpf(cpf.digitos) : '', numero: camisa ? Number(camisa[1]) : null, posicao: null };
}

/**
 * Transforma linhas (cada uma com suas células) em atletas. Com cabeçalho de NOME e
 * CPF, usa as colunas; sem ele, procura o CPF em cada linha. Linha com jeito de
 * atleta e sem CPF também volta, para a pessoa completar: nada some em silêncio.
 */
export function lerLinhas(linhas: string[][]): AtletaLido[] {
  const lidos: AtletaLido[] = [];
  let colunas: Colunas | null = null;
  /** Nome sozinho na linha: o CPF pode vir na linha de baixo. */
  let esperandoCpf: AtletaLido | null = null;

  for (const linha of linhas) {
    const celulas = linha.map(limpo);
    const cheias = celulas.filter(Boolean);
    if (cheias.length === 0) continue;
    const cabecalho = acharColunas(celulas);
    // No PDF, o cabeçalho vem todo junto ("Nº ; Nome completo ; CPF"): não dá colunas, mas separa o título dos atletas.
    const junto = celulas.length === 1 && !/\d/.test(celulas[0]) && /\b(nome|atleta|jogador)/.test(semAcento(celulas[0])) && /\bcpf\b/i.test(celulas[0]);
    if (cabecalho || junto) {
      if (cabecalho) colunas = cabecalho;
      // Acima do cabeçalho, linha sem CPF é o título da planilha (nome do time, por exemplo).
      lidos.splice(0, lidos.length, ...lidos.filter((a) => a.cpf));
      esperandoCpf = null;
      continue;
    }
    if (colunas && celulas.length > 1) {
      const nome = celulas[colunas.nome] ?? '';
      const cpf = completarCpf(celulas[colunas.cpf] ?? '');
      if (!nome && !cpf) continue;
      if (!cpf && cheias.length === 1 && TITULO.test(semAcento(nome))) continue;
      lidos.push({
        nome,
        cpf: mostrarCpf(cpf),
        numero: colunas.numero >= 0 ? lerNumero(celulas[colunas.numero] ?? '') : null,
        posicao: (colunas.posicao >= 0 && celulas[colunas.posicao]) || null,
      });
      esperandoCpf = null;
      continue;
    }
    const texto = cheias.join(' ; ');
    const a = lerTexto(texto);
    if (!a) continue;
    if (a.cpf && !a.nome && esperandoCpf) {
      esperandoCpf.cpf = a.cpf;
      esperandoCpf.numero ??= a.numero;
      esperandoCpf = null;
      continue;
    }
    if (!a.cpf && TITULO.test(semAcento(texto).replace(/^[^a-z]+/, '')) && !/^\W*(nome|atleta|jogador)\b[^:]*:/i.test(texto)) continue;
    lidos.push(a);
    esperandoCpf = a.cpf ? null : a;
  }
  return lidos;
}

/** Texto colado ou arquivo de texto: descobre se as colunas são separadas por ; ou tab ou vírgula. */
export function linhasDoTexto(texto: string): string[][] {
  const linhas = texto.replace(/\r\n?/g, '\n').split('\n');
  const separador = [';', '\t', ','].find((s) => linhas.some((l) => acharColunas(separar(l, s))));
  return linhas.map((l) => (separador ? separar(l, separador) : [l]));
}

function separar(linha: string, separador: string): string[] {
  const celulas: string[] = [];
  let atual = '';
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') atual += linha[++i];
      else aspas = !aspas;
    } else if (c === separador && !aspas) {
      celulas.push(atual);
      atual = '';
    } else atual += c;
  }
  return [...celulas, atual];
}

/** Situação de cada atleta, na ordem. O primeiro de um CPF repetido vale; os seguintes são "repetido". */
export function conferirLista(lista: Pick<AtletaLido, 'nome' | 'cpf'>[], cpfsNoElenco: Iterable<string>): SituacaoLida[] {
  const noElenco = new Set([...cpfsNoElenco].map(soDigitos));
  const vistos = new Set<string>();
  return lista.map((a) => {
    const cpf = soDigitos(a.cpf);
    if (!cpfValido(cpf)) return 'cpf-invalido';
    if (vistos.has(cpf)) return 'repetido';
    vistos.add(cpf);
    if (noElenco.has(cpf)) return 'ja-no-time';
    return (a.nome.match(/\p{L}/gu) ?? []).length < 2 ? 'sem-nome' : 'pronto';
  });
}
