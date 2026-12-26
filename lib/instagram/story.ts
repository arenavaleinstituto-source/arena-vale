import { AGENDA_SEM_STORY, ehAgendaEsportiva } from '@/lib/midia/agenda-esportiva';

/**
 * Posta a notícia como Story no Instagram (API oficial com login do Instagram).
 * Fala com o Instagram, o banco e o armazenamento só pelas "portas", para ser testado sem eles.
 *
 * Passos da API: cria o "container" (media_type=STORIES com video_url ou image_url JPEG),
 * espera o Instagram processar (status_code = FINISHED) e então publica (media_publish).
 */

export type ContaInstagram = { userId: string; token: string };
export type MidiaStory = { video_url: string } | { image_url: string };
export type StatusStory = 'processando' | 'publicado' | 'erro';
export type ResultadoStory = { status: StatusStory; erro?: string };

export type NoticiaStory = {
  id: string;
  titulo: string;
  aba: string | null;
  video_url: string | null;
  imagem_url: string | null;
  story_status: StatusStory | null;
  story_container_id: string | null;
};

export type CamposStory = {
  story_status: StatusStory;
  story_container_id: string | null;
  story_erro: string | null;
  story_em?: string;
};

export type PortasStory = {
  conta(): Promise<ContaInstagram | null>;
  criarContainer(conta: ContaInstagram, midia: MidiaStory): Promise<string>;
  /** IN_PROGRESS, FINISHED, ERROR, EXPIRED ou PUBLISHED. */
  statusContainer(conta: ContaInstagram, id: string): Promise<string>;
  publicarContainer(conta: ContaInstagram, id: string): Promise<string>;
  /** Monta a imagem em pé (1080x1920, JPEG) a partir da capa, com o título escrito nela, e devolve o endereço público. */
  prepararImagem(noticiaId: string, capaUrl: string, texto: { titulo: string; aba: string | null }): Promise<string>;
  /** Stories já prontos desta imagem (agenda esportiva), na ordem. Vazio nas notícias comuns. */
  storiesProntos(capaUrl: string): Promise<string[]>;
  salvar(noticiaId: string, campos: CamposStory): Promise<void>;
  esperar(ms: number): Promise<void>;
  agora(): number;
};

const INTERVALO = 3000;

export async function publicarStory(n: NoticiaStory, p: PortasStory, limiteMs: number): Promise<ResultadoStory> {
  if (n.story_status === 'publicado') return { status: 'publicado' };
  const conta = await p.conta();
  if (!conta) return { status: 'erro', erro: 'O Instagram ainda não foi ligado ao site.' };
  if (!n.video_url && !n.imagem_url) return { status: 'erro', erro: 'A notícia não tem foto nem vídeo para o Story.' };

  const fim = p.agora() + limiteMs;
  // Com mais de um Story, story_container_id guarda "posição|container", para continuar de onde parou sem repetir.
  const guardado = n.story_container_id?.match(/^(\d+)\|(.*)$/);
  let atual = guardado ? Number(guardado[1]) : 0;
  let container = n.story_status === 'processando' ? (guardado ? guardado[2] || null : n.story_container_id) : null;
  let prontos: string[] = [];
  const marca = (c: string | null) => (prontos.length > 1 ? `${atual}|${c ?? ''}` : c);
  const falhou = async (erro: string): Promise<ResultadoStory> => {
    await p.salvar(n.id, { story_status: 'erro', story_container_id: atual > 0 ? `${atual}|` : null, story_erro: erro });
    return { status: 'erro', erro };
  };
  try {
    if (!n.video_url) prontos = await p.storiesProntos(n.imagem_url!);
    if (!n.video_url && !prontos.length && ehAgendaEsportiva(n.titulo)) return await falhou(AGENDA_SEM_STORY);
    const total = Math.max(1, prontos.length);

    while (atual < total) {
      if (!container) {
        const midia: MidiaStory = n.video_url
          ? { video_url: n.video_url }
          : { image_url: prontos[atual] ?? (await p.prepararImagem(n.id, n.imagem_url!, { titulo: n.titulo, aba: n.aba })) };
        container = await p.criarContainer(conta, midia);
        await p.salvar(n.id, { story_status: 'processando', story_container_id: marca(container), story_erro: null });
      }
      let status = await p.statusContainer(conta, container);
      while (status !== 'FINISHED' && status !== 'PUBLISHED') {
        if (status === 'ERROR' || status === 'EXPIRED') {
          return await falhou(
            status === 'ERROR'
              ? 'O Instagram não aceitou o arquivo (Story aceita vídeo de até 60 segundos, em MP4).'
              : 'O envio venceu antes de publicar. Tente de novo.',
          );
        }
        if (p.agora() + INTERVALO > fim) {
          await p.salvar(n.id, { story_status: 'processando', story_container_id: marca(container), story_erro: null });
          return { status: 'processando' };
        }
        await p.esperar(INTERVALO);
        status = await p.statusContainer(conta, container);
      }
      if (status === 'FINISHED') {
        try {
          await p.publicarContainer(conta, container);
        } catch (e) {
          // A resposta pode ter se perdido depois de o Instagram publicar: pergunta antes de chamar de erro.
          if ((await p.statusContainer(conta, container).catch(() => null)) !== 'PUBLISHED') throw e;
        }
      }
      atual++;
      container = null;
      // Este já foi ao ar: anota antes de começar o próximo.
      if (atual < total) await p.salvar(n.id, { story_status: 'processando', story_container_id: marca(null), story_erro: null });
    }
    await p.salvar(n.id, { story_status: 'publicado', story_container_id: null, story_erro: null, story_em: new Date().toISOString() });
    return { status: 'publicado' };
  } catch (e) {
    return falhou(e instanceof Error ? e.message : 'Falha ao falar com o Instagram.');
  }
}
