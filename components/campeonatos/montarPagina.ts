/**
 * Monta, a partir dos dados do campeonato, o que cada aba da página mostra.
 * Funções puras (sem JSX), usadas pela página do servidor.
 */
import { classificar, type LinhaTabela } from '@/lib/campeonatos/classificacao';
import type { JogoDaPagina, PaginaCampeonato } from '@/lib/campeonatos/busca';
import { resolverVagas, rotuloDaVaga } from '@/lib/campeonatos/vagas';
import type { Vaga } from '@/lib/campeonatos/tipos';
import { lerSorteio, precisaDeSorteio } from '@/lib/campeonatos/sorteio';
import { CHAVE_RECOMPRA, FASE, ladoDaFase } from '@/lib/campeonatos/dupla';
import type { FaseChave, LadoChave } from './Chave';
import type { BlocoDeJogos, JogoDaLista } from './ListaJogos';
import { dataDoJogo, placarDoJogo } from './formatar';

export type Aba = 'sorteio' | 'classificacao' | 'chave' | 'principal' | 'perdedores' | 'jogos' | 'artilharia' | 'regulamento';
export const ROTULO_ABA: Record<Aba, string> = {
  sorteio: 'Sorteio', classificacao: 'Classificação', chave: 'Chave', principal: 'Chave principal', perdedores: 'Chave dos perdedores',
  jogos: 'Jogos', artilharia: 'Artilharia', regulamento: 'Regulamento',
};
export type LadoDaChave = 'principal' | 'perdedores';

const DE_TABELA = new Set(['Pontos corridos', 'Fase de grupos']);

export function abasDoCampeonato(p: PaginaCampeonato): Aba[] {
  const r = p.campeonato.regulamento;
  if (r.formato_antigo) return ['jogos', 'regulamento'];
  const f = r.forma;
  const abas: Aba[] = [];
  // Aba Sorteio: primeira enquanto o sorteio não sai (quem abre a página cai nela e assiste ao vivo).
  const temSorteio = precisaDeSorteio(f) || Boolean(lerSorteio(p.sorteios));
  const aguardandoSorteio = temSorteio && !lerSorteio(p.sorteios) && !p.jogos.length;
  if (aguardandoSorteio) abas.push('sorteio');
  if (f.tipo === 'dupla_eliminacao') abas.push('principal', 'perdedores');
  else {
    if (f.tipo !== 'mata_mata') abas.push('classificacao');
    if (f.tipo !== 'pontos_corridos' || f.final_entre) abas.push('chave');
  }
  abas.push('jogos');
  if (r.tipo_placar === 'gols' && r.secoes.artilharia) abas.push('artilharia');
  if (temSorteio && !aguardandoSorteio) abas.push('sorteio');
  abas.push('regulamento');
  return abas;
}

export type TabelaDaPagina = { titulo?: string; linhas: LinhaTabela[]; classificam: number };

export function tabelasDoCampeonato(p: PaginaCampeonato): TabelaDaPagina[] {
  const r = p.campeonato.regulamento;
  const f = r.forma;
  if (f.tipo === 'pontos_corridos') {
    const jogos = p.jogos.filter((j) => j.fase === 'Pontos corridos');
    return [{ linhas: classificar(Object.keys(p.times), jogos, r, p.sorteios.geral), classificam: f.final_entre ?? 1 }];
  }
  if (f.tipo === 'grupos_mata_mata') {
    return Object.keys(p.grupos)
      .sort()
      .map((g) => ({
        titulo: `Grupo ${g}`,
        linhas: classificar(p.grupos[g], p.jogos.filter((j) => j.fase === 'Fase de grupos' && j.grupo === g), r, p.sorteios[`grupo:${g}`]),
        classificam: f.passam_por_grupo,
      }));
  }
  return [];
}

function mapaDeOrdens(jogos: JogoDaPagina[]) {
  return new Map(jogos.filter((j) => j.ordem != null).map((j) => [j.ordem as number, { fase: j.fase ?? '', volta: j.jogo_volta_de != null }]));
}

function lado(p: PaginaCampeonato, time: string | null, vaga: Vaga | null, provavel: string | undefined, ordens: ReturnType<typeof mapaDeOrdens>, selo?: string): LadoChave {
  if (time && p.times[time]) return selo ? { time: p.times[time], selo } : { time: p.times[time] };
  return { rotulo: vaga ? rotuloDaVaga(vaga, ordens) : 'A definir', provavel: provavel ? p.times[provavel]?.nome : undefined };
}

const ehDupla = (p: PaginaCampeonato) => p.campeonato.regulamento.forma.tipo === 'dupla_eliminacao';
/** No torneio, o jogo extra da Final só existe enquanto não foi cancelado (o campeão da chave principal venceu a Final). */
const extraCancelado = (p: PaginaCampeonato, j: JogoDaPagina) => ehDupla(p) && j.fase === FASE.extra && j.status === 'cancelado';

function daChave(fase: string, lado: LadoDaChave): boolean {
  const l = ladoDaFase(fase);
  return lado === 'principal' ? l === 'principal' || l === 'final' : l === 'perdedores' || l === 'repescagem';
}

/** Fases da chave (no torneio, `lado` escolhe a chave principal — com a Final — ou a dos perdedores, com a Repescagem). */
export function chaveDoCampeonato(p: PaginaCampeonato, ladoDaChave?: LadoDaChave): FaseChave[] {
  const ordens = mapaDeOrdens(p.jogos);
  const { provaveis } = resolverVagas(p.jogos, p.campeonato.regulamento, { ...p.grupos, geral: Object.keys(p.times) }, p.sorteios);
  // Quem voltou pela recompra ganha o selo da Repescagem em diante.
  const voltaram = new Set((p.sorteios[CHAVE_RECOMPRA] ?? []).filter(Boolean));
  const ordensRep = p.jogos.filter((j) => j.fase === FASE.repescagem && j.ordem != null).map((j) => j.ordem as number);
  const desdeRep = ordensRep.length ? Math.min(...ordensRep) : Infinity;
  const selo = (j: JogoDaPagina, t: string | null) => (t && voltaram.has(t) && (j.ordem ?? -1) >= desdeRep ? 'Voltou pela recompra' : undefined);
  const fases: FaseChave[] = [];
  for (const j of p.jogos) {
    if (!j.fase || DE_TABELA.has(j.fase) || j.jogo_volta_de) continue;
    if (ladoDaChave && !daChave(j.fase, ladoDaChave)) continue;
    if (extraCancelado(p, j)) continue;
    const passouDireto = ehDupla(p) && j.fase === FASE.repescagem && j.status === 'cancelado';
    const volta = p.jogos.find((v) => v.jogo_volta_de === j.id);
    const placares = [placarDoJogo(j), volta ? placarDoJogo(volta) : null].filter(Boolean);
    let f = fases.find((x) => x.fase === j.fase);
    if (!f) fases.push((f = { fase: j.fase, confrontos: [] }));
    f.confrontos.push({
      id: j.id,
      casa: lado(p, j.casa, j.vaga_casa, provaveis[j.id]?.casa, ordens, selo(j, j.casa)),
      visitante: lado(p, j.visitante, j.vaga_visitante, provaveis[j.id]?.visitante, ordens, selo(j, j.visitante)),
      placar: !passouDireto && placares.length ? placares.join(' · ') : null,
      quando: dataDoJogo(j.data),
      ...(passouDireto ? { nota: 'Passou direto' } : {}),
    });
  }
  return fases;
}

function itemDaLista(p: PaginaCampeonato, j: JogoDaPagina, detalhe: string | null, ordens: ReturnType<typeof mapaDeOrdens>): JogoDaLista {
  const nome = (t: string | null, v: Vaga | null) => (t && p.times[t] ? p.times[t].nome : v ? rotuloDaVaga(v, ordens) : 'A definir');
  return {
    id: j.id,
    casa: j.casa ? (p.times[j.casa] ?? null) : null,
    visitante: j.visitante ? (p.times[j.visitante] ?? null) : null,
    rotuloCasa: nome(j.casa, j.vaga_casa),
    rotuloVisitante: nome(j.visitante, j.vaga_visitante),
    quando: dataDoJogo(j.data),
    local: j.local,
    placar: placarDoJogo(j),
    detalhe: [detalhe, j.wo ? 'W.O.' : null].filter(Boolean).join(' · ') || null,
    status: j.status,
  };
}

export function jogosDoCampeonato(p: PaginaCampeonato): BlocoDeJogos[] {
  const ordens = mapaDeOrdens(p.jogos);
  if (p.campeonato.regulamento.formato_antigo) {
    const porData = [...p.jogos].sort((a, b) => String(a.data ?? '9999').localeCompare(String(b.data ?? '9999')));
    return porData.length ? [{ titulo: 'Jogos', jogos: porData.map((j) => itemDaLista(p, j, j.fase, ordens)) }] : [];
  }
  const blocos: BlocoDeJogos[] = [];
  for (const j of p.jogos) {
    if (extraCancelado(p, j)) continue;
    const titulo = j.fase && DE_TABELA.has(j.fase) ? `Rodada ${j.rodada ?? '-'}` : (j.fase ?? 'Jogos');
    let b = blocos.find((x) => x.titulo === titulo);
    if (!b) blocos.push((b = { titulo, jogos: [] }));
    const item = itemDaLista(p, j, j.grupo ? `Grupo ${j.grupo}` : null, ordens);
    // Repescagem sem ninguém da recompra: o time passou direto, não há jogo.
    const passouDireto = ehDupla(p) && j.fase === FASE.repescagem && j.status === 'cancelado';
    b.jogos.push(passouDireto ? { ...item, detalhe: 'Passou direto', rotuloVisitante: 'Sem adversário', visitante: null, placar: null } : item);
  }
  return blocos;
}
