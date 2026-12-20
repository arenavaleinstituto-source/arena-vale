import { afterEach, describe, expect, it, vi } from 'vitest';
import { descobrirConta, enderecoGraph } from './portas';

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
