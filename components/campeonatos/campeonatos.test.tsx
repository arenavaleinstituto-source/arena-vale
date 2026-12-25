import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ResumoCampeonato } from '@/lib/campeonatos/busca';

const resumo = (p: Partial<ResumoCampeonato>): ResumoCampeonato => ({
  id: 'c1', slug: 'copa-x-2026', nome: 'Copa X', ano: 2026, categoria: null, modalidade: 'futsal',
  logo_url: null, capa_url: null, status: 'em_andamento', fase_atual: 'Quartas de final', encerrado: false, tipo: 'campeonato', ...p,
});

let lista: ResumoCampeonato[] = [];
const pedidos: (string | undefined)[] = [];
vi.mock('@/lib/campeonatos/busca', () => ({ buscarCampeonatosPublicos: async (tipo?: string) => (pedidos.push(tipo), lista) }));
vi.mock('@/lib/midia/config', async () => {
  const p = await import('@/lib/midia/config-padrao');
  return { ...p, lerConfigSite: async () => p.CONFIG_PADRAO };
});
vi.mock('@/lib/midia/modalidades-busca', () => ({
  buscarModalidades: async () => [
    { slug: 'futsal', nome: 'Futsal', frase: '' },
    { slug: 'volei', nome: 'Vôlei', frase: '' },
  ],
}));

import { EscudoTime } from './EscudoTime';
import { EscudoCampeonato } from './EscudoCampeonato';
import { CartaoCampeonato } from './CartaoCampeonato';
import Pagina from '@/app/campeonatos/page';
import PaginaTorneios from '@/app/torneios/page';

describe('EscudoTime', () => {
  it('sem escudo enviado, mostra o escudo padrão desenhado com a sigla', () => {
    render(<EscudoTime time={{ nome: 'Leões', sigla: 'LEO', escudo_url: null, escudo_cor: null }} tamanho={40} />);
    expect(screen.getByRole('img', { name: 'Leões' }).getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
  });
  it('com escudo enviado, usa a imagem', () => {
    render(<EscudoTime time={{ nome: 'Leões', sigla: 'LEO', escudo_url: 'https://x/e.png', escudo_cor: null }} tamanho={24} />);
    expect(screen.getByRole('img', { name: 'Leões' })).toHaveAttribute('src', 'https://x/e.png');
  });
});

describe('EscudoCampeonato', () => {
  it('sem foto, usa as iniciais do nome', () => {
    render(<EscudoCampeonato campeonato={{ nome: 'Copa do Vale Futsal', logo_url: null }} tamanho={96} />);
    const src = decodeURIComponent(screen.getByRole('img', { name: 'Copa do Vale Futsal' }).getAttribute('src') ?? '');
    expect(src).toContain('CVF');
  });

  it('o escudo padrão é branco com borda vermelha, taça preta acima das letras e sem faixa', () => {
    render(<EscudoCampeonato campeonato={{ nome: 'Copa Passeio', logo_url: null }} tamanho={96} />);
    const src = decodeURIComponent(screen.getByRole('img', { name: 'Copa Passeio' }).getAttribute('src') ?? '');
    expect(src).not.toContain('rotate(');
    expect(src).not.toContain('<polygon');
    expect(src).toContain('fill="#ffffff" stroke="#e50914"');
    expect(src).toContain('data-detalhe="taca"');
    expect(src).toMatch(/<text[^>]*fill="#0b0b0d"/);
  });
});

describe('CartaoCampeonato', () => {
  it('leva à página do campeonato e mostra modalidade, ano e fase', () => {
    render(<CartaoCampeonato c={resumo({})} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/campeonatos/copa-x-2026');
    expect(link.textContent).toContain('Copa X');
    expect(link.textContent).toContain('2026');
    expect(link.textContent).toContain('Quartas de final');
  });

  it('CartaoCampeonato de torneio aponta para /torneios/<slug>', () => {
    render(<CartaoCampeonato c={resumo({ tipo: 'torneio', slug: 'verao' })} />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/torneios/verao');
  });

  it('com arte de divulgação: mostra a arte na moldura, sem o escudo', () => {
    render(<CartaoCampeonato c={resumo({ capa_url: 'https://cdn.test/a.jpg' })} />);
    const arte = screen.getByRole('img', { name: 'Arte de divulgação de Copa X' });
    expect(arte).toHaveAttribute('src', 'https://cdn.test/a.jpg');
    expect(arte).toHaveClass('object-cover');
    expect(screen.queryByRole('img', { name: 'Copa X' })).toBeNull();
  });

  it('sem arte: o escudo aparece dentro da moldura', () => {
    render(<CartaoCampeonato c={resumo({})} />);
    expect(screen.getByRole('img', { name: 'Copa X' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Arte de divulgação/ })).toBeNull();
  });

  it('com ou sem arte, a moldura tem o mesmo tamanho', () => {
    const { unmount } = render(<CartaoCampeonato c={resumo({ capa_url: 'https://cdn.test/a.jpg' })} />);
    const comArte = screen.getByRole('img', { name: 'Arte de divulgação de Copa X' }).parentElement!;
    expect(comArte).toHaveClass('aspect-[4/3]', 'sm:w-60');
    unmount();
    render(<CartaoCampeonato c={resumo({})} />);
    const semArte = screen.getByRole('img', { name: 'Copa X' }).parentElement!;
    expect(semArte.className).toBe(comArte.className);
  });

  it('nome comprido quebra em linhas, sem cortar', () => {
    render(<CartaoCampeonato c={resumo({ nome: 'JASC 2026 - Fase Estadual de Basquete Adulto Masculino' })} />);
    const nome = screen.getByText('JASC 2026 - Fase Estadual de Basquete Adulto Masculino');
    expect(nome).toHaveClass('break-words');
    expect(nome).not.toHaveClass('truncate');
  });

  it('palavra única muito comprida também quebra (não corta no celular)', () => {
    render(<CartaoCampeonato c={resumo({ nome: 'SUPERCAMPEONATOVALEENSEDEFUTSAL' })} />);
    const nome = screen.getByText('SUPERCAMPEONATOVALEENSEDEFUTSAL');
    expect(nome).toHaveClass('[overflow-wrap:anywhere]');
    expect(nome.parentElement).toHaveClass('min-w-0');
  });

  it('ordem: moldura, modalidade e ano, nome, fase', () => {
    render(<CartaoCampeonato c={resumo({})} nomeModalidade="Futsal" />);
    const texto = screen.getByRole('link').textContent ?? '';
    expect(texto.indexOf('Futsal')).toBeLessThan(texto.indexOf('Copa X'));
    expect(texto.indexOf('Copa X')).toBeLessThan(texto.indexOf('Quartas de final'));
    const link = screen.getByRole('link');
    expect(link.firstElementChild).toContainElement(screen.getByRole('img', { name: 'Copa X' }));
  });
});

describe('/torneios', () => {
  it('pede só os torneios e tem o título TORNEIOS', async () => {
    pedidos.length = 0;
    lista = [resumo({ id: 't1', nome: 'Torneio de Verão', slug: 'verao', tipo: 'torneio' })];
    render(await PaginaTorneios({ searchParams: Promise.resolve({}) }));
    expect(pedidos).toEqual(['torneio']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Torneios/i);
    expect(screen.getByRole('link', { name: /Torneio de Verão/ })).toHaveAttribute('href', '/torneios/verao');
  });

  it('/campeonatos pede só os campeonatos', async () => {
    pedidos.length = 0;
    lista = [];
    render(await Pagina({ searchParams: Promise.resolve({}) }));
    expect(pedidos).toEqual(['campeonato']);
  });
});

describe('/campeonatos', () => {
  it('por padrão mostra só os em andamento', async () => {
    lista = [resumo({ id: 'a', nome: 'Copa Viva' }), resumo({ id: 'b', slug: 'liga-velha-2025', nome: 'Liga Velha', encerrado: true, status: 'finalizado' })];
    render(await Pagina({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText('Copa Viva')).toBeInTheDocument();
    expect(screen.queryByText('Liga Velha')).toBeNull();
  });
  it('a aba Encerrados mostra os encerrados', async () => {
    lista = [resumo({ id: 'a', nome: 'Copa Viva' }), resumo({ id: 'b', nome: 'Liga Velha', encerrado: true })];
    render(await Pagina({ searchParams: Promise.resolve({ situacao: 'encerrados' }) }));
    expect(screen.getByText('Liga Velha')).toBeInTheDocument();
    expect(screen.queryByText('Copa Viva')).toBeNull();
  });
  it('tem a entrada para os Atletas Destaques', async () => {
    lista = [];
    render(await Pagina({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole('link', { name: /Atletas Destaques/ })).toHaveAttribute('href', '/atletasdestaques');
  });
  it('filtra por modalidade', async () => {
    lista = [resumo({ id: 'a', nome: 'Copa Futsal' }), resumo({ id: 'b', nome: 'Copa Vôlei', modalidade: 'volei' })];
    render(await Pagina({ searchParams: Promise.resolve({ modalidade: 'volei' }) }));
    expect(screen.getByText('Copa Vôlei')).toBeInTheDocument();
    expect(screen.queryByText('Copa Futsal')).toBeNull();
  });
  it('busca pelo nome nos encerrados, sem ligar para acento e maiúscula', async () => {
    lista = [
      resumo({ id: 'a', nome: 'Copa Verão 2025', encerrado: true }),
      resumo({ id: 'b', nome: 'Liga Inverno 2025', encerrado: true }),
      resumo({ id: 'c', nome: 'Copa Verão 2026' }),
    ];
    render(await Pagina({ searchParams: Promise.resolve({ situacao: 'encerrados', busca: 'VERAO' }) }));
    expect(screen.getByRole('searchbox', { name: 'Buscar pelo nome' })).toHaveValue('VERAO');
    expect(screen.getByText('Copa Verão 2025')).toBeInTheDocument();
    expect(screen.queryByText('Liga Inverno 2025')).toBeNull();
    expect(screen.queryByText('Copa Verão 2026')).toBeNull();
  });
  it('busca sem resultado avisa', async () => {
    lista = [resumo({ id: 'a', nome: 'Liga Inverno', encerrado: true })];
    render(await Pagina({ searchParams: Promise.resolve({ situacao: 'encerrados', busca: 'praia' }) }));
    expect(screen.getByText(/Nada encontrado com "praia"/)).toBeInTheDocument();
  });
});

describe('título do campeonato', () => {
  it('mostra só o nome, sem o ano ao lado', async () => {
    const { readFileSync } = await import('node:fs');
    const pagina = readFileSync('components/campeonatos/PaginaDoEvento.tsx', 'utf8');
    expect(pagina).toMatch(/<h1>\s*\{c\.nome\}\s*<\/h1>/);
  });
});
