import { beforeAll, describe, expect, it } from 'vitest';
import { admin, clienteComo, criarUsuario, limparCoordenadores, visitante, type UsuarioTeste } from './fixtures';
import { montarCenario, type Cenario } from './cenario';

let c: Cenario;
let coord: UsuarioTeste;
let dono: UsuarioTeste;
let torneio: string;

const FORMA_DUPLA = { tipo: 'dupla_eliminacao', desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3, recompra: { valor: 30, ate_rodada: 2 } };
const FORMA_MATA = { tipo: 'mata_mata', mata: { ida_volta: false, final_ida_volta: false, terceiro_lugar: false, chave: 'sorteio', desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3 } };

async function cobranca(): Promise<string> {
  const { data, error } = await admin().from('cobrancas').insert({ descricao: 'Recompra teste', pagador_nome: 'Time Teste', valor: 30 }).select('id').single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

beforeAll(async () => {
  await limparCoordenadores();
  c = await montarCenario();
  coord = await criarUsuario('coordenador');
  dono = await criarUsuario('coordenador', { dono: true });
  const { data, error } = await admin().from('campeonatos').insert({ nome: `Torneio ${Date.now()}`, ano: 2026, visivel: true, tipo: 'torneio' }).select('id').single();
  if (error) throw new Error(error.message);
  torneio = (data as { id: string }).id;
  await admin().from('inscricoes').insert([
    { campeonato_id: torneio, time_id: c.casa, status: 'aprovada' },
    { campeonato_id: torneio, time_id: c.fora, status: 'aprovada' },
  ]);
  await admin().from('campeonato_moderadores').insert({ profile_id: c.moderador.id, campeonato_id: torneio });
});

describe('campeonato ou torneio (0029)', () => {
  it('tipo aceita só campeonato e torneio', async () => {
    expect((await admin().from('campeonatos').update({ tipo: 'liga' }).eq('id', c.campA)).error).not.toBeNull();
    const { data } = await admin().from('campeonatos').select('tipo').eq('id', c.campA).single();
    expect(data?.tipo).toBe('campeonato');
  });

  it('torneio não aceita forma de campeonato', async () => {
    const mata = await admin().from('campeonatos').update({ regulamento: { forma: FORMA_MATA } }).eq('id', torneio);
    expect(mata.error).not.toBeNull();
    expect((await admin().from('campeonatos').update({ regulamento: { forma: FORMA_DUPLA } }).eq('id', torneio)).error).toBeNull();
    expect((await admin().from('campeonatos').update({ regulamento: { forma: FORMA_DUPLA } }).eq('id', c.campB)).error).not.toBeNull();
    expect((await admin().from('campeonatos').update({ regulamento: null }).eq('id', c.campB)).error).toBeNull();
  });

  it('criar_campeonato cria torneio', async () => {
    const cc = await clienteComo(coord);
    const { data, error } = await cc.rpc('criar_campeonato', { p_nome: 'Torneio pela tela', p_ano: 2026, p_tipo: 'torneio' });
    expect(error).toBeNull();
    const { data: linha } = await admin().from('campeonatos').select('tipo').eq('id', data as string).single();
    expect(linha?.tipo).toBe('torneio');
    expect((await cc.rpc('criar_campeonato', { p_nome: 'Errado', p_ano: 2026, p_tipo: 'x' })).error).not.toBeNull();
    const { data: semTipo } = await cc.rpc('criar_campeonato', { p_nome: 'Campeonato comum', p_ano: 2026 });
    expect((await admin().from('campeonatos').select('tipo').eq('id', semTipo as string).single()).data?.tipo).toBe('campeonato');
  });
});

describe('recompras (0029)', () => {
  it('só a coordenação lê e escreve recompras', async () => {
    const cc = await clienteComo(coord);
    const ins = await cc.from('recompras').insert({ campeonato_id: torneio, time_id: c.casa, cobranca_id: await cobranca() }).select('id').single();
    expect(ins.error).toBeNull();
    expect((await cc.from('recompras').select('id').eq('campeonato_id', torneio)).data?.length).toBe(1);

    for (const cliente of [await clienteComo(c.moderador), await clienteComo(c.capitao), visitante()]) {
      expect((await cliente.from('recompras').select('id').eq('campeonato_id', torneio)).data ?? []).toEqual([]);
      expect((await cliente.from('recompras').insert({ campeonato_id: torneio, time_id: c.fora })).error).not.toBeNull();
    }
    await admin().from('recompras').delete().eq('campeonato_id', torneio);
  });

  it('uma recompra ativa por time', async () => {
    const primeira = await admin().from('recompras').insert({ campeonato_id: torneio, time_id: c.fora }).select('id').single();
    expect(primeira.error).toBeNull();
    const repetida = await admin().from('recompras').insert({ campeonato_id: torneio, time_id: c.fora });
    expect(repetida.error?.code).toBe('23505');
    await admin().from('recompras').update({ status: 'cancelada' }).eq('id', (primeira.data as { id: string }).id);
    expect((await admin().from('recompras').insert({ campeonato_id: torneio, time_id: c.fora })).error).toBeNull();
    expect((await admin().from('recompras').insert({ campeonato_id: torneio, time_id: c.casa, status: 'paga' })).error).not.toBeNull();
    await admin().from('recompras').delete().eq('campeonato_id', torneio);
  });

  it('recompra aparece no histórico', async () => {
    const cc = await clienteComo(coord);
    expect((await cc.from('recompras').insert({ campeonato_id: torneio, time_id: c.casa })).error).toBeNull();
    const d = await clienteComo(dono);
    const { data } = await d.from('historico').select('tipo, acao, alvo, campeonato_id').eq('tipo', 'recompras').eq('campeonato_id', torneio).eq('pessoa_id', coord.id).order('id', { ascending: false }).limit(1);
    expect(data).toEqual([expect.objectContaining({ acao: 'criou', alvo: expect.stringContaining('Casa') })]);
    await admin().from('recompras').delete().eq('campeonato_id', torneio);
  });
});
