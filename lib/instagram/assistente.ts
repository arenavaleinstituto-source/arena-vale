/**
 * Regras do assistente do Instagram (spec 2026-12-24-agente-instagram-design.md).
 * Só contas e textos: nada aqui fala com o banco, o Instagram ou o computador.
 */

/** Postagens por dia, Story e feed somados (pedido do dono). */
export const LIMITE_DIA = 40;

/** 'site' publica só no site, sem Instagram (notícia sem foto nem vídeo, por exemplo). */
export type Destino = 'story' | 'feed' | 'os-dois' | 'site';

export const PE_COMPLETO = 'NOTÍCIA COMPLETA EM ARENAVALE.COM.BR';
export const PE_CURTO = 'ARENAVALE.COM.BR';
const LIMITE_LEGENDA = 2200;
const MAX_HASHTAGS = 30;

/** Quantas postagens ainda cabem hoje: as do assistente nas últimas 24 h e os Stories postados pelo botão do painel. */
export function vagasDoDia(postadosUltimas24h: number, storiesDoPainel24h: number): number {
  return Math.max(0, LIMITE_DIA - postadosUltimas24h - storiesDoPainel24h);
}

export function postagensDoDestino(d: Destino): number {
  return d === 'os-dois' ? 2 : d === 'site' ? 0 : 1;
}

const paragrafos = (t: string) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

/** Texto completo: 3 parágrafos ou mais, ou 600 letras ou mais. */
export function textoCompleto(descricao: string): boolean {
  return paragrafos(descricao).length >= 3 || descricao.trim().length >= 600;
}

export function peDaImagem(descricao: string): string {
  return textoCompleto(descricao) ? PE_COMPLETO : PE_CURTO;
}

const maiusculas = (t: string) => t.toLocaleUpperCase('pt-BR');

/** Título do COMO ESTÁ em duas linhas, sem mudar palavras: a primeira palavra (e a segunda, se as duas couberem em 12 letras) em branco; o resto em vermelho. */
export function dividirTitulo(titulo: string): { parte1: string; parte2: string } {
  const palavras = titulo.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (palavras.length <= 1) return { parte1: maiusculas(palavras[0] ?? ''), parte2: '' };
  const n = `${palavras[0]} ${palavras[1]}`.length <= 12 && palavras.length > 2 ? 2 : 1;
  return { parte1: maiusculas(palavras.slice(0, n).join(' ')), parte2: maiusculas(palavras.slice(n).join(' ')) };
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function limparHashtags(lista: string[]): string[] {
  const limpas = lista.map((h) => semAcento(h).toLowerCase().replace(/[^a-z0-9_]/g, '')).filter(Boolean);
  const unicas = [...new Set(['arenavale', ...limpas])];
  return unicas.slice(0, MAX_HASHTAGS).map((h) => `#${h}`);
}

/** Corta no último espaço que cabe, com reticências. */
function cortar(t: string, max: number): string {
  if (t.length <= max) return t;
  const parte = t.slice(0, Math.max(0, max - 1));
  const espaco = parte.lastIndexOf(' ');
  return `${(espaco > 0 ? parte.slice(0, espaco) : parte).trimEnd()}…`;
}

export function montarLegenda(d: { titulo: string; apoio?: string; paragrafos: string[]; fonte?: string | null; hashtags: string[] }): string {
  const fim = [...(d.fonte ? [`Fonte: ${d.fonte}`] : []), 'Notícia completa em arenavale.com.br', d.hashtags.join(' ')].filter(Boolean);
  const inicio = [d.titulo.trim(), ...(d.apoio?.trim() ? [d.apoio.trim()] : [])];
  const corpo = d.paragrafos.map((p) => p.trim()).filter(Boolean);
  const juntar = (c: string[]) => [...inicio, ...c, ...fim].join('\n\n');
  while (corpo.length > 1 && juntar(corpo).length > LIMITE_LEGENDA) corpo.pop();
  if (juntar(corpo).length > LIMITE_LEGENDA && corpo.length === 1) {
    corpo[0] = cortar(corpo[0], LIMITE_LEGENDA - juntar([]).length - 2);
  }
  return juntar(corpo);
}

/** Qualidade do vídeo (kbit/s) para o Reels caber nos 20 MB do armazenamento, com o som a 128 kbit/s. */
export function bitrateDoReels(duracaoS: number): number {
  const cabe = Math.floor((19 * 8 * 1024) / Math.max(1, duracaoS)) - 128;
  return Math.max(600, Math.min(4000, cabe));
}

export function slugArquivo(titulo: string): string {
  return semAcento(titulo)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}
