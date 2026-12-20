/**
 * Cópia de segurança do banco do SITE (produção): só LÊ, nunca grava nada no Supabase.
 * Uso: npm run db:copia
 *
 * Guarda em  <pasta>/AAAA-MM-DD/  as tabelas (um .json por tabela) e a lista de contas,
 * e em  <pasta>/arquivos/  as fotos e arquivos dos buckets (só baixa o que for novo ou mudou;
 * nunca apaga). Mantém as últimas MANTER cópias datadas.
 * Pasta padrão: OneDrive\Cópias de segurança Arena Vale (o OneDrive leva uma cópia para a nuvem).
 * Outra pasta: COPIA_PASTA=D:\Backups npm run db:copia
 *
 * Os arquivos têm CPF e e-mails: não compartilhe a pasta.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MANTER = 12;

/**
 * Tabelas que não entram: chaves de integração e códigos temporários (não servem numa restauração),
 * e o historico, que a migração 0028 tranca até para a chave de serviço (só o proprietário lê).
 */
export const FORA_DA_COPIA = new Set([
  'historico',
  'instagram_conta',
  'telegram_codigos_vinculo',
  'telegram_tentativas_vinculo',
  'telegram_estado',
  'whatsapp_codigos_vinculo',
  'whatsapp_tentativas_vinculo',
]);

/** Pastas datadas (AAAA-MM-DD) que passam do limite, das mais antigas para as mais novas. */
export function pastasParaApagar(nomes: string[], manter: number): string[] {
  const datadas = nomes.filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort();
  return datadas.slice(0, Math.max(0, datadas.length - manter));
}

/** Caminho de um arquivo de bucket dentro da pasta local, sem deixar sair dela. */
export function caminhoLocal(raiz: string, bucket: string, nome: string): string {
  const partes = [bucket, ...nome.split('/')].filter((p) => p && p !== '.' && p !== '..');
  return path.join(raiz, ...partes);
}

function lerEnv(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const linha of readFileSync(path.join(process.cwd(), '.env.local'), 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return vars;
}

function hoje(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

async function main() {
  const env = lerEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error('Faltam NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY no .env.local');
  const cab = { apikey: chave, Authorization: `Bearer ${chave}` };

  const raiz = process.env.COPIA_PASTA || path.join(os.homedir(), 'OneDrive', 'Cópias de segurança Arena Vale');
  const pastaDia = path.join(raiz, hoje());
  const pastaTabelas = path.join(pastaDia, 'tabelas');
  const pastaArquivos = path.join(raiz, 'arquivos');
  mkdirSync(pastaTabelas, { recursive: true });
  mkdirSync(pastaArquivos, { recursive: true });
  const resumo: string[] = [`Cópia de ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`];
  const avisos: string[] = [];

  /** Só GET: esta cópia nunca grava no banco. */
  async function ler(caminho: string, extra: Record<string, string> = {}) {
    const r = await fetch(`${url}${caminho}`, { headers: { ...cab, ...extra } });
    return r;
  }

  // 1. Tabelas (lista vem da própria API do banco)
  const api = (await (await ler('/rest/v1/')).json()) as {
    paths: Record<string, unknown>;
    definitions?: Record<string, { properties?: Record<string, unknown> }>;
  };
  const tabelas = Object.keys(api.paths)
    .filter((p) => p !== '/' && !p.startsWith('/rpc/'))
    .map((p) => p.slice(1))
    .filter((t) => !FORA_DA_COPIA.has(t) && !t.startsWith('v_'))
    .sort();

  let totalLinhas = 0;
  for (const tabela of tabelas) {
    const temId = Boolean(api.definitions?.[tabela]?.properties?.id);
    const linhas: unknown[] = [];
    let erro = '';
    for (let de = 0; ; de += 1000) {
      const r = await ler(`/rest/v1/${tabela}?select=*${temId ? '&order=id' : ''}`, {
        Range: `${de}-${de + 999}`,
        'Range-Unit': 'items',
      });
      if (!r.ok) {
        erro = `${r.status}`;
        break;
      }
      const lote = (await r.json()) as unknown[];
      linhas.push(...lote);
      if (lote.length < 1000) break;
    }
    if (erro) {
      avisos.push(`Tabela ${tabela}: não deu para ler (erro ${erro}).`);
      continue;
    }
    writeFileSync(path.join(pastaTabelas, `${tabela}.json`), JSON.stringify(linhas, null, 1));
    resumo.push(`${tabela}: ${linhas.length}`);
    totalLinhas += linhas.length;
  }

  // 2. Contas (sem senha: o Supabase não entrega senhas)
  const contas: unknown[] = [];
  for (let pagina = 1; ; pagina += 1) {
    const r = await ler(`/auth/v1/admin/users?page=${pagina}&per_page=500`);
    if (!r.ok) {
      avisos.push(`Contas: não deu para ler (erro ${r.status}).`);
      break;
    }
    const { users } = (await r.json()) as { users: Array<Record<string, unknown>> };
    for (const u of users) {
      contas.push({
        id: u.id,
        email: u.email,
        phone: u.phone,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        user_metadata: u.user_metadata,
      });
    }
    if (users.length < 500) break;
  }
  writeFileSync(path.join(pastaDia, 'contas.json'), JSON.stringify(contas, null, 1));
  resumo.push(`contas: ${contas.length}`);

  // 3. Arquivos dos buckets (só os novos ou com tamanho diferente)
  const buckets = (await (await ler('/storage/v1/bucket')).json()) as Array<{ id: string }>;
  let novos = 0;
  let totalArquivos = 0;
  async function listar(bucket: string, prefixo: string): Promise<Array<{ nome: string; tamanho: number }>> {
    const saida: Array<{ nome: string; tamanho: number }> = [];
    for (let offset = 0; ; offset += 1000) {
      // A listagem do Storage é um POST, mas só lê.
      const r = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
        method: 'POST',
        headers: { ...cab, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix: prefixo, limit: 1000, offset }),
      });
      const itens = (await r.json()) as Array<{ id: string | null; name: string; metadata?: { size?: number } }>;
      if (!Array.isArray(itens)) {
        avisos.push(`Bucket ${bucket}: não deu para listar ${prefixo || '(raiz)'}.`);
        break;
      }
      for (const it of itens) {
        const nome = prefixo ? `${prefixo}/${it.name}` : it.name;
        if (it.id === null) saida.push(...(await listar(bucket, nome)));
        else saida.push({ nome, tamanho: it.metadata?.size ?? -1 });
      }
      if (itens.length < 1000) break;
    }
    return saida;
  }
  for (const { id: bucket } of buckets) {
    for (const arq of await listar(bucket, '')) {
      totalArquivos += 1;
      const destino = caminhoLocal(pastaArquivos, bucket, arq.nome);
      if (existsSync(destino) && statSync(destino).size === arq.tamanho) continue;
      const r = await ler(`/storage/v1/object/authenticated/${bucket}/${arq.nome.split('/').map(encodeURIComponent).join('/')}`);
      if (!r.ok) {
        avisos.push(`Arquivo ${bucket}/${arq.nome}: não deu para baixar (erro ${r.status}).`);
        continue;
      }
      mkdirSync(path.dirname(destino), { recursive: true });
      writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
      novos += 1;
    }
  }
  resumo.push(`arquivos: ${totalArquivos} no total, ${novos} novos baixados agora`);

  // 4. Apaga só as cópias datadas mais antigas que o limite (nunca a pasta arquivos)
  for (const antiga of pastasParaApagar(readdirSync(raiz), MANTER)) {
    rmSync(path.join(raiz, antiga), { recursive: true, force: true });
    resumo.push(`cópia antiga removida: ${antiga}`);
  }

  if (avisos.length) resumo.push('', 'AVISOS:', ...avisos);
  writeFileSync(path.join(pastaDia, 'resumo.txt'), resumo.join('\n') + '\n');
  appendFileSync(
    path.join(raiz, 'historico-das-copias.txt'),
    `${hoje()}  ${tabelas.length} tabelas, ${totalLinhas} linhas, ${contas.length} contas, ${totalArquivos} arquivos${avisos.length ? `, ${avisos.length} avisos` : ''}\n`,
  );
  console.log(resumo.join('\n'));
  console.log(`\nSalvo em: ${pastaDia}`);
}

if (process.argv[1] && /copia-seguranca/.test(process.argv[1])) {
  main().catch((e) => {
    console.error('A cópia falhou:', e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
