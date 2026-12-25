/**
 * Liga o assistente do Instagram ao banco (TESTES ou produção), ao Edge, ao FFmpeg e ao Instagram.
 * Roda só no computador do dono (npm run instagram). Em "testes" nada vai ao Instagram.
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { dividirTitulo, peDaImagem, slugArquivo } from '../../lib/instagram/assistente';
import { publicarFeed } from '../../lib/instagram/feed';
import { portasFeed, portasStory } from '../../lib/instagram/portas';
import { publicarStory } from '../../lib/instagram/story';
import { montarStory } from '../../lib/imagem/story';
import { carregarEnvTeste, REF_PRODUCAO } from '../db/teste-env';
import { fotografarHtml } from './edge';
import { htmlModelo2, type Formato } from './molde/modelo2';
import { noticiaDoStory, type OpcoesPostar, type PortasAssistente, type Rascunho } from './servico';
import { montarReels, tirarQuadros } from './video';

export type Banco = 'testes' | 'producao';

const CAMPOS = 'id, titulo, descricao, aba, origem, tipo_midia, imagem_url, video_url, fonte, created_at, story_status, story_container_id';
const BUCKET = 'noticias';
/** Onde ficam as cópias dos vídeos e capas prontos (regra das capas, CLAUDE.md). */
const PASTA_EDITADOS = 'C:\\Edições do Claude\\Vídeos já editados';

function lerEnvLocal(): Record<string, string> {
  const arquivo = path.join(process.cwd(), '.env.local');
  if (!existsSync(arquivo)) throw new Error('Falta o arquivo .env.local com as chaves do site.');
  const vars: Record<string, string> = {};
  for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) vars[m[1]] = m[2];
  }
  return vars;
}

/** Cliente do banco com a chave de serviço. Produção também carrega as chaves do Instagram do .env.local. */
export function criarCliente(banco: Banco): SupabaseClient {
  if (banco === 'testes') {
    const env = carregarEnvTeste();
    return createClient(env.url, env.serviceKey, { auth: { persistSession: false } });
  }
  const env = lerEnvLocal();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error('Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.');
  if (!url.includes(REF_PRODUCAO)) throw new Error('O .env.local não aponta para o banco do site.');
  for (const k of ['INSTAGRAM_ACCESS_TOKEN', 'INSTAGRAM_USER_ID']) if (env[k] && !process.env[k]) process.env[k] = env[k];
  return createClient(url, chave, { auth: { persistSession: false } });
}

/** Pasta de trabalho de uma notícia (prévias, quadros, vídeo baixado). */
export async function pastaDaNoticia(id: string): Promise<string> {
  const pasta = path.join(os.tmpdir(), 'arena-vale-instagram', id);
  await mkdir(pasta, { recursive: true });
  return pasta;
}

async function baixar(url: string, destino: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('Não consegui baixar a foto ou o vídeo da notícia.');
  await writeFile(destino, new Uint8Array(await r.arrayBuffer()));
  return destino;
}

/** Texto que vai no site depois do POSTAR: decide o pé da imagem. */
const descricaoFinal = (r: Rascunho, o: OpcoesPostar) => (o.ajuste ? o.ajuste.paragrafos.join('\n\n') : r.descricao);

async function fotoDoModelo2(r: Rascunho, o: OpcoesPostar, pasta: string): Promise<string> {
  if (o.fotoArquivo) return o.fotoArquivo;
  if (r.video_url) {
    const video = await baixar(r.video_url, path.join(pasta, 'video-original.mp4'));
    const [meio] = await tirarQuadros(video, 1, pasta);
    return meio;
  }
  if (!r.imagem_url) throw new Error('A notícia não tem foto.');
  return baixar(r.imagem_url, path.join(pasta, 'foto-original.jpg'));
}

async function modelo2(r: Rascunho, o: OpcoesPostar, formato: Formato, pasta: string): Promise<Buffer> {
  const partes = o.ajuste ? { parte1: o.ajuste.parte1, parte2: o.ajuste.parte2 } : dividirTitulo(r.titulo);
  const html = htmlModelo2(
    { aba: r.aba === 'mundo' ? 'mundo' : 'arena', ...partes, apoio: o.ajuste?.apoio ?? '', pe: peDaImagem(descricaoFinal(r, o)), fotoArquivo: await fotoDoModelo2(r, o, pasta) },
    formato,
  );
  return fotografarHtml(html, 1080, formato === 'story' ? 1920 : 1350);
}

/** Imagem do Story: modelo 1 = a de hoje (título escrito na foto); modelo 2 = arte nova. */
export async function imagemStory(r: Rascunho, o: OpcoesPostar, pasta: string): Promise<string> {
  const saida = path.join(pasta, 'story.jpg');
  if (o.modelo === 2) await writeFile(saida, await modelo2(r, o, 'story', pasta));
  else {
    if (!r.imagem_url) throw new Error('A notícia não tem foto.');
    const bytes = new Uint8Array(await readFile(await baixar(r.imagem_url, path.join(pasta, 'foto-original.jpg'))));
    await writeFile(saida, await montarStory(bytes, { titulo: r.titulo, aba: r.aba }));
  }
  return saida;
}

/** Imagem do feed (1080x1350): modelo 1 = a foto sem texto por cima; modelo 2 = arte nova. */
export async function imagemFeed(r: Rascunho, o: OpcoesPostar, pasta: string): Promise<string> {
  const saida = path.join(pasta, 'feed.jpg');
  if (o.modelo === 2) await writeFile(saida, await modelo2(r, o, 'feed', pasta));
  else {
    if (!r.imagem_url) throw new Error('A notícia não tem foto.');
    const foto = await baixar(r.imagem_url, path.join(pasta, 'foto-original.jpg'));
    await sharp(foto).rotate().resize(1080, 1350, { fit: 'cover', position: 'attention' }).jpeg({ quality: 90 }).toFile(saida);
  }
  return saida;
}

/** Capa do Reels (modelo 2, 1080x1920) e o vídeo com 1 s da capa no começo. */
export async function reelsLocal(r: Rascunho, o: OpcoesPostar, pasta: string): Promise<{ capa: string; video: string }> {
  if (!r.video_url) throw new Error('A notícia não tem vídeo.');
  const capa = path.join(pasta, 'capa.jpg');
  await writeFile(capa, await modelo2(r, o, 'story', pasta));
  const original = existsSync(path.join(pasta, 'video-original.mp4')) ? path.join(pasta, 'video-original.mp4') : await baixar(r.video_url, path.join(pasta, 'video-original.mp4'));
  const video = path.join(pasta, 'reels.mp4');
  await montarReels(capa, original, video);
  return { capa, video };
}

export function portasAssistente(admin: SupabaseClient, banco: Banco): PortasAssistente {
  const subir = async (id: string, nome: string, arquivo: string, tipo: string) => {
    const caminho = `instagram/${id}-${nome}`;
    const { error } = await admin.storage.from(BUCKET).upload(caminho, await readFile(arquivo), { contentType: tipo, upsert: true });
    if (error) throw new Error(`Não consegui guardar o arquivo no site: ${error.message}`);
    return `${admin.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl}?v=${Date.now()}`;
  };
  const guardarCopia = async (r: Rascunho, arquivo: string, sufixo: string) => {
    if (banco === 'testes' || !existsSync(PASTA_EDITADOS)) return;
    await copyFile(arquivo, path.join(PASTA_EDITADOS, `${slugArquivo(r.titulo)}${sufixo}`));
  };
  const desde = () => new Date(Date.now() - 86400000).toISOString();

  return {
    async rascunhos(desde, quantos) {
      const { data, error } = await admin
        .from('noticias')
        .select(CAMPOS)
        .eq('status', 'rascunho')
        .in('origem', ['telegram', 'whatsapp'])
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(desde, desde + quantos - 1);
      if (error) throw new Error(error.message);
      return (data ?? []) as Rascunho[];
    },
    async comRegistro(ids) {
      if (!ids.length) return [];
      const { data, error } = await admin.from('instagram_postagens').select('noticia_id').in('noticia_id', ids);
      if (error) throw new Error(error.message);
      return [...new Set((data ?? []).map((l) => l.noticia_id as string))];
    },
    async noticia(id) {
      const { data, error } = await admin.from('noticias').select(CAMPOS).eq('id', id).maybeSingle();
      if (error) throw new Error(`Não consegui ler a notícia: ${error.message}`);
      return (data as Rascunho | null) ?? null;
    },
    async contarDia() {
      // Todo Story (painel ou assistente) grava noticias.story_em; feed e Reels só existem no registro.
      const feed = await admin.from('instagram_postagens').select('id', { count: 'exact', head: true }).eq('decisao', 'postado').in('destino', ['feed', 'reels']).gte('feito_em', desde());
      const stories = await admin.from('noticias').select('id', { count: 'exact', head: true }).gte('story_em', desde());
      if (feed.error || stories.error) throw new Error((feed.error ?? stories.error)!.message);
      return { postados: feed.count ?? 0, storiesPainel: stories.count ?? 0 };
    },
    async jaPostado(id) {
      // Uma consulta que falha não pode virar "ainda não foi": isso repetiria a postagem.
      const { data, error } = await admin.from('instagram_postagens').select('destino').eq('noticia_id', id).eq('decisao', 'postado');
      const { data: n, error: erroN } = await admin.from('noticias').select('story_status').eq('id', id).maybeSingle();
      if (error || erroN) throw new Error(`Não consegui conferir o que já foi postado: ${(error ?? erroN)!.message}`);
      const destinos = (data ?? []).map((l) => l.destino as string);
      return { story: destinos.includes('story') || n?.story_status === 'publicado', feed: destinos.includes('feed') || destinos.includes('reels') };
    },
    async publicarNoSite(id, campos) {
      const { error } = await admin.from('noticias').update({ ...campos, status: 'publicado' }).eq('id', id);
      if (error) throw new Error(`Não consegui publicar no site: ${error.message}`);
    },
    async prepararStory(r, o) {
      return subir(r.id, 'story.jpg', await imagemStory(r, o, await pastaDaNoticia(r.id)), 'image/jpeg');
    },
    async prepararImagemFeed(r, o) {
      return subir(r.id, 'feed.jpg', await imagemFeed(r, o, await pastaDaNoticia(r.id)), 'image/jpeg');
    },
    async prepararReels(r, o) {
      const { capa, video } = await reelsLocal(r, o, await pastaDaNoticia(r.id));
      await guardarCopia(r, capa, '-capa.jpg');
      await guardarCopia(r, video, '.mp4');
      return { video_url: await subir(r.id, 'reels.mp4', video, 'video/mp4'), cover_url: await subir(r.id, 'capa.jpg', capa, 'image/jpeg') };
    },
    async postarStory(r, midia) {
      const n = noticiaDoStory(r, midia);
      const pronta = 'image_url' in midia ? midia.image_url : '';
      const res = await publicarStory(n, { ...portasStory(admin), prepararImagem: async () => pronta }, 180000);
      if (res.status === 'publicado') return { ok: true };
      return { ok: false, erro: res.status === 'processando' ? 'O Instagram ainda está processando o vídeo. Rode o postar de novo daqui a pouco.' : res.erro };
    },
    async postarFeed(m, legenda) {
      const res = await publicarFeed(m, legenda, portasFeed(admin), m.tipo === 'reels' ? 300000 : 90000);
      return res.status === 'publicado' ? { ok: true, instagramId: res.instagramId } : { ok: false, erro: res.erro };
    },
    async registrar(l) {
      const { error } = await admin.from('instagram_postagens').insert(l);
      if (error) throw new Error(`Não consegui anotar no registro: ${error.message}`);
    },
  };
}
