// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CAMP = '3f2b8c1e-1a2b-4c3d-8e9f-0123456789ab';
let usuario: { id: string } | null = { id: 'u1' };
let pode = true;
const uploads: { caminho: string; tipo: string }[] = [];
const updates: Record<string, unknown>[] = [];
const rpcs: unknown[] = [];

function consulta() {
  const q: Record<string, unknown> = {};
  q.update = (v: Record<string, unknown>) => {
    updates.push(v);
    return q;
  };
  q.eq = () => Promise.resolve({ error: null });
  return q;
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: usuario } }) },
    rpc: async (nome: string, args: unknown) => {
      rpcs.push([nome, args]);
      return { data: pode, error: null };
    },
  }),
  createAdminClient: () => ({
    from: consulta,
    storage: {
      from: () => ({
        upload: async (caminho: string, _bytes: unknown, o: { contentType: string }) => {
          uploads.push({ caminho, tipo: o.contentType });
          return { error: null };
        },
        getPublicUrl: (caminho: string) => ({ data: { publicUrl: `https://cdn.test/${caminho}` } }),
      }),
    },
  }),
}));

import { DELETE, POST } from './route';

const ctx = (id = CAMP) => ({ params: Promise.resolve({ id }) });

const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SVG = [...new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')];

function enviar(o: { tamanho?: number; tipo?: string; id?: string; inicio?: number[] } = {}) {
  const fd = new FormData();
  const bytes = new Uint8Array(Math.max(o.tamanho ?? 10, (o.inicio ?? JPEG).length));
  bytes.set(o.inicio ?? JPEG);
  fd.set('arquivo', new Blob([bytes], { type: o.tipo ?? 'image/jpeg' }), 'arte.jpg');
  return POST(new Request(`http://x/api/campeonatos/${o.id ?? CAMP}/capa`, { method: 'POST', body: fd }), ctx(o.id));
}
const tirar = () => DELETE(new Request(`http://x/api/campeonatos/${CAMP}/capa`, { method: 'DELETE' }), ctx());

describe('POST /api/campeonatos/[id]/capa', () => {
  beforeEach(() => {
    usuario = { id: 'u1' };
    pode = true;
    uploads.length = 0;
    updates.length = 0;
    rpcs.length = 0;
  });
  afterEach(() => vi.restoreAllMocks());

  it('sem login → 401', async () => {
    usuario = null;
    const r = await enviar();
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ ok: false, erro: 'Entre de novo no painel.' });
  });

  it('quem não pode editar o campeonato → 403 e nada é gravado', async () => {
    pode = false;
    const r = await enviar();
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ ok: false, erro: 'Sem permissão.' });
    expect(rpcs).toEqual([['pode_editar_campeonato', { c: CAMP }]]);
    expect(uploads).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('id que não é de campeonato → 400', async () => {
    const r = await enviar({ id: 'abc' });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('Campeonato inválido.');
  });

  it('imagem acima de 5 MB → 400', async () => {
    const r = await enviar({ tamanho: 5 * 1024 * 1024 + 1 });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('A imagem passa de 5 MB.');
  });

  it('arquivo que não é imagem → 400', async () => {
    const r = await enviar({ tipo: 'text/plain' });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('O arquivo precisa ser uma imagem.');
  });

  it('caso válido: grava na pasta capas e salva o endereço no campeonato', async () => {
    const r = await enviar();
    expect(r.status).toBe(200);
    expect(uploads).toHaveLength(1);
    expect(uploads[0].caminho).toMatch(new RegExp(`^capas/${CAMP}-\\d+\\.jpg$`));
    expect(uploads[0].tipo).toBe('image/jpeg');
    const url = `https://cdn.test/${uploads[0].caminho}`;
    expect(await r.json()).toEqual({ ok: true, url });
    expect(updates).toEqual([{ capa_url: url }]);
  });

  it('SVG declarado como imagem é recusado e nada é gravado', async () => {
    const r = await enviar({ tipo: 'image/svg+xml', inicio: SVG });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('A arte precisa ser JPG, PNG ou WEBP.');
    expect(uploads).toEqual([]);
  });

  it('arquivo que diz ser JPG mas é outra coisa é recusado', async () => {
    const r = await enviar({ tipo: 'image/jpeg', inicio: SVG });
    expect(r.status).toBe(400);
    expect(uploads).toEqual([]);
  });

  it('PNG é guardado como PNG, pelo conteúdo e não pelo que foi declarado', async () => {
    const r = await enviar({ tipo: 'image/jpeg', inicio: PNG });
    expect(r.status).toBe(200);
    expect(uploads[0].tipo).toBe('image/png');
    expect(uploads[0].caminho).toMatch(new RegExp(`^capas/${CAMP}-\\d+\\.png$`));
  });

  it('cada troca grava um arquivo com nome novo (o navegador não mostra a arte antiga)', async () => {
    vi.spyOn(Date, 'now').mockReturnValueOnce(1).mockReturnValueOnce(2);
    await enviar();
    await enviar();
    expect(uploads[0].caminho).not.toBe(uploads[1].caminho);
  });
});

describe('DELETE /api/campeonatos/[id]/capa', () => {
  beforeEach(() => {
    usuario = { id: 'u1' };
    pode = true;
    updates.length = 0;
  });

  it('sem login → 401', async () => {
    usuario = null;
    expect((await tirar()).status).toBe(401);
  });

  it('quem não pode editar o campeonato → 403 e nada muda', async () => {
    pode = false;
    const r = await tirar();
    expect(r.status).toBe(403);
    expect(updates).toEqual([]);
  });

  it('caso válido: limpa a arte do campeonato', async () => {
    const r = await tirar();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(updates).toEqual([{ capa_url: null }]);
  });
});
