import { describe, expect, it } from 'vitest';
import { ABAS_COORD, abaValida } from './abas';

describe('abas do painel da coordenação', () => {
  it('19 abas, nesta ordem', () => {
    expect(ABAS_COORD.map((a) => a.id)).toEqual([
      'visao',
      'aovivo',
      'noticias',
      'galeria',
      'videos',
      'jogos',
      'campeonatos',
      'torneios',
      'equipes',
      'inscricoes',
      'sumulas',
      'moderadores',
      'delegados',
      'capitaes',
      'comentarios',
      'patrocinadores',
      'pagamentos',
      'destaques',
      'config',
    ]);
    expect(ABAS_COORD.map((a) => a.rotulo)).toEqual([
      'Visão geral',
      'Ao Vivo',
      'Notícias',
      'Galeria',
      'Vídeos',
      'Agenda e jogos',
      'Campeonatos',
      'Torneios',
      'Equipes',
      'Inscrições',
      'Súmulas',
      'Moderadores',
      'Delegados',
      'Capitães',
      'Comentários',
      'Patrocinadores',
      'Pagamentos',
      'Atletas destaque',
      'Configurações',
    ]);
  });

  it('ABAS_COORD tem Torneios logo depois de Campeonatos', () => {
    const ids = ABAS_COORD.map((a) => a.id) as string[];
    expect(ids[ids.indexOf('campeonatos') + 1]).toBe('torneios');
  });

  it('aba desconhecida ou vazia vira Visão geral', () => {
    expect(abaValida('xyz')).toBe('visao');
    expect(abaValida(null)).toBe('visao');
    expect(abaValida('noticias')).toBe('noticias');
  });
});
