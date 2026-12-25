import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/midia/galeria-busca', () => ({ buscarAlbuns: async () => [] }));
vi.mock('@/lib/campeonatos/busca', () => ({
  buscarCampeonatosPublicos: async () => [{ slug: 'copa-x', tipo: 'torneio', encerrado: false }],
}));
vi.mock('@/lib/midia/modalidades-busca', () => ({
  buscarModalidades: async () => [
    { slug: 'futebol7', nome: 'Society', frase: '' },
    { slug: 'handebol', nome: 'Handebol', frase: '' },
  ],
}));

describe('sitemap', () => {
  it('lista as modalidades do banco e os eventos públicos, e se refaz sozinho', async () => {
    const { default: sitemap, revalidate } = await import('./sitemap');
    const caminhos = (await sitemap()).map((p) => new URL(p.url).pathname);
    expect(caminhos).toEqual(expect.arrayContaining(['/modalidades/society', '/modalidades/handebol', '/torneios/copa-x']));
    expect(caminhos).not.toContain('/modalidades/futebol7');
    expect(new Set(caminhos).size).toBe(caminhos.length);
    expect(revalidate).toBe(3600);
  });
});
