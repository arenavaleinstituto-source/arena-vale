import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { CircuitoModalidades } from './CircuitoModalidades';

describe('CircuitoModalidades', () => {
  // jsdom não desenha em canvas: o componente precisa seguir sem ele.
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('lista as 11 modalidades da arte: com Futsal e Society, sem Surfe, Ginástica e Skate', () => {
    render(<CircuitoModalidades />);
    const lista = screen.getByRole('list', { name: 'Esportes no Arena Vale' });
    const nomes = within(lista).getAllByRole('listitem').map((li) => li.querySelector('.circuito-rotulo')?.textContent);
    expect(nomes).toHaveLength(11);
    expect(nomes).toEqual(expect.arrayContaining(['Futsal', 'Society', 'Vôlei de praia', 'Futebol']));
    expect(nomes).not.toContain('Surfe');
    expect(nomes).not.toContain('Ginástica');
    expect(nomes).not.toContain('Skate');
  });

  it('os 11 selos usam o mesmo estilo de desenho: ícone de traço', () => {
    render(<CircuitoModalidades />);
    const lista = screen.getByRole('list', { name: 'Esportes no Arena Vale' });
    for (const li of within(lista).getAllByRole('listitem')) {
      expect(li.querySelectorAll('.circuito-icone path').length).toBeGreaterThan(0);
      expect(li.querySelector('img')).toBeNull();
    }
  });

  it('o selo com cartão vira atalho para a página da modalidade; os outros não são clicáveis', () => {
    render(
      <CircuitoModalidades
        modalidades={[
          { slug: 'futebol7', nome: 'Society', frase: '' },
          { slug: 'volei', nome: 'Vôlei', frase: '' },
          { slug: 'xadrez', nome: 'Xadrez', frase: '' },
        ]}
      />,
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Society' })).toHaveAttribute('href', '/modalidades/society');
    expect(screen.getByRole('link', { name: 'Vôlei' })).toHaveAttribute('href', '/modalidades/volei');
    expect(screen.queryByRole('link', { name: 'Vôlei de praia' })).toBeNull();
    expect(screen.getByText('Boxe')).toBeInTheDocument();
  });

  it('mostra a logo e a frase da marca', () => {
    render(<CircuitoModalidades />);
    expect(screen.getByAltText('Arena Vale')).toHaveAttribute('src', '/modalidades/logo-arena.png');
    expect(screen.getByText(/O palco do esporte/)).toBeInTheDocument();
  });

  it('renderiza no servidor com as posições já no HTML (sem pular na hidratação)', () => {
    const html = renderToString(<CircuitoModalidades />);
    expect(html).toContain('--xl:800');
    expect(html).toContain('--xa:540');
  });
});
