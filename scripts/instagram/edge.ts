import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Edge do Windows; outro caminho pela variável EDGE_PATH. */
function acharEdge(): string {
  const candidatos = [
    process.env.EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter((c): c is string => !!c);
  const achado = candidatos.find((c) => existsSync(c));
  if (!achado) throw new Error('Não achei o Microsoft Edge neste computador (ou indique o caminho em EDGE_PATH).');
  return achado;
}

function portaLivre(): Promise<number> {
  return new Promise((ok, falha) => {
    const s = createServer();
    s.once('error', falha);
    s.listen(0, '127.0.0.1', () => {
      const endereco = s.address();
      s.close(() => (endereco && typeof endereco === 'object' ? ok(endereco.port) : falha(new Error('Sem porta livre.'))));
    });
  });
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Abre a página no Edge sem janela, espera as letras e as imagens carregarem e devolve a foto da tela em JPEG.
 * O Edge é sempre fechado no fim, mesmo com erro.
 */
export async function fotografarHtml(html: string, largura: number, altura: number): Promise<Buffer> {
  const pasta = await mkdtemp(path.join(os.tmpdir(), 'av-edge-'));
  const pagina = path.join(pasta, 'pagina.html');
  await writeFile(pagina, html, 'utf8');
  const porta = await portaLivre();
  const edge = spawn(
    acharEdge(),
    ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--remote-debugging-port=${porta}`, `--user-data-dir=${path.join(pasta, 'perfil')}`, 'about:blank'],
    { stdio: 'ignore' },
  );
  let ws: WebSocket | null = null;
  try {
    let endereco = '';
    for (let i = 0; i < 80 && !endereco; i++) {
      try {
        const lista = (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
        endereco = lista.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
      } catch {
        // O Edge ainda está abrindo.
      }
      if (!endereco) await esperar(250);
    }
    if (!endereco) throw new Error('O Edge não abriu a tempo.');

    const conexao = new WebSocket(endereco);
    ws = conexao;
    await new Promise<void>((ok, falha) => {
      conexao.onopen = () => ok();
      conexao.onerror = () => falha(new Error('Não consegui falar com o Edge.'));
    });
    let id = 0;
    const pendentes = new Map<number, { ok: (r: unknown) => void; falha: (e: Error) => void }>();
    conexao.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: { message: string } };
      const p = m.id ? pendentes.get(m.id) : undefined;
      if (!p) return;
      pendentes.delete(m.id!);
      if (m.error) p.falha(new Error(m.error.message));
      else p.ok(m.result);
    };
    const enviar = <T>(method: string, params: object = {}) =>
      new Promise<T>((ok, falha) => {
        const i = ++id;
        pendentes.set(i, { ok: ok as (r: unknown) => void, falha });
        conexao.send(JSON.stringify({ id: i, method, params }));
      });

    await enviar('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: false });
    await enviar('Page.enable');
    await enviar('Page.navigate', { url: pathToFileURL(pagina).href });
    const pronto = await enviar<{ result: { value: string } }>('Runtime.evaluate', {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        while (document.readyState !== 'complete') await new Promise(r => setTimeout(r, 50));
        await document.fonts.ready;
        await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
        const fundos = [...document.querySelectorAll('.foto')].map(e => getComputedStyle(e).backgroundImage.match(/url\\("?(.*?)"?\\)/)?.[1]).filter(Boolean);
        await Promise.all(fundos.map(u => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = u; })));
        return typeof window.__ajustar === 'function' ? window.__ajustar() : '';
      })()`,
    });
    // Texto devolvido = a página avisou que algo não coube (ex.: título longo demais).
    if (typeof pronto.result.value !== 'string') throw new Error('A página não terminou de carregar.');
    if (pronto.result.value) throw new Error(pronto.result.value);
    await esperar(150);
    const foto = await enviar<{ data: string }>('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: largura, height: altura, scale: 1 } });
    return Buffer.from(foto.data, 'base64');
  } finally {
    ws?.close();
    edge.kill();
    await esperar(300);
    await rm(pasta, { recursive: true, force: true }).catch(() => undefined);
  }
}
