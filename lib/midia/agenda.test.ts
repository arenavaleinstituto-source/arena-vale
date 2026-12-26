import { describe, expect, it } from 'vitest';
import { agendaAtiva, deAgendaJogos, deJogos, jogoCompleto, juntarAgenda, proximaTransmissao, resumoAgenda, separarHoje, buscarHojeNaArena, temTransmissao, type ItemAgenda } from './agenda';

const AGORA = new Date('2026-11-10T12:00:00-03:00');

function item(p: Partial<ItemAgenda> & { dataHora: string }): ItemAgenda {
  return {
    id: Math.random().toString(36).slice(2),
    origem: 'jogos',
    modalidade: 'Futsal',
    fase: null,
    casa: 'Água Verde',
    fora: 'Vila Nova',
    local: null,
    transmissao: false,
    ...p,
  };
}

describe('agenda unificada', () => {
  it('duplicata casada por times (qualquer ordem, sem acento) e até 1 h vira um item de jogos com transmissão', () => {
    const j = item({ origem: 'jogos', dataHora: '2026-11-15T22:00:00.000Z' });
    const a = item({ origem: 'agenda', casa: 'vila nova', fora: 'agua  verde', dataHora: '2026-11-15T22:40:00.000Z', transmissao: true });
    const r = juntarAgenda([j], [a], AGORA);
    expect(r).toHaveLength(1);
    expect(r[0].origem).toBe('jogos');
    expect(r[0].transmissao).toBe(true);
  });

  it('mesmos times com 2 h de diferença ficam os dois', () => {
    const j = item({ origem: 'jogos', dataHora: '2026-11-15T22:00:00.000Z' });
    const a = item({ origem: 'agenda', dataHora: '2026-11-16T00:00:00.000Z', transmissao: true });
    expect(juntarAgenda([j], [a], AGORA)).toHaveLength(2);
  });

  it('ordena por data e corta no limite de 6', () => {
    const itens = [7, 3, 5, 1, 2, 6, 4].map((d) => item({ casa: `T${d}`, fora: `U${d}`, dataHora: `2026-11-1${d}T20:00:00.000Z` }));
    const r = juntarAgenda(itens, [], AGORA);
    expect(r).toHaveLength(6);
    expect(r.map((i) => i.casa)).toEqual(['T1', 'T2', 'T3', 'T4', 'T5', 'T6']);
  });

  it('só jogos passados → lista vazia e nenhuma próxima transmissão', () => {
    const r = juntarAgenda([item({ dataHora: '2026-11-01T20:00:00.000Z' })], [item({ origem: 'agenda', dataHora: '2026-11-02T20:00:00.000Z' })], AGORA);
    expect(r).toEqual([]);
    expect(proximaTransmissao(r)).toBeNull();
  });

  it('próxima transmissão é o primeiro item com transmissão', () => {
    const r = [item({ dataHora: '2026-11-11T20:00:00.000Z' }), item({ casa: 'X', dataHora: '2026-11-12T20:00:00.000Z', transmissao: true })];
    expect(proximaTransmissao(r)?.casa).toBe('X');
  });
});

describe('resumoAgenda (página inicial)', () => {
  it('acha a próxima transmissão mesmo depois dos 6 primeiros jogos', () => {
    const itens = [
      ...[1, 2, 3, 4, 5, 6, 7].map((d) => item({ casa: `T${d}`, dataHora: `2026-11-1${d}T20:00:00.000Z` })),
      item({ casa: 'COM TV', dataHora: '2026-11-19T20:00:00.000Z', transmissao: true }),
    ];
    const r = resumoAgenda(itens, 6);
    expect(r.lista).toHaveLength(6);
    expect(r.proxima?.casa).toBe('COM TV');
  });
});

describe('conversões', () => {
  it('jogos.data sem fuso é horário de Brasília', () => {
    const i = deJogos({
      id: 'j1',
      data: '2026-11-15T19:00:00',
      fase: 'fase_grupos',
      local: 'Arena Vale - Quadra 1',
      casa: { nome: 'A' },
      fora: { nome: 'B' },
      campeonato: { modalidade: 'futsal' },
      transmissoes: [],
    });
    expect(i.dataHora).toBe(new Date('2026-11-15T19:00:00-03:00').toISOString());
    expect(i.transmissao).toBe(false);
    expect(i.casa).toBe('A');
    expect(i.origem).toBe('jogos');
    expect(i.fase).toBeNull(); // nunca mostra o nome cru do banco
  });

  it('jogo com transmissão cadastrada ganha o selo', () => {
    const i = deJogos({ id: 'j2', data: '2026-11-15T19:00:00', fase: null, local: null, casa: { nome: 'A' }, fora: { nome: 'B' }, campeonato: null, transmissoes: [{ id: 't' }] });
    expect(i.transmissao).toBe(true);
  });

  it('agenda de transmissões: selo sempre e local corrigido para Arena Vale', () => {
    const i = deAgendaJogos({
      id: 'a1',
      modalidade: 'Futebol 7',
      fase: 'Quartos de Final',
      equipe_casa: 'Real Blumenau',
      equipe_fora: 'Sede',
      data_hora: '2026-11-20T15:30:00+00:00',
      local: 'ARENA VALE SPORTS',
    });
    expect(i.local).toBe('Arena Vale');
    expect(i.transmissao).toBe(true);
    expect(i.origem).toBe('agenda');
    expect(i.modalidade).toBe('Society');
    expect(i.dataHora).toBe('2026-11-20T15:30:00.000Z');
  });
});

describe('agendaAtiva', () => {
  it('tira da agenda as transmissões canceladas (qualquer forma de escrever)', () => {
    const linhas = [
      { id: 'a', equipe_casa: 'A', equipe_fora: 'B', data_hora: '2026-11-15T19:00:00Z', status: 'Agendado' },
      { id: 'b', equipe_casa: 'A', equipe_fora: 'B', data_hora: '2026-11-15T19:00:00Z', status: 'Cancelado' },
      { id: 'c', equipe_casa: 'A', equipe_fora: 'B', data_hora: '2026-11-15T19:00:00Z', status: ' cancelada ' },
      { id: 'd', equipe_casa: 'A', equipe_fora: 'B', data_hora: '2026-11-15T19:00:00Z', status: null },
    ];
    expect(agendaAtiva(linhas).map((l) => l.id)).toEqual(['a', 'd']);
  });
});

describe('separarHoje', () => {
  const AG = new Date('2026-11-15T20:00:00-03:00');
  const it2 = (dataHora: string, casa = 'A') => item({ casa, dataHora: new Date(dataHora).toISOString() });

  it('jogo que começou há 30 min fica em hoje', () => {
    const r = separarHoje([it2('2026-11-15T19:30:00-03:00')], AG);
    expect(r.hoje).toHaveLength(1);
    expect(r.proximos).toHaveLength(0);
  });

  it('jogo de hoje com mais de 3 h sai das duas listas', () => {
    const r = separarHoje([it2('2026-11-15T16:59:00-03:00')], AG);
    expect(r.hoje).toHaveLength(0);
    expect(r.proximos).toHaveLength(0);
  });

  it('jogo às 23h30 de Brasília (amanhã em UTC) é hoje', () => {
    const r = separarHoje([it2('2026-11-16T02:30:00Z')], AG);
    expect(r.hoje).toHaveLength(1);
  });

  it('jogo de amanhã às 10h vai para próximos', () => {
    const r = separarHoje([it2('2026-11-16T10:00:00-03:00')], AG);
    expect(r.hoje).toHaveLength(0);
    expect(r.proximos).toHaveLength(1);
  });

  it('próximos corta em 6', () => {
    const itens = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => it2(`2026-11-${16 + d}T10:00:00-03:00`, `T${d}`));
    expect(separarHoje(itens, AG).proximos).toHaveLength(6);
  });

  it('resultado ordenado por dataHora', () => {
    const r = separarHoje(
      [it2('2026-11-15T22:00:00-03:00', 'B'), it2('2026-11-15T21:00:00-03:00', 'A'), it2('2026-11-18T10:00:00-03:00', 'D'), it2('2026-11-17T10:00:00-03:00', 'C')],
      AG,
    );
    expect(r.hoje.map((i) => i.casa)).toEqual(['A', 'B']);
    expect(r.proximos.map((i) => i.casa)).toEqual(['C', 'D']);
  });
});

describe('buscarHojeNaArena', () => {
  it('inclui jogo ao vivo e finalizado (não só agendado)', async () => {
    const filtros: [string, string, unknown][] = [];
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'gte', 'lte', 'order', 'limit']) q[m] = () => q;
    for (const m of ['eq', 'neq', 'in', 'not']) q[m] = (c: string, v: unknown) => (filtros.push([m, c, v]), q);
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
    const sb = { from: () => q } as never;
    await buscarHojeNaArena(sb);
    expect(filtros).toContainEqual(['in', 'status', ['agendado', 'ao_vivo', 'finalizado']]);
    expect(filtros).not.toContainEqual(['eq', 'status', 'agendado']);
    // jogo com vaga ainda aberta não entra na agenda
    expect(filtros).toContainEqual(['not', 'time_casa_id', 'is']);
    expect(filtros).toContainEqual(['not', 'time_visitante_id', 'is']);
  });
});

describe('placar do jogo', () => {
  const linha = {
    id: 'j1', data: '2026-11-15T19:00:00', fase: null, local: null,
    casa: { nome: 'Real' }, fora: { nome: 'Sede' }, campeonato: { modalidade: 'Futsal' }, transmissoes: [],
    placar_casa: 3, placar_visitante: 1,
  };
  it('jogo finalizado leva o placar', () => {
    expect(deJogos({ ...linha, status: 'finalizado' }).placar).toBe('Real 3 x 1 Sede');
  });
  it('jogo agendado não tem placar', () => {
    expect(deJogos({ ...linha, status: 'agendado' }).placar ?? null).toBeNull();
  });
});

describe('jogoCompleto', () => {
  const linha = { id: 'j', data: '2026-11-20T19:00:00', fase: null, local: null, casa: { nome: 'A' }, fora: { nome: 'B' }, campeonato: null, transmissoes: [] };
  it('jogo com data e os dois times entra', () => {
    expect(jogoCompleto(linha)).toBe(true);
  });
  it('jogo sem um dos times (vaga ainda aberta) fica fora', () => {
    expect(jogoCompleto({ ...linha, casa: null })).toBe(false);
  });
  it('jogo sem data ("a definir") fica fora', () => {
    expect(jogoCompleto({ ...linha, data: null })).toBe(false);
  });
});

describe('temTransmissao', () => {
  it('aceita a lista e o objeto único que o Supabase devolve', () => {
    expect(temTransmissao([{ id: 't' }])).toBe(true);
    expect(temTransmissao({ id: 't' })).toBe(true);
    expect(temTransmissao([])).toBe(false);
    expect(temTransmissao(null)).toBe(false);
    expect(temTransmissao(undefined)).toBe(false);
  });
});
