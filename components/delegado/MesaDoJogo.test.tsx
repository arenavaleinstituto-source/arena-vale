import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from '../fake-consultas';

const sb = fakeConsultas({ jogadores: [{ id: 'a1', nome: 'Beto', numero_camisa: 9, posicao: null, foto_url: null }] });
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));

import { MesaDoJogo, type JogoDelegado } from './MesaDoJogo';

const base: JogoDelegado = {
  id: 'j1', campeonato_id: 'c1', data: '2026-11-20T19:00:00', local: 'Ginásio', status: 'ao_vivo',
  placar_casa: 1, placar_visitante: 0, nome_casa_custom: null, nome_visitante_custom: null,
  casa: { id: 't1', nome: 'Leões' }, fora: { id: 't2', nome: 'Tigres' },
};

describe('MesaDoJogo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ao finalizar, pede o recálculo das vagas do campeonato', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, avisos: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<MesaDoJogo jogos={[base]} ehCoordenador={false} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Finalizar jogo/ }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/recalcular', { method: 'POST' }));
    expect(await screen.findByText('Jogo finalizado!')).toBeInTheDocument();
  });

  it('com outro jogo marcado, avisa para escolher o próximo e o encerrado continua encerrado ao voltar nele', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, avisos: [] }) }));
    render(<MesaDoJogo jogos={[base, { ...base, id: 'j2', status: 'agendado', placar_casa: 0 }]} ehCoordenador={false} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: '+ GOL LEÕES' }));
    await u.click(await screen.findByRole('button', { name: /Finalizar jogo/ }));
    expect(await screen.findByText('Jogo finalizado! Escolha o próximo jogo na lista acima.')).toBeInTheDocument();
    const lista = screen.getByRole('combobox', { name: 'Escolha o jogo' });
    await u.selectOptions(lista, 'j2');
    expect(screen.getByRole('button', { name: /Iniciar jogo/ })).toBeInTheDocument();
    await u.selectOptions(lista, 'j1');
    expect(screen.getByText('Este jogo está finalizado.')).toBeInTheDocument();
    expect(screen.getByText('2 × 0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ GOL LEÕES' })).toBeNull();
  });

  it('falha no recálculo não trava a tela', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sem rede')));
    render(<MesaDoJogo jogos={[base]} ehCoordenador={false} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Finalizar jogo/ }));
    expect(await screen.findByText('Jogo finalizado!')).toBeInTheDocument();
  });

  it('time ainda não definido aparece como "A definir"', () => {
    render(<MesaDoJogo jogos={[{ ...base, fora: null, data: null }]} ehCoordenador={false} />);
    expect(screen.getAllByText('A definir').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Invalid Date/)).toBeNull();
  });

  it('depois do gol, registra quem marcou no time certo', async () => {
    sb.escritas.length = 0;
    render(<MesaDoJogo jogos={[base]} ehCoordenador={false} />);
    const u = userEvent.setup();
    await screen.findByText('Nada registrado ainda.');
    await u.click(screen.getByRole('button', { name: '+ GOL TIGRES' }));
    await waitFor(() => expect(screen.getByLabelText('Time')).toHaveValue('t2'));
    await u.selectOptions(screen.getByLabelText('Atleta'), 'a1');
    await u.click(screen.getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(sb.escritas.find((e) => e.tabela === 'eventos_jogo' && e.op === 'insert')?.payload).toMatchObject({ jogo_id: 'j1', tipo: 'gol', time_id: 't2', jogador_id: 'a1' }));
  });
});
