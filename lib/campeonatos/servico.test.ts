import { describe, expect, it, vi } from 'vitest';
import { regulamentoPadrao } from './regulamento';
import { fecharRecompras, gerar, mexerNaRecompra, recalcular, registrarRecompra, situacaoDasRecompras, sortear } from './servico';
import { fazerSorteio, lerSorteio } from './sorteio';
import { gruposDosJogos, type DadosCampeonato, type PortasCampeonato, type RecompraGravada } from './portas';
import { aleatorioComSemente } from './gerar';
import type { FormaDisputa, JogoCalc, JogoGerado } from './tipos';
import { daFase, lancarFase, torneioDeTeste, type Cenario } from './dupla-cenario';

const fixo = () => 0.5;

function jogo(p: Partial<JogoCalc>): JogoCalc {
  return {
    id: 'j', ordem: null, fase: null, grupo: null, rodada: null, casa: null, visitante: null, status: 'agendado',
    placar_casa: null, placar_visitante: null, penaltis_casa: null, penaltis_visitante: null, wo: null, parciais: null,
    vaga_casa: null, vaga_visitante: null, vaga_manual: false, jogo_volta_de: null, ...p,
  };
}

function portasFalsas(dados: DadosCampeonato): PortasCampeonato & { chamadas: Record<string, unknown[][]> } {
  const chamadas: Record<string, unknown[][]> = { aplicarVagas: [], substituirJogos: [], gravarRegulamento: [], gravarSorteios: [], mudarStatus: [] };
  return {
    chamadas,
    carregar: vi.fn(async () => dados),
    aplicarVagas: vi.fn(async (...a: unknown[]) => void chamadas.aplicarVagas.push(a)),
    substituirJogos: vi.fn(async (...a: unknown[]) => void chamadas.substituirJogos.push(a)),
    gravarRegulamento: vi.fn(async (...a: unknown[]) => void chamadas.gravarRegulamento.push(a)),
    gravarSorteios: vi.fn(async (...a: unknown[]) => void chamadas.gravarSorteios.push(a)),
    mudarStatus: vi.fn(async (...a: unknown[]) => void chamadas.mudarStatus.push(a)),
    listarRecompras: vi.fn(async () => []),
    criarRecompra: vi.fn(async () => ({ id: 'r-novo', cobrancaId: 'cob-novo' })),
    cancelarRecompra: vi.fn(async () => undefined),
    marcarCobrancaPaga: vi.fn(async () => undefined),
  };
}

const MATA: FormaDisputa = {
  tipo: 'mata_mata',
  mata: { ida_volta: false, final_ida_volta: false, terceiro_lugar: false, chave: 'manual', desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3 },
};

function dadosBase(p: Partial<DadosCampeonato> = {}): DadosCampeonato {
  return { id: 'c1', nome: 'Copa Teste', tipo: 'campeonato', nomesDosTimes: {}, modalidade: 'futsal', formato: 'mata_mata', regulamento: regulamentoPadrao('gols', MATA), times: ['a', 'b', 'c', 'd'], grupos: {}, jogos: [], sorteios: {}, destravadas: [], ...p };
}

describe('recalcular', () => {
  it('aplica as vagas que o avanço automático calcula', async () => {
    const semi1 = jogo({ id: 's1', ordem: 1, fase: 'Semifinal', casa: 'a', visitante: 'b', status: 'finalizado', placar_casa: 2, placar_visitante: 0 });
    const semi2 = jogo({ id: 's2', ordem: 2, fase: 'Semifinal', casa: 'c', visitante: 'd' });
    const final = jogo({ id: 'f', ordem: 3, fase: 'Final', vaga_casa: { tipo: 'vencedor', jogo: 1 }, vaga_visitante: { tipo: 'vencedor', jogo: 2 } });
    const p = portasFalsas(dadosBase({ jogos: [semi1, semi2, final] }));
    const r = await recalcular('c1', p);
    expect(r.avisos).toEqual([]);
    expect(p.chamadas.aplicarVagas[0][0]).toEqual([{ id: 'f', casa: 'a', visitante: null }]);
  });

  it('campeonato inexistente não aplica nada', async () => {
    const p = portasFalsas(dadosBase());
    (p.carregar as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    expect(await recalcular('x', p)).toEqual({ avisos: [] });
    expect(p.aplicarVagas).not.toHaveBeenCalled();
  });
});

describe('gerar', () => {
  it('simular devolve os jogos sem gravar', async () => {
    const p = portasFalsas(dadosBase());
    const r = await gerar('c1', p, { forma: MATA, sementes: ['a', 'b', 'c', 'd'], formaMudou: false, aleatorio: fixo, simular: true });
    expect('jogos' in r && r.jogos).toHaveLength(3);
    expect(p.substituirJogos).not.toHaveBeenCalled();
    expect(p.gravarRegulamento).not.toHaveBeenCalled();
  });

  it('para valer grava os jogos, a forma no regulamento e recalcula', async () => {
    const existente = jogo({ id: 'velho', ordem: 1, fase: 'Final', casa: 'a', visitante: 'b' });
    const p = portasFalsas(dadosBase({ jogos: [existente] }));
    const r = await gerar('c1', p, { forma: MATA, sementes: ['a', 'b', 'c', 'd'], formaMudou: false, aleatorio: fixo, simular: false });
    expect('jogos' in r).toBe(true);
    const [camp, apagar, inserir] = p.chamadas.substituirJogos[0] as [string, string[], unknown[]];
    expect(camp).toBe('c1');
    expect(apagar).toEqual(['velho']);
    expect(inserir).toHaveLength(3);
    expect((p.chamadas.gravarRegulamento[0][1] as { forma: FormaDisputa }).forma).toEqual(MATA);
    expect(p.carregar).toHaveBeenCalledTimes(2);
  });

  it('devolve o erro da trava quando a forma muda depois do primeiro resultado', async () => {
    const jogado = jogo({ id: 'j1', ordem: 1, fase: 'Semifinal', casa: 'a', visitante: 'b', status: 'finalizado', placar_casa: 1, placar_visitante: 0 });
    const p = portasFalsas(dadosBase({ jogos: [jogado] }));
    const pontos: FormaDisputa = { tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null };
    const r = await gerar('c1', p, { forma: pontos, formaMudou: false, aleatorio: fixo, simular: false });
    expect(r).toEqual({ erro: 'A forma de disputa não pode mudar depois do primeiro resultado. Peça à ARENA VALE para destravar.' });
    expect(p.substituirJogos).not.toHaveBeenCalled();
  });

  it('devolve o erro da geração (menos de 2 times)', async () => {
    const p = portasFalsas(dadosBase({ times: ['a'] }));
    const r = await gerar('c1', p, { forma: MATA, formaMudou: false, aleatorio: fixo, simular: true });
    expect(r).toEqual({ erro: 'São necessários pelo menos 2 times.' });
  });
});

describe('gerar de novo depois do primeiro resultado (opções de fases futuras)', () => {
  const T8 = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const comTerceiro = <F extends FormaDisputa>(f: F): F => ({ ...f, mata: { ...(f as { mata: MataOpcoes }).mata, terceiro_lugar: true } });
  type MataOpcoes = Extract<FormaDisputa, { tipo: 'mata_mata' }>['mata'];

  /** Gera para valer e devolve os jogos como estariam no banco, com o 1º jogo já finalizado. */
  async function gravados(forma: FormaDisputa, semente: number): Promise<JogoCalc[]> {
    const p = portasFalsas(dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', forma) }));
    const s = fazerSorteio(forma, T8, [], aleatorioComSemente(semente));
    if ('erro' in s) throw new Error(s.erro);
    const r = await gerar('c1', p, { forma, ...(s.grupos ? { grupos: s.grupos } : { sementes: s.sementes }), formaMudou: false, aleatorio: aleatorioComSemente(semente), simular: true });
    if (!('jogos' in r)) throw new Error(r.erro);
    return r.jogos.map((g) =>
      jogo({
        id: `g${g.ordem}`, ordem: g.ordem, fase: g.fase, grupo: g.grupo, rodada: g.rodada, casa: g.casa, visitante: g.visitante,
        vaga_casa: g.vaga_casa, vaga_visitante: g.vaga_visitante, jogo_volta_de: g.volta_de ? `g${g.volta_de}` : null,
        ...(g.ordem === 1 ? { status: 'finalizado', placar_casa: 1, placar_visitante: 0 } : {}),
      }),
    );
  }

  it('grupos sorteados: ligar o 3º lugar não mexe na fase de grupos', async () => {
    const forma: FormaDisputa = { ...regulamentoPadrao('gols', { tipo: 'grupos_mata_mata' } as FormaDisputa).forma, tipo: 'grupos_mata_mata', grupos: 2, passam_por_grupo: 2, melhores_extras: 0, montagem: 'sorteio', ida_volta_grupos: false, mata: MATA.mata } as FormaDisputa;
    const jogos = await gravados(forma, 1);
    const p = portasFalsas(dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', forma), jogos, grupos: gruposDosJogos(jogos) }));
    const r = await gerar('c1', p, { forma: comTerceiro(forma), formaMudou: false, aleatorio: aleatorioComSemente(99), simular: false });
    expect(r).not.toHaveProperty('erro');
    const [, apagar, inserir] = p.chamadas.substituirJogos[0] as [string, string[], JogoGerado[]];
    const deGrupo = new Set(jogos.filter((j) => j.fase === 'Fase de grupos').map((j) => j.id));
    expect(apagar.filter((id) => deGrupo.has(id))).toEqual([]);
    expect(inserir.filter((j) => j.fase === 'Fase de grupos')).toEqual([]);
  });

  it('mata-mata sorteado: ligar o 3º lugar mantém os confrontos da 1ª fase', async () => {
    const forma: FormaDisputa = { tipo: 'mata_mata', mata: { ...MATA.mata, chave: 'sorteio' } };
    const jogos = await gravados(forma, 1);
    const p = portasFalsas(dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', forma), jogos }));
    const r = await gerar('c1', p, { forma: comTerceiro(forma), formaMudou: false, aleatorio: aleatorioComSemente(99), simular: false });
    expect(r).not.toHaveProperty('erro');
    const [, apagar, inserir] = p.chamadas.substituirJogos[0] as [string, string[], JogoGerado[]];
    const quartas = jogos.filter((j) => j.fase === 'Quartas de final');
    expect(apagar.filter((id) => quartas.some((q) => q.id === id))).toEqual([]);
    expect(inserir.filter((j) => j.fase === 'Quartas de final')).toEqual([]);
  });
});

describe('sorteio das chaves (vale o primeiro)', () => {
  const T8 = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const GRUPOS: FormaDisputa = { tipo: 'grupos_mata_mata', grupos: 2, passam_por_grupo: 2, melhores_extras: 0, montagem: 'sorteio', ida_volta_grupos: false, mata: MATA.mata };
  const SORTEADO: FormaDisputa = { tipo: 'mata_mata', mata: { ...MATA.mata, chave: 'sorteio' } };
  const agora = new Date('2026-12-19T18:00:00.000Z');
  const opcoes = { cabecas: [], aleatorio: aleatorioComSemente(5), refazer: false, agora };

  it('gerar não sorteia escondido: pede o sorteador', async () => {
    const p = portasFalsas(dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', GRUPOS) }));
    expect(await gerar('c1', p, { forma: GRUPOS, formaMudou: false, aleatorio: fixo, simular: true })).toEqual({ erro: 'Faça o sorteio na aba Sorteio: é ele que fecha as chaves.' });
    expect(await gerar('c1', p, { forma: SORTEADO, formaMudou: false, aleatorio: fixo, simular: false })).toHaveProperty('erro');
    expect(p.substituirJogos).not.toHaveBeenCalled();
  });

  it('sorteia, gera os jogos e guarda o sorteio sem apagar os de desempate', async () => {
    const p = portasFalsas(dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', GRUPOS), sorteios: { geral: ['x'] } }));
    const r = await sortear('c1', p, opcoes);
    if ('erro' in r) throw new Error(r.erro);
    expect([...r.ordem].sort()).toEqual(T8);
    expect(r.em).toBe('2026-12-19T18:00:00.000Z');
    expect(p.chamadas.substituirJogos).toHaveLength(1);
    const [, gravado] = p.chamadas.gravarSorteios[0] as [string, Record<string, string[]>];
    expect(gravado.geral).toEqual(['x']);
    expect(lerSorteio(gravado)).toEqual({ ordem: r.ordem, em: r.em });
  });

  it('mata-mata sorteado também passa pelo sorteador', async () => {
    const p = portasFalsas(dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', SORTEADO) }));
    const r = await sortear('c1', p, opcoes);
    if ('erro' in r) throw new Error(r.erro);
    const quartas = r.jogos.filter((j) => j.fase === 'Quartas de final');
    expect(quartas).toHaveLength(4);
    expect(quartas.flatMap((j) => [j.casa, j.visitante]).sort()).toEqual(T8);
  });

  it('já sorteado: recusa um segundo sorteio, a não ser que a coordenação refaça', async () => {
    const dados = dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', GRUPOS), sorteios: { chaves: T8, 'chaves:em': ['2026-12-18T10:00:00.000Z'] } });
    const p = portasFalsas(dados);
    expect(await sortear('c1', p, opcoes)).toEqual({ erro: 'O sorteio já foi feito. Só a coordenação da ARENA VALE pode refazer.' });
    expect(p.substituirJogos).not.toHaveBeenCalled();
    const r = await sortear('c1', portasFalsas(dados), { ...opcoes, refazer: true });
    expect(r).not.toHaveProperty('erro');
  });

  it('grupos já gerados antes do sorteador também contam como sorteio feito', async () => {
    const p = portasFalsas(dadosBase({ times: T8, regulamento: regulamentoPadrao('gols', GRUPOS), grupos: { A: T8.slice(0, 4), B: T8.slice(4) } }));
    expect(await sortear('c1', p, opcoes)).toHaveProperty('erro');
  });

  it('forma sem sorteio é recusada', async () => {
    const p = portasFalsas(dadosBase());
    expect(await sortear('c1', p, opcoes)).toEqual({ erro: 'A forma de disputa deste campeonato não tem sorteio.' });
  });

  it('erro ao gerar não guarda o sorteio', async () => {
    const p = portasFalsas(dadosBase({ times: ['a'], regulamento: regulamentoPadrao('gols', SORTEADO) }));
    expect(await sortear('c1', p, opcoes)).toHaveProperty('erro');
    expect(p.gravarSorteios).not.toHaveBeenCalled();
  });
});

describe('torneio (dupla eliminação)', () => {
  const T8 = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const DUPLA: FormaDisputa = { tipo: 'dupla_eliminacao', desempate: MATA.mata.desempate, sets_melhor_de: 3, recompra: null };
  const opcoes = { cabecas: [], aleatorio: aleatorioComSemente(9), refazer: false, agora: new Date('2026-12-19T18:00:00.000Z') };

  it('sortear monta as duas chaves e guarda o sorteio', async () => {
    const p = portasFalsas(dadosBase({ tipo: 'torneio', times: T8, regulamento: regulamentoPadrao('gols', DUPLA) }));
    const r = await sortear('c1', p, opcoes);
    if ('erro' in r) throw new Error(r.erro);
    expect(r.jogos.filter((j) => j.fase === 'Principal: Rodada 1').flatMap((j) => [j.casa, j.visitante]).sort()).toEqual(T8);
    expect(r.jogos.some((j) => j.fase === 'Perdedores: Final')).toBe(true);
    expect(p.chamadas.gravarSorteios).toHaveLength(1);
  });

  it('gerar de novo usa a ordem do sorteio gravado (ligar a recompra não muda a 1ª rodada)', async () => {
    const sorteios = { chaves: T8, 'chaves:em': ['2026-12-18T10:00:00.000Z'] };
    const p = portasFalsas(dadosBase({ tipo: 'torneio', times: T8, regulamento: regulamentoPadrao('gols', DUPLA), sorteios }));
    const comRecompra: FormaDisputa = { ...DUPLA, recompra: { valor: 30, ate_rodada: 2 } };
    const r = await gerar('c1', p, { forma: comRecompra, formaMudou: false, aleatorio: fixo, simular: true });
    if ('erro' in r) throw new Error(r.erro);
    const primeira = r.jogos.filter((j) => j.fase === 'Principal: Rodada 1').map((j) => [j.casa, j.visitante]);
    expect(primeira).toEqual([['a', 'h'], ['d', 'e'], ['b', 'g'], ['c', 'f']]);
    expect(r.jogos.some((j) => j.fase === 'Repescagem')).toBe(true);
  });

  it('torneio só com dupla eliminação, e dupla eliminação só em torneio', async () => {
    const torneio = portasFalsas(dadosBase({ tipo: 'torneio', times: T8, regulamento: regulamentoPadrao('gols', DUPLA) }));
    expect(await gerar('c1', torneio, { forma: MATA, formaMudou: true, aleatorio: fixo, simular: true })).toEqual({ erro: 'Torneio usa a dupla eliminação.' });
    const campeonato = portasFalsas(dadosBase({ times: T8 }));
    expect(await gerar('c1', campeonato, { forma: DUPLA, formaMudou: true, aleatorio: fixo, simular: true })).toEqual({ erro: 'A dupla eliminação é só para torneios.' });
  });

  it('gerar sem sorteio pede o sorteador', async () => {
    const p = portasFalsas(dadosBase({ tipo: 'torneio', times: T8, regulamento: regulamentoPadrao('gols', DUPLA) }));
    expect(await gerar('c1', p, { forma: DUPLA, formaMudou: false, aleatorio: fixo, simular: true })).toEqual({ erro: 'Faça o sorteio na aba Sorteio: é ele que fecha as chaves.' });
  });

  it('torneio com jogos já gerados recusa um segundo sorteio', async () => {
    const p = portasFalsas(dadosBase({ tipo: 'torneio', times: T8, regulamento: regulamentoPadrao('gols', DUPLA), jogos: [jogo({ id: 'x', ordem: 1, fase: 'Principal: Rodada 1', casa: 'a', visitante: 'h' })] }));
    expect(await sortear('c1', p, opcoes)).toEqual({ erro: 'O sorteio já foi feito. Só a coordenação da ARENA VALE pode refazer.' });
  });
});

describe('recalcular no torneio', () => {
  it('aplica os ajustes da dupla: cancela o jogo extra quando o mandante vence a Final', async () => {
    let c = torneioDeTeste(4);
    for (const f of ['Principal: Rodada 1', 'Perdedores: Rodada 1', 'Principal: Final', 'Perdedores: Final', 'Final']) c = lancarFase(c, f);
    const p = portasFalsas(dadosBase({ tipo: 'torneio', regulamento: c.r, jogos: c.jogos, times: ['t1', 't2', 't3', 't4'] }));
    await recalcular('c1', p);
    expect(p.chamadas.mudarStatus).toEqual([[[daFase(c, 'Final: jogo extra')[0].id], 'cancelado']]);
  });

  it('sem nada a ajustar não muda status', async () => {
    const c = torneioDeTeste(4);
    const p = portasFalsas(dadosBase({ tipo: 'torneio', regulamento: c.r, jogos: c.jogos }));
    await recalcular('c1', p);
    expect(p.mudarStatus).not.toHaveBeenCalled();
  });
});

describe('recompra (serviço)', () => {
  const RECOMPRA = { valor: 30, ate_rodada: 2 };
  const ATE_L1 = ['Principal: Rodada 1', 'Perdedores: Rodada 1'];
  const ATE_L2 = [...ATE_L1, 'Principal: Rodada 2', 'Perdedores: Rodada 2'];
  const T = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'];
  const nomes = Object.fromEntries(T.map((t) => [t, `Time ${t}`]));
  const opcoes = { aleatorio: () => 0, agora: new Date('2026-12-20T15:00:00.000Z') };

  function cenario(fases: string[]): Cenario {
    let c = torneioDeTeste(8, RECOMPRA);
    for (const f of fases) c = lancarFase(c, f);
    return c;
  }
  function portas(c: Cenario, recompras: RecompraGravada[] = [], extra: Partial<DadosCampeonato> = {}) {
    const p = portasFalsas(dadosBase({ nome: 'Torneio de Verão', tipo: 'torneio', regulamento: c.r, jogos: c.jogos, times: T, nomesDosTimes: nomes, sorteios: c.sorteios, ...extra }));
    p.listarRecompras = vi.fn(async () => recompras);
    return p;
  }
  const ativa = (id: string, time: string, paga: boolean): RecompraGravada => ({ id, time_id: time, status: 'ativa', cobranca_id: `cob-${id}`, cobranca_status: paga ? 'paga' : 'aberta' });
  const perdedoresDe = (c: Cenario, fase: string) => daFase(c, fase).map((j) => j.visitante as string);

  it('situação: elegíveis, vagas e quem já fez recompra', async () => {
    const c = cenario(ATE_L1);
    const [a, b] = perdedoresDe(c, 'Perdedores: Rodada 1');
    const s = await situacaoDasRecompras('c1', portas(c, [ativa('r1', a, true)]));
    if ('erro' in s) throw new Error(s.erro);
    expect(s).toMatchObject({ temRecompra: true, fechada: false, podeFechar: false, vagas: 2, ocupadas: 1, valor: 30 });
    expect(s.elegiveis.map((e) => e.time)).toEqual([b]);
    expect(s.recompras).toEqual([{ id: 'r1', time: a, nome: `Time ${a}`, paga: true, cobrancaId: 'cob-r1' }]);
  });

  it('registrar cria cobrança com a descrição e o valor da forma', async () => {
    const c = cenario(ATE_L1);
    const [a] = perdedoresDe(c, 'Perdedores: Rodada 1');
    const p = portas(c);
    expect(await registrarRecompra('c1', a, p)).toEqual({ id: 'r-novo', cobrancaId: 'cob-novo' });
    expect(p.criarRecompra).toHaveBeenCalledWith({ campeonatoId: 'c1', timeId: a, valor: 30, descricao: `Recompra: Torneio de Verão: Time ${a}`, pagadorNome: `Time ${a}` });
  });

  it('registrar recusa time que não pode', async () => {
    const c = cenario(ATE_L1);
    const venceu = daFase(c, 'Perdedores: Rodada 1')[0].casa as string;
    expect(await registrarRecompra('c1', venceu, portas(c))).toEqual({ erro: 'Este time não pode fazer recompra agora.' });
  });

  it('registrar recusa quando as vagas acabaram', async () => {
    const c = cenario(ATE_L2);
    const [a, b, d] = [...perdedoresDe(c, 'Perdedores: Rodada 1'), ...perdedoresDe(c, 'Perdedores: Rodada 2')];
    expect(await registrarRecompra('c1', d, portas(c, [ativa('r1', a, false), ativa('r2', b, false)]))).toEqual({ erro: 'As vagas de recompra acabaram.' });
  });

  it('registrar depois de fechado', async () => {
    const c = cenario(ATE_L1);
    const [a] = perdedoresDe(c, 'Perdedores: Rodada 1');
    expect(await registrarRecompra('c1', a, portas(c, [], { sorteios: { recompra: ['', ''] } }))).toEqual({ erro: 'As recompras deste torneio já foram fechadas.' });
  });

  it('registrar duplicada', async () => {
    const c = cenario(ATE_L1);
    const [a] = perdedoresDe(c, 'Perdedores: Rodada 1');
    const p = portas(c);
    p.criarRecompra = vi.fn(async () => ({ duplicada: true as const }));
    expect(await registrarRecompra('c1', a, p)).toEqual({ erro: 'Este time já tem recompra.' });
    expect(await registrarRecompra('c1', a, portas(c, [ativa('r1', a, false)]))).toEqual({ erro: 'Este time já tem recompra.' });
  });

  it('pagar marca a cobrança; cancelar recompra paga é recusado', async () => {
    const c = cenario(ATE_L1);
    const [a, b] = perdedoresDe(c, 'Perdedores: Rodada 1');
    const p = portas(c, [ativa('r1', a, false), ativa('r2', b, true)]);
    expect(await mexerNaRecompra('c1', 'r1', 'pagar', p)).toEqual({ ok: true });
    expect(p.marcarCobrancaPaga).toHaveBeenCalledWith('cob-r1');
    expect(await mexerNaRecompra('c1', 'r2', 'cancelar', p)).toEqual({ erro: 'Esta recompra já foi paga e não pode ser cancelada aqui.' });
    expect(await mexerNaRecompra('c1', 'r1', 'cancelar', p)).toEqual({ ok: true });
    expect(p.cancelarRecompra).toHaveBeenCalledWith('r1', true);
    expect(await mexerNaRecompra('c1', 'outra', 'cancelar', p)).toEqual({ erro: 'Recompra não encontrada.' });
  });

  it('fechar antes da rodada terminar', async () => {
    expect(await fecharRecompras('c1', portas(cenario(ATE_L1)), opcoes)).toEqual({ erro: 'Termine os jogos da rodada da recompra antes de fechar.' });
  });

  it('fechar cancela as não pagas, sorteia as pagas, grava o sorteio, cancela repescagem vazia e recalcula', async () => {
    const c = cenario(ATE_L2);
    const [a, b] = perdedoresDe(c, 'Perdedores: Rodada 1');
    const p = portas(c, [ativa('r1', a, true), ativa('r2', b, false)]);
    const r = await fecharRecompras('c1', p, opcoes);
    if ('erro' in r) throw new Error(r.erro);
    expect(r.canceladas).toEqual(['r2']);
    expect(p.cancelarRecompra).toHaveBeenCalledWith('r2', true);
    expect([...r.sorteadas].sort()).toEqual(['', a]);
    const [, gravado] = p.chamadas.gravarSorteios[0] as [string, Record<string, string[]>];
    expect(gravado.recompra).toEqual(r.sorteadas);
    expect(gravado['recompra:em']).toEqual(['2026-12-20T15:00:00.000Z']);
    const vazia = daFase(c, 'Repescagem')[r.sorteadas.indexOf('')].id;
    expect(p.chamadas.mudarStatus).toContainEqual([[vazia], 'cancelado']);
  });

  it('fechar cancela recompra de time que deixou de estar eliminado', async () => {
    const c = cenario(ATE_L2);
    const naoEliminado = daFase(c, 'Perdedores: Rodada 2')[0].casa as string;
    const p = portas(c, [ativa('r1', naoEliminado, true)]);
    const r = await fecharRecompras('c1', p, opcoes);
    if ('erro' in r) throw new Error(r.erro);
    expect(r.canceladas).toEqual(['r1']);
    expect(p.cancelarRecompra).toHaveBeenCalledWith('r1', false);
    expect(r.avisos).toContain(`A recompra de Time ${naoEliminado} foi cancelada: o time não está mais eliminado.`);
    expect(r.sorteadas).toEqual(['', '']);
  });

  it('fechar duas vezes', async () => {
    const c = cenario(ATE_L2);
    expect(await fecharRecompras('c1', portas(c, [], { sorteios: { recompra: ['', ''] } }), opcoes)).toEqual({ erro: 'As recompras deste torneio já foram fechadas.' });
  });

  it('campeonato sem recompra', async () => {
    expect(await registrarRecompra('c1', 'a', portasFalsas(dadosBase()))).toEqual({ erro: 'Este torneio não tem recompra.' });
  });
});

