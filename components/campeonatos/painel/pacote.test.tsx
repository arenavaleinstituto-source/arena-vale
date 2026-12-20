import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from '../../fake-consultas';
import { regulamentoPadrao } from '@/lib/campeonatos/regulamento';
import { SEM_PACOTE } from '@/lib/campeonatos/pacote';

let sb = fakeConsultas();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));
vi.mock('@/lib/midia/useModalidades', () => ({ useModalidades: () => [{ slug: 'futsal', nome: 'Futsal', frase: '' }] }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { GerenciarCampeonato } from './GerenciarCampeonato';
import { ControlesCoordenacao } from './ControlesCoordenacao';
import { NovoCampeonato } from './NovoCampeonato';

function campeonato(organizacao: boolean) {
  return {
    id: 'c1', nome: 'Copa X', ano: 2026, slug: 'copa-x', visivel: true, organizacao, modalidade: 'futsal', categoria: null, status: 'em_andamento',
    logo_url: null, formato: null, tipo: 'campeonato', regulamento: regulamentoPadrao('gols'), ordem_sorteio: {}, fases_destravadas: [],
  };
}
const abrir = (organizacao: boolean, ehCoordenacao: boolean) => {
  sb = fakeConsultas({ campeonatos: [campeonato(organizacao)], inscricoes: [], jogos: [], profiles: [], campeonato_moderadores: [] });
  return render(<GerenciarCampeonato id="c1" ehCoordenacao={ehCoordenacao} />);
};

describe('pacote Organização no gerenciador', () => {
  it('moderador sem o pacote não vê a aba Forma de disputa e lê o aviso', async () => {
    abrir(false, false);
    expect(await screen.findByRole('button', { name: 'Jogos' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Forma de disputa' })).toBeNull();
    expect(screen.getByText(SEM_PACOTE)).toBeInTheDocument();
  });

  it('moderador com o pacote vê a aba Forma de disputa', async () => {
    abrir(true, false);
    expect(await screen.findByRole('button', { name: 'Forma de disputa' })).toBeInTheDocument();
    expect(screen.queryByText(SEM_PACOTE)).toBeNull();
  });

  it('a coordenação organiza mesmo sem o pacote', async () => {
    abrir(false, true);
    expect(await screen.findByRole('button', { name: 'Forma de disputa' })).toBeInTheDocument();
  });
});

describe('chave do pacote nos controles da ARENA VALE', () => {
  beforeEach(() => {
    sb = fakeConsultas({ campeonato_moderadores: [], profiles: [] });
  });

  it('ligar "Pacote Organização" grava organizacao = true', async () => {
    render(<ControlesCoordenacao campeonato={{ id: 'c1', nome: 'Copa X', slug: 'copa-x', visivel: true, organizacao: false, fases_destravadas: [] }} fasesComResultado={[]} onMudou={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Pacote Organização' }));
    await waitFor(() => expect(sb.escritas.find((e) => e.tabela === 'campeonatos')?.payload).toEqual({ organizacao: true }));
    expect(await screen.findByText(/Pacote Organização liberado/)).toBeInTheDocument();
  });

  it('desligar grava organizacao = false', async () => {
    render(<ControlesCoordenacao campeonato={{ id: 'c1', nome: 'Copa X', slug: 'copa-x', visivel: true, organizacao: true, fases_destravadas: [] }} fasesComResultado={[]} onMudou={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Pacote Organização' }));
    await waitFor(() => expect(sb.escritas.find((e) => e.tabela === 'campeonatos')?.payload).toEqual({ organizacao: false }));
  });
});

describe('assistente de criação', () => {
  it('sem o pacote, tem só Dados, Times e Regulamento', () => {
    render(<NovoCampeonato onCriado={vi.fn()} organiza={false} />);
    const passos = within(screen.getByRole('list', { name: 'Passos' })).getAllByRole('listitem').map((li) => li.textContent);
    expect(passos).toEqual(['1. Dados e escudo', '2. Times', '3. Regulamento']);
  });

  it('com o pacote, tem os 5 passos', () => {
    render(<NovoCampeonato onCriado={vi.fn()} />);
    expect(within(screen.getByRole('list', { name: 'Passos' })).getAllByRole('listitem')).toHaveLength(5);
  });
});
