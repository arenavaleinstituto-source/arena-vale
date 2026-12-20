/** Pix "copia e cola" (BR Code do Banco Central): texto que o banco de quem paga entende, com valor e destino. */
export type DadosPix = { chave: string; nome: string; cidade: string; valor: number; identificador: string };

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, '0')}${valor}`;

/** O padrão aceita só letras sem acento, números e espaço. */
const simples = (v: string, max: number) =>
  v.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, max).trim();

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), em 4 dígitos hexadecimais. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (const b of new TextEncoder().encode(texto)) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function pixCopiaECola(d: DadosPix): string {
  const corpo = [
    campo('00', '01'),
    campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', d.chave.trim())),
    campo('52', '0000'),
    campo('53', '986'),
    campo('54', d.valor.toFixed(2)),
    campo('58', 'BR'),
    campo('59', simples(d.nome, 25) || 'ARENA VALE'),
    campo('60', simples(d.cidade, 15) || 'BLUMENAU'),
    campo('62', campo('05', d.identificador.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')),
    '6304',
  ].join('');
  return corpo + crc16(corpo);
}

/** Aceita a chave como a pessoa digita e devolve no formato do Pix; null quando não parece uma chave. */
export function normalizarChavePix(v: string): string | null {
  const t = v.trim();
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t)) return t.toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return t.length <= 77 ? t.toLowerCase() : null;
  const d = t.replace(/\D/g, '');
  if (/^\+55/.test(t)) return d.length === 12 || d.length === 13 ? `+${d}` : null;
  if (/[^\d.\-/\s]/.test(t)) return null;
  return d.length === 11 || d.length === 14 ? d : null;
}

/** "1.234,56", "1234,5" ou "1234.56" → 1234.56; null quando não é um valor maior que zero. */
export function lerValor(v: string): number | null {
  const t = v.replace(/[R$\s]/g, '');
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return t && Number.isFinite(n) && n > 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : null;
}

export const emReais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
