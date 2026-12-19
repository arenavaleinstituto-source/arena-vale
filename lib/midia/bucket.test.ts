import { describe, expect, it } from 'vitest';
import { caminhoNoBucket } from './bucket';

describe('caminhoNoBucket', () => {
  it('tira o caminho da URL pública, sem a busca', () => {
    expect(caminhoNoBucket('noticias', 'https://x.supabase.co/storage/v1/object/public/noticias/cartazes/a%20b.jpg?v=1')).toBe('cartazes/a b.jpg');
  });
  it('imagem de outro lugar ou vazia não tem caminho', () => {
    expect(caminhoNoBucket('noticias', 'https://img.youtube.com/vi/x/maxresdefault.jpg')).toBeNull();
    expect(caminhoNoBucket('noticias', null)).toBeNull();
  });
});
