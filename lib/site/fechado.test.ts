import { describe, expect, it } from 'vitest';
import { decidirPeloFechamento, ehDaEquipe, mesmaChave, paginaEmBreve, resumoDaChave, siteFechado } from './fechado';

describe('site fechado ao público', () => {
  it('fecha só em produção, até a Vercel ter SITE_ABERTO=1', () => {
    expect(siteFechado({ VERCEL_ENV: 'production' })).toBe(true);
    expect(siteFechado({ VERCEL_ENV: 'production', SITE_ABERTO: '0' })).toBe(true);
    expect(siteFechado({ VERCEL_ENV: 'production', SITE_ABERTO: '1' })).toBe(false);
    expect(siteFechado({ VERCEL_ENV: 'preview' })).toBe(false);
    expect(siteFechado({})).toBe(false);
  });

  it('páginas do público ficam fechadas', () => {
    for (const p of ['/', '/noticias', '/noticias/uma-noticia', '/campeonatos/copa', '/torneios', '/agenda', '/conta', '/inscricao', '/sumula/abc', '/links', '/sitemap.xml', '/noticias/x/opengraph-image']) {
      expect(decidirPeloFechamento(p, 'GET'), p).toBe('fechado');
    }
  });

  it('login, áreas da equipe, Pix e arquivos continuam abertos', () => {
    for (const p of ['/login', '/criar-senha', '/auth/confirm', '/acesso-negado', '/pagar/123', '/painel', '/coordenador', '/proprietario/historico', '/moderador', '/capitao', '/delegado', '/logo.png', '/fontes/x.woff2', '/manifest.json', '/robots.txt', '/_next/data/x']) {
      expect(decidirPeloFechamento(p, 'GET'), p).toBe('livre');
    }
  });

  it('não confunde página do público com área da equipe que começa igual', () => {
    expect(decidirPeloFechamento('/painelzinho', 'GET')).toBe('fechado');
    expect(decidirPeloFechamento('/loginx', 'GET')).toBe('fechado');
  });

  it('robôs e rotas do painel passam; só as que mostram dados ao público fecham', () => {
    expect(decidirPeloFechamento('/api/whatsapp', 'POST')).toBe('livre');
    expect(decidirPeloFechamento('/api/whatsapp', 'GET')).toBe('livre');
    expect(decidirPeloFechamento('/api/telegram', 'POST')).toBe('livre');
    expect(decidirPeloFechamento('/api/cron/videos', 'GET')).toBe('livre');
    expect(decidirPeloFechamento('/api/instagram/story', 'POST')).toBe('livre');
    expect(decidirPeloFechamento('/api/galeria/baixar', 'GET')).toBe('fechado');
    expect(decidirPeloFechamento('/api/galeria/jogos', 'GET')).toBe('fechado');
    expect(decidirPeloFechamento('/api/lembrete', 'GET')).toBe('fechado');
    expect(decidirPeloFechamento('/api/campeonatos/abc/sorteio', 'GET')).toBe('fechado');
    expect(decidirPeloFechamento('/api/campeonatos/abc/sorteio', 'POST')).toBe('livre');
  });

  it('só cargo da equipe passa pelo login; torcedor não', () => {
    for (const c of ['coordenador', 'moderador', 'capitao', 'delegado']) expect(ehDaEquipe(c)).toBe(true);
    expect(ehDaEquipe('autenticado')).toBe(false);
    expect(ehDaEquipe('visitante')).toBe(false);
  });

  it('o passe guarda o resumo da chave, não a chave', async () => {
    const r = await resumoDaChave('segredo');
    expect(r).toMatch(/^[0-9a-f]{64}$/);
    expect(r).not.toContain('segredo');
    expect(mesmaChave(r, await resumoDaChave('segredo'))).toBe(true);
    expect(mesmaChave(r, await resumoDaChave('outro'))).toBe(false);
    expect(mesmaChave('', r)).toBe(false);
  });

  it('a tela EM BREVE não mostra nada do site e pede aos buscadores para não guardar', () => {
    const html = paginaEmBreve();
    expect(html).toContain('EM <span>BREVE</span>');
    expect(html).toContain('noindex');
    expect(html).not.toMatch(/href="\/(noticias|campeonatos|agenda)/);
  });
});
