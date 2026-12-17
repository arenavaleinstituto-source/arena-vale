import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let respostas: { data: unknown[] | null; error: { message: string } | null }[] = [];
let consultas: unknown[][][] = [];
const rpc = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    rpc,
    from: () => {
      const passos: unknown[][] = [];
      consultas.push(passos);
      const c: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in', 'gte', 'lte', 'lt', 'order', 'limit']) c[m] = (...a: unknown[]) => { passos.push([m, ...a]); return c; };
      c.then = (ok: (v: unknown) => unknown) => Promise.resolve(respostas.shift() ?? { data: [], error: null }).then(ok);
      return c;
    },
  }),
}));

import { Historico } from './Historico';

const linha = (id: number, extra = {}) => ({
  id, quando: '2026-12-17T17:32:05Z', pessoa_id: 'p1', pessoa_nome: 'Beto Reis', pessoa_email: 'beto@x.com', pessoa_cargo: 'moderador', origem: 'site',
  tipo: 'jogos', acao: 'mudou', campeonato_id: 'c1', campeonato_nome: 'Copa Vale', alvo: 'Jogo 7: Azul x Verde', mudancas: { placar: { antes: '2x1', depois: '3x1' } }, ...extra,
});

describe('Historico', () => {
  beforeEach(() => {
    respostas = [];
    consultas = [];
    rpc.mockReset().mockResolvedValue({ data: { pessoas: [{ id: 'p1', nome: 'Beto Reis' }], campeonatos: [{ id: 'c1', nome: 'Copa Vale' }] }, error: null });
  });

  it('mostra horário de Brasília, pessoa, login, cargo e o antes e depois', async () => {
    respostas = [{ data: [linha(1)], error: null }];
    render(<Historico />);
    const item = within(await screen.findByRole('list', { name: 'Histórico' })).getAllByRole('listitem')[0];
    expect(item).toHaveTextContent('17/12/2026 14:32:05');
    expect(item).toHaveTextContent('Beto Reis');
    expect(item).toHaveTextContent('Moderador');
    expect(item).toHaveTextContent('beto@x.com · Copa Vale');
    expect(item).toHaveTextContent('Mudou o placar do Jogo 7: Azul x Verde');
    expect(item).toHaveTextContent('Placar: 2x1 → 3x1');
    expect(consultas[0]).toContainEqual(['order', 'id', { ascending: false }]);
  });

  it('filtra por pessoa, campeonato, tipo e dia', async () => {
    render(<Historico />);
    await screen.findByRole('option', { name: 'Copa Vale' });
    const u = userEvent.setup();
    await u.selectOptions(screen.getByLabelText('Pessoa'), 'p1');
    await u.selectOptions(screen.getByLabelText('Campeonato'), 'c1');
    await u.selectOptions(screen.getByLabelText('O que fez'), 'entradas');
    await u.type(screen.getByLabelText('De'), '2026-12-17');
    await waitFor(() => expect(consultas.at(-1)).toEqual(expect.arrayContaining([
      ['eq', 'pessoa_id', 'p1'], ['eq', 'campeonato_id', 'c1'], ['in', 'tipo', ['entrada']], ['gte', 'quando', '2026-12-17T00:00:00-03:00'],
    ])));
    expect(await screen.findByText('Nada encontrado com esses filtros.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(await screen.findByText(/Ainda não há nada registrado/)).toBeInTheDocument();
  });

  it('carrega os mais antigos a partir da última linha', async () => {
    respostas = [{ data: Array.from({ length: 50 }, (_, i) => linha(100 - i)), error: null }, { data: [linha(10)], error: null }];
    render(<Historico />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Ver mais antigos' }));
    await waitFor(() => expect(screen.getByRole('list', { name: 'Histórico' }).children).toHaveLength(51));
    expect(consultas[1]).toContainEqual(['lt', 'id', 51]);
    expect(screen.queryByRole('button', { name: 'Ver mais antigos' })).toBeNull();
  });

  it('avisa quando o banco recusa', async () => {
    respostas = [{ data: null, error: { message: 'x' } }];
    render(<Historico />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o histórico');
  });
});
