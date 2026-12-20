/** Artilharia e cartões do campeonato, a partir dos eventos dos jogos (gol, cartão). */
export type TipoEvento = 'gol' | 'cartao_amarelo' | 'cartao_vermelho';

export type EventoJogo = {
  id: string;
  tipo: TipoEvento;
  minuto: number | null;
  time_id: string | null;
  jogador_id: string | null;
  jogador_nome: string | null;
  contra: boolean;
};

export const ROTULO_EVENTO: Record<TipoEvento, string> = { gol: 'Gol', cartao_amarelo: 'Cartão amarelo', cartao_vermelho: 'Cartão vermelho' };
export const COLUNAS_EVENTO = 'id,tipo,minuto,time_id,jogador_id,jogador_nome,contra';

export type LinhaArtilharia = { posicao: number; nome: string; time_id: string | null; gols: number };
export type LinhaCartoes = { nome: string; time_id: string | null; amarelos: number; vermelhos: number };

const chave = (e: EventoJogo) => e.jogador_id ?? `${e.time_id ?? ''}:${e.jogador_nome ?? ''}`;

/** Gol contra e gol sem o nome do atleta não contam para a artilharia. Empatados dividem a posição. */
export function artilharia(eventos: EventoJogo[]): LinhaArtilharia[] {
  const mapa = new Map<string, Omit<LinhaArtilharia, 'posicao'>>();
  for (const e of eventos) {
    if (e.tipo !== 'gol' || e.contra || !e.jogador_nome) continue;
    const l = mapa.get(chave(e)) ?? { nome: e.jogador_nome, time_id: e.time_id, gols: 0 };
    l.gols += 1;
    mapa.set(chave(e), l);
  }
  const linhas = [...mapa.values()].sort((a, b) => b.gols - a.gols || a.nome.localeCompare(b.nome, 'pt-BR'));
  return linhas.map((l) => ({ ...l, posicao: linhas.findIndex((x) => x.gols === l.gols) + 1 }));
}

/** Mais vermelhos primeiro, depois mais amarelos. */
export function cartoes(eventos: EventoJogo[]): LinhaCartoes[] {
  const mapa = new Map<string, LinhaCartoes>();
  for (const e of eventos) {
    if (e.tipo === 'gol' || !e.jogador_nome) continue;
    const l = mapa.get(chave(e)) ?? { nome: e.jogador_nome, time_id: e.time_id, amarelos: 0, vermelhos: 0 };
    if (e.tipo === 'cartao_amarelo') l.amarelos += 1;
    else l.vermelhos += 1;
    mapa.set(chave(e), l);
  }
  return [...mapa.values()].sort((a, b) => b.vermelhos - a.vermelhos || b.amarelos - a.amarelos || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** "12' Fulano", "Gol contra", "Atleta não informado". */
export function descreverEvento(e: EventoJogo): string {
  const quem = e.contra ? 'Gol contra' : (e.jogador_nome ?? 'Atleta não informado');
  return e.minuto != null ? `${e.minuto}' ${quem}` : quem;
}
