import { describe, expect, it, vi } from 'vitest';
import { publicarFeed, type PortasFeed } from './feed';

function portas(over: Partial<PortasFeed> = {}, status: string[] = ['FINISHED']) {
  const fila = [...status];
  const p: PortasFeed = {
    conta: vi.fn().mockResolvedValue({ userId: '178', token: 'tok' }),
    criarContainer: vi.fn().mockResolvedValue('c-1'),
    statusContainer: vi.fn().mockImplementation(async () => fila.shift() ?? 'IN_PROGRESS'),
    publicarContainer: vi.fn().mockResolvedValue('m-9'),
    esperar: vi.fn().mockResolvedValue(undefined),
    agora: (() => {
      let t = 0;
      return () => (t += 1000);
    })(),
    ...over,
  };
  return p;
}

const conta = { userId: '178', token: 'tok' };

describe('publicarFeed', () => {
  it('imagem com legenda: publica quando o Instagram termina de processar', async () => {
    const p = portas({}, ['IN_PROGRESS', 'FINISHED']);
    const r = await publicarFeed({ tipo: 'imagem', image_url: 'https://cdn.test/f.jpg' }, 'Legenda', p, 30000);
    expect(p.criarContainer).toHaveBeenCalledWith(conta, { tipo: 'imagem', image_url: 'https://cdn.test/f.jpg' }, 'Legenda');
    expect(p.publicarContainer).toHaveBeenCalledWith(conta, 'c-1');
    expect(r).toEqual({ status: 'publicado', instagramId: 'm-9' });
  });

  it('Reels manda a capa junto com o vídeo', async () => {
    const p = portas();
    await publicarFeed({ tipo: 'reels', video_url: 'https://cdn.test/r.mp4', cover_url: 'https://cdn.test/capa.jpg' }, 'L', p, 30000);
    expect(p.criarContainer).toHaveBeenCalledWith(conta, { tipo: 'reels', video_url: 'https://cdn.test/r.mp4', cover_url: 'https://cdn.test/capa.jpg' }, 'L');
  });

  it('o Instagram recusa o arquivo: erro em português, sem publicar', async () => {
    const p = portas({}, ['ERROR']);
    const r = await publicarFeed({ tipo: 'imagem', image_url: 'https://cdn.test/f.jpg' }, 'L', p, 30000);
    expect(r.status).toBe('erro');
    expect(r.erro).toMatch(/não aceitou/);
    expect(p.publicarContainer).not.toHaveBeenCalled();
  });

  it('sem conta ligada: avisa e não chama o Instagram', async () => {
    const p = portas({ conta: vi.fn().mockResolvedValue(null) });
    const r = await publicarFeed({ tipo: 'imagem', image_url: 'x' }, 'L', p, 30000);
    expect(r).toEqual({ status: 'erro', erro: 'O Instagram ainda não foi ligado ao site.' });
    expect(p.criarContainer).not.toHaveBeenCalled();
  });

  it('demora demais: erro de tempo, sem publicar', async () => {
    const p = portas({}, []);
    const r = await publicarFeed({ tipo: 'imagem', image_url: 'x' }, 'L', p, 5000);
    expect(r.status).toBe('erro');
    expect(r.erro).toMatch(/demorou/);
    expect(p.publicarContainer).not.toHaveBeenCalled();
  });

  it('falha de conexão vira erro, sem estourar', async () => {
    const p = portas({ criarContainer: vi.fn().mockRejectedValue(new Error('Invalid parameter')) });
    const r = await publicarFeed({ tipo: 'imagem', image_url: 'x' }, 'L', p, 30000);
    expect(r).toEqual({ status: 'erro', erro: 'Invalid parameter' });
  });

  it('a resposta da publicação se perde mas o Instagram publicou: conta como publicado', async () => {
    const p = portas({ publicarContainer: vi.fn().mockRejectedValue(new Error('tempo esgotado')) }, ['FINISHED', 'PUBLISHED']);
    const r = await publicarFeed({ tipo: 'imagem', image_url: 'https://cdn.test/f.jpg' }, 'L', p, 30000);
    expect(r.status).toBe('publicado');
  });

  it('a publicação falha e não dá para saber se saiu: pede para conferir antes de repetir', async () => {
    const p = portas({ publicarContainer: vi.fn().mockRejectedValue(new Error('tempo esgotado')) }, ['FINISHED']);
    p.statusContainer = vi.fn().mockResolvedValueOnce('FINISHED').mockRejectedValueOnce(new Error('sem rede'));
    const r = await publicarFeed({ tipo: 'imagem', image_url: 'https://cdn.test/f.jpg' }, 'L', p, 30000);
    expect(r.status).toBe('erro');
    expect(r.erro).toMatch(/confira no Instagram/i);
  });
});
