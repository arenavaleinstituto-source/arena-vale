/** Transforma as linhas da tabela `historico` (migração 0028) em frases para a tela Histórico. */
export type Mudanca = { antes: unknown; depois: unknown };
export type LinhaHistorico = {
  id: number;
  quando: string;
  pessoa_id: string | null;
  pessoa_nome: string | null;
  pessoa_email: string | null;
  pessoa_cargo: string | null;
  origem: 'site' | 'automatico' | 'banco';
  tipo: string;
  acao: string;
  campeonato_id: string | null;
  campeonato_nome: string | null;
  alvo: string | null;
  mudancas: Record<string, Mudanca> & { quantidade?: unknown };
};
export type Detalhe = { campo: string; antes: string; depois: string };

/** Grupos do filtro "O que fez" e as tabelas de cada um. */
export const GRUPOS = [
  { id: 'entradas', rotulo: 'Entradas no site', tipos: ['entrada'] },
  { id: 'campeonatos', rotulo: 'Campeonatos e torneios', tipos: ['campeonatos', 'recompras'] },
  { id: 'jogos', rotulo: 'Jogos, gols e cartões', tipos: ['jogos', 'eventos_jogo'] },
  { id: 'sumulas', rotulo: 'Súmulas', tipos: ['sumulas'] },
  { id: 'times', rotulo: 'Times, inscrições e atletas', tipos: ['times', 'inscricoes', 'inscricao_atletas'] },
  { id: 'equipe', rotulo: 'Cargos e acessos', tipos: ['profiles', 'campeonato_moderadores', 'time_capitaes'] },
] as const;

const CARGOS: Record<string, string> = {
  coordenador: 'Coordenador',
  proprietario: 'Coordenador',
  moderador: 'Moderador',
  capitao: 'Capitão',
  delegado: 'Delegado',
  autenticado: 'Sem cargo',
};
export const rotuloCargo = (c: string | null) => (c ? (CARGOS[c] ?? c) : '');

/** Nome de quem fez; sem pessoa, diz de onde veio a mudança. */
export function quemFez(l: LinhaHistorico): string {
  if (l.pessoa_id) return l.pessoa_nome?.trim() || l.pessoa_email || 'Conta apagada';
  return l.origem === 'banco' ? 'Direto no banco (Supabase)' : 'Automático do site';
}

const VALORES: Record<string, string> = {
  agendado: 'Agendado', ao_vivo: 'Ao vivo', finalizado: 'Finalizado', adiado: 'Adiado', cancelado: 'Cancelado',
  em_andamento: 'Em andamento', fase_grupos: 'Fase de grupos', mata_mata: 'Mata-mata', pontos_corridos: 'Pontos corridos', grupos_mata_mata: 'Grupos e mata-mata',
  pendente: 'Pendente', aprovada: 'Aprovada', recusada: 'Recusada', cancelada: 'Cancelada',
  rascunho: 'Rascunho', pendente_assinatura: 'Esperando assinaturas', validada: 'Validada', contestada: 'Contestada',
  casa: 'Casa', visitante: 'Visitante',
  ativa: 'Ativa', campeonato: 'Campeonato', torneio: 'Torneio', dupla_eliminacao: 'Dupla eliminação',
};
/** Só estes campos têm valores de lista; nos outros o texto é da pessoa e aparece como foi escrito. */
const DE_LISTA = new Set(['status', 'formato', 'wo', 'tipo']);

const CAMPOS: Record<string, string> = {
  nome: 'Nome', ano: 'Ano', modalidade: 'Modalidade', categoria: 'Categoria', formato: 'Formato', status: 'Situação',
  data_inicio: 'Início', data_fim: 'Fim', descricao: 'Descrição', slug: 'Endereço da página', visivel: 'Aparece no site', fases_destravadas: 'Fases destravadas', organizacao: 'Pacote Organização',
  data: 'Data e hora', local: 'Local', fase: 'Fase', rodada: 'Rodada', grupo: 'Grupo',
  time_casa_id: 'Time da casa', time_visitante_id: 'Time visitante', nome_casa_custom: 'Nome da casa', nome_visitante_custom: 'Nome do visitante',
  placar: 'Placar', penaltis_casa: 'Pênaltis da casa', penaltis_visitante: 'Pênaltis do visitante', wo: 'W.O. a favor de', parciais: 'Parciais',
  arbitro: 'Árbitro', delegado_id: 'Delegado', sigla: 'Sigla', cidade: 'Cidade', escudo_cor: 'Cor do escudo', time_id: 'Time', valor_pago: 'Valor pago',
  jogador_id: 'Atleta', numero_camisa: 'Camisa', posicao: 'Posição', arbitro_nome: 'Árbitro', observacoes: 'Observações', motivo_contestacao: 'Motivo da contestação',
  jogador_nome: 'Atleta', minuto: 'Minuto', tipo: 'Tipo', contra: 'Gol contra', cobranca_id: 'Cobrança Pix',
};
/** Partes do regulamento. O que não estiver aqui aparece com o próprio nome, sem os "_". */
const REGULAMENTO: Record<string, string> = {
  forma: 'Forma de disputa', mata: 'Mata-mata', pontuacao: 'Pontuação', criterios: 'Critérios de desempate', wo_placar: 'Placar de W.O.',
  regras_adicionais: 'Regras adicionais', suspensao: 'Suspensão', secoes: 'Seções da página', tipo_placar: 'Tipo de placar',
  vitoria: 'vitória', ida_volta: 'ida e volta', ida_volta_grupos: 'ida e volta nos grupos', final_ida_volta: 'final em ida e volta', terceiro_lugar: 'terceiro lugar',
  passam_por_grupo: 'passam por grupo', melhores_extras: 'melhores extras', prorrogacao: 'prorrogação', gol_fora: 'gol fora de casa', amarelos: 'amarelos para suspender',
  jogos_por_vermelho: 'jogos por vermelho', zera_no_mata_mata: 'zera no mata-mata', goleiro_minimo_pct: 'mínimo de jogos do goleiro (%)',
};
/** Mudanças em que o valor não diz nada para quem lê (endereço de imagem, ordem interna do sorteio). */
const SEM_VALOR = new Set(['logo_url', 'capa_url', 'escudo_url', 'ordem_sorteio', 'assinada_casa_em', 'assinada_visitante_em']);

function valor(campo: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return 'vazio';
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  if (Array.isArray(v)) {
    if (!v.length) return 'vazio';
    return v.map((x) => (x && typeof x === 'object' && 'casa' in x && 'visitante' in x ? `${x.casa}x${x.visitante}` : valor(campo, x))).join(', ');
  }
  if (typeof v === 'object') return JSON.stringify(v);
  const t = String(v);
  const d = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(t);
  // `jogos.data` já é horário de Brasília, sem fuso: só muda a ordem dos números.
  if (d && campo.startsWith('data')) return `${d[3]}/${d[2]}/${d[1]}${d[4] ? ` ${d[4]}` : ''}`;
  return DE_LISTA.has(campo) ? (VALORES[t] ?? t) : t;
}

function achatar(v: unknown, caminho: string[] = [], saida: Record<string, unknown> = {}): Record<string, unknown> {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [k, x] of Object.entries(v)) achatar(x, [...caminho, k], saida);
  } else if (caminho.length) saida[caminho.join('.')] = v;
  return saida;
}

function diferencasDoRegulamento({ antes, depois }: Mudanca): Detalhe[] {
  if (!antes || !depois) return [];
  const a = achatar(antes);
  const d = achatar(depois);
  return [...new Set([...Object.keys(a), ...Object.keys(d)])]
    .filter((k) => !['versao', 'formato_antigo'].includes(k) && JSON.stringify(a[k] ?? null) !== JSON.stringify(d[k] ?? null))
    .map((k) => {
      const partes = k.split('.');
      const ultimo = partes[partes.length - 1];
      return { campo: partes.map((p) => REGULAMENTO[p] ?? p.replace(/_/g, ' ')).join(' › '), antes: valor(ultimo, a[k]), depois: valor(ultimo, d[k]) };
    });
}

/** O antes e o depois de cada campo mudado. */
export function detalhes(l: LinhaHistorico): Detalhe[] {
  if (l.acao !== 'mudou' || l.tipo === 'profiles') return [];
  return Object.entries(l.mudancas ?? {}).flatMap(([campo, m]) => {
    if (SEM_VALOR.has(campo)) return [];
    if (campo === 'regulamento') return diferencasDoRegulamento(m as Mudanca);
    const { antes, depois } = m as Mudanca;
    return [{ campo: CAMPOS[campo] ?? campo, antes: valor(campo, antes), depois: valor(campo, depois) }];
  });
}

const EVENTOS: Record<string, string> = { gol: 'gol', cartao_amarelo: 'cartão amarelo', cartao_vermelho: 'cartão vermelho', substituicao: 'substituição', inicio: 'início', fim: 'fim' };

/** O que a pessoa fez, em uma frase. O nome do campeonato aparece à parte na tela. */
export function frase(l: LinhaHistorico): string {
  const alvo = l.alvo ?? '';
  const m = (l.mudancas ?? {}) as Record<string, Mudanca>;
  const campos = Object.keys(m);
  const so = (...c: string[]) => campos.length > 0 && campos.every((x) => c.includes(x));
  const { acao } = l;
  switch (l.tipo) {
    case 'entrada':
      return acao === 'entrou_desativado' ? 'Tentou entrar com o acesso desativado' : 'Entrou no site';
    case 'campeonatos':
      if (acao === 'criou') return `Criou o campeonato ${alvo}`;
      if (acao === 'apagou') return `Apagou o campeonato ${alvo}`;
      if (so('visivel')) return m.visivel.depois ? `Liberou o campeonato ${alvo} no site` : `Escondeu o campeonato ${alvo} do site`;
      if (so('organizacao')) return m.organizacao.depois ? `Liberou o pacote Organização no campeonato ${alvo}` : `Desligou o pacote Organização do campeonato ${alvo}`;
      if (so('ordem_sorteio')) return `Fez sorteio no campeonato ${alvo}`;
      if (so('regulamento')) return `Mudou o regulamento do campeonato ${alvo}`;
      if (so('logo_url')) return `Trocou o escudo do campeonato ${alvo}`;
      if (so('capa_url')) return m.capa_url.depois ? `Trocou a arte de divulgação do campeonato ${alvo}` : `Tirou a arte de divulgação do campeonato ${alvo}`;
      return `Mudou a configuração do campeonato ${alvo}`;
    case 'jogos': {
      const varios = Number(l.mudancas?.quantidade ?? 1) > 1;
      const jogo = varios ? alvo : alvo.startsWith('Jogo ') ? `o ${alvo}` : `o jogo ${alvo}`;
      if (acao === 'criou') return `Criou ${jogo}`;
      if (acao === 'apagou') return `Apagou ${jogo}`;
      if (m.status?.depois === 'finalizado') return `Finalizou ${jogo}`;
      if (m.placar) return `Mudou o placar d${jogo}`;
      return `Mudou ${jogo}`;
    }
    case 'eventos_jogo': {
      const lado = acao === 'apagou' ? 'antes' : 'depois';
      const evento = EVENTOS[String(m.tipo?.[lado] ?? '')] ?? 'lance';
      const atleta = m.jogador_nome?.[lado] ?? m.time_id?.[lado];
      const dono = atleta ? ` de ${String(atleta)}` : '';
      return `${acao === 'criou' ? 'Registrou' : acao === 'apagou' ? 'Apagou' : 'Mudou'} ${evento}${dono} (${alvo})`;
    }
    case 'sumulas':
      if (acao === 'criou') return `Abriu a súmula: ${alvo}`;
      if (acao === 'apagou') return `Apagou a súmula: ${alvo}`;
      if (m.status?.depois === 'pendente_assinatura') return `Pediu as assinaturas da súmula: ${alvo}`;
      if (m.status?.depois === 'validada') return `Validou a súmula: ${alvo}`;
      if (m.status?.depois === 'contestada') return `Contestou a súmula: ${alvo}`;
      if (m.assinada_casa_em?.depois || m.assinada_visitante_em?.depois) return `Assinou a súmula: ${alvo}`;
      return `Mudou a súmula: ${alvo}`;
    case 'times':
      if (acao === 'criou') return `Cadastrou o time ${alvo}`;
      if (acao === 'apagou') return `Apagou o time ${alvo}`;
      return so('escudo_url', 'escudo_cor') ? `Trocou o escudo do time ${alvo}` : `Mudou o time ${alvo}`;
    case 'inscricoes':
      if (acao === 'criou') return `Inscreveu o time ${alvo}`;
      if (acao === 'apagou') return `Retirou o time ${alvo}`;
      if (m.status?.depois === 'aprovada') return `Aprovou a inscrição do time ${alvo}`;
      if (m.status?.depois === 'recusada') return `Recusou a inscrição do time ${alvo}`;
      return `Mudou a inscrição do time ${alvo}`;
    case 'inscricao_atletas':
      return `${acao === 'criou' ? 'Incluiu no elenco:' : acao === 'apagou' ? 'Retirou do elenco:' : 'Mudou no elenco:'} ${alvo}`;
    case 'campeonato_moderadores':
      return acao === 'apagou' ? `Tirou ${alvo} da moderação` : `Colocou ${alvo} como moderador`;
    case 'time_capitaes':
      if (acao === 'mudou') return `Mudou o time do capitão ${alvo}`;
      return acao === 'apagou' ? `Tirou ${alvo} de capitão` : `Colocou ${alvo} como capitão`;
    case 'recompras':
      if (acao === 'criou') return `Registrou a recompra do time ${alvo}`;
      if (acao === 'apagou') return `Apagou a recompra do time ${alvo}`;
      return m.status?.depois === 'cancelada' ? `Cancelou a recompra do time ${alvo}` : `Mudou a recompra do time ${alvo}`;
    case 'profiles':
      if (m.role) {
        return m.role.depois === 'autenticado'
          ? `Tirou o cargo de ${alvo} (era ${rotuloCargo(String(m.role.antes)).toLowerCase()})`
          : `Deu a ${alvo} o cargo de ${rotuloCargo(String(m.role.depois)).toLowerCase()}`;
      }
      return m.bloqueado?.depois ? `Desativou o acesso de ${alvo}` : `Ativou o acesso de ${alvo}`;
    default:
      return `${acao} ${alvo}`.trim();
  }
}

/** Filtro de dia (AAAA-MM-DD) no horário de Brasília: do começo do dia `de` até o fim do dia `ate`. */
export function intervalo(de: string, ate: string): { inicio: string | null; fim: string | null } {
  return { inicio: de ? `${de}T00:00:00-03:00` : null, fim: ate ? `${ate}T23:59:59.999-03:00` : null };
}
