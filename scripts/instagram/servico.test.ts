import { describe, expect, it, vi } from 'vitest';
import { listar, montarOpcoes, noticiaDoStory, postar, pular, type OpcoesPostar, type PortasAssistente, type Rascunho } from './servico';

const R: Rascunho = {
  id: 'n1',
  titulo: 'Convocado para a seleção',
  descricao: 'O atacante foi chamado.',
  aba: 'mundo',
  origem: 'telegram',
  tipo_midia: 'foto',
  imagem_url: 'https://cdn.test/foto.jpg',
  video_url: null,
  fonte: null,
  created_at: '2026-12-24T10:00:00Z',
};

function portas(over: Partial<PortasAssistente> = {}, noticia: Rascunho = R) {
  const p: PortasAssistente = {
    rascunhos: vi.fn().mockImplementation(async (desde: number) => (desde === 0 ? [R, { ...R, id: 'n2' }] : [])),
    comRegistro: vi.fn().mockResolvedValue([]),
    noticia: vi.fn().mockResolvedValue(noticia),
    contarDia: vi.fn().mockResolvedValue({ postados: 0, storiesPainel: 0 }),
    jaPostado: vi.fn().mockResolvedValue({ story: false, feed: false }),
    publicarNoSite: vi.fn().mockResolvedValue(undefined),
    prepararStory: vi.fn().mockResolvedValue('https://cdn.test/story.jpg'),
    prepararImagemFeed: vi.fn().mockResolvedValue('https://cdn.test/feed.jpg'),
    prepararReels: vi.fn().mockResolvedValue({ video_url: 'https://cdn.test/r.mp4', cover_url: 'https://cdn.test/capa.jpg' }),
    postarStory: vi.fn().mockResolvedValue({ ok: true, instagramId: 's-1' }),
    postarFeed: vi.fn().mockResolvedValue({ ok: true, instagramId: 'f-1' }),
    registrar: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
  return p;
}

const como = (destino: OpcoesPostar['destino'], extra: Partial<OpcoesPostar> = {}): OpcoesPostar => ({ destino, modelo: 1, hashtags: ['society'], ensaio: false, ...extra });

describe('listar', () => {
  it('procura além das 50 mais antigas quando elas já foram decididas', async () => {
    const velhas = Array.from({ length: 50 }, (_, i) => ({ ...R, id: `v${i}` }));
    const rascunhos = vi.fn().mockImplementation(async (desde: number) => (desde === 0 ? velhas : desde === 50 ? [{ ...R, id: 'nova' }] : []));
    const p = portas({ rascunhos, comRegistro: vi.fn().mockImplementation(async (ids: string[]) => ids.filter((i) => i.startsWith('v'))) });
    expect((await listar(p)).rascunhos.map((x) => x.id)).toEqual(['nova']);
  });

  it('tira as notícias que já têm decisão e conta as vagas do dia', async () => {
    const p = portas({ comRegistro: vi.fn().mockResolvedValue(['n1']), contarDia: vi.fn().mockResolvedValue({ postados: 30, storiesPainel: 3 }) });
    const r = await listar(p);
    expect(r.rascunhos.map((x) => x.id)).toEqual(['n2']);
    expect(r.vagas).toBe(7);
  });
});

describe('postar', () => {
  it('sem foto nem vídeo: recusa sem mexer no site nem no Instagram', async () => {
    const p = portas({}, { ...R, imagem_url: null, video_url: null });
    const r = await postar('n1', como('story'), p);
    expect(r.erros).toEqual(['A notícia não tem foto nem vídeo para o Instagram.']);
    expect(p.publicarNoSite).not.toHaveBeenCalled();
    expect(p.postarStory).not.toHaveBeenCalled();
  });

  it('OS DOIS com 1 vaga: recusa antes de publicar qualquer coisa', async () => {
    const p = portas({ contarDia: vi.fn().mockResolvedValue({ postados: 39, storiesPainel: 0 }) });
    const r = await postar('n1', como('os-dois'), p);
    expect(r.erros).toEqual(['Só resta 1 postagem hoje.']);
    expect(p.publicarNoSite).not.toHaveBeenCalled();
  });

  it('limite cheio: avisa que acabou', async () => {
    const p = portas({ contarDia: vi.fn().mockResolvedValue({ postados: 38, storiesPainel: 2 }) });
    expect((await postar('n1', como('story'), p)).erros).toEqual(['Acabaram as postagens de hoje (limite de 40).']);
  });

  it('repetir o postar: o que já foi não vai de novo', async () => {
    const p = portas({ jaPostado: vi.fn().mockResolvedValue({ story: true, feed: false }) });
    await postar('n1', como('os-dois'), p);
    expect(p.postarStory).not.toHaveBeenCalled();
    expect(p.postarFeed).toHaveBeenCalledTimes(1);
  });

  it('falha no meio do OS DOIS: site publicado, cada destino registrado, erro no resultado', async () => {
    const p = portas({ postarFeed: vi.fn().mockResolvedValue({ ok: false, erro: 'O Instagram não aceitou o arquivo.' }) });
    const r = await postar('n1', como('os-dois'), p);
    expect(p.publicarNoSite).toHaveBeenCalledWith('n1', {});
    expect(p.registrar).toHaveBeenCalledWith(expect.objectContaining({ destino: 'story', decisao: 'postado', instagram_id: 's-1' }));
    expect(p.registrar).toHaveBeenCalledWith(expect.objectContaining({ destino: 'feed', decisao: 'erro', erro: 'O Instagram não aceitou o arquivo.' }));
    expect(r.feitos).toEqual(['STORY']);
    expect(r.erros).toEqual(['FEED: O Instagram não aceitou o arquivo.']);
  });

  it('ensaio: monta tudo e registra, mas não fala com o Instagram', async () => {
    const p = portas();
    const r = await postar('n1', como('os-dois', { ensaio: true }), p);
    expect(p.postarStory).not.toHaveBeenCalled();
    expect(p.postarFeed).not.toHaveBeenCalled();
    expect(p.prepararStory).toHaveBeenCalled();
    expect(p.registrar).toHaveBeenCalledWith(expect.objectContaining({ destino: 'story', decisao: 'ensaio' }));
    expect(p.registrar).toHaveBeenCalledWith(expect.objectContaining({ destino: 'feed', decisao: 'ensaio' }));
    expect(r.feitos).toEqual(['STORY (ensaio)', 'FEED (ensaio)']);
  });

  it('COM AJUSTES: o site recebe o título numa linha e o texto novo com a fonte', async () => {
    const p = portas();
    const ajuste = { parte1: 'Convocado', parte2: 'para a seleção', apoio: 'Atacante do Vale', paragrafos: ['Primeiro.', 'Segundo.'], fonte: 'ge' };
    await postar('n1', como('feed', { modelo: 2, ajuste }), p);
    expect(p.publicarNoSite).toHaveBeenCalledWith('n1', { titulo: 'Convocado para a seleção', descricao: 'Primeiro.\n\nSegundo.\n\nFonte: ge' });
    const legenda = vi.mocked(p.postarFeed).mock.calls[0][1];
    expect(legenda).toContain('Atacante do Vale');
    expect(legenda).toContain('Fonte: ge');
    expect(legenda.endsWith('#arenavale #society')).toBe(true);
    expect(p.registrar).toHaveBeenCalledWith(expect.objectContaining({ destino: 'feed', modelo: 2 }));
  });

  it('vídeo no feed vira Reels com capa', async () => {
    const video = { ...R, tipo_midia: 'video', video_url: 'https://cdn.test/gol.mp4' };
    const p = portas({}, video);
    await postar('n1', como('feed'), p);
    expect(p.prepararReels).toHaveBeenCalled();
    expect(p.postarFeed).toHaveBeenCalledWith({ tipo: 'reels', video_url: 'https://cdn.test/r.mp4', cover_url: 'https://cdn.test/capa.jpg' }, expect.any(String));
    expect(p.registrar).toHaveBeenCalledWith(expect.objectContaining({ destino: 'reels', decisao: 'postado' }));
  });

  it('Story de vídeo vai com o vídeo, sem montar imagem', async () => {
    const video = { ...R, tipo_midia: 'video', video_url: 'https://cdn.test/gol.mp4' };
    const p = portas({}, video);
    await postar('n1', como('story'), p);
    expect(p.prepararStory).not.toHaveBeenCalled();
    expect(p.postarStory).toHaveBeenCalledWith(video, { video_url: 'https://cdn.test/gol.mp4' });
  });

  it('erro ao montar a imagem vira erro do destino, sem estourar', async () => {
    const p = portas({ prepararStory: vi.fn().mockRejectedValue(new Error('O Edge não abriu a tempo.')) });
    const r = await postar('n1', como('story'), p);
    expect(r.erros).toEqual(['STORY: O Edge não abriu a tempo.']);
    expect(p.registrar).toHaveBeenCalledWith(expect.objectContaining({ destino: 'story', decisao: 'erro' }));
  });

  it('SÓ NO SITE: publica a notícia sem foto, sem Instagram, sem gastar vaga do dia', async () => {
    const p = portas({ contarDia: vi.fn().mockResolvedValue({ postados: 40, storiesPainel: 0 }) }, { ...R, imagem_url: null, video_url: null });
    const r = await postar('n1', como('site'), p);
    expect(r).toEqual({ feitos: ['SITE'], erros: [] });
    expect(p.publicarNoSite).toHaveBeenCalledWith('n1', {});
    expect(p.postarStory).not.toHaveBeenCalled();
    expect(p.postarFeed).not.toHaveBeenCalled();
    expect(p.registrar).not.toHaveBeenCalled();
  });

  it('postou mas não conseguiu anotar: avisa para não rodar de novo e não marca como erro', async () => {
    const registrar = vi.fn().mockImplementation(async (l: { decisao: string }) => {
      if (l.decisao === 'postado') throw new Error('banco caiu');
    });
    const p = portas({ registrar });
    const res = await postar('n1', como('feed'), p);
    expect(res.feitos).toEqual(['FEED']);
    expect(res.erros).toEqual([expect.stringMatching(/POSTADO no Instagram.*não rode o postar de novo/i)]);
    expect(registrar).not.toHaveBeenCalledWith(expect.objectContaining({ decisao: 'erro' }));
  });

  it('notícia que não existe', async () => {
    const p = portas({ noticia: vi.fn().mockResolvedValue(null) });
    expect((await postar('zz', como('story'), p)).erros).toEqual(['Notícia não encontrada.']);
  });
});

describe('pular', () => {
  it('registra a decisão para a notícia sair da lista', async () => {
    const p = portas();
    await pular('n1', p);
    expect(p.registrar).toHaveBeenCalledWith({ noticia_id: 'n1', destino: 'story', modelo: 1, decisao: 'pulado' });
  });
});

describe('montarOpcoes (arquivo --dados)', () => {
  it('COMO ESTÁ guarda as hashtags e a foto escolhida para a capa, sem texto novo', () => {
    const o = montarOpcoes({ destino: 'feed', modelo: 1, ensaio: true }, { hashtags: ['#gol'], fotoArquivo: 'C:\\q\\quadro-2.jpg' });
    expect(o).toEqual({ destino: 'feed', modelo: 1, ensaio: true, hashtags: ['#gol'], fotoArquivo: 'C:\\q\\quadro-2.jpg', ajuste: undefined });
  });
  it('COM AJUSTES monta o texto novo', () => {
    const o = montarOpcoes({ destino: 'story', modelo: 2, ensaio: false }, { parte1: 'Gol', paragrafos: ['Um.'], fonte: 'ge' });
    expect(o.ajuste).toEqual({ parte1: 'Gol', parte2: '', apoio: '', paragrafos: ['Um.'], fonte: 'ge' });
    expect(o.hashtags).toEqual([]);
  });
  it('sem arquivo: sem hashtags, sem foto, sem ajuste', () => {
    expect(montarOpcoes({ destino: 'story', modelo: 1, ensaio: true })).toEqual({ destino: 'story', modelo: 1, ensaio: true, hashtags: [], fotoArquivo: undefined, ajuste: undefined });
  });
});

describe('noticiaDoStory', () => {
  it('leva o andamento do Story guardado no banco, para retomar um vídeo que ficou processando', () => {
    const r: Rascunho = { ...R, tipo_midia: 'video', video_url: 'https://cdn.test/v.mp4', story_status: 'processando', story_container_id: 'c-77' };
    const n = noticiaDoStory(r, { video_url: 'https://cdn.test/v.mp4' });
    expect(n.story_status).toBe('processando');
    expect(n.story_container_id).toBe('c-77');
    expect(n.video_url).toBe('https://cdn.test/v.mp4');
  });

  it('sem andamento guardado, começa do zero com a imagem pronta', () => {
    const n = noticiaDoStory(R, { image_url: 'https://cdn.test/story.jpg' });
    expect(n.story_status).toBeNull();
    expect(n.story_container_id).toBeNull();
    expect(n.imagem_url).toBe('https://cdn.test/story.jpg');
    expect(n.video_url).toBeNull();
  });
});
