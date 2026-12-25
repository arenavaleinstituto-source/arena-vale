/** Gera public/modelo-lista-de-atletas.xlsx: `npx tsx scripts/atletas/modelo.ts`. As células são de texto, para o CPF não perder o zero da frente. */
import { writeFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P = 'http://schemas.openxmlformats.org/package/2006';
const T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const COLUNAS = ['NOME COMPLETO', 'CPF', 'CAMISA', 'POSIÇÃO'];
const LETRAS = 'ABCD';
const linhas = [
  `<row r="1" ht="24" customHeight="1">${COLUNAS.map((c, i) => `<c r="${LETRAS[i]}1" s="2" t="inlineStr"><is><t>${c}</t></is></c>`).join('')}</row>`,
  ...Array.from({ length: 40 }, (_, n) => `<row r="${n + 2}">${COLUNAS.map((_, i) => `<c r="${LETRAS[i]}${n + 2}" s="1"/>`).join('')}</row>`),
].join('');

const arquivos: Record<string, string> = {
  '[Content_Types].xml': `${XML}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/></Types>`,
  '_rels/.rels': `${XML}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `${XML}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="ATLETAS" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': `${XML}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE50914"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs></styleSheet>`,
  'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="2" width="20" customWidth="1"/><col min="3" max="3" width="10" customWidth="1"/><col min="4" max="4" width="18" customWidth="1"/></cols><sheetData>${linhas}</sheetData></worksheet>`,
};
writeFileSync('public/modelo-lista-de-atletas.xlsx', zipSync(Object.fromEntries(Object.entries(arquivos).map(([n, x]) => [n, strToU8(x)]))));
