import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { descobrirConta, enderecoGraph, portasFeed } from './portas';

const resposta = (json: unknown) => new Response(JSON.stringify(json), { status: 200 });

describe('chave do Instagram', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('chave do login do Instagram (IG…) fala com graph.instagram.com; a do usuário do sistema (EAA…), com graph.facebook.com', () => {
    expect(enderecoGraph('IGAAxyz')).toBe('https://graph.instagram.com/v23.0');
    expect(enderecoGraph('EAAxyz')).toBe('https://graph.facebook.com/v23.0');
  });

  it('descobre o número da conta pela chave do login do Instagram', async () => {
    const f = vi.fn().mockResolvedValue(resposta({ user_id: '17841400000000001' }));
    vi.stubGlobal('fetch', f);
    expect(await descobrirConta('IGAAxyz')).toBe('17841400000000001');
    expect(String(f.mock.calls[0][0])).toContain('graph.instagram.com/v23.0/me?');
  });

  it('descobre o número da conta pela página ligada à chave do usuário do sistema', async () => {
    const f = vi.fn().mockResolvedValue(resposta({ data: [{ id: 'pag1' }, { id: 'pag2', instagram_business_account: { id: '1784' } }] }));
    vi.stubGlobal('fetch', f);
    expect(await descobrirConta('EAAxyz')).toBe('1784');
    expect(String(f.mock.calls[0][0])).toContain('graph.facebook.com/v23.0/me/accounts?');
  });

  it('chave sem conta do Instagram: avisa em português', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta({ data: [{ id: 'pag1' }] })));
    await expect(descobrirConta('EAAxyz')).rejects.toThrow('nenhuma conta do Instagram');
  });
});

describe('feed e Reels na API', () => {
  afterEach(() => vi.unstubAllGlobals());
  const conta = { userId: '178', token: 'EAAxyz' };

  it('foto do feed vai com a legenda', async () => {
    const f = vi.fn().mockResolvedValue(resposta({ id: 'c-1' }));
    vi.stubGlobal('fetch', f);
    expect(await portasFeed({} as SupabaseClient).criarContainer(conta, { tipo: 'imagem', image_url: 'https://cdn.test/f.jpg' }, 'Legenda')).toBe('c-1');
    expect(String(f.mock.calls[0][0])).toBe('https://graph.facebook.com/v23.0/178/media');
    const corpo = new URLSearchParams(String(f.mock.calls[0][1].body));
    expect(corpo.get('image_url')).toBe('https://cdn.test/f.jpg');
    expect(corpo.get('caption')).toBe('Legenda');
    expect(corpo.get('media_type')).toBeNull();
  });

  it('Reels vai com o vídeo, a capa, a legenda e aparece no feed', async () => {
    const f = vi.fn().mockResolvedValue(resposta({ id: 'c-2' }));
    vi.stubGlobal('fetch', f);
    await portasFeed({} as SupabaseClient).criarContainer(conta, { tipo: 'reels', video_url: 'https://cdn.test/r.mp4', cover_url: 'https://cdn.test/c.jpg' }, 'L');
    const corpo = new URLSearchParams(String(f.mock.calls[0][1].body));
    expect(corpo.get('media_type')).toBe('REELS');
    expect(corpo.get('video_url')).toBe('https://cdn.test/r.mp4');
    expect(corpo.get('cover_url')).toBe('https://cdn.test/c.jpg');
    expect(corpo.get('share_to_feed')).toBe('true');
    expect(corpo.get('caption')).toBe('L');
  });
});
