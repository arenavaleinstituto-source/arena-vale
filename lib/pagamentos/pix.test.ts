import { describe, expect, it } from 'vitest';
import { crc16, lerValor, normalizarChavePix, pixCopiaECola } from './pix';

describe('Pix copia e cola', () => {
  it('CRC16 confere com o exemplo do padrão', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('gera igual ao exemplo do manual do BR Code do Banco Central', () => {
    const exemplo = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
    expect(crc16(exemplo)).toBe('1D3D');
  });

  it('tira acentos, respeita os tamanhos e põe o valor com 2 casas', () => {
    const p = pixCopiaECola({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Associação Arena Vale de Esportes', cidade: 'São José dos Campos', valor: 150, identificador: 'ab-12' });
    expect(p).toContain('5406150.00');
    expect(p).toContain('5924ASSOCIACAO ARENA VALE DE');
    expect(p).toContain('SAO JOSE DOS CA');
    expect(p).toContain('62080504ab12');
    expect(p.slice(-4)).toBe(crc16(p.slice(0, -4)));
  });

  it('entende os tipos de chave', () => {
    expect(normalizarChavePix('40.694.741/0001-34')).toBe('40694741000134');
    expect(normalizarChavePix('+55 47 98844-4404')).toBe('+5547988444404');
    expect(normalizarChavePix('Financeiro@Exemplo.com')).toBe('financeiro@exemplo.com');
    expect(normalizarChavePix('abc')).toBeNull();
    expect(normalizarChavePix('12345')).toBeNull();
  });

  it('lê valores como a pessoa digita', () => {
    expect(lerValor('R$ 1.234,56')).toBe(1234.56);
    expect(lerValor('150')).toBe(150);
    expect(lerValor('0')).toBeNull();
    expect(lerValor('abc')).toBeNull();
  });
});
