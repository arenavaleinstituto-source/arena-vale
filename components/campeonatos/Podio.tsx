import type { TimeDaPagina } from '@/lib/campeonatos/busca';
import { EscudoTime } from './EscudoTime';

type PodioDoTorneio = { campeao: string; vice: string; terceiro: string | null };

/** Pódio do torneio (campeão, vice e 3º lugar). Só aparece depois que a Final está decidida. */
export function Podio({ podio, times }: { podio: PodioDoTorneio | null; times: Record<string, TimeDaPagina> }) {
  if (!podio) return null;
  const lugares: [string, string | null, boolean][] = [
    ['Campeão', podio.campeao, true],
    ['Vice', podio.vice, false],
    ['3º lugar', podio.terceiro, false],
  ];
  return (
    <section aria-label="Pódio" className="mb-8 grid gap-3 sm:grid-cols-3">
      {lugares.map(([titulo, id, destaque]) => {
        const time = id ? times[id] : undefined;
        if (!time) return null;
        return (
          <div
            key={titulo}
            className={`flex flex-col items-center gap-2 rounded-xl border p-5 text-center ${destaque ? 'border-av-vermelho bg-av-vermelho/10' : 'border-av-linha bg-av-grafite-2'}`}
          >
            <span className={`font-rotulo text-xs font-bold uppercase tracking-wider ${destaque ? 'text-av-vermelho-claro' : 'text-av-cinza'}`}>{titulo}</span>
            <EscudoTime time={time} tamanho={destaque ? 96 : 40} />
            <strong className="font-display text-xl font-extrabold uppercase leading-tight">{time.nome}</strong>
          </div>
        );
      })}
    </section>
  );
}
