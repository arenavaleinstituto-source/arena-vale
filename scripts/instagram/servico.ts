/**
 * O que o assistente faz em cada escolha do dono (spec 2026-12-24-agente-instagram-design.md).
 * Fala com o banco, as imagens e o Instagram só pelas portas (scripts/instagram/portas.ts).
 */
import { limparHashtags, montarLegenda, vagasDoDia, type Destino } from '../../lib/instagram/assistente';
import type { MidiaFeed } from '../../lib/instagram/feed';
import type { NoticiaStory, StatusStory } from '../../lib/instagram/story';

export type Rascunho = {
  id: string;
  titulo: string;
  descricao: string;
  aba: string | null;
  origem: string;
  tipo_midia: string;
  imagem_url: string | null;
  video_url: string | null;
  fonte: string | null;
  created_at: string;
  /** Andamento de um Story já começado (vídeo que o Instagram ainda processava). */
  story_status?: StatusStory | null;
  story_container_id?: string | null;
};

/** Texto do COM AJUSTES, escrito pelo redator e aprovado pelo dono. */
export type DadosAjuste = {
  parte1: string;
  parte2: string;
  apoio: string;
  paragrafos: string[];
  fonte: string | null;
};

export type OpcoesPostar = {
  destino: Destino;
  modelo: 1 | 2;
  ajuste?: DadosAjuste;
  hashtags: string[];
  /** Foto escolhida no computador para a arte ou a capa (quadro do vídeo ou foto enviada pelo dono). */
  fotoArquivo?: string;
  ensaio: boolean;
};

/** Conteúdo do arquivo --dados: o texto do COM AJUSTES (se houver), as hashtags e a foto escolhida. */
export type ArquivoDados = Partial<DadosAjuste> & { hashtags?: string[]; fotoArquivo?: string };

export function montarOpcoes(base: { destino: Destino; modelo: 1 | 2; ensaio: boolean }, dados: ArquivoDados = {}): OpcoesPostar {
  const ajuste: DadosAjuste | undefined = dados.parte1
    ? { parte1: dados.parte1, parte2: dados.parte2 ?? '', apoio: dados.apoio ?? '', paragrafos: dados.paragrafos ?? [], fonte: dados.fonte ?? null }
    : undefined;
  return { ...base, hashtags: dados.hashtags ?? [], fotoArquivo: dados.fotoArquivo, ajuste };
}

/** Notícia no formato do Story, com o andamento guardado: um vídeo que ficou processando é retomado, não reenviado. */
export function noticiaDoStory(r: Rascunho, midia: { image_url: string } | { video_url: string }): NoticiaStory {
  return {
    id: r.id,
    titulo: r.titulo,
    aba: r.aba,
    video_url: 'video_url' in midia ? midia.video_url : null,
    imagem_url: 'image_url' in midia ? midia.image_url : r.imagem_url,
    story_status: r.story_status ?? null,
    story_container_id: r.story_container_id ?? null,
  };
}

export type Resultado = { ok: boolean; instagramId?: string; erro?: string };

export type LinhaRegistro = {
  noticia_id: string;
  destino: 'story' | 'feed' | 'reels';
  modelo: 1 | 2;
  decisao: 'postado' | 'pulado' | 'ensaio' | 'erro';
  instagram_id?: string;
  erro?: string;
};

export type PortasAssistente = {
  /** Rascunhos dos robôs (Telegram e WhatsApp), mais antigos primeiro, a partir da posição `desde`. */
  rascunhos(desde: number, quantos: number): Promise<Rascunho[]>;
  /** Quais destas notícias já têm alguma linha no registro. */
  comRegistro(ids: string[]): Promise<string[]>;
  noticia(id: string): Promise<Rascunho | null>;
  /** Postagens das últimas 24 h: as do assistente e os Stories do botão do painel. */
  contarDia(): Promise<{ postados: number; storiesPainel: number }>;
  jaPostado(id: string): Promise<{ story: boolean; feed: boolean }>;
  publicarNoSite(id: string, campos: { titulo?: string; descricao?: string }): Promise<void>;
  /** Imagem do Story (foto): devolve o endereço público. */
  prepararStory(r: Rascunho, o: OpcoesPostar): Promise<string>;
  prepararImagemFeed(r: Rascunho, o: OpcoesPostar): Promise<string>;
  /** Monta a capa, cola 1 s dela no começo do vídeo e sobe os dois. */
  prepararReels(r: Rascunho, o: OpcoesPostar): Promise<{ video_url: string; cover_url: string }>;
  postarStory(r: Rascunho, midia: { image_url: string } | { video_url: string }): Promise<Resultado>;
  postarFeed(m: MidiaFeed, legenda: string): Promise<Resultado>;
  registrar(l: LinhaRegistro): Promise<void>;
};

const PAGINA = 50;

/** Até 50 rascunhos ainda sem decisão. Os pulados continuam rascunho, então procura página a página. */
export async function listar(p: PortasAssistente): Promise<{ rascunhos: Rascunho[]; vagas: number }> {
  const novos: Rascunho[] = [];
  for (let desde = 0; novos.length < PAGINA; desde += PAGINA) {
    const pagina = await p.rascunhos(desde, PAGINA);
    if (!pagina.length) break;
    const decididos = new Set(await p.comRegistro(pagina.map((r) => r.id)));
    novos.push(...pagina.filter((r) => !decididos.has(r.id)));
    if (pagina.length < PAGINA) break;
  }
  const dia = await p.contarDia();
  return { rascunhos: novos.slice(0, PAGINA), vagas: vagasDoDia(dia.postados, dia.storiesPainel) };
}

const paragrafosDe = (t: string) => t.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
const mensagem = (e: unknown) => (e instanceof Error ? e.message : 'Falha inesperada.');

function legendaDe(r: Rascunho, o: OpcoesPostar): string {
  const a = o.ajuste;
  return montarLegenda(
    a
      ? { titulo: `${a.parte1} ${a.parte2}`.trim(), apoio: a.apoio, paragrafos: a.paragrafos, fonte: a.fonte, hashtags: limparHashtags(o.hashtags) }
      : { titulo: r.titulo, paragrafos: paragrafosDe(r.descricao), fonte: r.fonte, hashtags: limparHashtags(o.hashtags) },
  );
}

/** Título e texto novos do COM AJUSTES; no COMO ESTÁ a notícia vai como veio. */
function camposDoSite(o: OpcoesPostar): { titulo?: string; descricao?: string } {
  const a = o.ajuste;
  if (!a) return {};
  return { titulo: `${a.parte1} ${a.parte2}`.trim(), descricao: [...a.paragrafos, ...(a.fonte ? [`Fonte: ${a.fonte}`] : [])].join('\n\n') };
}

export async function postar(id: string, o: OpcoesPostar, p: PortasAssistente): Promise<{ feitos: string[]; erros: string[] }> {
  const r = await p.noticia(id);
  if (!r) return { feitos: [], erros: ['Notícia não encontrada.'] };
  if (o.destino === 'site') {
    await p.publicarNoSite(id, camposDoSite(o));
    return { feitos: ['SITE'], erros: [] };
  }
  if (!r.imagem_url && !r.video_url) return { feitos: [], erros: ['A notícia não tem foto nem vídeo para o Instagram.'] };

  const ja = await p.jaPostado(id);
  const destinos = (o.destino === 'os-dois' ? (['story', 'feed'] as const) : ([o.destino] as const)).filter((d) => !ja[d]);
  if (!destinos.length) return { feitos: ['Já estava postado.'], erros: [] };

  const dia = await p.contarDia();
  const vagas = vagasDoDia(dia.postados, dia.storiesPainel);
  const precisa = destinos.length;
  if (vagas === 0) return { feitos: [], erros: [`Acabaram as postagens de hoje (limite de 40).`] };
  if (precisa > vagas) return { feitos: [], erros: [vagas === 1 ? 'Só resta 1 postagem hoje.' : `Só restam ${vagas} postagens hoje.`] };

  await p.publicarNoSite(id, camposDoSite(o));

  const feitos: string[] = [];
  const erros: string[] = [];
  for (const d of destinos) {
    const nome = d === 'story' ? 'STORY' : 'FEED';
    let destino: LinhaRegistro['destino'] = d === 'story' ? 'story' : r.video_url ? 'reels' : 'feed';
    try {
      let resultado: Resultado | null = null;
      if (d === 'story') {
        const midia = r.video_url ? { video_url: r.video_url } : { image_url: await p.prepararStory(r, o) };
        if (!o.ensaio) resultado = await p.postarStory(r, midia);
      } else {
        const midia: MidiaFeed = r.video_url ? { tipo: 'reels', ...(await p.prepararReels(r, o)) } : { tipo: 'imagem', image_url: await p.prepararImagemFeed(r, o) };
        destino = midia.tipo === 'reels' ? 'reels' : 'feed';
        if (!o.ensaio) resultado = await p.postarFeed(midia, legendaDe(r, o));
      }
      if (!resultado) {
        await p.registrar({ noticia_id: id, destino, modelo: o.modelo, decisao: 'ensaio' });
        feitos.push(`${nome} (ensaio)`);
      } else if (resultado.ok) {
        feitos.push(nome);
        try {
          await p.registrar({ noticia_id: id, destino, modelo: o.modelo, decisao: 'postado', instagram_id: resultado.instagramId });
        } catch (e) {
          // Já está no Instagram: anotar como erro faria um novo postar repetir a postagem.
          erros.push(`${nome}: POSTADO no Instagram, mas não consegui anotar (${mensagem(e)}). Não rode o postar de novo para esta notícia.`);
        }
        continue;
      } else {
        throw new Error(resultado.erro ?? 'O Instagram recusou.');
      }
    } catch (e) {
      await p.registrar({ noticia_id: id, destino, modelo: o.modelo, decisao: 'erro', erro: mensagem(e) });
      erros.push(`${nome}: ${mensagem(e)}`);
    }
  }
  return { feitos, erros };
}

export async function pular(id: string, p: PortasAssistente): Promise<void> {
  await p.registrar({ noticia_id: id, destino: 'story', modelo: 1, decisao: 'pulado' });
}
