// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ID = '3f2b8c1e-1a2b-4c3d-8e9f-0123456789ab';
const TIME = '9a8b7c6d-1a2b-4c3d-8e9f-0123456789ab';
const RECOMPRA = '1b2c3d4e-1a2b-4c3d-8e9f-0123456789ab';
let usuario: { id: string } | null = { id: 'u1' };
let staff = true;
const { admin, servico } = vi.hoisted(() => ({
  admin: vi.fn((autor?: string) => ({ autor })),
  servico: {
    situacaoDasRecompras: vi.fn(async () => ({ temRecompra: true, vagas: 2 })),
    registrarRecompra: vi.fn(async (): Promise<unknown> => ({ id: 'r1', cobrancaId: 'c1' })),
    mexerNaRecompra: vi.fn(async (): Promise<unknown> => ({ ok: true })),
    fecharRecompras: vi.fn(async (): Promise<unknown> => ({ sorteadas: ['', ''], canceladas: [], avisos: [] })),
  },
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: usuario } }) },
    rpc: async () => ({ data: staff }),
  }),
  createAdminClient: (autor?: string) => admin(autor),
}));
vi.mock('@/lib/campeonatos/servico', () => servico);
vi.mock('@/lib/campeonatos/portas', () => ({ portasCampeonato: (a: unknown) => ({ a }) }));

import { GET, POST } from './route';
import { POST as POST_ACAO } from './[recompraId]/route';
import { POST as POST_FECHAR } from './fechar/route';

const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });
const req = (corpo?: unknown) => new Request('http://x', { method: 'POST', body: corpo === undefined ? undefined : JSON.stringify(corpo), headers: { 'Content-Type': 'application/json' } });

describe('rotas da recompra', () => {
  beforeEach(() => {
    usuario = { id: 'u1' };
    staff = true;
    vi.clearAllMocks();
  });

  it('sem sessão → 401', async () => {
    usuario = null;
    const r = await GET(new Request('http://x'), ctx());
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ ok: false, erro: 'Entre de novo no painel.' });
  });

  it('moderador (não é coordenação) → 403', async () => {
    staff = false;
    for (const r of [await GET(new Request('http://x'), ctx()), await POST(req({ time_id: TIME }), ctx()), await POST_FECHAR(req(), ctx())]) {
      expect(r.status).toBe(403);
      expect(await r.json()).toEqual({ ok: false, erro: 'Só a coordenação da ARENA VALE cuida das recompras.' });
    }
    expect(servico.registrarRecompra).not.toHaveBeenCalled();
  });

  it('id inválido → 400', async () => {
    expect((await GET(new Request('http://x'), ctx('nao-e-uuid'))).status).toBe(400);
    expect((await POST(req({ time_id: 'x' }), ctx())).status).toBe(400);
  });

  it('GET devolve a situação', async () => {
    const r = await GET(new Request('http://x'), ctx());
    expect(await r.json()).toEqual({ ok: true, situacao: { temRecompra: true, vagas: 2 } });
  });

  it('POST registra com o cliente que anota quem fez', async () => {
    const r = await POST(req({ time_id: TIME }), ctx());
    expect(await r.json()).toEqual({ ok: true, id: 'r1', cobrancaId: 'c1' });
    expect(servico.registrarRecompra).toHaveBeenCalledWith(ID, TIME, { a: { autor: 'u1' } });
  });

  it('erro do serviço (recompra repetida) → 400 com a mensagem', async () => {
    servico.registrarRecompra.mockResolvedValueOnce({ erro: 'Este time já tem recompra.' });
    const r = await POST(req({ time_id: TIME }), ctx());
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ ok: false, erro: 'Este time já tem recompra.' });
  });

  it('falha inesperada → 500', async () => {
    servico.registrarRecompra.mockRejectedValueOnce(new Error('banco caiu'));
    const r = await POST(req({ time_id: TIME }), ctx());
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ ok: false, erro: 'Não consegui concluir. Tente de novo.' });
  });

  it('pagar e cancelar', async () => {
    const r = await POST_ACAO(req({ acao: 'pagar' }), { params: Promise.resolve({ id: ID, recompraId: RECOMPRA }) });
    expect(await r.json()).toEqual({ ok: true });
    expect(servico.mexerNaRecompra).toHaveBeenCalledWith(ID, RECOMPRA, 'pagar', expect.anything());
    const ruim = await POST_ACAO(req({ acao: 'apagar' }), { params: Promise.resolve({ id: ID, recompraId: RECOMPRA }) });
    expect(ruim.status).toBe(400);
  });

  it('fechar devolve o sorteio', async () => {
    const r = await POST_FECHAR(req(), ctx());
    expect(await r.json()).toEqual({ ok: true, sorteadas: ['', ''], canceladas: [], avisos: [] });
    expect(servico.fecharRecompras).toHaveBeenCalledWith(ID, expect.anything(), expect.objectContaining({ agora: expect.any(Date) }));
  });
});
