import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from '../fake-consultas';

let sb = fakeConsultas();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

import { AbaInscricoes } from './AbaInscricoes';
import { AbaEquipes } from './AbaEquipes';
import { AbaComentarios } from './AbaComentarios';
import { AbaPagamentos } from './AbaPagamentos';
import { AbaPatrocinadores } from './AbaPatrocinadores';
import { SumulasParaAssinar, type SumulaDoCapitao } from '../capitao/SumulasParaAssinar';
import { COLUNAS_PATROCINADOR } from '@/lib/midia/patrocinador-colunas';
import type { Patrocinador } from '@/lib/supabase/types';

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('AbaInscricoes', () => {
  const pedido = {
    id: 'p1', equipe_nome: 'Leões', modalidade: 'Futsal', categoria: 'Livre', cidade: 'Blumenau', responsavel_nome: 'Ana', responsavel_cpf: '52998224725',
    responsavel_telefone: '47999990000', responsavel_email: null, campeonato_id: null, atletas: [{ nome: 'Beto', camisa: '9', posicao: '', documento: '' }], created_at: '2026-11-20T22:00:00Z',
  };

  it('aprovar exige o campeonato e tira o pedido da lista', async () => {
    sb = fakeConsultas({ solicitacoes_inscricao: [pedido], campeonatos: [{ id: 'c1', nome: 'Copa', ano: 2026 }] }, { data: { incluidos: 1, pulados: 0 } });
    render(<AbaInscricoes />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Aprovar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha em qual campeonato');
    await u.selectOptions(screen.getByLabelText('Entra em qual campeonato'), 'c1');
    await u.click(screen.getByRole('button', { name: 'Aprovar' }));
    expect(await screen.findByText(/Leões aprovada, com 1 atleta/)).toBeInTheDocument();
    expect(sb.rpc).toHaveBeenCalledWith('aprovar_solicitacao', { p_solicitacao: 'p1', p_campeonato: 'c1' });
    expect(screen.getByText('Nenhum pedido esperando resposta.')).toBeInTheDocument();
  });

  it('recusar o time do capitão manda o motivo', async () => {
    sb = fakeConsultas({ inscricoes: [{ id: 'i1', time: { nome: 'Tigres' }, campeonato: { nome: 'Copa', ano: 2026 } }] });
    render(<AbaInscricoes />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Recusar' }));
    await u.type(screen.getByLabelText('Motivo da recusa'), 'Falta o elenco');
    await u.click(screen.getByRole('button', { name: 'Confirmar recusa' }));
    await waitFor(() => expect(sb.rpc).toHaveBeenCalledWith('decidir_inscricao', { p_inscricao: 'i1', p_aprovar: false, p_motivo: 'Falta o elenco' }));
  });
});

describe('AbaEquipes', () => {
  it('só oferece apagar para time sem jogo', async () => {
    const t = { sigla: null, cidade: null, escudo_url: null, escudo_cor: null };
    sb = fakeConsultas({ times: [{ id: 't1', nome: 'Leões', ...t }, { id: 't2', nome: 'Tigres', ...t }], jogos: [{ time_casa_id: 't1', time_visitante_id: null }] });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AbaEquipes />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Apagar Tigres' }));
    expect(screen.queryByRole('button', { name: 'Apagar Leões' })).toBeNull();
    expect(sb.rpc).toHaveBeenCalledWith('apagar_time', { p_time: 't2' });
    expect(await screen.findByText('Tigres foi apagado.')).toBeInTheDocument();
  });
});

describe('AbaComentarios', () => {
  it('aprovar passa o comentário para "No site"', async () => {
    sb = fakeConsultas({ noticia_comentarios: [{ id: 'k1', autor_nome: 'Rui', texto: 'Boa!', status: 'pendente', created_at: '2026-11-20T22:00:00Z', noticia: { id: 'n1', titulo: 'Final' } }] });
    render(<AbaComentarios />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Aprovar' }));
    expect(await screen.findByRole('button', { name: 'No site (1)' })).toBeInTheDocument();
    expect(sb.escritas[0]).toMatchObject({ op: 'update', payload: { status: 'aprovado' } });
  });
});

describe('AbaPagamentos', () => {
  it('cria a cobrança com o valor lido do jeito brasileiro', async () => {
    sb = fakeConsultas({ pagamento_config: [], cobrancas: [] });
    render(<AbaPagamentos />);
    const u = userEvent.setup();
    await screen.findByText('Nenhuma cobrança ainda.');
    await u.type(screen.getByLabelText('O que é'), 'Taxa');
    await u.type(screen.getByLabelText('Quem paga'), 'Leões');
    await u.type(screen.getByLabelText('Valor (R$)'), '1.250,50');
    await u.click(screen.getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(sb.escritas[0]).toMatchObject({ tabela: 'cobrancas', op: 'insert', payload: { descricao: 'Taxa', pagador_nome: 'Leões', valor: 1250.5 } }));
  });

  it('chave Pix errada não é salva', async () => {
    sb = fakeConsultas({ pagamento_config: [], cobrancas: [] });
    render(<AbaPagamentos />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Chave'), 'minha chave');
    await u.click(screen.getByRole('button', { name: 'Salvar chave' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('não parece certa');
    expect(sb.escritas).toHaveLength(0);
  });
});

describe('AbaPatrocinadores', () => {
  it('editar grava no patrocinador escolhido, sem criar outro', async () => {
    const p = { id: 'x1', nome: 'Padaria', cota: 'Bronze', valor_mensal: 100, ativo: true, created_at: '', updated_at: '' } as Patrocinador;
    sb = fakeConsultas({ patrocinadores: [{ ...p, nome: 'Padaria Nova', valor_mensal: undefined }] });
    render(<AbaPatrocinadores iniciais={[p]} userId="u1" />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Editar Padaria' }));
    const d = within(screen.getByRole('dialog', { name: 'Editar patrocinador' }));
    await u.clear(d.getByLabelText('Nome'));
    await u.type(d.getByLabelText('Nome'), 'Padaria Nova');
    await u.click(d.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Padaria Nova')).toBeInTheDocument();
    expect(screen.getByText(/R\$ 100\/mês/)).toBeInTheDocument();
    expect(sb.escritas[0].filtros).toContainEqual(['select', COLUNAS_PATROCINADOR]);
    expect(sb.escritas).toHaveLength(1);
    expect(sb.escritas[0]).toMatchObject({ op: 'update', payload: { nome: 'Padaria Nova', cota: 'Bronze', valor_mensal: 100, ativo: true } });
  });
});

describe('SumulasParaAssinar', () => {
  const s: SumulaDoCapitao = {
    jogoId: 'j1', campeonato: 'Copa', casa: 'Leões', fora: 'Tigres', placar: '2 x 1', quando: '20/11 · 19:30', jaAssinei: false,
    sumula: {
      status: 'pendente_assinatura', arbitro_nome: null, observacoes: null, 'capitão_casa_nome': null, 'capitão_visitante_nome': null,
      assinada_casa_em: null, assinada_visitante_em: null, motivo_contestacao: null, validada_em: null, hash_conteudo: 'x',
    },
  };

  it('assina com o nome completo', async () => {
    sb = fakeConsultas();
    render(<SumulasParaAssinar sumulas={[s]} />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Seu nome completo'), 'Ana Souza');
    await u.click(screen.getByRole('button', { name: 'Assinar' }));
    await waitFor(() => expect(sb.rpc).toHaveBeenCalledWith('assinar_sumula', { p_jogo: 'j1', p_nome: 'Ana Souza' }));
  });

  it('quem já assinou não vê o formulário', () => {
    render(<SumulasParaAssinar sumulas={[{ ...s, jaAssinei: true }]} />);
    expect(screen.queryByRole('button', { name: 'Assinar' })).toBeNull();
  });
});
