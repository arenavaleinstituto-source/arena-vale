import type { SituacaoRecompras } from '@/lib/campeonatos/servico';
import type { FormaDisputa, JogoGerado } from '@/lib/campeonatos/tipos';

export type CorpoGerar = { forma: FormaDisputa; grupos?: Record<string, string[]>; sementes?: string[]; formaMudou?: boolean; simular: boolean; semente?: number };
export type RespostaGerar = { ok: true; jogos: JogoGerado[]; avisos: string[] } | { ok: false; erro: string };

/** Chama a rota que gera (ou simula) os jogos do campeonato. */
export async function gerarJogos(campeonatoId: string, corpo: CorpoGerar): Promise<RespostaGerar> {
  try {
    const r = await fetch(`/api/campeonatos/${campeonatoId}/gerar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    const j = (await r.json()) as RespostaGerar;
    return j?.ok ? j : { ok: false, erro: (j as { erro?: string })?.erro ?? 'Não consegui gerar os jogos.' };
  } catch {
    return { ok: false, erro: 'Não consegui falar com o site. Verifique a conexão.' };
  }
}

/** Recalcula as vagas depois de mudar um resultado; devolve os avisos (vazio se falhar). */
export async function recalcularVagas(campeonatoId: string): Promise<string[]> {
  try {
    const r = await fetch(`/api/campeonatos/${campeonatoId}/recalcular`, { method: 'POST' });
    const j = (await r.json()) as { ok?: boolean; avisos?: string[] };
    return j?.avisos ?? [];
  } catch {
    return [];
  }
}

/** Envia o escudo (PNG já enquadrado) do campeonato ou do time. */
export async function enviarEscudo(destino: 'campeonatos' | 'times', id: string, png: Blob, cor?: string): Promise<{ ok: true; url: string } | { ok: false; erro: string }> {
  const fd = new FormData();
  fd.set('arquivo', png, 'escudo.png');
  if (cor) fd.set('cor', cor);
  try {
    const r = await fetch(`/api/${destino}/${id}/escudo`, { method: 'POST', body: fd });
    const j = (await r.json()) as { ok?: boolean; url?: string; erro?: string };
    return j?.ok && j.url ? { ok: true, url: j.url } : { ok: false, erro: j?.erro ?? 'Não consegui enviar o escudo.' };
  } catch {
    return { ok: false, erro: 'Não consegui enviar o escudo. Verifique a conexão.' };
  }
}

/** Envia a arte de divulgação do campeonato (aparece na lista de eventos). */
export async function enviarCapa(id: string, imagem: Blob): Promise<{ ok: true; url: string } | { ok: false; erro: string }> {
  const fd = new FormData();
  fd.set('arquivo', imagem, 'arte.jpg');
  try {
    const r = await fetch(`/api/campeonatos/${id}/capa`, { method: 'POST', body: fd });
    const j = (await r.json()) as { ok?: boolean; url?: string; erro?: string };
    return j?.ok && j.url ? { ok: true, url: j.url } : { ok: false, erro: j?.erro ?? 'Não consegui enviar a arte.' };
  } catch {
    return { ok: false, erro: 'Não consegui enviar a arte. Verifique a conexão.' };
  }
}

/** Tira a arte de divulgação (a lista volta a mostrar o escudo). */
export async function tirarCapa(id: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  try {
    const r = await fetch(`/api/campeonatos/${id}/capa`, { method: 'DELETE' });
    const j = (await r.json()) as { ok?: boolean; erro?: string };
    return j?.ok ? { ok: true } : { ok: false, erro: j?.erro ?? 'Não consegui tirar a arte.' };
  } catch {
    return { ok: false, erro: 'Não consegui tirar a arte. Verifique a conexão.' };
  }
}

export type RespostaSorteio = { ok: true; ordem: string[]; em: string; avisos: string[] } | { ok: false; erro: string };

/** Faz o sorteio das chaves no site (vale o primeiro; `refazer` só a coordenação). */
export async function sortearChaves(campeonatoId: string, corpo: { cabecas?: string[]; refazer?: boolean }): Promise<RespostaSorteio> {
  try {
    const r = await fetch(`/api/campeonatos/${campeonatoId}/sorteio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    const j = (await r.json()) as RespostaSorteio;
    return j?.ok ? j : { ok: false, erro: (j as { erro?: string })?.erro ?? 'Não consegui fazer o sorteio.' };
  } catch {
    return { ok: false, erro: 'Não consegui falar com o site. Verifique a conexão.' };
  }
}

// ---- recompras do torneio (só a coordenação) ----

export type Resposta<T extends object = object> = ({ ok: true } & T) | { ok: false; erro: string };

async function chamarRecompras<T extends object>(caminho: string, metodo: 'GET' | 'POST', corpo: unknown, falha: string): Promise<Resposta<T>> {
  try {
    const r = await fetch(`/api/campeonatos/${caminho}`, {
      method: metodo,
      ...(metodo === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo ?? {}) } : {}),
    });
    const j = (await r.json()) as Resposta<T>;
    return j?.ok ? j : { ok: false, erro: (j as { erro?: string })?.erro ?? falha };
  } catch {
    return { ok: false, erro: 'Não consegui falar com o site. Verifique a conexão.' };
  }
}

/** Situação das recompras (quem pode, vagas, quem já fez); null se não deu para ler. */
export async function lerRecompras(id: string): Promise<SituacaoRecompras | null> {
  const r = await chamarRecompras<{ situacao: SituacaoRecompras }>(`${id}/recompras`, 'GET', null, 'Não consegui ler as recompras.');
  return r.ok ? r.situacao : null;
}

export const registrarRecompraApi = (id: string, timeId: string) =>
  chamarRecompras<{ id: string; cobrancaId: string }>(`${id}/recompras`, 'POST', { time_id: timeId }, 'Não consegui registrar a recompra.');

export const mexerNaRecompraApi = (id: string, recompraId: string, acao: 'pagar' | 'cancelar') =>
  chamarRecompras(`${id}/recompras/${recompraId}`, 'POST', { acao }, 'Não consegui mudar a recompra.');

export const fecharRecomprasApi = (id: string) =>
  chamarRecompras<{ sorteadas: string[]; canceladas: string[]; avisos: string[] }>(`${id}/recompras/fechar`, 'POST', {}, 'Não consegui fechar as recompras.');
