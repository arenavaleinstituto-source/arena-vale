import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from '../../fake-consultas';
import { regulamentoPadrao } from '@/lib/campeonatos/regulamento';

let sb = fakeConsultas();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));
vi.mock('@/lib/midia/useModalidades', () => ({ useModalidades: () => [{ slug: 'futsal', nome: 'Futsal', frase: '' }] }));
const enviarCapa = vi.fn();
const tirarCapa = vi.fn();
vi.mock('./api', async (original) => ({ ...(await original<typeof import('./api')>()), enviarCapa: (...a: unknown[]) => enviarCapa(...a), tirarCapa: (...a: unknown[]) => tirarCapa(...a) }));
vi.mock('@/lib/ui/imagem', () => ({ reduzirImagem: async (f: File) => f }));

import { AbaTimesCampeonato } from './AbaTimesCampeonato';
import { AbaFormaCampeonato } from './AbaFormaCampeonato';
import { AbaDadosCampeonato } from './AbaDadosCampeonato';

const TIMES = [
  { id: 't1', nome: 'Leões', sigla: 'LEO', escudo_url: null, escudo_cor: null },
  { id: 't2', nome: 'Tigres', sigla: 'TIG', escudo_url: null, escudo_cor: null },
];

describe('AbaTimesCampeonato', () => {
  it('sem permissão para editar o time, não aparece o botão Editar', async () => {
    sb = fakeConsultas({}, { data: false });
    render(<AbaTimesCampeonato campeonatoId="c1" times={TIMES} temJogos={false} ehCoordenacao={false} onMudou={vi.fn()} />);
    await waitFor(() => expect(sb.rpc).toHaveBeenCalledWith('pode_editar_time_cadastrado', { t: 't1' }));
    expect(screen.queryByRole('button', { name: /Editar/ })).toBeNull();
  });

  it('com permissão, edita nome e sigla', async () => {
    sb = fakeConsultas({}, { data: true });
    render(<AbaTimesCampeonato campeonatoId="c1" times={TIMES} temJogos={false} ehCoordenacao={false} onMudou={vi.fn()} />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Editar Leões' }));
    const nome = screen.getByLabelText('Novo nome de Leões');
    await u.clear(nome);
    await u.type(nome, 'Leões FC');
    await u.click(screen.getByRole('button', { name: 'Salvar time' }));
    await waitFor(() => expect(sb.escritas.find((e) => e.tabela === 'times')?.payload).toEqual({ nome: 'Leões FC', sigla: 'LEO' }));
  });
});

describe('AbaFormaCampeonato', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    sb = fakeConsultas();
    vi.stubGlobal('confirm', vi.fn(() => true));
  });
  afterEach(() => vi.unstubAllGlobals());

  const abrir = () =>
    render(<AbaFormaCampeonato campeonatoId="c1" regulamento={regulamentoPadrao('gols')} times={TIMES} temJogos travada={false} onMudou={vi.fn()} onIrParaSorteio={vi.fn()} />);

  it('com jogos gerados, pergunta e recria com formaMudou', async () => {
    fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, jogos: [], avisos: ['O Jogo 3 já foi disputado e foi mantido.'] }) });
    vi.stubGlobal('fetch', fetchMock);
    abrir();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Mata-mata' }));
    await u.click(screen.getByRole('button', { name: 'Salvar forma de disputa' }));
    expect(window.confirm).toHaveBeenCalledWith('Recriar os jogos que ainda não foram disputados?');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/campeonatos/c1/gerar', expect.anything()));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ formaMudou: true, simular: false, forma: { tipo: 'mata_mata' } });
    expect(await screen.findByText('O Jogo 3 já foi disputado e foi mantido.')).toBeInTheDocument();
  });

  it('mostra o erro da trava', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ ok: false, erro: 'A forma de disputa não pode mudar depois do primeiro resultado. Peça à ARENA VALE para destravar.' }) }));
    abrir();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Mata-mata' }));
    await u.click(screen.getByRole('button', { name: 'Salvar forma de disputa' }));
    expect(await screen.findByText('A forma de disputa não pode mudar depois do primeiro resultado. Peça à ARENA VALE para destravar.')).toBeInTheDocument();
  });

  it('se a pessoa não confirmar, nada é recriado', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    abrir();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Mata-mata' }));
    await u.click(screen.getByRole('button', { name: 'Salvar forma de disputa' }));
    expect(f).not.toHaveBeenCalled();
  });
});

describe('AbaDadosCampeonato', () => {
  it('salva nome, ano, categoria, modalidade e situação', async () => {
    sb = fakeConsultas();
    const campeonato = { id: 'c1', nome: 'Copa X', ano: 2026, categoria: null, modalidade: 'futsal', status: 'em_andamento', logo_url: null, capa_url: null };
    render(<AbaDadosCampeonato campeonato={campeonato} onMudou={vi.fn()} />);
    const u = userEvent.setup();
    await u.clear(screen.getByLabelText('Nome do campeonato'));
    await u.type(screen.getByLabelText('Nome do campeonato'), 'Copa Y');
    await u.selectOptions(screen.getByLabelText('Situação'), 'finalizado');
    await u.click(screen.getByRole('button', { name: 'Salvar dados' }));
    await waitFor(() => expect(sb.escritas.find((e) => e.tabela === 'campeonatos')?.payload).toMatchObject({ nome: 'Copa Y', status: 'finalizado', ano: 2026 }));
  });

  describe('arte de divulgação', () => {
    const base = { id: 'c1', nome: 'Copa X', ano: 2026, categoria: null, modalidade: 'futsal', status: 'em_andamento', logo_url: null };
    const png = () => new File([new Uint8Array(10)], 'arte.png', { type: 'image/png' });
    beforeEach(() => {
      sb = fakeConsultas();
      enviarCapa.mockReset();
      tirarCapa.mockReset();
    });

    it('sem arte: campo para enviar e nenhum botão de tirar', () => {
      render(<AbaDadosCampeonato campeonato={{ ...base, capa_url: null }} onMudou={vi.fn()} />);
      expect(screen.getByLabelText('Enviar a arte de divulgação')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Tirar a arte' })).toBeNull();
    });

    it('envia a arte, mostra na moldura e avisa', async () => {
      enviarCapa.mockResolvedValue({ ok: true, url: 'https://cdn.test/capas/c1-1.jpg' });
      const onMudou = vi.fn();
      render(<AbaDadosCampeonato campeonato={{ ...base, capa_url: null }} onMudou={onMudou} />);
      const arquivo = png();
      await userEvent.setup().upload(screen.getByLabelText('Enviar a arte de divulgação'), arquivo);
      await waitFor(() => expect(enviarCapa).toHaveBeenCalledWith('c1', arquivo));
      expect(await screen.findByRole('img', { name: 'Arte de divulgação de Copa X' })).toHaveAttribute('src', 'https://cdn.test/capas/c1-1.jpg');
      expect(screen.getByText('Arte atualizada.')).toBeInTheDocument();
      expect(onMudou).toHaveBeenCalled();
      expect(screen.getByLabelText('Trocar a arte de divulgação')).toBeEnabled();
    });

    it('com arte: troca o rótulo e tira a arte', async () => {
      tirarCapa.mockResolvedValue({ ok: true });
      render(<AbaDadosCampeonato campeonato={{ ...base, capa_url: 'https://cdn.test/a.jpg' }} onMudou={vi.fn()} />);
      expect(screen.getByLabelText('Trocar a arte de divulgação')).toBeInTheDocument();
      await userEvent.setup().click(screen.getByRole('button', { name: 'Tirar a arte' }));
      await waitFor(() => expect(tirarCapa).toHaveBeenCalledWith('c1'));
      expect(await screen.findByText('Arte retirada.')).toBeInTheDocument();
      expect(screen.queryByRole('img', { name: 'Arte de divulgação de Copa X' })).toBeNull();
      expect(screen.getAllByRole('img', { name: 'Copa X' }).length).toBeGreaterThan(0);
    });

    it('falha no envio: mantém a arte anterior, mostra o erro e libera o campo', async () => {
      enviarCapa.mockResolvedValue({ ok: false, erro: 'A imagem passa de 5 MB.' });
      render(<AbaDadosCampeonato campeonato={{ ...base, capa_url: 'https://cdn.test/a.jpg' }} onMudou={vi.fn()} />);
      await userEvent.setup().upload(screen.getByLabelText('Trocar a arte de divulgação'), png());
      expect(await screen.findByText('A imagem passa de 5 MB.')).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Arte de divulgação de Copa X' })).toHaveAttribute('src', 'https://cdn.test/a.jpg');
      expect(screen.getByLabelText('Trocar a arte de divulgação')).toBeEnabled();
    });

    it('arquivo que não é imagem ou grande demais nem é enviado', async () => {
      render(<AbaDadosCampeonato campeonato={{ ...base, capa_url: null }} onMudou={vi.fn()} />);
      const u = userEvent.setup({ applyAccept: false });
      await u.upload(screen.getByLabelText('Enviar a arte de divulgação'), new File(['x'], 'a.txt', { type: 'text/plain' }));
      expect(await screen.findByText('A arte precisa ser uma imagem de até 5 MB.')).toBeInTheDocument();
      await u.upload(screen.getByLabelText('Enviar a arte de divulgação'), new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'g.png', { type: 'image/png' }));
      expect(enviarCapa).not.toHaveBeenCalled();
    });
  });
});
