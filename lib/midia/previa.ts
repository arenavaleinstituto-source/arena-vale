import type { Metadata } from 'next';
import type { NoticiaMidia } from './noticias';

/** Imagem da prévia quando a notícia não tem foto (a mesma do site, em app/layout.tsx). */
const IMAGEM_DO_SITE = '/fundo-arena.jpg';

/**
 * Prévia do link da notícia (WhatsApp, Facebook, X). Vai sempre completa: sem `openGraph` a prévia sai vazia,
 * e sem `twitter` a página herda o título e a foto do site.
 */
export function previaDaNoticia(n: Pick<NoticiaMidia, 'titulo' | 'descricao' | 'imagem_url'>): Metadata {
  const description = n.descricao.slice(0, 160);
  const images = [n.imagem_url ?? IMAGEM_DO_SITE];
  return {
    title: `${n.titulo} | ARENA VALE`,
    description,
    openGraph: { title: n.titulo, description, images, siteName: 'ARENA VALE', locale: 'pt_BR', type: 'article' },
    twitter: { card: 'summary_large_image', title: n.titulo, description, images },
  };
}
