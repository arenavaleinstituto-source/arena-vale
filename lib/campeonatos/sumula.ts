/** Situação da súmula como a pessoa lê. */
export type StatusSumula = 'rascunho' | 'pendente_assinatura' | 'validada' | 'contestada';

export type Sumula = {
  status: StatusSumula;
  arbitro_nome: string | null;
  observacoes: string | null;
  capitão_casa_nome: string | null;
  capitão_visitante_nome: string | null;
  assinada_casa_em: string | null;
  assinada_visitante_em: string | null;
  motivo_contestacao: string | null;
  validada_em: string | null;
  hash_conteudo: string;
};

export const COLUNAS_SUMULA =
  'status, arbitro_nome, observacoes, capitão_casa_nome, capitão_visitante_nome, assinada_casa_em, assinada_visitante_em, motivo_contestacao, validada_em, hash_conteudo';

export const ROTULO_SUMULA: Record<StatusSumula, { texto: string; classe: string }> = {
  rascunho: { texto: 'Rascunho', classe: 'border-av-linha text-av-cinza' },
  pendente_assinatura: { texto: 'Aguardando assinaturas', classe: 'border-av-amarelo/50 bg-av-amarelo/10 text-av-amarelo' },
  validada: { texto: 'Validada', classe: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  contestada: { texto: 'Contestada', classe: 'border-av-vermelho/50 bg-av-vermelho/10 text-av-vermelho-claro' },
};

/** "20/11 às 19:30", no horário de Brasília. */
export function quandoFoi(iso: string | null): string {
  if (!iso) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month} às ${p.hour}:${p.minute}`;
}
