/**
 * Posta no feed do Instagram: foto com legenda ou Reels (vídeo com capa e legenda).
 * Mesmo caminho do Story (lib/instagram/story.ts): cria o envio, espera o Instagram processar
 * (status_code = FINISHED) e publica. Fala com o Instagram só pelas portas.
 */
import type { ContaInstagram } from './story';

export type MidiaFeed = { tipo: 'imagem'; image_url: string } | { tipo: 'reels'; video_url: string; cover_url: string };

export type PortasFeed = {
  conta(): Promise<ContaInstagram | null>;
  criarContainer(conta: ContaInstagram, midia: MidiaFeed, legenda: string): Promise<string>;
  /** IN_PROGRESS, FINISHED, ERROR, EXPIRED ou PUBLISHED. */
  statusContainer(conta: ContaInstagram, id: string): Promise<string>;
  publicarContainer(conta: ContaInstagram, id: string): Promise<string>;
  esperar(ms: number): Promise<void>;
  agora(): number;
};

export type ResultadoFeed = { status: 'publicado' | 'erro'; instagramId?: string; erro?: string };

const INTERVALO = 3000;

export async function publicarFeed(midia: MidiaFeed, legenda: string, p: PortasFeed, limiteMs: number): Promise<ResultadoFeed> {
  const conta = await p.conta();
  if (!conta) return { status: 'erro', erro: 'O Instagram ainda não foi ligado ao site.' };
  const fim = p.agora() + limiteMs;
  try {
    const container = await p.criarContainer(conta, midia, legenda);
    for (;;) {
      const status = await p.statusContainer(conta, container);
      if (status === 'FINISHED') break;
      if (status === 'ERROR')
        return {
          status: 'erro',
          erro: midia.tipo === 'reels' ? 'O Instagram não aceitou o vídeo (Reels pede MP4 em pé, de 3 s a 15 min).' : 'O Instagram não aceitou a imagem (precisa ser JPEG).',
        };
      if (status === 'EXPIRED') return { status: 'erro', erro: 'O envio venceu antes de publicar. Tente de novo.' };
      if (p.agora() + INTERVALO > fim) return { status: 'erro', erro: 'O Instagram demorou demais para processar. Tente de novo daqui a pouco.' };
      await p.esperar(INTERVALO);
    }
    try {
      return { status: 'publicado', instagramId: await p.publicarContainer(conta, container) };
    } catch (e) {
      // A resposta pode ter se perdido depois de o Instagram publicar: pergunta antes de chamar de erro.
      const depois = await p.statusContainer(conta, container).catch(() => null);
      if (depois === 'PUBLISHED') return { status: 'publicado', instagramId: '' };
      const motivo = e instanceof Error ? e.message : 'Falha ao falar com o Instagram.';
      return { status: 'erro', erro: depois ? motivo : `${motivo} Confira no Instagram se a postagem saiu antes de tentar de novo.` };
    }
  } catch (e) {
    return { status: 'erro', erro: e instanceof Error ? e.message : 'Falha ao falar com o Instagram.' };
  }
}
