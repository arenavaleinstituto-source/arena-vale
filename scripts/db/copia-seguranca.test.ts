import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { caminhoLocal, FORA_DA_COPIA, pastasParaApagar } from './copia-seguranca';

describe('pastasParaApagar', () => {
  it('apaga só as cópias datadas mais antigas que o limite', () => {
    const nomes = ['2026-12-01', 'arquivos', '2026-12-15', '2026-12-08', 'historico-das-copias.txt'];
    expect(pastasParaApagar(nomes, 2)).toEqual(['2026-12-01']);
  });

  it('não apaga nada enquanto não passa do limite', () => {
    expect(pastasParaApagar(['2026-12-01', '2026-12-08'], 12)).toEqual([]);
  });
});

describe('caminhoLocal', () => {
  it('monta o caminho dentro da pasta do bucket', () => {
    expect(caminhoLocal('/copias', 'galeria', 'album/foto.jpg')).toBe(path.join('/copias', 'galeria', 'album', 'foto.jpg'));
  });

  it('não deixa um nome com .. sair da pasta', () => {
    expect(caminhoLocal('/copias', 'galeria', '../../fora.jpg')).toBe(path.join('/copias', 'galeria', 'fora.jpg'));
  });
});

it('chaves de integração ficam fora da cópia', () => {
  expect(FORA_DA_COPIA.has('instagram_conta')).toBe(true);
  expect(FORA_DA_COPIA.has('jogadores')).toBe(false);
});
