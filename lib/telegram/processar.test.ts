import { describe, expect, it, vi } from 'vitest';
import { processarUpdate, type PortasBot } from './processar';

function portas(over: Partial<PortasBot> = {}) {
  const p: PortasBot = {
    perfilPorTelegram: vi.fn().mockResolvedValue({ id: 'coord-1', role: 'coordenador' }),
    vincularCodigo: vi.fn().mockResolvedValue('invalido'),
    modoVideo: vi.fn().mockResolvedValue({ modo: 'guardar_arquivo', dias: 30 }),
    baixarArquivo: vi.fn().mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]), ext: 'jpg', mime: 'image/jpeg' }),
    guardarArquivo: vi.fn().mockImplementation(async (caminho: string) => `https://cdn.test/${caminho}`),
    inserirRascunho: vi.fn().mockResolvedValue({ id: 'n-1' }),
    enviarMensagem: vi.fn().mockResolvedValue(undefined),
    completarAlbum: vi.fn().mockResolvedValue(undefined),
    storiesDaAgenda: vi.fn().mockResolvedValue([]),
    enviarArquivo: vi.fn().mockResolvedValue(true),
    carimbar: vi.fn().mockImplementation(async () => ({ bytes: new Uint8Array([7, 7]), ext: 'jpg', mime: 'image/jpeg' })),
    lerEstado: vi.fn().mockResolvedValue({ modo: 'noticias', albumId: null, expiraEm: null }),
    gravarEstado: vi.fn().mockResolvedValue(undefined),
    renovarPrazo: vi.fn().mockResolvedValue(undefined),
    marcarGrupo: vi.fn().mockResolvedValue(true),
    jogosRecentes: vi.fn().mockResolvedValue([]),
    albumDoJogo: vi.fn(),
    criarAlbumEvento: vi.fn(),
    guardarFotoGaleria: vi.fn(),
    enviarBotoes: vi.fn().mockResolvedValue(undefined),
    responderBotao: vi.fn().mockResolvedValue(undefined),
    galeriaAtiva: vi.fn().mockResolvedValue(false),
    montarParceiro: vi.fn(),
    albumPublicado: vi.fn().mockResolvedValue(false),
    ...over,
  };
  return p;
}

const ORIGEM = 'https://site.test';
const foto = (extra: object = {}) => ({
  message: { message_id: 7, chat: { id: 5 }, from: { id: 42 }, caption: 'Golaço\ntexto', photo: [{ file_id: 'f1', file_size: 10 }], ...extra },
});

describe('processarUpdate', () => {
  it('em grupo, quem não está vinculado não recebe resposta (o robô fica quieto)', async () => {
    const p = portas({ perfilPorTelegram: vi.fn().mockResolvedValue(null) });
    await processarUpdate(foto({ chat: { id: -100, type: 'supergroup' } }), p, ORIGEM);
    expect(p.enviarMensagem).not.toHaveBeenCalled();
    expect(p.inserirRascunho).not.toHaveBeenCalled();
  });

  it('remetente sem vínculo: avisa que não tem permissão e não cria nada', async () => {
    const p = portas({ perfilPorTelegram: vi.fn().mockResolvedValue(null) });
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.enviarMensagem).toHaveBeenCalledWith(5, 'Você não tem permissão para criar notícias.');
    expect(p.inserirRascunho).not.toHaveBeenCalled();
  });

  it('capitão vinculado também não cria notícia', async () => {
    const p = portas({ perfilPorTelegram: vi.fn().mockResolvedValue({ id: 'cap', role: 'capitao' }) });
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.inserirRascunho).not.toHaveBeenCalled();
  });

  it('foto de coordenador: guarda a imagem e cria rascunho na aba mundo', async () => {
    const p = portas();
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.guardarArquivo).toHaveBeenCalledWith('telegram/5-7.jpg', expect.any(Uint8Array), 'image/jpeg');
    expect(p.inserirRascunho).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: 'Golaço',
        descricao: 'texto',
        status: 'rascunho',
        origem: 'telegram',
        aba: 'mundo',
        tipo_midia: 'foto',
        imagem_url: 'https://cdn.test/telegram/5-7.jpg',
        telegram_message_ref: '5:7',
        created_by: 'coord-1',
      }),
    );
    expect(p.enviarMensagem).toHaveBeenCalledWith(5, `Rascunho criado ✅\n${ORIGEM}/coordenador?aba=noticias&editar=n-1`);
  });

  it('vídeo até 20 MB no modo guardar arquivo: guarda e marca a validade', async () => {
    const p = portas({ baixarArquivo: vi.fn().mockResolvedValue({ bytes: new Uint8Array([9]), ext: 'mp4', mime: 'video/mp4' }) });
    await processarUpdate({ message: { message_id: 8, chat: { id: 5 }, from: { id: 42 }, caption: 'Virada', video: { file_id: 'v1', file_size: 1000 } } }, p, ORIGEM);
    const dados = (p.inserirRascunho as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(dados.tipo_midia).toBe('video');
    expect(dados.video_url).toBe('https://cdn.test/telegram/5-8.mp4');
    expect(Date.parse(dados.video_expira_em) - Date.now()).toBeGreaterThan(29 * 86400000);
  });

  it('modo só link: não baixa o vídeo', async () => {
    const p = portas({ modoVideo: vi.fn().mockResolvedValue({ modo: 'so_link', dias: 30 }) });
    await processarUpdate({ message: { message_id: 8, chat: { id: 5 }, from: { id: 42 }, caption: 'Virada', video: { file_id: 'v1', file_size: 1000 } } }, p, ORIGEM);
    expect(p.baixarArquivo).not.toHaveBeenCalledWith('v1', expect.anything());
    expect((p.enviarMensagem as ReturnType<typeof vi.fn>).mock.calls[0][1]).toContain('falta o link do vídeo');
  });

  it('falha ao baixar a mídia: cria o rascunho mesmo assim e avisa', async () => {
    const p = portas({ baixarArquivo: vi.fn().mockResolvedValue(null) });
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.inserirRascunho).toHaveBeenCalled();
    expect((p.enviarMensagem as ReturnType<typeof vi.fn>).mock.calls[0][1]).toMatch(/^Rascunho criado sem foto\./);
  });

  it('mensagem repetida ou 2ª foto do álbum: não cria outro rascunho nem responde', async () => {
    const p = portas({ inserirRascunho: vi.fn().mockResolvedValue('duplicado') });
    await processarUpdate(foto({ media_group_id: 'g9' }), p, ORIGEM);
    expect((p.inserirRascunho as ReturnType<typeof vi.fn>).mock.calls[0][0].telegram_message_ref).toBe('grupo:5:g9');
    expect(p.enviarMensagem).not.toHaveBeenCalled();
  });

  it('álbum: a parte que traz o texto completa o rascunho criado pela primeira foto (sem texto)', async () => {
    const p = portas({ inserirRascunho: vi.fn().mockResolvedValue('duplicado') });
    await processarUpdate(foto({ media_group_id: 'g9', message_id: 8, caption: 'STJD pune Maripán\nUm jogo de suspensão.' }), p, ORIGEM);
    expect(p.completarAlbum).toHaveBeenCalledWith('grupo:5:g9', 'STJD pune Maripán', 'Um jogo de suspensão.');
    expect(p.enviarMensagem).not.toHaveBeenCalled();
  });

  it('álbum: parte sem texto não mexe no rascunho', async () => {
    const p = portas({ inserirRascunho: vi.fn().mockResolvedValue('duplicado') });
    await processarUpdate(foto({ media_group_id: 'g9', message_id: 9, caption: undefined }), p, ORIGEM);
    expect(p.completarAlbum).not.toHaveBeenCalled();
  });

  it('falha ao gravar: pede para tentar de novo', async () => {
    const p = portas({ inserirRascunho: vi.fn().mockRejectedValue(new Error('banco fora')) });
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.enviarMensagem).toHaveBeenCalledWith(5, 'Não consegui criar o rascunho, tente de novo');
  });

  it('/vincular: válido, inválido e bloqueado por tentativas', async () => {
    const ok = portas({ vincularCodigo: vi.fn().mockResolvedValue('ok') });
    await processarUpdate({ message: { message_id: 1, chat: { id: 5 }, from: { id: 42 }, text: '/vincular AB23CD45' } }, ok, ORIGEM);
    expect(ok.vincularCodigo).toHaveBeenCalledWith('AB23CD45', 42);
    expect(ok.enviarMensagem).toHaveBeenCalledWith(5, 'Telegram vinculado ✅');
    const ruim = portas();
    await processarUpdate({ message: { message_id: 1, chat: { id: 5 }, from: { id: 42 }, text: '/vincular ZZZZZZZZ' } }, ruim, ORIGEM);
    expect(ruim.enviarMensagem).toHaveBeenCalledWith(5, 'Código inválido ou vencido. Gere outro no painel.');
    const bloq = portas({ vincularCodigo: vi.fn().mockResolvedValue('bloqueado') });
    await processarUpdate({ message: { message_id: 1, chat: { id: 5 }, from: { id: 42 }, text: '/vincular ZZZZZZZZ' } }, bloq, ORIGEM);
    expect(bloq.enviarMensagem).toHaveBeenCalledWith(5, 'Muitas tentativas. Tente de novo em 1 hora.');
  });

  it('update sem mensagem é ignorado', async () => {
    const p = portas();
    await processarUpdate({ edited_message: {} }, p, ORIGEM);
    expect(p.enviarMensagem).not.toHaveBeenCalled();
  });

  it('erro ao guardar o vídeo: cria o rascunho mesmo assim e avisa (nunca fica calado)', async () => {
    const p = portas({
      baixarArquivo: vi.fn().mockResolvedValue({ bytes: new Uint8Array([9]), ext: 'mp4', mime: 'video/mp4' }),
      guardarArquivo: vi.fn().mockRejectedValue(new Error('Payload too large')),
    });
    await processarUpdate({ message: { message_id: 9, chat: { id: 5 }, from: { id: 42 }, caption: 'Gol', video: { file_id: 'v1', file_size: 1000 } } }, p, ORIGEM);
    expect(p.inserirRascunho).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Gol', video_url: null, tipo_midia: 'video' }));
    expect(p.enviarMensagem).toHaveBeenLastCalledWith(5, expect.stringContaining('não consegui guardar o vídeo'));
  });

  it('vídeo: responde na hora que recebeu, antes de baixar', async () => {
    const p = portas({ baixarArquivo: vi.fn().mockResolvedValue({ bytes: new Uint8Array([9]), ext: 'mp4', mime: 'video/mp4' }) });
    await processarUpdate({ message: { message_id: 10, chat: { id: 5 }, from: { id: 42 }, caption: 'Gol', video: { file_id: 'v1', file_size: 1000 } } }, p, ORIGEM);
    expect(p.enviarMensagem).toHaveBeenNthCalledWith(1, 5, 'Recebi o vídeo ⏳ guardando…');
  });

  it('falha inesperada (ex.: banco fora): responde com o erro em vez de ficar calado', async () => {
    const p = portas({ modoVideo: vi.fn().mockRejectedValue(new Error('timeout')) });
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.enviarMensagem).toHaveBeenLastCalledWith(5, 'Não consegui criar o rascunho, tente de novo');
  });

  it('não grava a fonte (pedido do dono, 10/11/2026); dá para religar em GUARDAR_FONTE', async () => {
    const p = portas();
    await processarUpdate(foto({ forward_origin: { type: 'channel', chat: { title: 'Antenados Esportes', username: 'antenados' }, message_id: 3 } }), p, ORIGEM);
    expect(p.inserirRascunho).toHaveBeenCalledWith(expect.objectContaining({ fonte: null }));
  });

  it('vídeo: acha os times no texto para o cabeçalho', async () => {
    const p = portas({ baixarArquivo: vi.fn().mockResolvedValue({ bytes: new Uint8Array([9]), ext: 'mp4', mime: 'video/mp4' }) });
    await processarUpdate({ message: { message_id: 11, chat: { id: 5 }, from: { id: 42 }, caption: 'Gols de Flamengo 2 x 1 Palmeiras', video: { file_id: 'v1', file_size: 1000 } } }, p, ORIGEM);
    expect(p.inserirRascunho).toHaveBeenCalledWith(expect.objectContaining({ confronto: 'FLAMENGO x PALMEIRAS' }));
  });

  it('foto ganha a logo da ARENA VALE antes de ser guardada', async () => {
    const p = portas();
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.carimbar).toHaveBeenCalled();
    expect(p.guardarArquivo).toHaveBeenCalledWith('telegram/5-7.jpg', new Uint8Array([7, 7]), 'image/jpeg');
  });

  it('só o texto "Agenda esportiva", sem a tabela: avisa e não cria notícia vazia', async () => {
    const p = portas();
    await processarUpdate({ message: { message_id: 8, chat: { id: 5 }, from: { id: 42 }, text: 'Agenda esportiva' } }, p, ORIGEM);
    expect(p.inserirRascunho).not.toHaveBeenCalled();
    expect(p.enviarMensagem).toHaveBeenCalledWith(5, expect.stringContaining('legenda'));
  });

  it('agenda esportiva escrita em texto, com os jogos, continua virando notícia', async () => {
    const p = portas();
    await processarUpdate({ message: { message_id: 9, chat: { id: 5 }, from: { id: 42 }, text: 'Agenda esportiva\n20h Flamengo x Paulistano' } }, p, ORIGEM);
    expect(p.inserirRascunho).toHaveBeenCalled();
  });

  it('tabela da agenda esportiva: a logo vai acima, sem tapar os canais', async () => {
    const p = portas();
    await processarUpdate(foto({ caption: 'A agenda esportiva desta QUINTA-FEIRA (17/12/2026)' }), p, ORIGEM);
    expect(p.carimbar).toHaveBeenCalledWith(expect.objectContaining({ ext: 'jpg' }), 'acima', expect.stringContaining('17/12/2026'));
  });

  it('tabela da agenda: manda os Stories na conversa, na ordem; foto comum não', async () => {
    const story = (n: number) => ({ bytes: new Uint8Array([n]), ext: 'jpg', mime: 'image/jpeg' });
    const p = portas({ storiesDaAgenda: vi.fn().mockResolvedValue([story(1), story(2)]) });
    await processarUpdate(foto({ caption: 'Agenda esportiva de SÁBADO (26/12/2026)' }), p, ORIGEM);
    // Os Stories saem da foto original, e não da já refeita para o site.
    expect(p.storiesDaAgenda).toHaveBeenCalledWith(expect.objectContaining({ bytes: new Uint8Array([1, 2, 3]) }), expect.stringContaining('26/12/2026'));
    expect((p.enviarArquivo as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[2])).toEqual(['agenda-story-1.jpg', 'agenda-story-2.jpg']);
    // Ficam guardados ao lado da imagem, para o site postar ao publicar.
    expect(p.guardarArquivo).toHaveBeenCalledWith('telegram/5-7-story-1de2.jpg', new Uint8Array([1]), 'image/jpeg');
    expect(p.guardarArquivo).toHaveBeenCalledWith('telegram/5-7-story-2de2.jpg', new Uint8Array([2]), 'image/jpeg');
    const comum = portas();
    await processarUpdate(foto(), comum, ORIGEM);
    expect(comum.storiesDaAgenda).not.toHaveBeenCalled();
  });

  it('se os Stories falharem, a notícia fica criada e a pessoa é avisada', async () => {
    const p = portas({ storiesDaAgenda: vi.fn().mockRejectedValue(new Error('sharp')) });
    await processarUpdate(foto({ caption: 'Agenda esportiva' }), p, ORIGEM);
    expect(p.inserirRascunho).toHaveBeenCalled();
    expect(p.enviarMensagem).toHaveBeenLastCalledWith(5, expect.stringContaining('Não consegui montar os Stories'));
  });

  it('foto comum: a logo continua no canto', async () => {
    const p = portas();
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.carimbar).toHaveBeenCalledWith(expect.objectContaining({ ext: 'jpg' }), 'canto', expect.any(String));
  });

  it('se carimbar falhar, guarda a foto original', async () => {
    const p = portas({ carimbar: vi.fn().mockRejectedValue(new Error('sharp')) });
    await processarUpdate(foto(), p, ORIGEM);
    expect(p.guardarArquivo).toHaveBeenCalledWith('telegram/5-7.jpg', new Uint8Array([1, 2, 3]), 'image/jpeg');
    expect(p.inserirRascunho).toHaveBeenCalled();
  });
});

describe('modo parceiro', () => {
  it('foto com "parceiro @perfil": arte com crédito, aba Notícias do Vale e fonte do parceiro', async () => {
    const p = portas({ montarParceiro: vi.fn().mockImplementation(async () => ({ bytes: new Uint8Array([8]), ext: 'jpg', mime: 'image/jpeg' })) });
    await processarUpdate(foto({ caption: 'Recorde\nparceiro @egidio' }), p, ORIGEM);
    expect(p.montarParceiro).toHaveBeenCalledWith(expect.objectContaining({ ext: 'jpg' }), 'egidio');
    expect(p.carimbar).not.toHaveBeenCalled();
    const dados = (p.inserirRascunho as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(dados).toMatchObject({ aba: 'arena', fonte: '@egidio', titulo: 'Recorde' });
    expect(`${dados.titulo} ${dados.descricao}`).not.toMatch(/parceiro/i);
    expect((p.enviarMensagem as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[1]).toContain('parceiro @egidio');
  });

  it('vídeo com parceiro: a capa recebe o crédito e o vídeo segue igual', async () => {
    const baixar = vi.fn().mockImplementation(async (id: string) =>
      id === 'v1' ? { bytes: new Uint8Array([9]), ext: 'mp4', mime: 'video/mp4' } : { bytes: new Uint8Array([1]), ext: 'jpg', mime: 'image/jpeg' },
    );
    const p = portas({ baixarArquivo: baixar, montarParceiro: vi.fn().mockImplementation(async () => ({ bytes: new Uint8Array([8]), ext: 'jpg', mime: 'image/jpeg' })) });
    await processarUpdate(
      { message: { message_id: 8, chat: { id: 5 }, from: { id: 42 }, caption: 'Virada parceiro @egidio', video: { file_id: 'v1', file_size: 1000, thumbnail: { file_id: 't1' } } } },
      p,
      ORIGEM,
    );
    expect(p.montarParceiro).toHaveBeenCalledTimes(1);
    expect(p.guardarArquivo).toHaveBeenCalledWith('telegram/5-8.mp4', new Uint8Array([9]), 'video/mp4');
    expect((p.inserirRascunho as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({ aba: 'arena', fonte: '@egidio', titulo: 'Virada' });
  });
});
