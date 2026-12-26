import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const LINHAS = [
  { id: 'a', titulo: 'Final da Copa', status: 'publicado', aba: 'arena', origem: 'manual', created_at: '2026-11-03T00:00:00Z', imagem_url: 'https://x.supabase.co/storage/v1/object/public/noticias/telegram/a.jpg' },
  { id: 'b', titulo: 'Golaço na Itália', status: 'rascunho', aba: 'mundo', origem: 'telegram', created_at: '2026-11-02T00:00:00Z', imagem_url: null },
  { id: 'w', titulo: 'Gol no Vale', status: 'rascunho', aba: 'arena', origem: 'whatsapp', created_at: '2026-11-01T12:00:00Z', imagem_url: null },
  { id: 'c', titulo: 'Rascunho manual', status: 'rascunho', aba: 'arena', origem: 'manual', created_at: '2026-11-01T00:00:00Z', imagem_url: null },
];
let falhar = false;
/** Ids que o banco falso aceita apagar (null = todos). */
let apagaveis: string[] | null = null;
const apagados: string[][] = [];
const removidos: string[][] = [];
function consulta() {
  if (falhar) throw new Error('sem rede');
  const q: Record<string, unknown> = {};
  let resultado: unknown = LINHAS;
  for (const m of ['select', 'eq', 'order', 'limit']) q[m] = () => q;
  q.delete = () => q;
  q.insert = (dados: Record<string, unknown>) => {
    resultado = { id: 'nova-1', created_at: '2026-11-04T00:00:00Z', origem: 'manual', ...dados };
    return q;
  };
  q.single = () => q;
  q.in = (_coluna: string, ids: string[]) => {
    apagados.push(ids);
    resultado = ids.filter((id) => !apagaveis || apagaveis.includes(id)).map((id) => ({ id }));
    return q;
  };
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: resultado, error: null }).then(ok);
  return q;
}
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: consulta,
    rpc: () => Promise.resolve({ data: [{ modo: 'guardar_arquivo', dias: 30 }], error: null }),
    storage: { from: () => ({ remove: (c: string[]) => (removidos.push(c), Promise.resolve({ data: null, error: null })) }) },
  }),
}));
const replace = vi.fn();
let busca = new URLSearchParams();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), usePathname: () => '/coordenador', useSearchParams: () => busca }));

import { AbaNoticias } from './AbaNoticias';

describe('AbaNoticias', () => {
  it('lista todas e destaca os rascunhos do Telegram e do WhatsApp', async () => {
    busca = new URLSearchParams('aba=noticias');
    render(<AbaNoticias />);
    expect(await screen.findByText('Final da Copa')).toBeInTheDocument();
    const botao = screen.getByRole('button', { name: 'Rascunhos do Telegram/WhatsApp (2)' });
    await userEvent.setup().click(botao);
    const lista = screen.getByRole('list', { name: 'Notícias' });
    expect(within(lista).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Golaço na Itália'),
      expect.stringMatching(/Gol no Vale.*· WhatsApp/),
    ]);
  });

  it('?editar=<id> abre o editor daquela notícia', async () => {
    busca = new URLSearchParams('aba=noticias&editar=b');
    render(<AbaNoticias />);
    expect(await screen.findByRole('heading', { name: 'Editar notícia' })).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Golaço na Itália');
  });

  it('sem rede: avisa em vez de ficar carregando para sempre', async () => {
    busca = new URLSearchParams('aba=noticias');
    falhar = true;
    render(<AbaNoticias />);
    expect(await screen.findByText('Não consegui carregar as notícias. Verifique a conexão e abra a aba de novo.')).toBeInTheDocument();
    falhar = false;
  });

  it('"Nova notícia" abre o editor vazio', async () => {
    busca = new URLSearchParams('aba=noticias');
    render(<AbaNoticias />);
    await userEvent.setup().click(await screen.findByRole('button', { name: '+ Nova notícia' }));
    expect(screen.getByRole('heading', { name: 'Nova notícia' })).toBeInTheDocument();
  });

  it('salvar uma notícia nova mantém o aviso na tela e passa a editar a mesma notícia', async () => {
    busca = new URLSearchParams('aba=noticias');
    render(<AbaNoticias />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: '+ Nova notícia' }));
    await u.type(screen.getByLabelText('Título'), 'Copa nova');
    await u.click(screen.getByRole('button', { name: /salvar rascunho/i }));
    expect(await screen.findByRole('heading', { name: 'Editar notícia' })).toBeInTheDocument();
    expect(screen.getByText('Rascunho salvo.')).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Copa nova');
  });

  describe('excluir selecionadas', () => {
    async function abrirLista() {
      busca = new URLSearchParams('aba=noticias');
      apagados.length = 0;
      removidos.length = 0;
      apagaveis = null;
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
      render(<AbaNoticias />);
      await screen.findByText('Final da Copa');
      return userEvent.setup();
    }

    it('o botão só aparece com alguma notícia marcada', async () => {
      const u = await abrirLista();
      expect(screen.queryByRole('button', { name: 'Excluir selecionadas' })).not.toBeInTheDocument();
      await u.click(screen.getByRole('checkbox', { name: 'Selecionar "Golaço na Itália"' }));
      expect(screen.getByText('1 selecionada')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Excluir selecionadas' })).toBeInTheDocument();
    });

    it('confirma, apaga as marcadas e os arquivos delas, e tira da lista', async () => {
      const u = await abrirLista();
      const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
      await u.click(screen.getByRole('checkbox', { name: 'Selecionar "Final da Copa"' }));
      await u.click(screen.getByRole('checkbox', { name: 'Selecionar "Golaço na Itália"' }));
      await u.click(screen.getByRole('button', { name: 'Excluir selecionadas' }));
      expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('as 2 notícias selecionadas? Uma delas está no ar'));
      expect(apagados).toEqual([['a', 'b']]);
      expect(await screen.findByText('2 notícias excluídas.')).toBeInTheDocument();
      expect(screen.queryByText('Final da Copa')).not.toBeInTheDocument();
      expect(screen.queryByText('Golaço na Itália')).not.toBeInTheDocument();
      expect(screen.getByText('Gol no Vale')).toBeInTheDocument();
      expect(removidos).toEqual([['telegram/a.jpg']]);
      // A que estava no ar some do site na hora.
      expect(fetch).toHaveBeenCalledWith('/api/noticias/atualizar', { method: 'POST' });
      confirmar.mockRestore();
    });

    it('cancelando a confirmação, nada é apagado', async () => {
      const u = await abrirLista();
      const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
      await u.click(screen.getByRole('checkbox', { name: 'Selecionar todas' }));
      await u.click(screen.getByRole('button', { name: 'Excluir selecionadas' }));
      expect(apagados).toEqual([]);
      expect(screen.getByText('Final da Copa')).toBeInTheDocument();
      confirmar.mockRestore();
    });

    it('se o banco recusar alguma, avisa e mantém ela na lista', async () => {
      const u = await abrirLista();
      apagaveis = ['b'];
      const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
      await u.click(screen.getByRole('checkbox', { name: 'Selecionar "Golaço na Itália"' }));
      await u.click(screen.getByRole('checkbox', { name: 'Selecionar "Gol no Vale"' }));
      await u.click(screen.getByRole('button', { name: 'Excluir selecionadas' }));
      expect(await screen.findByText('Excluí 1, mas não consegui excluir as outras.')).toBeInTheDocument();
      expect(screen.queryByText('Golaço na Itália')).not.toBeInTheDocument();
      expect(screen.getByText('Gol no Vale')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Selecionar "Gol no Vale"' })).toBeChecked();
      confirmar.mockRestore();
    });
  });
});
