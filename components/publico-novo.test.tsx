import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
let usuario: { id: string } | null = null;
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: usuario } }) }, rpc }) }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));

import { ConversaNoticia } from './noticias/ConversaNoticia';
import { FormInscricao } from './inscricao/FormInscricao';
import { Artilharia } from './campeonatos/Artilharia';
import { PagarPix } from './pagamentos/PagarPix';
import { voltaSegura } from './conta/ContaTorcedor';

afterEach(() => {
  vi.unstubAllGlobals();
  rpc.mockReset();
  usuario = null;
});

function respostas(comentarios: unknown[] = []) {
  rpc.mockImplementation(async (f: string) =>
    f === 'curtidas_da_noticia' ? { data: [{ total: 2, minha: false }], error: null } : f === 'comentarios_da_noticia' ? { data: comentarios, error: null } : { data: 'pendente', error: null },
  );
}

describe('ConversaNoticia', () => {
  it('visitante vê as curtidas e o convite para entrar, sem formulário', async () => {
    respostas();
    render(<ConversaNoticia noticiaId="n1" />);
    expect(await screen.findByRole('link', { name: 'Entrar ou criar conta' })).toHaveAttribute('href', '/conta?volta=%2Fnoticias%2Fn1');
    expect(screen.queryByLabelText('Seu comentário')).toBeNull();
  });

  it('torcedor curte e comenta; o comentário espera a liberação', async () => {
    usuario = { id: 'u1' };
    respostas();
    render(<ConversaNoticia noticiaId="n1" />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: '2 curtidas' }));
    expect(await screen.findByRole('button', { name: '3 curtidas' })).toHaveAttribute('aria-pressed', 'true');
    await u.type(screen.getByLabelText('Seu comentário'), 'Que jogo!');
    await u.click(screen.getByRole('button', { name: 'Comentar' }));
    expect(await screen.findByText(/depois que a coordenação liberar/)).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('comentar_noticia', { p_noticia: 'n1', p_texto: 'Que jogo!' });
  });

  it('se o banco falhar, a notícia fica sem a conversa, sem erro na tela', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    const { container } = render(<ConversaNoticia noticiaId="n1" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

describe('FormInscricao', () => {
  it('mostra o que falta e não envia', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    render(<FormInscricao whatsapp="5547900000000" campeonatos={[]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Enviar inscrição' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o nome da equipe.');
    expect(f).not.toHaveBeenCalled();
  });

  it('completo: grava e oferece avisar no WhatsApp, sem CPF no texto', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ ok: true }) }));
    vi.stubGlobal('scrollTo', vi.fn());
    render(<FormInscricao whatsapp="5547900000000" campeonatos={[]} />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Nome da equipe'), 'Leões');
    await u.type(screen.getByLabelText('Categoria'), 'Livre');
    await u.type(screen.getByLabelText('Cidade'), 'Blumenau');
    await u.type(screen.getByLabelText('Nome completo'), 'Ana Souza');
    await u.type(screen.getByLabelText('CPF'), '52998224725');
    await u.type(screen.getByLabelText('WhatsApp com DDD'), '47999990000');
    await u.type(screen.getByLabelText('Atleta 1'), 'Beto');
    await u.click(screen.getByRole('checkbox'));
    await u.click(screen.getByRole('button', { name: 'Enviar inscrição' }));
    const link = await screen.findByRole('link', { name: 'Avisar pelo WhatsApp' });
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain('Leões');
    expect(link.getAttribute('href')).not.toMatch(/529/);
  });
});

describe('Artilharia', () => {
  it('lista artilheiros e cartões; sem nada, explica', () => {
    const t = { t1: { nome: 'Leões', sigla: null, escudo_url: null, escudo_cor: null } };
    const { rerender } = render(<Artilharia eventos={[{ id: '1', tipo: 'gol', minuto: 1, time_id: 't1', jogador_id: 'a', jogador_nome: 'Beto', contra: false }]} times={t} />);
    expect(screen.getByRole('cell', { name: /Beto/ })).toHaveTextContent('Leões');
    expect(screen.getByText('Nenhum cartão até agora.')).toBeInTheDocument();
    rerender(<Artilharia eventos={[]} times={t} />);
    expect(screen.getByText(/depois dos primeiros gols/)).toBeInTheDocument();
  });
});

describe('PagarPix', () => {
  it('"Já paguei" avisa a coordenação uma vez', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ ok: true }) }));
    render(<PagarPix id="c1" codigo="000201" qr="data:," recebedor="Arena Vale" informada={false} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Já paguei' }));
    expect(await screen.findByRole('button', { name: 'Aviso enviado' })).toBeDisabled();
  });
});

describe('voltaSegura', () => {
  it('só aceita o endereço de uma notícia deste site', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(voltaSegura(`/noticias/${id}`)).toBe(`/noticias/${id}`);
    for (const v of ['https://evil.com', '//evil.com', `/noticias/${id}/../../x`, '/coordenador', null]) expect(voltaSegura(v)).toBeNull();
  });
});
