import type { ReactNode } from 'react';
import { artilharia, cartoes, type EventoJogo } from '@/lib/campeonatos/artilharia';
import type { TimeDaPagina } from '@/lib/campeonatos/busca';
import { EscudoTime } from './EscudoTime';

type Props = { eventos: EventoJogo[]; times: Record<string, TimeDaPagina> };

const CAB = 'bg-av-grafite font-rotulo text-xs uppercase tracking-wider text-av-cinza';

function Atleta({ nome, time }: { nome: string; time: TimeDaPagina | undefined }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <EscudoTime time={time ?? { nome: 'Time', sigla: null, escudo_url: null, escudo_cor: null }} tamanho={24} />
      <span className="min-w-0">
        <strong className="block truncate">{nome}</strong>
        <small className="block truncate text-xs text-av-cinza">{time?.nome ?? ''}</small>
      </span>
    </span>
  );
}

function Quadro({ titulo, vazio, children }: { titulo: string; vazio: string | null; children: ReactNode }) {
  return (
    <section className="grid content-start gap-3" aria-label={titulo}>
      <h3 className="font-display text-xl font-extrabold uppercase">{titulo}</h3>
      {vazio ? (
        <p className="rounded-xl border border-av-linha px-4 py-6 text-center text-sm text-av-cinza">{vazio}</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-av-linha">
          <table className="w-full table-fixed text-sm tabular-nums">{children}</table>
        </div>
      )}
    </section>
  );
}

/** Artilheiros e cartões do campeonato, lado a lado no computador. */
export function Artilharia({ eventos, times }: Props) {
  const gols = artilharia(eventos);
  const lista = cartoes(eventos);
  const timeDe = (id: string | null) => (id ? times[id] : undefined);
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <Quadro titulo="Artilharia" vazio={gols.length ? null : 'Os artilheiros aparecem aqui depois dos primeiros gols.'}>
        <thead className={CAB}>
          <tr>
            <th scope="col" className="w-12 px-3 py-2 text-left">#</th>
            <th scope="col" className="px-3 py-2 text-left">Atleta</th>
            <th scope="col" className="w-20 px-3 py-2 text-center">Gols</th>
          </tr>
        </thead>
        <tbody>
          {gols.map((l, i) => (
            <tr key={i} className={`border-t border-av-linha ${l.posicao === 1 ? 'bg-av-vermelho/10' : ''}`}>
              <td className="px-3 py-2 font-display font-extrabold">{l.posicao}</td>
              <td className="px-3 py-2">
                <Atleta nome={l.nome} time={timeDe(l.time_id)} />
              </td>
              <td className="px-3 py-2 text-center font-display text-lg font-extrabold">{l.gols}</td>
            </tr>
          ))}
        </tbody>
      </Quadro>
      <Quadro titulo="Cartões" vazio={lista.length ? null : 'Nenhum cartão até agora.'}>
        <thead className={CAB}>
          <tr>
            <th scope="col" className="px-3 py-2 text-left">Atleta</th>
            <th scope="col" className="w-20 px-2 py-2 text-center">Amar.</th>
            <th scope="col" className="w-20 px-2 py-2 text-center">Verm.</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((l, i) => (
            <tr key={i} className="border-t border-av-linha">
              <td className="px-3 py-2">
                <Atleta nome={l.nome} time={timeDe(l.time_id)} />
              </td>
              <td className="px-2 py-2 text-center font-display text-lg font-extrabold text-av-amarelo">{l.amarelos}</td>
              <td className="px-2 py-2 text-center font-display text-lg font-extrabold text-av-vermelho-claro">{l.vermelhos}</td>
            </tr>
          ))}
        </tbody>
      </Quadro>
    </div>
  );
}
