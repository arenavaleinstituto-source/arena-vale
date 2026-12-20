import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from '../fake-consultas';

let sb = fakeConsultas();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));

import { DetalhesDoJogo } from './DetalhesDoJogo';
import { GolsECartoes } from './GolsECartoes';
import { SumulaDoJogo } from './SumulaDoJogo';

const casa = { id: 't1', nome: 'Leões' };
const fora = { id: 't2', nome: 'Tigres' };
const GOL = { id: 'e1', tipo: 'gol', minuto: 12, time_id: 't1', jogador_id: 'a1', jogador_nome: 'Beto', contra: false };
const SUMULA = {
  status: 'rascunho', arbitro_nome: 'Juca', observacoes: null, 'capitão_casa_nome': null, 'capitão_visitante_nome': null,
  assinada_casa_em: null, assinada_visitante_em: null, motivo_contestacao: null, validada_em: null, hash_conteudo: 'abc',
};
const jogo = { id: 'j1', ordem: 1, status: 'finalizado', vaga_casa: null, vaga_visitante: null, jogo_volta_de: null };

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('GolsECartoes', () => {
  it('avisa quando os gols registrados não batem com o placar', async () => {
    sb = fakeConsultas({ eventos_jogo: [GOL] });
    render(<GolsECartoes jogoId="j1" campeonatoId="c1" casa={casa} fora={fora} placar={{ casa: 2, fora: 0 }} />);
    expect(await screen.findByText(/não batem com o placar/)).toHaveTextContent('(1 x 0)');
  });

  it('cartão precisa do atleta; gol contra vai sem atleta', async () => {
    sb = fakeConsultas({ eventos_jogo: [], jogadores: [] });
    render(<GolsECartoes jogoId="j1" campeonatoId={null} casa={casa} fora={fora} placar={null} />);
    const u = userEvent.setup();
    await screen.findByText('Nada registrado ainda.');
    await u.selectOptions(screen.getByLabelText('Atleta'), 'contra');
    await u.click(screen.getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(sb.escritas.at(-1)?.payload).toMatchObject({ tipo: 'gol', contra: true, jogador_id: null, time_id: 't1' }));
    await u.selectOptions(screen.getByLabelText('O que foi'), 'cartao_vermelho');
    await u.click(screen.getByRole('button', { name: 'Registrar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha o atleta');
    expect(sb.escritas).toHaveLength(1);
  });
});

describe('SumulaDoJogo', () => {
  it('jogo encerrado com rascunho: pede as assinaturas', async () => {
    sb = fakeConsultas({ sumulas: [SUMULA] });
    render(<SumulaDoJogo jogoId="j1" casa="Leões" fora="Tigres" encerrado ehCoordenacao />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Pedir assinaturas' }));
    expect(sb.rpc).toHaveBeenCalledWith('liberar_sumula', { p_jogo: 'j1' });
  });

  it('jogo em andamento não pede assinatura', async () => {
    sb = fakeConsultas({ sumulas: [SUMULA] });
    render(<SumulaDoJogo jogoId="j1" casa="Leões" fora="Tigres" encerrado={false} ehCoordenacao />);
    await screen.findByRole('button', { name: 'Salvar súmula' });
    expect(screen.queryByRole('button', { name: 'Pedir assinaturas' })).toBeNull();
  });

  it('moderador só valida com as duas assinaturas', async () => {
    sb = fakeConsultas({ sumulas: [{ ...SUMULA, status: 'pendente_assinatura', assinada_casa_em: '2026-11-20T22:00:00Z' }] });
    render(<SumulaDoJogo jogoId="j1" casa="Leões" fora="Tigres" encerrado ehCoordenacao={false} />);
    await screen.findByText('Aguardando assinaturas');
    expect(screen.queryByRole('button', { name: 'Validar súmula' })).toBeNull();
  });
});

describe('DetalhesDoJogo: apagar', () => {
  const base = { jogoId: 'j1', campeonatoId: 'c1', casa, fora, placar: { casa: 0, fora: 0 }, encerrado: true, ehCoordenacao: true };

  it('confirma, apaga só este jogo e avisa a tela', async () => {
    sb = fakeConsultas();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onApagado = vi.fn();
    render(<DetalhesDoJogo {...base} jogo={jogo} jogos={[jogo]} onApagado={onApagado} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Apagar jogo' }));
    await waitFor(() => expect(onApagado).toHaveBeenCalled());
    expect(sb.escritas).toEqual([expect.objectContaining({ tabela: 'jogos', op: 'delete', filtros: [['eq', 'id', 'j1']] })]);
  });

  it('não apaga quando outro jogo espera o resultado', async () => {
    sb = fakeConsultas();
    const final = { ...jogo, id: 'j2', ordem: 2, vaga_casa: { tipo: 'vencedor' as const, jogo: 1 } };
    render(<DetalhesDoJogo {...base} jogo={jogo} jogos={[jogo, final]} onApagado={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Apagar jogo' }));
    expect(screen.getByRole('alert')).toHaveTextContent('espera o resultado');
    expect(sb.escritas).toHaveLength(0);
  });
});
