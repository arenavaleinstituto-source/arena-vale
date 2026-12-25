import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryComLink } from './StoryComLink';

const writeText = vi.fn(() => Promise.resolve());

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(new Blob(['jpeg'], { type: 'image/jpeg' }), { status: 200, headers: { 'content-type': 'image/jpeg' } })),
  );
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
  writeText.mockClear();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
});

describe('STORY COM LINK', () => {
  it('prepara a imagem da notícia e, no toque, copia o link e abre o compartilhar do celular com a imagem', async () => {
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    render(<StoryComLink id="abc" base="https://arenavale.com.br" />);

    const botao = await screen.findByRole('button', { name: 'STORY COM LINK' });
    await waitFor(() => expect(botao).toBeEnabled());
    expect(fetch).toHaveBeenCalledWith('/api/instagram/story/imagem?id=abc');

    botao.click();
    expect(writeText).toHaveBeenCalledWith('https://arenavale.com.br/noticias/abc');
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const [{ files }] = share.mock.calls[0] as unknown as [{ files: File[] }];
    expect(files[0].name).toBe('story-arena-vale.jpg');
    expect(files[0].type).toBe('image/jpeg');
    expect(await screen.findByText(/toque no adesivo LINK e cole/)).toBeInTheDocument();
  });

  it('no computador, sem compartilhar, baixa a imagem e copia o link', async () => {
    const criar = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() }));
    render(<StoryComLink id="abc" base="https://arenavale.com.br" />);

    const botao = await screen.findByRole('button', { name: 'STORY COM LINK' });
    await waitFor(() => expect(botao).toBeEnabled());
    botao.click();
    expect(writeText).toHaveBeenCalledWith('https://arenavale.com.br/noticias/abc');
    expect(criar).toHaveBeenCalled();
    expect(await screen.findByText(/Imagem baixada e link copiado/)).toBeInTheDocument();
  });

  it('avisa quando a imagem não pôde ser preparada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    render(<StoryComLink id="abc" base="https://arenavale.com.br" />);
    expect(await screen.findByText(/Não deu para preparar a imagem do Story/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'STORY COM LINK' })).toBeDisabled();
  });
});
