import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import type { StatusSumula } from '@/lib/campeonatos/sumula';
import { TopoPagina } from '@/components/midia/TopoPagina';
import { EscudoTime } from '@/components/campeonatos/EscudoTime';
import { dataDoJogo } from '@/components/campeonatos/formatar';
import { SeloSumula } from '@/components/jogo/Assinaturas';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Súmulas | ARENA VALE' };

type Time = { nome: string; sigla: string | null; escudo_url: string | null; escudo_cor: string | null };
type Linha = {
  id: string;
  data: string | null;
  local: string | null;
  status: string;
  placar_casa: number | null;
  placar_visitante: number | null;
  casa: Time | null;
  fora: Time | null;
  campeonato: { nome: string } | null;
  sumulas: { status: StatusSumula } | { status: StatusSumula }[] | null;
};
const SEM_TIME: Time = { nome: 'A definir', sigla: null, escudo_url: null, escudo_cor: null };

/** Índice das súmulas: os confrontos mais recentes, com a situação da súmula quando já é pública. */
export default async function SumulasIndexPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('jogos')
    .select(
      `id, data, local, status, placar_casa, placar_visitante,
       casa:times!time_casa_id(nome, sigla, escudo_url, escudo_cor), fora:times!time_visitante_id(nome, sigla, escudo_url, escudo_cor),
       campeonato:campeonatos(nome), sumulas(status)`,
    )
    .not('time_casa_id', 'is', null)
    .not('time_visitante_id', 'is', null)
    .order('data', { ascending: false })
    .limit(50);
  const lista = (data ?? []) as unknown as Linha[];

  return (
    <main className="w-full overflow-x-clip bg-av-preto text-av-branco">
      <TopoPagina chapeu="Documentos" titulo="Súmulas" subtitulo="Placar, gols, cartões e assinaturas dos capitães de cada jogo." />
      <div className="mx-auto grid w-full max-w-5xl gap-3 px-5 py-10 sm:grid-cols-2">
        {lista.length === 0 && <p className="panel text-center text-av-cinza sm:col-span-2">Nenhuma súmula até o momento.</p>}
        {lista.map((j) => {
          const s = Array.isArray(j.sumulas) ? j.sumulas[0] : j.sumulas;
          const comecou = j.status === 'finalizado' || j.status === 'ao_vivo';
          const casa = j.casa ?? SEM_TIME;
          const fora = j.fora ?? SEM_TIME;
          return (
            <Link key={j.id} href={`/sumula/${j.id}`} className="panel grid gap-4 transition hover:!border-av-vermelho">
              <span className="flex min-h-[28px] items-center justify-between gap-3">
                <span className="min-w-0 truncate font-rotulo text-xs font-bold uppercase tracking-wider text-av-vermelho-claro">{j.campeonato?.nome ?? 'Jogo'}</span>
                {s && <SeloSumula status={s.status} />}
              </span>
              <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <EscudoTime time={casa} tamanho={40} />
                  <strong className="min-w-0 truncate text-sm">{casa.nome}</strong>
                </span>
                <span className="whitespace-nowrap font-display text-2xl font-extrabold tabular-nums">{comecou ? `${j.placar_casa ?? 0} x ${j.placar_visitante ?? 0}` : 'x'}</span>
                <span className="flex min-w-0 items-center justify-end gap-2">
                  <strong className="min-w-0 truncate text-right text-sm">{fora.nome}</strong>
                  <EscudoTime time={fora} tamanho={40} />
                </span>
              </span>
              <span className="flex justify-between gap-3 border-t border-av-linha pt-3 text-xs text-av-cinza">
                <span className="truncate">{j.local ?? 'Local a definir'}</span>
                <span className="whitespace-nowrap">{dataDoJogo(j.data)}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
