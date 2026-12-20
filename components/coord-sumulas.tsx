'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { lerRegulamento } from '@/lib/campeonatos/regulamento';
import type { StatusSumula } from '@/lib/campeonatos/sumula';
import { CAMPO, ROTULO } from '@/components/campeonatos/painel/estilos';
import { SeloSumula } from './jogo/Assinaturas';
import { GolsECartoes } from './jogo/GolsECartoes';
import { SumulaDoJogo } from './jogo/SumulaDoJogo';

type Camp = { nome: string; formato: string | null; modalidade: string | null; regulamento: unknown } | null;
type Jogo = {
  id: string;
  campeonato_id: string | null;
  time_casa_id: string;
  time_visitante_id: string;
  data: string | null;
  status: string;
  placar_casa: number | null;
  placar_visitante: number | null;
  campeonato: Camp;
  sumulas: { status: StatusSumula } | { status: StatusSumula }[] | null;
};

const COLUNAS =
  'id, campeonato_id, time_casa_id, time_visitante_id, data, status, placar_casa, placar_visitante, campeonato:campeonatos(nome, formato, modalidade, regulamento), sumulas(status)';
/** "2026-11-20T19:30:00" já é horário de Brasília: só troca a ordem. */
const dia = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : 'Sem data');
const statusDa = (j: Jogo) => (Array.isArray(j.sumulas) ? j.sumulas[0]?.status : j.sumulas?.status) ?? null;

/** Aba Súmulas: escolhe o jogo e cuida dos gols, cartões, assinaturas e validação. */
export function CoordSumulas() {
  const [dados, setDados] = useState<{ jogos: Jogo[]; nomes: Map<string, string> } | null>(null);
  const [jogoId, setJogoId] = useState('');

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const sb = createClient();
      const [j, t] = await Promise.all([
        sb.from('jogos').select(COLUNAS).not('time_casa_id', 'is', null).not('time_visitante_id', 'is', null).order('data', { ascending: false }),
        sb.from('times').select('id, nome'),
      ]);
      if (!vivo) return;
      setDados({ jogos: (j.data ?? []) as unknown as Jogo[], nomes: new Map(((t.data ?? []) as { id: string; nome: string }[]).map((x) => [x.id, x.nome])) });
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const nome = (id: string) => dados?.nomes.get(id) ?? 'Time';
  const jogo = dados?.jogos.find((j) => j.id === jogoId) ?? null;
  const esperando = (dados?.jogos ?? []).filter((j) => statusDa(j) === 'pendente_assinatura' || statusDa(j) === 'contestada');

  return (
    <div className="grid gap-5">
      {esperando.length > 0 && (
        <section className="panel grid gap-3" aria-label="Súmulas que precisam de atenção">
          <h2 className="font-display text-2xl font-extrabold uppercase">Precisam de atenção ({esperando.length})</h2>
          <ul className="grid gap-2">
            {esperando.map((j) => (
              <li key={j.id}>
                <button
                  type="button"
                  onClick={() => setJogoId(j.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-av-linha bg-av-grafite-2 px-4 py-3 text-left hover:border-av-vermelho"
                >
                  <span className="min-w-0">
                    <strong className="block truncate text-sm">
                      {nome(j.time_casa_id)} x {nome(j.time_visitante_id)}
                    </strong>
                    <small className="text-xs text-av-cinza">
                      {j.campeonato?.nome ?? ''} · {dia(j.data)}
                    </small>
                  </span>
                  <SeloSumula status={statusDa(j) as StatusSumula} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel grid gap-4" aria-label="Súmulas">
        <h2 className="font-display text-2xl font-extrabold uppercase">Súmulas</h2>
        <label className={ROTULO}>
          Jogo
          <select value={jogoId} onChange={(e) => setJogoId(e.target.value)} className={CAMPO}>
            <option value="">{dados ? 'Selecione um jogo' : 'Carregando…'}</option>
            {(dados?.jogos ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {nome(j.time_casa_id)} x {nome(j.time_visitante_id)} · {dia(j.data)}
              </option>
            ))}
          </select>
        </label>
        {jogo && (
          <div key={jogo.id} className="grid gap-4">
            <p className="text-sm text-av-cinza">
              Placar:{' '}
              <strong className="text-av-branco">
                {nome(jogo.time_casa_id)} {jogo.placar_casa ?? 0} x {jogo.placar_visitante ?? 0} {nome(jogo.time_visitante_id)}
              </strong>
            </p>
            <GolsECartoes
              jogoId={jogo.id}
              campeonatoId={jogo.campeonato_id}
              casa={{ id: jogo.time_casa_id, nome: nome(jogo.time_casa_id) }}
              fora={{ id: jogo.time_visitante_id, nome: nome(jogo.time_visitante_id) }}
              placar={{ casa: jogo.placar_casa ?? 0, fora: jogo.placar_visitante ?? 0 }}
              comGols={
                lerRegulamento(jogo.campeonato?.regulamento, { formatoAntigo: jogo.campeonato?.formato ?? null, modalidade: jogo.campeonato?.modalidade ?? null }).tipo_placar === 'gols'
              }
            />
            <SumulaDoJogo jogoId={jogo.id} casa={nome(jogo.time_casa_id)} fora={nome(jogo.time_visitante_id)} encerrado={jogo.status === 'finalizado'} ehCoordenacao />
          </div>
        )}
      </section>
    </div>
  );
}
