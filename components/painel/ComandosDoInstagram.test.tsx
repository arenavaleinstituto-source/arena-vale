import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ComandosDoInstagram } from './ComandosDoInstagram';

function area(writeText: () => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}

it('copia o comando escolhido e avisa', async () => {
  const writeText = vi.fn(async () => {});
  area(writeText);
  render(<ComandosDoInstagram />);
  fireEvent.click(screen.getByRole('button', { name: 'Copiar /postar-instagram' }));
  expect(await screen.findByText('Comando copiado.')).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith('/postar-instagram');
});

it('avisa quando o navegador não deixa copiar', async () => {
  area(async () => Promise.reject(new Error('negado')));
  render(<ComandosDoInstagram />);
  fireEvent.click(screen.getByRole('button', { name: 'Copiar /postar-instagram ensaio' }));
  expect(await screen.findByText(/Não consegui copiar/)).toBeTruthy();
});
