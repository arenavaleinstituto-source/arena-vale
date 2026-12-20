import { quandoFoi, ROTULO_SUMULA, type StatusSumula, type Sumula } from '@/lib/campeonatos/sumula';

export function SeloSumula({ status }: { status: StatusSumula }) {
  const s = ROTULO_SUMULA[status];
  return <span className={`inline-flex w-fit items-center rounded-full border px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider ${s.classe}`}>{s.texto}</span>;
}

type Props = {
  sumula: Pick<Sumula, 'capitão_casa_nome' | 'capitão_visitante_nome' | 'assinada_casa_em' | 'assinada_visitante_em'>;
  casa: string;
  fora: string;
};

/** Os dois capitães lado a lado, com quem assinou e quando. */
export function Assinaturas({ sumula, casa, fora }: Props) {
  const lados = [
    { time: casa, nome: sumula.capitão_casa_nome, em: sumula.assinada_casa_em },
    { time: fora, nome: sumula.capitão_visitante_nome, em: sumula.assinada_visitante_em },
  ];
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {lados.map((l, i) => (
        <li key={i} className="grid min-w-0 gap-1 rounded-2xl border border-av-linha bg-av-preto px-4 py-3 text-sm">
          <span className="truncate text-xs text-av-cinza">Capitão · {l.time}</span>
          <strong className="truncate">{l.nome ?? 'Falta assinar'}</strong>
          <span className={`text-xs ${l.em ? 'text-emerald-300' : 'text-av-cinza'}`}>{l.em ? `Assinou em ${quandoFoi(l.em)}` : '-'}</span>
        </li>
      ))}
    </ul>
  );
}
