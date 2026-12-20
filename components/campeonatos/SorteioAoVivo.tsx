'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { montarRevelacao } from '@/lib/campeonatos/sorteio';
import type { FormaDisputa } from '@/lib/campeonatos/tipos';
import { EscudoTime, type TimeComEscudo } from './EscudoTime';

type Props = {
  forma: FormaDisputa;
  /** Times na ordem em que saíram no sorteio. */
  ordem: string[];
  times: Record<string, TimeComEscudo>;
  /** Começa sozinho, do primeiro time (quem estava esperando o sorteio). Sem isso, mostra o resultado pronto. */
  tocar?: boolean;
  em?: string | null;
  onFim?: () => void;
  /** Resultado montado de outro jeito (não há ordem de sorteio para assistir de novo). */
  semReplay?: boolean;
};

const GIRO_MS = 1100;
const PAUSA_MS = 650;

function movimentoReduzido(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** "19/12 às 18:00", no horário de Brasília. */
function quando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(d);
  const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(d);
  return `${dia} às ${hora}`;
}

const SEM_TIME: TimeComEscudo = { nome: '?', sigla: '?', escudo_url: null, escudo_cor: null };

function Linha({ time, nova }: { time: TimeComEscudo; nova: boolean }) {
  return (
    <li className={`flex min-h-11 items-center gap-2 rounded-md border border-av-linha bg-av-preto/60 px-3 py-2 ${nova ? 'sorteio-cai border-av-vermelho/70' : ''}`}>
      <EscudoTime time={time} tamanho={24} />
      <span className="truncate font-bold">{time.nome}</span>
    </li>
  );
}

const Vaga = ({ texto = 'Aguardando' }: { texto?: string }) => (
  <li className="flex min-h-11 items-center rounded-md border border-dashed border-av-linha px-3 py-2 text-sm text-av-cinza/70">{texto}</li>
);

/** O sorteio das chaves acontecendo: cada time sai do "globo" e cai no grupo (ou no confronto) dele. */
export function SorteioAoVivo({ forma, ordem, times, tocar = false, em = null, onFim, semReplay = false }: Props) {
  const revelacao = useMemo(() => montarRevelacao(forma, ordem), [forma, ordem]);
  const total = ordem.length;
  const [mostrados, setMostrados] = useState(tocar ? 0 : total);
  const [rodando, setRodando] = useState(tocar);
  const [girando, setGirando] = useState<string | null>(null);
  const fim = useRef(onFim);
  useEffect(() => {
    fim.current = onFim;
  }, [onFim]);

  useEffect(() => {
    if (!rodando) return;
    if (mostrados >= total) {
      const t = setTimeout(() => {
        setRodando(false);
        fim.current?.();
      }, 0);
      return () => clearTimeout(t);
    }
    const reduzido = movimentoReduzido();
    const restantes = ordem.slice(mostrados);
    let giro: ReturnType<typeof setInterval> | null = null;
    let k = 0;
    const comeca = setTimeout(() => {
      if (!reduzido) giro = setInterval(() => setGirando(restantes[k++ % restantes.length]), 70);
    }, mostrados === 0 ? 300 : PAUSA_MS);
    const revela = setTimeout(
      () => {
        if (giro) clearInterval(giro);
        setGirando(null);
        setMostrados((m) => m + 1);
      },
      (mostrados === 0 ? 300 : PAUSA_MS) + (reduzido ? 250 : GIRO_MS),
    );
    return () => {
      clearTimeout(comeca);
      clearTimeout(revela);
      if (giro) clearInterval(giro);
    };
  }, [rodando, mostrados, total, ordem]);

  if (!revelacao) return null;
  const time = (id: string) => times[id] ?? { ...SEM_TIME, nome: 'Time' };
  const ultimo = mostrados > 0 ? revelacao.destinos[mostrados - 1] : null;
  const destino = (d: (typeof revelacao.destinos)[number]) =>
    revelacao.tipo === 'grupos' ? `Grupo ${(d as { grupo: string }).grupo}` : (d as { jogo: number | null }).jogo === null ? 'Passa direto' : `Jogo ${((d as { jogo: number }).jogo ?? 0) + 1}`;
  const acabou = mostrados >= total;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <span className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-vermelho-claro">{semReplay ? 'Grupos definidos' : acabou && !rodando ? 'Sorteio realizado' : 'Sorteio ao vivo'}</span>
          {em && <span className="text-sm text-av-cinza">Feito em {quando(em)}</span>}
        </div>
        {semReplay ? null : rodando ? (
          <button type="button" className="btn-leve" onClick={() => setMostrados(total)}>
            Pular para o resultado
          </button>
        ) : (
          <button
            type="button"
            className="btn-leve"
            onClick={() => {
              setMostrados(0);
              setRodando(true);
            }}
          >
            Assistir ao sorteio
          </button>
        )}
      </div>

      {!semReplay && (
      <div className={`sorteio-globo grid min-h-36 place-items-center gap-2 rounded-xl border p-5 text-center ${girando ? 'border-av-vermelho/60' : 'border-av-linha'}`}>
        {girando ? (
          <span className="flex items-center gap-3 text-av-cinza">
            <EscudoTime time={time(girando)} tamanho={40} className="opacity-60" />
            <span className="truncate font-display text-2xl font-extrabold uppercase">{time(girando).nome}</span>
          </span>
        ) : ultimo ? (
          <>
            <span key={ultimo.time} className="sorteio-cai flex max-w-full items-center gap-3">
              <EscudoTime time={time(ultimo.time)} tamanho={40} />
              <span className="truncate font-display text-2xl font-extrabold uppercase">{time(ultimo.time).nome}</span>
            </span>
            <span className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-amarelo">{destino(ultimo)}</span>
          </>
        ) : (
          <span className="font-display text-2xl font-extrabold uppercase text-av-cinza">{total} times no sorteio</span>
        )}
        <span className="text-xs text-av-cinza">
          {Math.min(mostrados, total)} de {total} sorteados
        </span>
      </div>
      )}
      <p className="sr-only" aria-live="polite">
        {ultimo && !girando ? `${time(ultimo.time).nome}: ${destino(ultimo)}` : ''}
      </p>

      {revelacao.tipo === 'grupos' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {revelacao.grupos.map((g) => {
            const todos = revelacao.destinos.filter((d) => d.grupo === g);
            const ja = revelacao.destinos.slice(0, mostrados).filter((d) => d.grupo === g);
            return (
              <section key={g} className="grid content-start gap-2 rounded-xl border border-av-linha bg-av-grafite-2 p-4" aria-label={`Grupo ${g}`}>
                <h3 className="font-display text-lg font-extrabold uppercase">Grupo {g}</h3>
                <ul className="grid gap-2">
                  {ja.map((d) => (
                    <Linha key={d.time} time={time(d.time)} nova={rodando && d.time === ultimo?.time} />
                  ))}
                  {todos.slice(ja.length).map((d) => (
                    <Vaga key={d.time} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-4">
          <h3 className="font-display text-lg font-extrabold uppercase">{revelacao.fase}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: revelacao.jogos }, (_, i) => {
              const lado = (l: 'casa' | 'visitante') => revelacao.destinos.findIndex((d) => d.jogo === i && d.lado === l);
              return (
                <section key={i} className="grid content-start gap-2 rounded-xl border border-av-linha bg-av-grafite-2 p-4" aria-label={`Jogo ${i + 1}`}>
                  <span className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-cinza">Jogo {i + 1}</span>
                  <ul className="grid gap-2">
                    {(['casa', 'visitante'] as const).map((l) => {
                      const idx = lado(l);
                      const d = revelacao.destinos[idx];
                      return idx >= 0 && idx < mostrados ? <Linha key={l} time={time(d.time)} nova={rodando && idx === mostrados - 1} /> : <Vaga key={l} />;
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          {revelacao.destinos.some((d) => d.jogo === null) && (
            <section className="grid gap-2 rounded-xl border border-av-linha bg-av-grafite-2 p-4" aria-label="Passam direto">
              <span className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-cinza">Passam direto para a próxima fase</span>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {revelacao.destinos.map((d, idx) =>
                  d.jogo !== null ? null : idx < mostrados ? <Linha key={d.time} time={time(d.time)} nova={rodando && idx === mostrados - 1} /> : <Vaga key={d.time} />,
                )}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
