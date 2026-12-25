import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }));

import { EnviarLista } from './EnviarLista';

const A = '529.982.247-25';
const B = '111.444.777-35';
const Z = '012.345.678-90';

async function colar(texto: string, noElenco: string[] = []) {
  const onEntraram = vi.fn().mockResolvedValue(undefined);
  render(<EnviarLista inscricaoId="i1" cpfsNoElenco={noElenco} onEntraram={onEntraram} />);
  const u = userEvent.setup();
  await u.click(screen.getByLabelText('Ou cole a lista aqui'));
  await u.paste(texto);
  await u.click(screen.getByRole('button', { name: 'Ler lista colada' }));
  return { u, onEntraram };
}

describe('EnviarLista', () => {
  beforeEach(() => rpc.mockReset());

  it('mostra o que leu e só grava depois de confirmar', async () => {
    rpc.mockResolvedValueOnce({ data: 'l1', error: null }).mockResolvedValueOnce({ data: 'l2', error: null });
    const { u, onEntraram } = await colar(`Nome;CPF;Camisa;Posição\nJoão da Silva;${A};10;Ala\nAna Souza;${B};;`);
    expect(await screen.findByText('2 atletas lidos')).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
    await u.click(screen.getByRole('button', { name: 'Colocar 2 atletas no time' }));
    expect(await screen.findByText('2 atletas entraram no elenco.')).toBeInTheDocument();
    expect(rpc).toHaveBeenNthCalledWith(1, 'inscrever_atleta', { p_inscricao: 'i1', p_cpf: '52998224725', p_nome: 'João da Silva', p_posicao: 'Ala', p_numero: 10, p_foto_url: null });
    expect(onEntraram).toHaveBeenCalledWith({ l1: '52998224725', l2: '11144477735' });
    expect(screen.queryByText('2 atletas lidos')).toBeNull();
  });

  it('corrige o CPF errado na própria lista', async () => {
    rpc.mockResolvedValue({ data: 'l1', error: null });
    const { u } = await colar('João da Silva 529.982.247-24');
    expect(await screen.findByText('CPF inválido')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Colocar 0 atletas no time' })).toBeDisabled();
    const campo = screen.getByLabelText('CPF do atleta');
    await u.clear(campo);
    await u.type(campo, '52998224725');
    expect(campo).toHaveValue(A);
    await u.click(screen.getByRole('button', { name: 'Colocar 1 atleta no time' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  });

  it('quem o banco recusa fica na lista com o motivo; os outros entram', async () => {
    const motivo = 'Este atleta já está inscrito neste campeonato pelo time Leões.';
    rpc.mockResolvedValueOnce({ data: null, error: { message: motivo } }).mockResolvedValueOnce({ data: 'l2', error: null });
    const { u, onEntraram } = await colar(`João da Silva ${A}\nAna Souza ${B}`);
    await u.click(await screen.findByRole('button', { name: 'Colocar 2 atletas no time' }));
    expect(await screen.findByText(motivo)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('1 atleta entrou no elenco. 1 ficou na lista abaixo, com o motivo.');
    expect(screen.queryByText('Ana Souza')).toBeNull();
    expect(onEntraram).toHaveBeenCalledWith({ l2: '11144477735' });
  });

  it('repetido e quem já está no elenco não são enviados', async () => {
    rpc.mockResolvedValue({ data: 'l1', error: null });
    const { u } = await colar(`João ${A}\nJoão ${A}\nZé Lima ${Z}`, ['01234567890']);
    expect(await screen.findByText('Repetido na lista')).toBeInTheDocument();
    expect(screen.getByText('Já está no elenco')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Colocar 1 atleta no time' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  });

  it('texto sem atleta explica o que falta', async () => {
    await colar('1234');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não achei nenhum atleta');
  });
});
