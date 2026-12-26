import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { montarStory } from '@/lib/imagem/story';
import { ondeFicamOsStories, storiesGuardados } from '@/lib/midia/agenda-esportiva';
import { caminhoNoBucket } from '@/lib/midia/bucket';
import type { PortasFeed } from './feed';
import type { ContaInstagram, PortasStory } from './story';

/**
 * Dois tipos de chave: a do "login do Instagram" começa com IG, fala com graph.instagram.com e vence em 60 dias
 * (renovada pela rotina diária); a do "login unificado" (usuário do sistema, começa com EAA) fala com
 * graph.facebook.com e nunca vence.
 */
export const chaveDoInstagram = (token: string) => token.startsWith('IG');
export const enderecoGraph = (token: string) =>
  chaveDoInstagram(token) ? 'https://graph.instagram.com/v23.0' : 'https://graph.facebook.com/v23.0';

type RespostaGraph = {
  id?: string;
  user_id?: string | number;
  status_code?: string;
  access_token?: string;
  data?: { instagram_business_account?: { id?: string } }[];
  error?: { message?: string };
};

async function graph(metodo: 'GET' | 'POST', caminho: string, params: Record<string, string> & { access_token: string }): Promise<RespostaGraph> {
  const base = enderecoGraph(params.access_token);
  const corpo = new URLSearchParams(params);
  const r =
    metodo === 'GET'
      ? await fetch(`${base}/${caminho}?${corpo}`, { signal: AbortSignal.timeout(20000) })
      : await fetch(`${base}/${caminho}`, { method: 'POST', body: corpo, signal: AbortSignal.timeout(20000) });
  const json = (await r.json().catch(() => ({}))) as RespostaGraph;
  if (!r.ok || json.error) throw new Error(json.error?.message ?? `Instagram respondeu ${r.status}`);
  return json;
}

const hash = (t: string) => createHash('sha256').update(t).digest('hex');

/** Número da conta do Instagram a partir da chave, para não precisar copiá-lo do painel da Meta. */
export async function descobrirConta(token: string): Promise<string> {
  if (chaveDoInstagram(token)) {
    const r = await graph('GET', 'me', { fields: 'user_id', access_token: token });
    if (r.user_id) return String(r.user_id);
  } else {
    const r = await graph('GET', 'me/accounts', { fields: 'instagram_business_account', access_token: token });
    const id = r.data?.find((p) => p.instagram_business_account?.id)?.instagram_business_account?.id;
    if (id) return id;
  }
  throw new Error('A chave não está ligada a nenhuma conta do Instagram.');
}

/**
 * Conta do Instagram: a chave colada na Vercel (INSTAGRAM_ACCESS_TOKEN + INSTAGRAM_USER_ID) entra no banco
 * na primeira vez — e de novo sempre que for trocada lá. Depois disso vale a do banco, que é renovada sozinha.
 */
export async function lerConta(admin: SupabaseClient): Promise<ContaInstagram | null> {
  const envToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  const envUser = process.env.INSTAGRAM_USER_ID?.trim();
  const { data } = await admin.from('instagram_conta').select('ig_user_id, token, token_env_hash').eq('id', 'main').maybeSingle();
  if (envToken && data?.token_env_hash !== hash(envToken)) {
    const userId = envUser || (await descobrirConta(envToken));
    await admin
      .from('instagram_conta')
      .upsert({ id: 'main', ig_user_id: userId, token: envToken, token_env_hash: hash(envToken), renovado_em: new Date().toISOString() });
    return { userId, token: envToken };
  }
  if (data) return { userId: data.ig_user_id as string, token: data.token as string };
  return null;
}

/** A chave do login do Instagram vale 60 dias: renova se a última renovação tiver mais de 7 dias. A do usuário do sistema não vence. */
export async function renovarChaveInstagram(admin: SupabaseClient): Promise<'renovada' | 'em_dia' | 'sem_conta' | 'nao_vence'> {
  await lerConta(admin);
  const { data } = await admin.from('instagram_conta').select('token, renovado_em').eq('id', 'main').maybeSingle();
  if (!data) return 'sem_conta';
  if (!chaveDoInstagram(data.token as string)) return 'nao_vence';
  if (Date.now() - new Date(data.renovado_em as string).getTime() < 7 * 86400000) return 'em_dia';
  const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(data.token as string)}`);
  const json = (await r.json().catch(() => ({}))) as RespostaGraph;
  if (!r.ok || !json.access_token) throw new Error(json.error?.message ?? 'Não consegui renovar a chave do Instagram.');
  await admin.from('instagram_conta').update({ token: json.access_token, renovado_em: new Date().toISOString() }).eq('id', 'main');
  return 'renovada';
}

/** Endereços dos Stories já prontos de uma imagem (agenda esportiva mandada ao robô). */
export async function storiesProntos(admin: SupabaseClient, capaUrl: string): Promise<string[]> {
  const caminho = caminhoNoBucket('noticias', capaUrl);
  if (!caminho) return [];
  const { pasta, base } = ondeFicamOsStories(caminho);
  const bucket = admin.storage.from('noticias');
  const { data, error } = await bucket.list(pasta, { search: `${base}-story-` });
  if (error) throw new Error(error.message);
  return storiesGuardados((data ?? []).map((a) => a.name), base).map((nome) => bucket.getPublicUrl(`${pasta}/${nome}`).data.publicUrl);
}

/** Liga o Story ao Instagram, ao banco e ao armazenamento (service role, só no servidor). */
export function portasStory(admin: SupabaseClient): PortasStory {
  return {
    conta: () => lerConta(admin),
    async criarContainer(conta, midia) {
      const r = await graph('POST', `${conta.userId}/media`, { media_type: 'STORIES', ...midia, access_token: conta.token });
      if (!r.id) throw new Error('O Instagram não devolveu o envio.');
      return r.id;
    },
    async statusContainer(conta, id) {
      return (await graph('GET', id, { fields: 'status_code', access_token: conta.token })).status_code ?? 'IN_PROGRESS';
    },
    async publicarContainer(conta, id) {
      return (await graph('POST', `${conta.userId}/media_publish`, { creation_id: id, access_token: conta.token })).id ?? '';
    },
    async prepararImagem(noticiaId, capaUrl, texto) {
      const r = await fetch(capaUrl, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('Não consegui abrir a foto da notícia.');
      const jpeg = await montarStory(new Uint8Array(await r.arrayBuffer()), texto);
      const caminho = `instagram/${noticiaId}.jpg`;
      const { error } = await admin.storage.from('noticias').upload(caminho, jpeg, { contentType: 'image/jpeg', upsert: true });
      if (error) throw new Error(error.message);
      return `${admin.storage.from('noticias').getPublicUrl(caminho).data.publicUrl}?v=${Date.now()}`;
    },
    storiesProntos: (capaUrl) => storiesProntos(admin, capaUrl),
    async salvar(noticiaId, campos) {
      await admin.from('noticias').update(campos).eq('id', noticiaId);
    },
    esperar: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    agora: () => Date.now(),
  };
}

/** Feed e Reels (assistente do Instagram, no computador): mesma conta e mesma API do Story. */
export function portasFeed(admin: SupabaseClient): PortasFeed {
  return {
    conta: () => lerConta(admin),
    async criarContainer(conta, midia, legenda) {
      const params: Record<string, string> =
        midia.tipo === 'reels'
          ? { media_type: 'REELS', video_url: midia.video_url, cover_url: midia.cover_url, share_to_feed: 'true' }
          : { image_url: midia.image_url };
      const r = await graph('POST', `${conta.userId}/media`, { ...params, caption: legenda, access_token: conta.token });
      if (!r.id) throw new Error('O Instagram não devolveu o envio.');
      return r.id;
    },
    async statusContainer(conta, id) {
      return (await graph('GET', id, { fields: 'status_code', access_token: conta.token })).status_code ?? 'IN_PROGRESS';
    },
    async publicarContainer(conta, id) {
      return (await graph('POST', `${conta.userId}/media_publish`, { creation_id: id, access_token: conta.token })).id ?? '';
    },
    esperar: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    agora: () => Date.now(),
  };
}
