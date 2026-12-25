import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { juntarLinhas, lerArquivo } from './ler-arquivo';
import { lerLinhas } from './lista';

const A = '529.982.247-25';
const arquivo = (nome: string, dados: Uint8Array | string) => {
  const bytes = typeof dados === 'string' ? strToU8(dados) : dados;
  return { name: nome, size: bytes.length, arrayBuffer: async () => bytes.slice().buffer } as unknown as File;
};
const pacote = (partes: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(partes).map(([n, x]) => [n, strToU8(x)])));
const M = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const wp = (t: string) => `<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;

describe('ler o arquivo da lista', () => {
  it('Excel: textos comuns, CPF como número e coluna vazia no meio', async () => {
    const bytes = pacote({
      'xl/sharedStrings.xml': `<sst ${M}><si><t>Nome</t></si><si><t>CPF</t></si><si><r><t>João </t></r><r><t>da Silva</t></r></si><si><t>Camisa</t></si></sst>`,
      'xl/worksheets/sheet1.xml': `<worksheet ${M}><sheetData/></worksheet>`,
      'xl/worksheets/sheet2.xml': `<worksheet ${M}><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>3</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>5.2998224725E10</v></c><c r="D2"><v>10</v></c></row></sheetData></worksheet>`,
    });
    expect(lerLinhas(await lerArquivo(arquivo('time.xlsx', bytes)))).toEqual([{ nome: 'João da Silva', cpf: A, numero: 10, posicao: null }]);
  });
  it('o modelo do site abre e está vazio', async () => {
    const linhas = await lerArquivo(arquivo('m.xlsx', new Uint8Array(readFileSync('public/modelo-lista-de-atletas.xlsx'))));
    expect(linhas[0]).toEqual(['NOME COMPLETO', 'CPF', 'CAMISA', 'POSIÇÃO']);
    expect(lerLinhas(linhas)).toEqual([]);
  });
  it('Word: tabela e texto solto', async () => {
    const tabela = `<w:tbl><w:tr><w:tc>${wp('Nome')}</w:tc><w:tc>${wp('CPF')}</w:tc></w:tr><w:tr><w:tc>${wp('João da Silva')}</w:tc><w:tc>${wp(A)}</w:tc></w:tr></w:tbl>`;
    const bytes = pacote({ 'word/document.xml': `<w:document ${W}><w:body>${wp('Leões FC')}${tabela}${wp('Ana Souza - 111.444.777-35')}</w:body></w:document>` });
    expect(lerLinhas(await lerArquivo(arquivo('time.docx', bytes))).map((a) => a.nome)).toEqual(['João da Silva', 'Ana Souza']);
  });
  it('CSV do Excel brasileiro mantém os acentos', async () => {
    const bytes = Uint8Array.from([...`Nome;CPF\nJo\u00e3o;${A}`].map((c) => c.charCodeAt(0)));
    expect(lerLinhas(await lerArquivo(arquivo('t.csv', bytes)))[0].nome).toBe('João');
  });
  it('PDF: junta os pedaços da mesma linha', () => {
    const p = (texto: string, x: number, y: number, largura: number) => ({ texto, x, y, largura, altura: 10 });
    const linhas = juntarLinhas([p(A, 200, 700.5, 80), p('João', 50, 700, 25), p('da Silva', 78, 700, 40), p('Ana Souza', 50, 680, 50)]);
    expect(linhas).toEqual([[`João da Silva ; ${A}`], ['Ana Souza']]);
  });
  it('explica formato antigo, foto e arquivo estragado', async () => {
    await expect(lerArquivo(arquivo('a.xls', 'x'))).rejects.toThrow('formato antigo');
    await expect(lerArquivo(arquivo('a.jpg', 'x'))).rejects.toThrow('Foto não dá para ler');
    await expect(lerArquivo(arquivo('a.xlsx', 'x'))).rejects.toThrow('Não consegui abrir');
  });
});
