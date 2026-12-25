import { describe, expect, it } from 'vitest';
import { previaDaNoticia } from './previa';

const base = { titulo: 'Inscrições abertas', descricao: 'Texto da notícia.', imagem_url: null };

describe('previaDaNoticia', () => {
  it('sem foto, leva o título da notícia e a imagem do site', () => {
    const p = previaDaNoticia(base);
    expect(p.openGraph).toMatchObject({ title: 'Inscrições abertas', description: 'Texto da notícia.', images: ['/fundo-arena.jpg'] });
  });

  it('com foto, usa a foto da notícia', () => {
    const p = previaDaNoticia({ ...base, imagem_url: 'https://x.test/foto.jpg' });
    expect(p.openGraph).toMatchObject({ images: ['https://x.test/foto.jpg'] });
  });

  it('o cartão do X leva o mesmo título e a mesma imagem', () => {
    const p = previaDaNoticia({ ...base, imagem_url: 'https://x.test/foto.jpg' });
    expect(p.twitter).toMatchObject({ title: 'Inscrições abertas', description: 'Texto da notícia.', images: ['https://x.test/foto.jpg'] });
  });

  it('corta o texto em 160 letras', () => {
    expect(previaDaNoticia({ ...base, descricao: 'a'.repeat(300) }).description).toHaveLength(160);
  });
});
