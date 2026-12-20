/**
 * Sugestões prontas de forma de disputa para um número de times (ex.: 8 times → 2 grupos de 4 + semifinal).
 * Funções puras: cada sugestão é conferida pelo próprio gerador de jogos, que também conta os jogos.
 */
import { nomeDaFase } from './chave';
import { gerarJogos } from './gerar';
import type { FormaDisputa, OpcoesMataMata } from './tipos';

export const MATA_PADRAO: OpcoesMataMata = {
  ida_volta: false, final_ida_volta: false, terceiro_lugar: false, chave: 'sorteio',
  desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3,
};

export type Sugestao = { id: string; titulo: string; detalhe: string; forma: FormaDisputa; jogos: number };

/** Combinações de grupos testadas: quantos grupos, quantos passam de cada um e quantos melhores extras. */
const GRUPOS: [grupos: number, passam: number, extras: number][] = [
  [2, 2, 0], [2, 1, 0], [3, 2, 2], [3, 1, 1], [4, 2, 0], [4, 1, 0], [8, 2, 0], [8, 1, 0],
];
const MAX_GRUPOS = 3;

const minusc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function tamanhos(n: number, g: number): string {
  const menor = Math.floor(n / g);
  return n % g === 0 ? `${g} grupos de ${menor}` : `${g} grupos de ${menor} ou ${menor + 1}`;
}

function quemPassa(passam: number, extras: number): string {
  const base = passam === 1 ? 'Passa o 1º de cada grupo' : `Passam os ${passam} primeiros de cada grupo`;
  if (!extras) return base;
  return `${base} e ${extras === 1 ? 'o melhor' : `os ${extras} melhores`} ${passam + 1}º colocado${extras > 1 ? 's' : ''}`;
}

/** Até 7 sugestões para `n` times: pontos corridos, com final, grupos + mata-mata e mata-mata direto. */
export function sugestoesDeForma(n: number): Sugestao[] {
  if (!Number.isInteger(n) || n < 2) return [];
  const times = Array.from({ length: n }, (_, i) => `t${i}`);
  const contar = (forma: FormaDisputa): number | null => {
    const r = gerarJogos(forma, times, { aleatorio: () => 0.5 });
    return 'erro' in r ? null : r.jogos.length;
  };
  const lista: Sugestao[] = [];
  const incluir = (id: string, titulo: string, detalhe: string, forma: FormaDisputa) => {
    const jogos = contar(forma);
    if (jogos != null) lista.push({ id, titulo, detalhe, forma, jogos });
  };

  incluir('corridos', 'Pontos corridos', 'Todos jogam contra todos. Campeão: quem fizer mais pontos.', {
    tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null,
  });
  if (n >= 6) {
    incluir('corridos-semi', 'Pontos corridos + semifinal', 'Todos contra todos; os 4 primeiros vão para a semifinal.', {
      tipo: 'pontos_corridos', ida_volta: false, final_entre: 4, mata: MATA_PADRAO,
    });
  } else if (n >= 3) {
    incluir('corridos-final', 'Pontos corridos + final', 'Todos contra todos; os 2 primeiros fazem a final.', {
      tipo: 'pontos_corridos', ida_volta: false, final_entre: 2, mata: MATA_PADRAO,
    });
  }

  const deGrupos = GRUPOS.filter(([g, passam, extras]) => Math.floor(n / g) >= 3 && Math.ceil(n / g) <= 8 && Math.floor(n / g) > passam && extras < g)
    .map(([g, passam, extras]) => ({ g, passam, extras, vao: g * passam + extras }))
    .sort((a, b) => Math.abs(n / a.g - 4.5) - Math.abs(n / b.g - 4.5) || b.vao - a.vao)
    .slice(0, MAX_GRUPOS);
  for (const { g, passam, extras, vao } of deGrupos) {
    incluir(`grupos-${g}-${passam}-${extras}`, `${tamanhos(n, g)} + ${minusc(nomeDaFase(vao))}`, `${quemPassa(passam, extras)}.`, {
      tipo: 'grupos_mata_mata', grupos: g, passam_por_grupo: passam, melhores_extras: extras, montagem: 'sorteio', ida_volta_grupos: false, mata: MATA_PADRAO,
    });
  }

  if (n >= 3) {
    const potencia = (n & (n - 1)) === 0;
    incluir('mata', 'Mata-mata', potencia ? `Começa na fase: ${minusc(nomeDaFase(n))}. Quem perde sai.` : 'Com fase preliminar para fechar a chave. Quem perde sai.', {
      tipo: 'mata_mata', mata: MATA_PADRAO,
    });
  }
  return lista;
}

/** Compara dois valores sem ligar para a ordem das chaves. */
function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => igual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Qual sugestão é igual à forma escolhida (para marcar o cartão), ou null. */
export function sugestaoEscolhida(sugestoes: Sugestao[], forma: FormaDisputa): string | null {
  return sugestoes.find((s) => igual(s.forma, forma))?.id ?? null;
}
