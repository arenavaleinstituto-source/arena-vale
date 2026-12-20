/**
 * Serviço dos campeonatos: junta as regras puras (gerar, trava, vagas) com o banco pelas portas.
 * Roda só no servidor, depois de a rota conferir quem está pedindo.
 */
import { gerarJogos, sementesDaChave } from './gerar';
import type { PortasCampeonato, RecompraGravada } from './portas';
import { validarRegulamento } from './regulamento';
import type { FormaDisputa, JogoGerado } from './tipos';
import { planoDeRegeracao } from './trava';
import { resolverVagas } from './vagas';
import { ajustesDaDupla } from './dupla-andamento';
import { CHAVE_RECOMPRA, CHAVE_RECOMPRA_EM, recompraFechada } from './dupla';
import { elegiveisParaRecompra, rodadaDaRecompraTerminou, sortearRecompra, vagasDeRecompra, type Elegivel } from './recompra';
import { anotarSorteio, fazerSorteio, lerSorteio, precisaDeSorteio } from './sorteio';

export async function recalcular(id: string, p: PortasCampeonato): Promise<{ avisos: string[] }> {
  const d = await p.carregar(id);
  if (!d) return { avisos: [] };
  const r = resolverVagas(d.jogos, d.regulamento, { ...d.grupos, geral: d.times }, d.sorteios);
  if (r.atualizar.length) await p.aplicarVagas(r.atualizar);
  if (d.regulamento.forma.tipo !== 'dupla_eliminacao') return { avisos: r.avisos };
  // Torneio: o jogo extra da final some ou volta conforme quem venceu a Final.
  const novo = new Map(r.atualizar.map((a) => [a.id, a]));
  const jogos = d.jogos.map((j) => (novo.has(j.id) ? { ...j, casa: novo.get(j.id)!.casa, visitante: novo.get(j.id)!.visitante } : j));
  const a = ajustesDaDupla(jogos, d.regulamento);
  if (a.cancelar.length) await p.mudarStatus(a.cancelar, 'cancelado');
  if (a.reabrir.length) await p.mudarStatus(a.reabrir, 'agendado');
  return { avisos: [...r.avisos, ...a.avisos] };
}

export type OpcoesGerar = {
  forma: FormaDisputa;
  grupos?: Record<string, string[]>;
  sementes?: string[];
  formaMudou: boolean;
  aleatorio: () => number;
  simular: boolean;
};

export async function gerar(
  id: string,
  p: PortasCampeonato,
  o: OpcoesGerar,
): Promise<{ jogos: JogoGerado[]; avisos: string[] } | { erro: string }> {
  const d = await p.carregar(id);
  if (!d) return { erro: 'Campeonato não encontrado.' };

  if (d.tipo === 'torneio' && o.forma.tipo !== 'dupla_eliminacao') return { erro: 'Torneio usa a dupla eliminação.' };
  if (d.tipo !== 'torneio' && o.forma.tipo === 'dupla_eliminacao') return { erro: 'A dupla eliminação é só para torneios.' };
  const regulamento = { ...d.regulamento, formato_antigo: false, forma: o.forma };
  const erroRegulamento = validarRegulamento(regulamento);
  if (erroRegulamento) return { erro: erroRegulamento };

  // Ao gerar de novo, os grupos já sorteados continuam os mesmos, a não ser que venham outros.
  const grupos = o.grupos ?? (Object.keys(d.grupos).length ? d.grupos : undefined);
  // Mata-mata sorteado que já tem jogos: refaz o mesmo sorteio a partir deles (a 1ª fase não muda).
  const sementes =
    o.sementes ??
    (o.forma.tipo === 'dupla_eliminacao'
      ? lerSorteio(d.sorteios)?.ordem
      : o.forma.tipo === 'mata_mata' && d.regulamento.forma.tipo === 'mata_mata' && d.jogos.length
        ? (sementesDaChave(d.jogos, d.times, d.regulamento.forma.mata) ?? undefined)
        : undefined);
  // Grupos ou chave sorteados pelo site saem só do sorteador (vale o primeiro): gerar não sorteia escondido.
  const jaSorteado = o.forma.tipo === 'grupos_mata_mata' ? Boolean(grupos) : Boolean(sementes);
  if (precisaDeSorteio(o.forma) && !jaSorteado) return { erro: 'Faça o sorteio na aba Sorteio: é ele que fecha as chaves.' };
  const gerado = gerarJogos(o.forma, d.times, { grupos, sementes, aleatorio: o.aleatorio });
  if ('erro' in gerado) return gerado;

  const formaMudou = o.formaMudou || (d.jogos.length > 0 && d.regulamento.forma.tipo !== o.forma.tipo);
  const plano = planoDeRegeracao(d.jogos, gerado.jogos, { formaMudou, destravadas: d.destravadas });
  if ('erro' in plano) return plano;
  if (o.simular) return { jogos: gerado.jogos, avisos: plano.avisos };

  await p.substituirJogos(id, plano.apagar, plano.inserir);
  await p.gravarRegulamento(id, regulamento);
  const { avisos } = await recalcular(id, p);
  return { jogos: gerado.jogos, avisos: [...plano.avisos, ...avisos] };
}

export type OpcoesSortear = {
  /** Cabeças de chave escolhidas (só no sorteio com cabeças). */
  cabecas: string[];
  aleatorio: () => number;
  /** Refazer um sorteio já feito: só a coordenação, e só antes de algum resultado. */
  refazer: boolean;
  agora: Date;
};

/**
 * Sorteia os grupos ou a chave com a forma de disputa gravada, gera os jogos e guarda o sorteio.
 * Vale o primeiro: sem `refazer`, um campeonato já sorteado (ou com grupos/chave já nos jogos) é recusado.
 */
export async function sortear(
  id: string,
  p: PortasCampeonato,
  o: OpcoesSortear,
): Promise<{ ordem: string[]; em: string; jogos: JogoGerado[]; avisos: string[] } | { erro: string }> {
  const d = await p.carregar(id);
  if (!d) return { erro: 'Campeonato não encontrado.' };
  const forma = d.regulamento.forma;
  if (d.regulamento.formato_antigo || !precisaDeSorteio(forma)) return { erro: 'A forma de disputa deste campeonato não tem sorteio.' };

  const feito = lerSorteio(d.sorteios);
  const temChaveNosJogos =
    forma.tipo === 'grupos_mata_mata' ? Object.keys(d.grupos).length > 0
    : forma.tipo === 'dupla_eliminacao' ? d.jogos.length > 0
    : forma.tipo === 'mata_mata' && d.jogos.length > 0 && sementesDaChave(d.jogos, d.times, forma.mata) !== null;
  if ((feito || temChaveNosJogos) && !o.refazer) return { erro: 'O sorteio já foi feito. Só a coordenação da ARENA VALE pode refazer.' };

  const s = fazerSorteio(forma, d.times, o.cabecas, o.aleatorio);
  if ('erro' in s) return s;
  const r = await gerar(id, p, {
    forma,
    ...(s.grupos ? { grupos: s.grupos } : { sementes: s.sementes }),
    formaMudou: false,
    aleatorio: o.aleatorio,
    simular: false,
  });
  if ('erro' in r) return r;
  const em = o.agora.toISOString();
  await p.gravarSorteios(id, anotarSorteio(d.sorteios, s.ordem, em));
  return { ordem: s.ordem, em, jogos: r.jogos, avisos: r.avisos };
}

// ---- recompra do torneio ----

const SEM_RECOMPRA = 'Este torneio não tem recompra.';
const JA_FECHADAS = 'As recompras deste torneio já foram fechadas.';
const paga = (x: RecompraGravada) => x.cobranca_status === 'paga';

export type SituacaoRecompras = {
  temRecompra: boolean;
  fechada: boolean;
  podeFechar: boolean;
  vagas: number;
  ocupadas: number;
  valor: number;
  elegiveis: (Elegivel & { nome: string })[];
  recompras: { id: string; time: string; nome: string; paga: boolean; cobrancaId: string | null }[];
  sorteadas: string[];
};

/** Tudo o que a aba Recompras do painel mostra. */
export async function situacaoDasRecompras(id: string, p: PortasCampeonato): Promise<SituacaoRecompras | { erro: string }> {
  const d = await p.carregar(id);
  if (!d) return { erro: 'Torneio não encontrado.' };
  const f = d.regulamento.forma;
  const recompra = f.tipo === 'dupla_eliminacao' ? f.recompra : null;
  const ativas = recompra ? (await p.listarRecompras(id)).filter((x) => x.status === 'ativa') : [];
  const fechada = recompraFechada(d.sorteios);
  const nome = (t: string) => d.nomesDosTimes[t] ?? 'Time';
  return {
    temRecompra: Boolean(recompra),
    fechada,
    podeFechar: Boolean(recompra) && !fechada && rodadaDaRecompraTerminou(d.jogos, d.regulamento),
    vagas: vagasDeRecompra(d.jogos).length,
    ocupadas: ativas.length,
    valor: recompra?.valor ?? 0,
    elegiveis: fechada ? [] : elegiveisParaRecompra(d.jogos, d.regulamento, new Set(ativas.map((x) => x.time_id))).map((e) => ({ ...e, nome: nome(e.time) })),
    recompras: ativas.map((x) => ({ id: x.id, time: x.time_id, nome: nome(x.time_id), paga: paga(x), cobrancaId: x.cobranca_id })),
    sorteadas: d.sorteios[CHAVE_RECOMPRA] ?? [],
  };
}

/** Registra a recompra de um time eliminado e cria a cobrança Pix do valor da forma. */
export async function registrarRecompra(id: string, timeId: string, p: PortasCampeonato): Promise<{ id: string; cobrancaId: string } | { erro: string }> {
  const d = await p.carregar(id);
  if (!d) return { erro: 'Torneio não encontrado.' };
  const f = d.regulamento.forma;
  if (f.tipo !== 'dupla_eliminacao' || !f.recompra) return { erro: SEM_RECOMPRA };
  if (recompraFechada(d.sorteios)) return { erro: JA_FECHADAS };
  const ativas = (await p.listarRecompras(id)).filter((x) => x.status === 'ativa');
  if (ativas.some((x) => x.time_id === timeId)) return { erro: 'Este time já tem recompra.' };
  if (!elegiveisParaRecompra(d.jogos, d.regulamento, new Set()).some((e) => e.time === timeId)) return { erro: 'Este time não pode fazer recompra agora.' };
  if (ativas.length >= vagasDeRecompra(d.jogos).length) return { erro: 'As vagas de recompra acabaram.' };
  const nome = d.nomesDosTimes[timeId] ?? 'Time';
  const r = await p.criarRecompra({ campeonatoId: id, timeId, valor: f.recompra.valor, descricao: `Recompra: ${d.nome}: ${nome}`.slice(0, 120), pagadorNome: nome });
  return 'duplicada' in r ? { erro: 'Este time já tem recompra.' } : r;
}

/** Marca como paga (a coordenação conferiu o banco) ou cancela uma recompra ainda não paga. */
export async function mexerNaRecompra(id: string, recompraId: string, acao: 'pagar' | 'cancelar', p: PortasCampeonato): Promise<{ ok: true } | { erro: string }> {
  const d = await p.carregar(id);
  if (!d) return { erro: 'Torneio não encontrado.' };
  const x = (await p.listarRecompras(id)).find((r) => r.id === recompraId && r.status === 'ativa');
  if (!x) return { erro: 'Recompra não encontrada.' };
  if (recompraFechada(d.sorteios)) return { erro: JA_FECHADAS };
  if (acao === 'pagar') {
    if (!x.cobranca_id) return { erro: 'Esta recompra não tem cobrança Pix.' };
    if (!paga(x)) await p.marcarCobrancaPaga(x.cobranca_id);
    return { ok: true };
  }
  if (paga(x)) return { erro: 'Esta recompra já foi paga e não pode ser cancelada aqui.' };
  await p.cancelarRecompra(x.id, true);
  return { ok: true };
}

/**
 * Fecha as recompras: cancela as não pagas (e as de times que deixaram de estar eliminados),
 * sorteia as pagas nas vagas da repescagem, grava o sorteio e cancela a repescagem que ficou sem
 * ninguém (o adversário passa direto). Definitivo, como o primeiro sorteio.
 */
export async function fecharRecompras(
  id: string,
  p: PortasCampeonato,
  o: { aleatorio: () => number; agora: Date },
): Promise<{ sorteadas: string[]; canceladas: string[]; avisos: string[] } | { erro: string }> {
  const d = await p.carregar(id);
  if (!d) return { erro: 'Torneio não encontrado.' };
  const f = d.regulamento.forma;
  if (f.tipo !== 'dupla_eliminacao' || !f.recompra) return { erro: SEM_RECOMPRA };
  if (recompraFechada(d.sorteios)) return { erro: JA_FECHADAS };
  if (!rodadaDaRecompraTerminou(d.jogos, d.regulamento)) return { erro: 'Termine os jogos da rodada da recompra antes de fechar.' };

  const elegiveis = elegiveisParaRecompra(d.jogos, d.regulamento, new Set());
  const eliminadoPor = new Map(elegiveis.map((e) => [e.time, e.eliminadoPor]));
  const ativas = (await p.listarRecompras(id)).filter((x) => x.status === 'ativa');
  const canceladas: string[] = [];
  const avisos: string[] = [];
  const pagas: string[] = [];
  for (const x of ativas) {
    if (!eliminadoPor.has(x.time_id)) {
      await p.cancelarRecompra(x.id, !paga(x));
      canceladas.push(x.id);
      avisos.push(`A recompra de ${d.nomesDosTimes[x.time_id] ?? 'Time'} foi cancelada: o time não está mais eliminado.`);
    } else if (!paga(x)) {
      await p.cancelarRecompra(x.id, true);
      canceladas.push(x.id);
    } else {
      pagas.push(x.time_id);
    }
  }

  const vagas = vagasDeRecompra(d.jogos);
  const sorteadas = sortearRecompra(pagas, vagas, eliminadoPor, o.aleatorio);
  await p.gravarSorteios(id, { ...d.sorteios, [CHAVE_RECOMPRA]: sorteadas, [CHAVE_RECOMPRA_EM]: [o.agora.toISOString()] });
  const r1 = await recalcular(id, p);
  const vazias = vagas.filter((_, i) => !sorteadas[i]).map((v) => v.jogoId);
  if (vazias.length) {
    await p.mudarStatus(vazias, 'cancelado');
    await recalcular(id, p);
  }
  return { sorteadas, canceladas, avisos: [...avisos, ...r1.avisos] };
}

