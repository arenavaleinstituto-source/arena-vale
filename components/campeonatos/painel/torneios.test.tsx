import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from '../../fake-consultas';
import { regulamentoPadrao } from '@/lib/campeonatos/regulamento';
import type { FormaDisputa } from '@/lib/campeonatos/tipos';
import type { SituacaoRecompras } from '@/lib/campeonatos/servico';

let sb = fakeConsultas();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));
vi.mock('@/lib/midia/useModalidades', () => ({ useModalidades: () => [{ slug: 'futsal', nome: 'Futsal', frase: '' }] }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { CoordCampeonatos } from '@/components/coord-campeonatos';
import { MeusCampeonatos } from './MeusCampeonatos';
import { EditorFormaDisputa } from './EditorFormaDisputa';
import { AbaRecompras } from './AbaRecompras';
import { GerenciarCampeonato } from './GerenciarCampeonato';
import { EditorRegulamento } from './EditorRegulamento';
import { AbaFormaCampeonato } from './AbaFormaCampeonato';

const DUPLA: FormaDisputa = {
  tipo: 'dupla_eliminacao',
  desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' },
  sets_melhor_de: 3,
  recompra: null,
};

const filtrouTipo = (tipo: string) =>
  sb.consultas.some((c) => c.tabela === 'campeonatos' && c.filtros.some((f) => f[0] === 'eq' && f[1] === 'tipo' && f[2] === tipo));

describe('abas Campeonatos e Torneios', () => {
  it('aba Campeonatos não lista torneios e aba Torneios só lista torneios', async () => {
    sb = fakeConsultas({ campeonatos: [] });
    const { unmount } = render(<CoordCampeonatos tipo="campeonato" />);
    expect(await screen.findByRole('heading', { name: 'Campeonatos' })).toBeInTheDocument();
    await waitFor(() => expect(filtrouTipo('campeonato')).toBe(true));
    expect(filtrouTipo('torneio')).toBe(false);
    unmount();

    sb = fakeConsultas({ campeonatos: [] });
    render(<CoordCampeonatos tipo="torneio" />);
    expect(await screen.findByRole('heading', { name: 'Torneios' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Novo torneio' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Novo campeonato' })).toBeNull();
    await waitFor(() => expect(filtrouTipo('torneio')).toBe(true));
    expect(filtrouTipo('campeonato')).toBe(false);
  });

  it('Novo torneio cria com p_tipo torneio', async () => {
    sb = fakeConsultas({ times: [], inscricoes: [] }, { data: 'c1' });
    const u = userEvent.setup();
    render(<MeusCampeonatos campeonatos={[]} ehCoordenacao tipo="torneio" onAbrir={vi.fn()} />);
    await u.click(screen.getByRole('button', { name: '+ Novo torneio' }));
    expect(screen.getByRole('heading', { name: 'Novo torneio' })).toBeInTheDocument();
    await u.type(screen.getByLabelText('Nome do torneio'), 'Torneio de Verão');
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(sb.rpc).toHaveBeenCalledWith('criar_campeonato', expect.objectContaining({ p_nome: 'Torneio de Verão', p_tipo: 'torneio' })));
  });

  it('Novo campeonato cria com p_tipo campeonato', async () => {
    sb = fakeConsultas({ times: [], inscricoes: [] }, { data: 'c1' });
    const u = userEvent.setup();
    render(<MeusCampeonatos campeonatos={[]} ehCoordenacao tipo="campeonato" onAbrir={vi.fn()} />);
    await u.click(screen.getByRole('button', { name: '+ Novo campeonato' }));
    await u.type(screen.getByLabelText('Nome do campeonato'), 'Copa X');
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(sb.rpc).toHaveBeenCalledWith('criar_campeonato', expect.objectContaining({ p_tipo: 'campeonato' })));
  });

  it('moderador vê o selo Torneio e os dois botões', () => {
    render(
      <MeusCampeonatos
        ehCoordenacao={false}
        campeonatos={[
          { id: 'c1', nome: 'Copa X', ano: 2026, slug: 'copa-x', visivel: true, modalidade: 'futsal', tipo: 'campeonato' },
          { id: 't1', nome: 'Torneio Y', ano: 2026, slug: 'torneio-y', visivel: true, modalidade: 'futsal', tipo: 'torneio' },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: '+ Novo campeonato' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Novo torneio' })).toBeInTheDocument();
    const torneio = screen.getByText('Torneio Y').closest('li') as HTMLElement;
    expect(within(torneio).getByText('Torneio')).toBeInTheDocument();
    expect(within(torneio).getByRole('link', { name: 'Pré-visualizar' })).toHaveAttribute('href', '/torneios/torneio-y');
    const copa = screen.getByText('Copa X').closest('li') as HTMLElement;
    expect(within(copa).queryByText('Torneio')).toBeNull();
    expect(within(copa).getByRole('link', { name: 'Pré-visualizar' })).toHaveAttribute('href', '/campeonatos/copa-x');
  });
});

function EditorComEstado({ n, inicial = DUPLA, onChange }: { n: number; inicial?: FormaDisputa; onChange?: (f: FormaDisputa) => void }) {
  const [f, setF] = useState<FormaDisputa>(inicial);
  return <EditorFormaDisputa valor={f} tipoPlacar="gols" travada={false} temCampanha quantosTimes={n} onChange={(x) => (setF(x), onChange?.(x))} />;
}

describe('EditorDupla', () => {
  it('o editor de um torneio mostra só a dupla eliminação', () => {
    render(<EditorComEstado n={8} />);
    expect(screen.queryByRole('button', { name: 'Pontos corridos' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mata-mata' })).toBeNull();
    expect(screen.getByText('Dupla eliminação')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Prorrogação no jogo único' })).toBeInTheDocument();
  });

  it('ligar recompra pede valor e rodada', async () => {
    const onChange = vi.fn();
    const u = userEvent.setup();
    render(<EditorComEstado n={8} onChange={onChange} />);
    expect(screen.queryByLabelText('Valor da recompra (R$)')).toBeNull();
    await u.click(screen.getByRole('checkbox', { name: 'Permitir recompra' }));
    const rodada = screen.getByLabelText('A recompra vale até') as HTMLSelectElement;
    expect([...rodada.options].map((o) => o.text)).toEqual(['Até a Rodada 1 dos perdedores', 'Até a Rodada 2 dos perdedores', 'Até a Rodada 3 dos perdedores']);
    expect(rodada.selectedOptions[0].text).toBe('Até a Rodada 2 dos perdedores');
    await u.type(screen.getByLabelText('Valor da recompra (R$)'), '30');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ recompra: { valor: 30, ate_rodada: 2 } }));
    await u.selectOptions(rodada, '1');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ recompra: { valor: 30, ate_rodada: 1 } }));
    await u.click(screen.getByRole('checkbox', { name: 'Permitir recompra' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ recompra: null }));
  });

  it('com placar por sets, pede melhor de 3 ou 5', () => {
    render(<EditorFormaDisputa valor={DUPLA} tipoPlacar="sets" travada={false} temCampanha quantosTimes={4} onChange={vi.fn()} />);
    expect(screen.getByLabelText('Melhor de')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Prorrogação no jogo único' })).toBeNull();
  });
});

const SITUACAO: SituacaoRecompras = {
  temRecompra: true,
  fechada: false,
  podeFechar: false,
  vagas: 2,
  ocupadas: 1,
  valor: 30,
  elegiveis: [{ time: 't3', jogoId: 'j3', rodada: 1, eliminadoPor: 't4', nome: 'Panteras' }],
  recompras: [
    { id: 'r1', time: 't1', nome: 'Leões', paga: false, cobrancaId: 'cob1' },
    { id: 'r2', time: 't2', nome: 'Tigres', paga: true, cobrancaId: 'cob2' },
  ],
  sorteadas: [],
};

function respostas(situacao: SituacaoRecompras) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    let corpo: unknown = { ok: true };
    if (metodo === 'GET') corpo = { ok: true, situacao };
    if (url.endsWith('/fechar')) corpo = { ok: true, sorteadas: [], canceladas: ['r1'], avisos: [] };
    return { ok: true, json: async () => corpo } as Response;
  });
}

describe('AbaRecompras', () => {
  let fetchMock: ReturnType<typeof respostas>;
  beforeEach(() => {
    fetchMock = respostas(SITUACAO);
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('mostra as vagas e o que fazer com cada recompra', async () => {
    render(<AbaRecompras campeonatoId="c1" onMudou={vi.fn()} />);
    expect(await screen.findByText('Vagas de recompra: 1 de 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recompras' })).toBeInTheDocument();

    const leoes = screen.getByText('Leões').closest('li') as HTMLElement;
    expect(within(leoes).getByRole('link', { name: 'Ver cobrança Pix' })).toHaveAttribute('href', '/pagar/cob1');
    expect(within(leoes).getByRole('button', { name: 'Marcar como pago' })).toBeInTheDocument();
    expect(within(leoes).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();

    const tigres = screen.getByText('Tigres').closest('li') as HTMLElement;
    expect(within(tigres).getByText('Paga')).toBeInTheDocument();
    expect(within(tigres).queryByRole('button', { name: 'Cancelar' })).toBeNull();
    expect(within(tigres).queryByRole('button', { name: 'Marcar como pago' })).toBeNull();

    expect(screen.getByRole('button', { name: 'Fechar recompras e sortear repescagem' })).toBeDisabled();
  });

  it('botão Recompra de um elegível registra a recompra', async () => {
    const u = userEvent.setup();
    render(<AbaRecompras campeonatoId="c1" onMudou={vi.fn()} />);
    const panteras = (await screen.findByText('Panteras')).closest('li') as HTMLElement;
    await u.click(within(panteras).getByRole('button', { name: 'Recompra' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/recompras', expect.objectContaining({ method: 'POST', body: JSON.stringify({ time_id: 't3' }) })),
    );
  });

  it('Marcar como pago e Cancelar chamam a rota da recompra', async () => {
    const u = userEvent.setup();
    render(<AbaRecompras campeonatoId="c1" onMudou={vi.fn()} />);
    const leoes = (await screen.findByText('Leões')).closest('li') as HTMLElement;
    await u.click(within(leoes).getByRole('button', { name: 'Marcar como pago' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/recompras/r1', expect.objectContaining({ body: JSON.stringify({ acao: 'pagar' }) })));
    await u.click(within(screen.getByText('Leões').closest('li') as HTMLElement).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/recompras/r1', expect.objectContaining({ body: JSON.stringify({ acao: 'cancelar' }) })));
  });

  it('ao fechar, a pergunta lista as não pagas que serão canceladas', async () => {
    fetchMock = respostas({ ...SITUACAO, podeFechar: true });
    vi.stubGlobal('fetch', fetchMock);
    const onMudou = vi.fn();
    const u = userEvent.setup();
    render(<AbaRecompras campeonatoId="c1" onMudou={onMudou} />);
    await u.click(await screen.findByRole('button', { name: 'Fechar recompras e sortear repescagem' }));
    const pergunta = screen.getByRole('alertdialog');
    expect(within(pergunta).getByText(/Leões/)).toBeInTheDocument();
    expect(within(pergunta).queryByText(/Tigres/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/campeonatos/c1/recompras/fechar', expect.anything());
    await u.click(within(pergunta).getByRole('button', { name: 'Sim, fechar e sortear' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/recompras/fechar', expect.objectContaining({ method: 'POST' })));
    await waitFor(() => expect(onMudou).toHaveBeenCalled());
  });
});

function campeonatoDoBanco(tipo: 'campeonato' | 'torneio', forma: FormaDisputa) {
  return {
    id: 'c1', nome: 'Torneio Y', ano: 2026, slug: 'torneio-y', visivel: true, modalidade: 'futsal', categoria: null, status: 'em_andamento',
    logo_url: null, formato: null, tipo, regulamento: regulamentoPadrao('gols', forma), ordem_sorteio: {}, fases_destravadas: [],
  };
}

describe('GerenciarCampeonato', () => {
  beforeEach(() => vi.stubGlobal('fetch', respostas(SITUACAO)));
  afterEach(() => vi.unstubAllGlobals());

  it('mostra a aba Recompras só para a coordenação em torneio com recompra', async () => {
    const comRecompra: FormaDisputa = { ...DUPLA, recompra: { valor: 30, ate_rodada: 2 } };
    sb = fakeConsultas({ campeonatos: [campeonatoDoBanco('torneio', comRecompra)], inscricoes: [], jogos: [], profiles: [] });
    const { unmount } = render(<GerenciarCampeonato id="c1" ehCoordenacao />);
    expect(await screen.findByRole('button', { name: 'Recompras' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pré-visualizar' })).toHaveAttribute('href', '/torneios/torneio-y');
    unmount();

    render(<GerenciarCampeonato id="c1" ehCoordenacao={false} />);
    expect(await screen.findByRole('button', { name: 'Jogos' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recompras' })).toBeNull();
  });

  it('torneio sem recompra não mostra a aba Recompras', async () => {
    sb = fakeConsultas({ campeonatos: [campeonatoDoBanco('torneio', DUPLA)], inscricoes: [], jogos: [], profiles: [] });
    render(<GerenciarCampeonato id="c1" ehCoordenacao />);
    expect(await screen.findByRole('button', { name: 'Jogos' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recompras' })).toBeNull();
  });
});

describe('EditorRegulamento do torneio', () => {
  it('não mostra pontuação nem critérios de tabela (torneio não tem tabela)', () => {
    render(<EditorRegulamento valor={regulamentoPadrao('gols', DUPLA)} onChange={vi.fn()} />);
    expect(screen.queryByText('Pontuação')).toBeNull();
    expect(screen.queryByText('Critérios de desempate (em ordem)')).toBeNull();
    expect(screen.getByText('Placar do W.O.')).toBeInTheDocument();
  });
});

describe('rodadas da recompra com folgas e depois do sorteio', () => {
  it('com 5 times, a Rodada 1 dos perdedores (sem jogos) não é oferecida', async () => {
    render(<EditorComEstado n={5} />);
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Permitir recompra' }));
    const rodada = screen.getByLabelText('A recompra vale até') as HTMLSelectElement;
    expect([...rodada.options].map((o) => o.text)).toEqual(['Até a Rodada 2 dos perdedores', 'Até a Rodada 3 dos perdedores']);
    expect(rodada.selectedOptions[0].text).toBe('Até a Rodada 2 dos perdedores');
  });

  it('na aba Forma de disputa, com os jogos já criados, as rodadas seguem o número de times', async () => {
    const oito = Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}`, nome: `Time ${i + 1}` }));
    render(<AbaFormaCampeonato campeonatoId="c1" regulamento={regulamentoPadrao('gols', DUPLA)} times={oito} temJogos travada={false} onMudou={vi.fn()} onIrParaSorteio={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Permitir recompra' }));
    const rodada = screen.getByLabelText('A recompra vale até') as HTMLSelectElement;
    expect([...rodada.options].map((o) => o.value)).toEqual(['1', '2', '3']);
    expect(rodada.value).toBe('2');
  });
});
