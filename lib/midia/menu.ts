/**
 * Menu principal do site. Itens com `soNoHamburguer` ficam fora da barra do topo e aparecem
 * só no menu ☰. "Transmissões" fica só ali e no rodapé de propósito: sem equipe
 * de transmissão no momento, a página /ao-vivo continua existindo, mas sem destaque.
 */
export const MENU_PRINCIPAL: { rotulo: string; href: string; soNoHamburguer?: boolean }[] = [
  { rotulo: 'Início', href: '/' },
  { rotulo: 'Campeonatos', href: '/campeonatos' },
  { rotulo: 'Torneios', href: '/torneios' },
  { rotulo: 'Notícias', href: '/noticias' },
  { rotulo: 'Agenda', href: '/agenda' },
  { rotulo: 'Modalidades', href: '/modalidades' },
  { rotulo: 'Projeto Social', href: '/projetosocial' },
  { rotulo: 'Atletas Destaques', href: '/atletasdestaques', soNoHamburguer: true },
  { rotulo: 'Galeria', href: '/galeria', soNoHamburguer: true },
  { rotulo: 'Transmissões', href: '/ao-vivo', soNoHamburguer: true },
];

/** Opções do botão "Entrar". O rótulo é só visual: o destino vem do cargo no banco. */
export const CARGOS_ENTRAR = ['Coordenação', 'Moderador', 'Capitão'] as const;

/** Rotas da equipe têm o próprio cabeçalho: o cabeçalho e o rodapé públicos não aparecem nelas. */
export const ROTAS_DA_EQUIPE = ['/painel', '/coordenador', '/proprietario', '/moderador', '/capitao', '/delegado'];

export function ehRotaDaEquipe(pathname: string): boolean {
  return ROTAS_DA_EQUIPE.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
