import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from '../../fake-consultas';
import { regulamentoPadrao } from '@/lib/campeonatos/regulamento';
import { MATA_PADRAO } from '@/lib/campeonatos/sugestoes';
import type { FormaDisputa } from '@/lib/campeonatos/tipos';

let sb = fakeConsultas();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), usePathname: () => '/campeonatos/copa-x' }));

import { EditorFormaDisputa } from './EditorFormaDisputa';
import { AbaFormaCampeonato } from './AbaFormaCampeonato';
import { AbaSorteioCampeonato } from './AbaSorteioCampeonato';
import { SorteioAoVivo } from '../SorteioAoVivo';
import { SorteioDoCampeonato } from '../SorteioDoCampeonato';

const GRUPOS: FormaDisputa = { tipo: 'grupos_mata_mata', grupos: 2, passam_por_grupo: 1, melhores_extras: 0, montagem: 'sorteio', ida_volta_grupos: false, mata: MATA_PADRAO };
const CORRIDOS: FormaDisputa = { tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null };
const TIMES = [
  { id: 't1', nome: 'Leões', sigla: 'LEO', escudo_url: null, escudo_cor: null },
  { id: 't2', nome: 'Tigres', sigla: 'TIG', escudo_url: null, escudo_cor: null },
  { id: 't3', nome: 'Águias', sigla: 'AGU', escudo_url: null, escudo_cor: null },
  { id: 't4', nome: 'Lobos', sigla: 'LOB', escudo_url: null, escudo_cor: null },
];
const MAPA = Object.fromEntries(TIMES.map((t) => [t.id, t]));

beforeEach(() => {
  sb = fakeConsultas();
  vi.stubGlobal('confirm', vi.fn(() => true));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('jeitos prontos de disputa', () => {
  it('com 8 times, oferece 2 grupos de 4 e escolhe com um toque', async () => {
    const onChange = vi.fn();
    render(<EditorFormaDisputa valor={CORRIDOS} tipoPlacar="gols" travada={false} temCampanha quantosTimes={8} onChange={onChange} />);
    expect(screen.getByText('Jeitos prontos para 8 times')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Todos jogam contra todos/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.setup().click(screen.getByRole('button', { name: /2 grupos de 4 \+ semifinal/ }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'grupos_mata_mata', grupos: 2, passam_por_grupo: 2, montagem: 'sorteio' }));
  });

  it('com resultado já lançado (travada), não mostra os jeitos prontos', () => {
    render(<EditorFormaDisputa valor={CORRIDOS} tipoPlacar="gols" travada temCampanha quantosTimes={8} onChange={vi.fn()} />);
    expect(screen.queryByText('Jeitos prontos para 8 times')).toBeNull();
  });
});

describe('aba Forma de disputa com sorteio', () => {
  it('sem jogos, salva a forma e leva para a aba Sorteio, sem gerar escondido', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const ir = vi.fn();
    render(<AbaFormaCampeonato campeonatoId="c1" regulamento={regulamentoPadrao('gols', GRUPOS)} times={TIMES} temJogos={false} travada={false} onMudou={vi.fn()} onIrParaSorteio={ir} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Salvar e ir para o sorteio' }));
    await waitFor(() => expect(ir).toHaveBeenCalled());
    const escrita = sb.escritas.find((e) => e.tabela === 'campeonatos');
    expect(escrita?.payload).toMatchObject({ regulamento: { forma: { tipo: 'grupos_mata_mata', montagem: 'sorteio' } } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('aba Sorteio do painel', () => {
  const camp = (extra: Partial<{ visivel: boolean; ordem_sorteio: Record<string, string[]> }> = {}) => ({
    id: 'c1', visivel: true, regulamento: regulamentoPadrao('gols', GRUPOS), ordem_sorteio: {}, ...extra,
  });

  it('avisa que vale o primeiro, sorteia no site e mostra o resultado', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, ordem: ['t3', 't1', 't4', 't2'], em: '2026-12-19T21:00:00.000Z', avisos: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    const onMudou = vi.fn();
    render(<AbaSorteioCampeonato campeonato={camp()} times={TIMES} temJogos={false} travada={false} ehCoordenacao={false} onMudou={onMudou} onIrParaForma={vi.fn()} />);
    expect(screen.getByText('Vale o primeiro sorteio.')).toBeInTheDocument();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Sortear agora' }));
    expect(window.confirm).toHaveBeenCalledWith('Fazer o sorteio agora, com 4 times? O primeiro sorteio é o que vale.');
    expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/sorteio', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ cabecas: [], refazer: false });
    await u.click(await screen.findByRole('button', { name: 'Pular para o resultado' }));
    expect(within(screen.getByRole('region', { name: 'Grupo A' })).getByText('Águias')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Grupo B' })).getByText('Tigres')).toBeInTheDocument();
    await waitFor(() => expect(onMudou).toHaveBeenCalled());
  });

  it('a coordenação sorteia e, no fim da animação, já vê o resultado com o botão de refazer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, ordem: ['t3', 't1', 't4', 't2'], em: '2026-12-19T21:00:00.000Z', avisos: [] }) }));
    render(<AbaSorteioCampeonato campeonato={camp()} times={TIMES} temJogos={false} travada={false} ehCoordenacao onMudou={vi.fn()} onIrParaForma={vi.fn()} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Sortear agora' }));
    await u.click(await screen.findByRole('button', { name: 'Pular para o resultado' }));
    expect(await screen.findByRole('button', { name: 'Refazer sorteio' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Grupo A' })).getByText('Águias')).toBeInTheDocument();
  });

  it('campeonato escondido: avisa que o público não vai assistir', () => {
    render(<AbaSorteioCampeonato campeonato={camp({ visivel: false })} times={TIMES} temJogos={false} travada={false} ehCoordenacao={false} onMudou={vi.fn()} onIrParaForma={vi.fn()} />);
    expect(screen.getByText(/o público não vai conseguir assistir ao vivo/)).toBeInTheDocument();
  });

  it('mostra o erro do site', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ ok: false, erro: 'O sorteio já foi feito. Só a coordenação da ARENA VALE pode refazer.' }) }));
    render(<AbaSorteioCampeonato campeonato={camp()} times={TIMES} temJogos={false} travada={false} ehCoordenacao={false} onMudou={vi.fn()} onIrParaForma={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sortear agora' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O sorteio já foi feito.');
  });

  it('já sorteado: o moderador só vê o resultado; a coordenação pode refazer', () => {
    const feito = { chaves: ['t1', 't2', 't3', 't4'], 'chaves:em': ['2026-12-19T21:00:00.000Z'] };
    const { unmount } = render(<AbaSorteioCampeonato campeonato={camp({ ordem_sorteio: feito })} times={TIMES} temJogos travada={false} ehCoordenacao={false} onMudou={vi.fn()} onIrParaForma={vi.fn()} />);
    expect(screen.getByText('Sorteio realizado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refazer sorteio' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sortear agora' })).toBeNull();
    unmount();
    render(<AbaSorteioCampeonato campeonato={camp({ ordem_sorteio: feito })} times={TIMES} temJogos travada={false} ehCoordenacao onMudou={vi.fn()} onIrParaForma={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Refazer sorteio' })).toBeInTheDocument();
  });

  it('com resultado lançado, nem a coordenação refaz', () => {
    const feito = { chaves: ['t1', 't2', 't3', 't4'] };
    render(<AbaSorteioCampeonato campeonato={camp({ ordem_sorteio: feito })} times={TIMES} temJogos travada ehCoordenacao onMudou={vi.fn()} onIrParaForma={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Refazer sorteio' })).toBeNull();
  });
});

describe('sorteio acontecendo', () => {
  it('revela um time de cada vez', () => {
    vi.useFakeTimers();
    render(<SorteioAoVivo forma={GRUPOS} ordem={['t1', 't2', 't3', 't4']} times={MAPA} tocar />);
    expect(screen.getByText('0 de 4 sorteados')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByText('1 de 4 sorteados')).toBeInTheDocument();
    expect(screen.getByText('Grupo A', { selector: 'span' })).toBeInTheDocument();
    // Cada passo agenda o próximo depois de a tela atualizar: avança o relógio aos poucos.
    for (let i = 0; i < 10; i++) act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByText('4 de 4 sorteados')).toBeInTheDocument();
    expect(screen.getByText('Sorteio realizado')).toBeInTheDocument();
  });

  it('a página pública pergunta de tempos em tempos e começa quando o sorteio sai', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ json: async () => ({ ok: true, feito: false, ordem: [], em: null }) })
      .mockResolvedValue({ json: async () => ({ ok: true, feito: true, ordem: ['t2', 't1', 't3', 't4'], em: '2026-12-19T21:00:00.000Z' }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<SorteioDoCampeonato campeonatoId="c1" forma={GRUPOS} sorteio={null} gruposProntos={{}} jaTemJogos={false} times={MAPA} />);
    expect(screen.getByText('Aguardando o sorteio')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTimeAsync(8000));
    expect(screen.getByText('Aguardando o sorteio')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTimeAsync(8000));
    expect(screen.getByText('Sorteio ao vivo')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/sorteio', { cache: 'no-store' });
    for (let i = 0; i < 12; i++) await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(replace).toHaveBeenCalledWith('/campeonatos/copa-x?aba=sorteio', { scroll: false });
  });
});
