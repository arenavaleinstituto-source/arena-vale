import type { TipoEvento } from './tipos';

/** Endereço público de um evento: torneios ficam em /torneios, campeonatos em /campeonatos. Sem servidor: serve em tela de navegador. */
export function caminhoDoEvento(c: { tipo: TipoEvento; slug: string }): string {
  return `/${c.tipo === 'torneio' ? 'torneios' : 'campeonatos'}/${c.slug}`;
}
