import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { EscolhaDaCota } from './EscolhaDaCota';

describe('EscolhaDaCota', () => {
  it('começa na Cota Master, com os benefícios e o WhatsApp dela', () => {
    render(<EscolhaDaCota whatsapp="5547900000000" />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByText('3 opções')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Cota Master/ })).toBeChecked();
    expect(screen.getByText('Primeiro lugar na seção de patrocinadores da tela inicial')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Garantir Cota Master' });
    expect(link.getAttribute('href')).toContain('wa.me/5547900000000?text=');
    expect(decodeURIComponent(link.getAttribute('href')!)).toContain('interesse na Cota Master');
  });

  it('ao escolher outra cota, troca os benefícios e a mensagem do botão', () => {
    render(<EscolhaDaCota whatsapp="5547900000000" />);
    fireEvent.click(screen.getByRole('radio', { name: /Cota Institucional/ }));
    expect(screen.getByText('Associação ao Projeto Social Arena Vale')).toBeInTheDocument();
    expect(screen.queryByText('Primeiro lugar na seção de patrocinadores da tela inicial')).toBeNull();
    const link = screen.getByRole('link', { name: 'Garantir Cota Institucional' });
    expect(decodeURIComponent(link.getAttribute('href')!)).toContain('interesse na Cota Institucional');
  });
});
