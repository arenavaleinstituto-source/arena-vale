import { describe, expect, it } from 'vitest';
import { atalhoDaModalidade, enderecoDaModalidade, fraseDaModalidade, modalidadeAtual, modalidadePorSlug, MODALIDADES_SITE, nomeAtual, slugDoNome } from './modalidades';
import { slugDaModalidade } from './campeonatos';

describe('modalidades', () => {
  it('cria o identificador a partir do nome', () => {
    expect(slugDoNome('Beach Tennis')).toBe('beach-tennis');
    expect(slugDoNome('  Vôlei de Praia ')).toBe('volei-de-praia');
    expect(slugDoNome('Futebol 7')).toBe('futebol-7');
    expect(slugDoNome('Handebol!!')).toBe('handebol');
  });

  it('frase padrão: "O palco do <modalidade> é aqui."', () => {
    expect(fraseDaModalidade('Handebol')).toBe('O palco do handebol é aqui.');
  });

  it('as 4 de sempre continuam como reserva', () => {
    expect(MODALIDADES_SITE.map((m) => m.slug)).toEqual(['futsal', 'futebol7', 'basquete', 'volei']);
  });

  it('"Futebol 7" e "Society" aparecem só como "Society"; o endereço é /modalidades/society', () => {
    expect(['futebol7', 'futsal'].map(enderecoDaModalidade)).toEqual(['society', 'futsal']);
    expect(modalidadePorSlug('society')?.slug).toBe('futebol7');
    expect(modalidadePorSlug('futebol7')?.slug).toBe('futebol7');
    expect(modalidadePorSlug('nao-existe')).toBeNull();
    expect(['Futebol 7', 'futebol7', 'Futebol de 7', 'FUTEBOL 7 SOCIETY', 'Society', 'Futebol Society'].map(nomeAtual)).toEqual(Array(6).fill('Society'));
    expect(['Futebol', 'Futsal', 'futsal'].map(nomeAtual)).toEqual(['Futebol', 'Futsal', 'futsal']);
    expect(modalidadeAtual({ slug: 'futebol7', nome: 'Futebol 7', frase: 'O palco do futebol 7 é aqui.' })).toEqual({ slug: 'futebol7', nome: 'Society', frase: 'O palco do society é aqui.' });
    expect(modalidadeAtual({ slug: 'volei', nome: 'Vôlei', frase: 'Frase da coordenação.' }).frase).toBe('Frase da coordenação.');
  });

  it('atalho pelo nome: só quando a modalidade está cadastrada, sem ligar para acento e maiúscula', () => {
    expect(atalhoDaModalidade('Vôlei', MODALIDADES_SITE)).toBe('/modalidades/volei');
    expect(atalhoDaModalidade('Society', MODALIDADES_SITE)).toBe('/modalidades/society');
    expect(atalhoDaModalidade('Vôlei de praia', [{ slug: 'beach', nome: 'VOLEI DE PRAIA', frase: '' }])).toBe('/modalidades/beach');
    expect(atalhoDaModalidade('Vôlei de praia', MODALIDADES_SITE)).toBeNull();
    expect(atalhoDaModalidade('Futebol', MODALIDADES_SITE)).toBeNull();
  });

  it('a agenda reconhece modalidades novas pelo nome', () => {
    expect(slugDaModalidade('Beach Tennis')).toBe('beach-tennis');
    expect(slugDaModalidade('Futebol de 7')).toBe('futebol7');
    expect(slugDaModalidade('Basquetebol')).toBe('basquete');
    expect(slugDaModalidade('Vôlei de Praia')).toBe('volei-de-praia');
    expect(slugDaModalidade('Vôlei Feminino')).toBe('volei');
    expect(slugDaModalidade('Futsal Adulto')).toBe('futsal');
  });
});
