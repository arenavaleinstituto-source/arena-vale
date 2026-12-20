import type { JogoCalc } from './tipos';

type Jogo = Pick<JogoCalc, 'id' | 'ordem' | 'status' | 'vaga_casa' | 'vaga_visitante' | 'jogo_volta_de'>;

/** Por que este jogo não pode ser apagado sozinho (null quando pode). */
export function impedeApagarJogo(jogo: Jogo, jogos: Jogo[]): string | null {
  if (jogo.status === 'ao_vivo') return 'O jogo está ao vivo. Finalize ou cancele antes de apagar.';
  const espera = jogos.find(
    (x) => x.id !== jogo.id && jogo.ordem != null && [x.vaga_casa, x.vaga_visitante].some((v) => v && (v.tipo === 'vencedor' || v.tipo === 'perdedor') && v.jogo === jogo.ordem),
  );
  if (espera) return `O Jogo ${espera.ordem ?? ''} espera o resultado deste. Para mudar a chave, recrie os jogos na aba Forma de disputa.`;
  if (jogos.some((x) => x.jogo_volta_de === jogo.id)) return 'Este é o jogo de ida. Apague antes o jogo de volta.';
  return null;
}
