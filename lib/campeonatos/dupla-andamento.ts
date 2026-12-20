/**
 * Andamento do torneio depois de cada resultado: o jogo extra da final e o pódio. Funções puras.
 * (Arquivo separado de `dupla.ts` porque usa `vagas.ts`, que por sua vez lê constantes de `dupla.ts`.)
 */
import { FASE } from './dupla';
import type { JogoCalc, Regulamento } from './tipos';
import { decidirConfronto } from './vagas';

const AVISO_EXTRA_COMECOU = 'O jogo extra da final já começou, mas agora o campeão da chave principal venceu a Final. Confira os resultados.';

/**
 * O jogo extra só existe se o visitante (campeão dos perdedores) vencer a Final.
 * Mandante venceu → cancelar o extra (ou avisar, se ele já começou). Sem resultado ou visitante venceu → reabrir.
 */
export function ajustesDaDupla(jogos: JogoCalc[], r: Regulamento): { cancelar: string[]; reabrir: string[]; avisos: string[] } {
  const res = { cancelar: [] as string[], reabrir: [] as string[], avisos: [] as string[] };
  const final = jogos.find((j) => j.fase === FASE.final);
  const extra = jogos.find((j) => j.fase === FASE.extra);
  if (!final || !extra) return res;
  const d = decidirConfronto([final], r);
  if (d && d.vencedor === final.casa) {
    if (extra.status === 'agendado' || extra.status === 'adiado') res.cancelar.push(extra.id);
    else if (extra.status === 'ao_vivo' || extra.status === 'finalizado') res.avisos.push(AVISO_EXTRA_COMECOU);
  } else if (extra.status === 'cancelado') {
    res.reabrir.push(extra.id);
  }
  return res;
}

/** Campeão, vice e 3º (o perdedor da final dos perdedores); null enquanto não há campeão. */
export function podioDaDupla(jogos: JogoCalc[], r: Regulamento): { campeao: string; vice: string; terceiro: string | null } | null {
  const final = jogos.find((j) => j.fase === FASE.final);
  const extra = jogos.find((j) => j.fase === FASE.extra);
  const finalDosPerdedores = jogos.find((j) => j.fase === 'Perdedores: Final');
  const terceiro = finalDosPerdedores ? (decidirConfronto([finalDosPerdedores], r)?.perdedor ?? null) : null;
  const df = final ? decidirConfronto([final], r) : null;
  if (!final || !df) return null;
  if (df.vencedor === final.casa) return { campeao: df.vencedor, vice: df.perdedor, terceiro };
  const de = extra ? decidirConfronto([extra], r) : null;
  return de ? { campeao: de.vencedor, vice: de.perdedor, terceiro } : null;
}
