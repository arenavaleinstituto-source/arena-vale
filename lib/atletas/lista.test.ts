import { describe, expect, it } from 'vitest';
import { conferirLista, lerLinhas, linhasDoTexto } from './lista';

const A = '529.982.247-25';
const B = '111.444.777-35';
const Z = '012.345.678-90';
const ler = (t: string) => lerLinhas(linhasDoTexto(t)).map((a) => [a.nome, a.cpf]);

describe('lista de atletas', () => {
  it('planilha com cabeçalho: usa as colunas, em qualquer ordem', () => {
    expect(
      lerLinhas([['Leões FC'], ['Nº', 'CPF', 'NOME COMPLETO', 'Posição'], ['10', '52998224725', 'João da Silva', 'Ala'], ['', '', '', ''], ['x', '11144477735', "Ana D'Ávila", '']]),
    ).toEqual([
      { nome: 'João da Silva', cpf: A, numero: 10, posicao: 'Ala' },
      { nome: "Ana D'Ávila", cpf: B, numero: null, posicao: null },
    ]);
  });
  it('CPF que perdeu o zero da frente na planilha volta completo', () => {
    expect(lerLinhas([['Nome', 'CPF'], ['Zé Lima', '1234567890']])[0].cpf).toBe(Z);
    expect(ler('Zé Lima 1234567890')).toEqual([['Zé Lima', Z]]);
  });
  it('texto de WhatsApp: numeração, traços, marcadores e CPF sem pontos', () => {
    expect(ler(`LISTA DO TIME LEÕES\n\n1. João da Silva - ${A}\n2) Ana Souza 11144477735\n• Zé Lima, CPF: ${Z}`)).toEqual([['João da Silva', A], ['Ana Souza', B], ['Zé Lima', Z]]);
  });
  it('CPF antes do nome e camisa no texto', () => {
    expect(lerLinhas([[`${A} João da Silva camisa 10`]])).toEqual([{ nome: 'João da Silva', cpf: A, numero: 10, posicao: null }]);
  });
  it('nome numa linha e CPF na outra', () => {
    expect(ler(`Nome: João da Silva\nCPF: ${A}\nAna Souza\n${B}`)).toEqual([['João da Silva', A], ['Ana Souza', B]]);
  });
  it('telefone não vira CPF quando o CPF está na linha', () => {
    expect(ler(`João da Silva 47999998888 ${A}`)).toEqual([['João da Silva', A]]);
    expect(ler(`João da Silva 10 ${A}`)).toEqual([['João da Silva', A]]);
  });
  it('sobrenome com hífen fica inteiro', () => {
    expect(ler(`Ana Sá-Pereira - ${A}`)).toEqual([['Ana Sá-Pereira', A]]);
  });
  it('atleta sem CPF ou com CPF errado aparece para corrigir', () => {
    expect(ler('3. Pedro Souza\nCarlos Reis 529.982.247-2')).toEqual([['Pedro Souza', ''], ['Carlos Reis', '529.982.247-2']]);
  });
  it('PDF: título acima do cabeçalho não vira atleta', () => {
    expect(lerLinhas([['LEÕES FC'], ['Nº ; Nome completo ; CPF'], [`1 ; João da Silva ; ${A}`], ['2 ; Pedro Souza']]).map((a) => a.nome)).toEqual(['João da Silva', 'Pedro Souza']);
  });
  it('CSV com ponto e vírgula e aspas', () => {
    expect(ler(`Nome;CPF;Camisa\n"Silva; João";${A};7`)).toEqual([['Silva; João', A]]);
  });
  it('confere cada atleta', () => {
    const l = [{ nome: 'João', cpf: A }, { nome: 'João', cpf: '52998224725' }, { nome: '', cpf: B }, { nome: 'Ana', cpf: '111' }, { nome: 'Zé', cpf: Z }];
    expect(conferirLista(l, [Z.replace(/\D/g, '')])).toEqual(['pronto', 'repetido', 'sem-nome', 'cpf-invalido', 'ja-no-time']);
  });
});
