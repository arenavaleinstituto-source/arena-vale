import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config.mjs';

/** Lê da proteção do site (Content-Security-Policy) as origens liberadas para um tipo de conteúdo. */
async function origens(diretiva: string): Promise<string[]> {
  const [regra] = await nextConfig.headers!();
  const csp = regra.headers.find((h: { key: string }) => h.key === 'Content-Security-Policy')?.value ?? '';
  return csp.split('; ').find((d: string) => d.startsWith(`${diretiva} `))?.split(' ').slice(1) ?? [];
}

describe('proteção do site (CSP)', () => {
  it('deixa tocar o vídeo enviado pelo painel, que fica no Supabase', async () => {
    expect(await origens('media-src')).toContain('https://*.supabase.co');
  });

  it('deixa mostrar as imagens do YouTube e do Supabase', async () => {
    const img = await origens('img-src');
    expect(img).toContain('https://i.ytimg.com');
    expect(img).toContain('https://*.supabase.co');
  });
});
