/** Onde a logo entra na imagem: no canto (fotos) ou numa faixa acima dela (tabelas). */
export type LugarDaLogo = 'canto' | 'acima';

/** A postagem é a tabela diária de jogos? Nela a logo no canto taparia os canais. */
export function ehAgendaEsportiva(titulo: string): boolean {
  return /\bagenda\s+esportiva\b/i.test(titulo);
}

export function lugarDaLogo(titulo: string): LugarDaLogo {
  return ehAgendaEsportiva(titulo) ? 'acima' : 'canto';
}
