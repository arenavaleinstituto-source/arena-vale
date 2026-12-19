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
