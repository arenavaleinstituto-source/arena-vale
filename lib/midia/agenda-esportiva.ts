/** Onde a logo entra na imagem: no canto (fotos) ou numa faixa acima dela (tabelas). */
export type LugarDaLogo = 'canto' | 'acima';

/** A postagem é a tabela diária de jogos? Nela a logo no canto taparia os canais. */
export function ehAgendaEsportiva(titulo: string): boolean {
  return /\bagenda\s+esportiva\b/i.test(titulo);
}

/** Resposta do robô quando chega só o texto da agenda, sem a tabela. */
export const AVISO_AGENDA_SEM_FOTO = 'Não criei notícia só com esse texto. Mande a foto da tabela com "Agenda esportiva" escrito na legenda dela, tudo numa mensagem só.';

/** Só o título da agenda, sem foto, vídeo, link nem texto: viraria uma segunda notícia, vazia. */
export function ehAgendaSemFoto(r: { titulo: string; descricao: string; temMidia: boolean }): boolean {
  return !r.temMidia && !r.descricao && ehAgendaEsportiva(r.titulo);
}

export function lugarDaLogo(titulo: string): LugarDaLogo {
  return ehAgendaEsportiva(titulo) ? 'acima' : 'canto';
}

/**
 * Stories prontos da agenda, guardados ao lado da imagem da notícia: "telegram/5-7.jpg" tem
 * "telegram/5-7-story-1de2.jpg" e "telegram/5-7-story-2de2.jpg".
 */
export const nomeDoStory = (base: string, i: number, total: number) => `${base}-story-${i + 1}de${total}.jpg`;

/** Separa a pasta e o começo do nome dos Stories de uma imagem do depósito. */
export function ondeFicamOsStories(caminho: string): { pasta: string; base: string } {
  const corte = caminho.lastIndexOf('/');
  return { pasta: caminho.slice(0, Math.max(0, corte)), base: caminho.slice(corte + 1).replace(/\.[^.]+$/, '') };
}

/** Os Stories de uma imagem, na ordem. Vazio se faltar algum: melhor não postar do que postar pela metade. */
export function storiesGuardados(nomes: string[], base: string): string[] {
  const total = Number(nomes.map((n) => (n.startsWith(`${base}-story-`) ? n.match(/-story-1de(\d+)\.jpg$/)?.[1] : null)).find(Boolean) ?? 0);
  const esperados = Array.from({ length: total }, (_, i) => nomeDoStory(base, i, total));
  return esperados.every((n) => nomes.includes(n)) ? esperados : [];
}

export const AGENDA_SEM_STORY = 'Esta agenda não tem os Stories prontos, e a imagem inteira ficaria ilegível. Mande a foto original da tabela ao robô de novo.';
