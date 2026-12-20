import { beforeAll, describe, expect, it } from 'vitest';
import { admin, clienteComo, criarUsuario, limparCoordenadores, visitante, type UsuarioTeste } from './fixtures';
import { montarCenario, type Cenario } from './cenario';

let c: Cenario;
let coord: UsuarioTeste;
let capFora: UsuarioTeste;
let torcedor: UsuarioTeste;
let atletaCasa: string;
let atletaFora: string;

async function inserir(tabela: string, linha: Record<string, unknown>): Promise<string> {
  const { data, error } = await admin().from(tabela).insert(linha).select('id').single();
  if (error) throw new Error(`${tabela}: ${error.message}`);
  return (data as { id: string }).id;
}
const sumula = async () => (await admin().from('sumulas').select('*').eq('jogo_id', c.jogoA).single()).data as Record<string, unknown>;

beforeAll(async () => {
  await limparCoordenadores();
  c = await montarCenario();
  coord = await criarUsuario('coordenador');
  torcedor = await criarUsuario('autenticado');
  capFora = await criarUsuario('capitao');
  await admin().from('time_capitaes').update({ time_id: c.casa }).eq('profile_id', c.capitao.id);
  await admin().from('time_capitaes').insert({ profile_id: capFora.id, campeonato_id: c.campA, time_id: c.fora });
  atletaCasa = await inserir('jogadores', { nome: 'Atleta Casa', time_id: c.casa });
  atletaFora = await inserir('jogadores', { nome: 'Atleta Fora', time_id: c.fora });
});

describe('gols e cartões (0027)', () => {
  it('moderador registra o gol com o atleta e o nome fica guardado', async () => {
    const m = await clienteComo(c.moderador);
    const { data, error } = await m.from('eventos_jogo').insert({ jogo_id: c.jogoA, tipo: 'gol', time_id: c.casa, jogador_id: atletaCasa }).select('jogador_nome').single();
    expect(error).toBeNull();
    expect(data?.jogador_nome).toBe('Atleta Casa');
  });

  it('atleta de outro time e time de fora do jogo são recusados', async () => {
    const m = await clienteComo(c.moderador);
    const r = await m.from('eventos_jogo').insert({ jogo_id: c.jogoA, tipo: 'gol', time_id: c.casa, jogador_id: atletaFora });
    expect(r.error?.message).toMatch(/não está no elenco/);
    const outro = await inserir('times', { nome: 'De fora', sigla: 'DFO' });
    const t = await m.from('eventos_jogo').insert({ jogo_id: c.jogoA, tipo: 'gol', time_id: outro });
    expect(t.error?.message).toMatch(/não está neste jogo/);
  });

  it('delegado registra só no próprio jogo; torcedor não registra', async () => {
    const d = await criarUsuario('autenticado');
    await admin().from('profiles').update({ role: 'delegado' }).eq('id', d.id);
    await admin().from('jogos').update({ delegado_id: d.id }).eq('id', c.jogoA);
    const dc = await clienteComo(d);
    expect((await dc.from('eventos_jogo').insert({ jogo_id: c.jogoA, tipo: 'cartao_amarelo', time_id: c.fora, jogador_id: atletaFora })).error).toBeNull();
    expect((await dc.from('eventos_jogo').insert({ jogo_id: c.jogoB, tipo: 'gol', time_id: c.casa })).error).not.toBeNull();
    const t = await clienteComo(torcedor);
    expect((await t.from('eventos_jogo').insert({ jogo_id: c.jogoA, tipo: 'gol', time_id: c.casa })).error).not.toBeNull();
  });

  it('apagar o atleta mantém o gol com o nome', async () => {
    const a = await inserir('jogadores', { nome: 'Vai Sair', time_id: c.casa });
    const ev = await inserir('eventos_jogo', { jogo_id: c.jogoA, tipo: 'gol', time_id: c.casa, jogador_id: a });
    expect((await admin().from('jogadores').delete().eq('id', a)).error).toBeNull();
    const { data } = await admin().from('eventos_jogo').select('jogador_id, jogador_nome').eq('id', ev).single();
    expect(data).toEqual({ jogador_id: null, jogador_nome: 'Vai Sair' });
  });

  it('eventos de campeonato escondido não aparecem para o público', async () => {
    await admin().from('campeonatos').update({ visivel: false }).eq('id', c.campA);
    expect((await visitante().from('eventos_jogo').select('id').eq('jogo_id', c.jogoA)).data).toEqual([]);
    await admin().from('campeonatos').update({ visivel: true }).eq('id', c.campA);
    expect((await visitante().from('eventos_jogo').select('id').eq('jogo_id', c.jogoA)).data?.length).toBeGreaterThan(0);
  });
});

describe('súmula (0027)', () => {
  it('fluxo completo: salvar, liberar, assinar pelos dois e validar', async () => {
    const m = await clienteComo(c.moderador);
    const casa = await clienteComo(c.capitao);
    const fora = await clienteComo(capFora);
    expect((await m.rpc('salvar_sumula', { p_jogo: c.jogoA, p_arbitro: 'João Juiz', p_observacoes: '' })).error).toBeNull();
    expect((await m.rpc('liberar_sumula', { p_jogo: c.jogoA })).error?.message).toMatch(/Finalize o jogo/);
    await admin().from('jogos').update({ status: 'finalizado', placar_casa: 1, placar_visitante: 0 }).eq('id', c.jogoA);
    expect((await casa.rpc('assinar_sumula', { p_jogo: c.jogoA, p_nome: 'Capitão Casa' })).error?.message).toMatch(/não está aberta/);
    expect((await m.rpc('liberar_sumula', { p_jogo: c.jogoA })).error).toBeNull();
    expect((await sumula()).hash_conteudo).toMatch(/^[0-9a-f]{64}$/);

    expect((await casa.from('sumulas').select('status').eq('jogo_id', c.jogoA)).data).toEqual([{ status: 'pendente_assinatura' }]);
    expect((await visitante().from('sumulas').select('status').eq('jogo_id', c.jogoA)).data).toEqual([]);

    expect((await casa.rpc('assinar_sumula', { p_jogo: c.jogoA, p_nome: 'Capitão Casa' })).error).toBeNull();
    expect((await casa.rpc('assinar_sumula', { p_jogo: c.jogoA, p_nome: 'Capitão Casa' })).error?.message).toMatch(/já assinou/);
    expect((await m.rpc('validar_sumula', { p_jogo: c.jogoA })).error?.message).toMatch(/Falta a assinatura/);
    expect((await m.rpc('validar_sumula', { p_jogo: c.jogoA, p_sem_assinaturas: true })).error?.message).toMatch(/Falta a assinatura/);
    expect((await fora.rpc('assinar_sumula', { p_jogo: c.jogoA, p_nome: 'Capitã Fora' })).error).toBeNull();
    expect((await m.rpc('validar_sumula', { p_jogo: c.jogoA })).error).toBeNull();
    expect((await visitante().from('sumulas').select('status').eq('jogo_id', c.jogoA)).data).toEqual([{ status: 'validada' }]);
  });

  it('corrigir o placar derruba as assinaturas', async () => {
    await admin().from('jogos').update({ placar_casa: 2 }).eq('id', c.jogoA);
    const s = await sumula();
    expect(s.status).toBe('rascunho');
    expect(s.assinada_casa_em).toBeNull();
  });

  it('capitão contesta; gravação direta nunca vira validada', async () => {
    const m = await clienteComo(c.moderador);
    await m.rpc('liberar_sumula', { p_jogo: c.jogoA });
    const fora = await clienteComo(capFora);
    expect((await fora.rpc('contestar_sumula', { p_jogo: c.jogoA, p_motivo: 'O placar está errado' })).error).toBeNull();
    expect((await sumula()).status).toBe('contestada');
    await m.from('sumulas').update({ status: 'validada' }).eq('jogo_id', c.jogoA);
    expect((await sumula()).status).toBe('rascunho');
  });

  it('capitão de outro time não assina', async () => {
    const outro = await criarUsuario('capitao');
    const r = await (await clienteComo(outro)).rpc('assinar_sumula', { p_jogo: c.jogoA, p_nome: 'Alguém de fora' });
    expect(r.error?.message).toMatch(/Só os capitães/);
  });
});

describe('inscrições (0027)', () => {
  it('recusar com motivo, capitão vê e reenvia', async () => {
    const camp = await inserir('campeonatos', { nome: `Camp recusa ${Date.now()}`, ano: 2026, visivel: true });
    const insc = await inserir('inscricoes', { campeonato_id: camp, time_id: c.casa, status: 'pendente' });
    const co = await clienteComo(coord);
    expect((await co.rpc('decidir_inscricao', { p_inscricao: insc, p_aprovar: false })).error?.message).toMatch(/motivo/);
    expect((await co.rpc('decidir_inscricao', { p_inscricao: insc, p_aprovar: false, p_motivo: 'Falta documento' })).error).toBeNull();
    expect((await visitante().from('inscricao_recusas').select('motivo')).data).toEqual([]);
    const cap = await clienteComo(c.capitao);
    expect((await cap.from('inscricao_recusas').select('motivo').eq('inscricao_id', insc)).data).toEqual([{ motivo: 'Falta documento' }]);
    expect((await (await clienteComo(capFora)).rpc('reenviar_inscricao', { p_inscricao: insc })).error).not.toBeNull();
    expect((await cap.rpc('reenviar_inscricao', { p_inscricao: insc })).error).toBeNull();
    expect((await admin().from('inscricoes').select('status').eq('id', insc).single()).data?.status).toBe('pendente');
  });

  it('pedido da página: o público não lê nem grava direto; aprovar cria time, inscrição e elenco', async () => {
    const base = { equipe_nome: 'Pedido FC', responsavel_nome: 'Ana', responsavel_cpf: '52998224725', responsavel_telefone: '47999990000', categoria: 'Livre', autorizacao_responsavel: true, atletas: [{ nome: 'Um', camisa: '9', documento: '390.533.447-05' }, { nome: 'Dois', camisa: 'x' }, { nome: '' }] };
    expect((await visitante().from('solicitacoes_inscricao').insert(base)).error).not.toBeNull();
    const id = await inserir('solicitacoes_inscricao', base);
    expect((await visitante().from('solicitacoes_inscricao').select('id')).data).toEqual([]);
    expect((await (await clienteComo(torcedor)).rpc('aprovar_solicitacao', { p_solicitacao: id, p_campeonato: c.campA })).error).not.toBeNull();
    const co = await clienteComo(coord);
    const r = await co.rpc('aprovar_solicitacao', { p_solicitacao: id, p_campeonato: c.campA });
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ incluidos: 2, pulados: 0 });
    expect((await co.rpc('aprovar_solicitacao', { p_solicitacao: id, p_campeonato: c.campA })).error?.message).toMatch(/já foi respondido/);
  });
});

describe('apagar time (0027)', () => {
  it('só a coordenação, e só sem jogos', async () => {
    const t = await inserir('times', { nome: 'Sem jogos', sigla: 'SJG' });
    const a = await inserir('jogadores', { nome: 'Só daqui', time_id: t });
    expect((await (await clienteComo(c.moderador)).rpc('apagar_time', { p_time: t })).error).not.toBeNull();
    const co = await clienteComo(coord);
    expect((await co.rpc('apagar_time', { p_time: c.casa })).error?.message).toMatch(/já tem jogos/);
    expect((await co.rpc('apagar_time', { p_time: t })).error).toBeNull();
    expect((await admin().from('jogadores').select('id').eq('id', a)).data).toEqual([]);
  });
});

describe('torcedor (0027)', () => {
  it('curte e comenta; o comentário só aparece depois de aprovado', async () => {
    const n = await inserir('noticias', { titulo: 'Notícia', descricao: 'Texto', status: 'publicado' });
    const v = visitante();
    const t = await clienteComo(torcedor);
    expect((await v.rpc('curtir_noticia', { p_noticia: n, p_curtir: true })).error).not.toBeNull();
    expect((await t.rpc('curtir_noticia', { p_noticia: n, p_curtir: true })).error).toBeNull();
    expect((await t.rpc('curtir_noticia', { p_noticia: n, p_curtir: true })).error).toBeNull();
    expect((await t.rpc('curtidas_da_noticia', { p_noticia: n })).data).toEqual([{ total: 1, minha: true }]);
    expect((await v.rpc('curtidas_da_noticia', { p_noticia: n })).data).toEqual([{ total: 1, minha: false }]);

    expect((await t.rpc('comentar_noticia', { p_noticia: n, p_texto: 'Que jogo!' })).data).toBe('pendente');
    expect((await v.rpc('comentarios_da_noticia', { p_noticia: n })).data).toEqual([]);
    const meus = (await t.rpc('comentarios_da_noticia', { p_noticia: n })).data as { id: string; meu: boolean }[];
    expect(meus).toHaveLength(1);
    expect(meus[0].meu).toBe(true);
    expect((await t.from('noticia_comentarios').select('*')).data).toEqual([]);
    await t.from('noticia_comentarios').update({ status: 'aprovado' }).eq('id', meus[0].id);
    expect((await v.rpc('comentarios_da_noticia', { p_noticia: n })).data).toEqual([]);
    await (await clienteComo(coord)).from('noticia_comentarios').update({ status: 'aprovado' }).eq('id', meus[0].id);
    expect((await v.rpc('comentarios_da_noticia', { p_noticia: n })).data).toHaveLength(1);
  });

  it('segura quem comenta demais e não aceita notícia em rascunho', async () => {
    const t = await clienteComo(await criarUsuario('autenticado'));
    const n = await inserir('noticias', { titulo: 'Outra', descricao: 'Texto', status: 'publicado' });
    const r = await inserir('noticias', { titulo: 'Rascunho', descricao: 'Texto', status: 'rascunho' });
    expect((await t.rpc('comentar_noticia', { p_noticia: r, p_texto: 'Oi oi' })).error).not.toBeNull();
    for (let i = 0; i < 5; i += 1) expect((await t.rpc('comentar_noticia', { p_noticia: n, p_texto: `Oi ${i}` })).error).toBeNull();
    expect((await t.rpc('comentar_noticia', { p_noticia: n, p_texto: 'Mais um' })).error?.message).toMatch(/Espere alguns minutos/);
  });
});

describe('pagamentos (0027)', () => {
  it('chave Pix e cobranças são só da coordenação', async () => {
    const co = await clienteComo(coord);
    expect((await co.from('pagamento_config').upsert({ id: 'main', pix_chave: 'chave', pix_nome: 'Arena', pix_cidade: 'Blumenau' })).error).toBeNull();
    expect((await co.from('cobrancas').insert({ descricao: 'Taxa', pagador_nome: 'Leões', valor: 100 })).error).toBeNull();
    for (const x of [visitante(), await clienteComo(torcedor), await clienteComo(c.moderador)]) {
      expect((await x.from('pagamento_config').select('*')).data).toEqual([]);
      expect((await x.from('cobrancas').select('*')).data).toEqual([]);
      expect((await x.from('cobrancas').insert({ descricao: 'Taxa', pagador_nome: 'X1', valor: 1 })).error).not.toBeNull();
    }
  });
});
