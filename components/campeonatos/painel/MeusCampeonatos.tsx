'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { TipoEvento } from '@/lib/campeonatos/tipos';
import { caminhoDoEvento } from '@/lib/campeonatos/caminho';
import { NovoCampeonato } from './NovoCampeonato';

export type CampeonatoDaLista = { id: string; nome: string; ano: number; slug: string; visivel: boolean; modalidade: string | null; tipo: TipoEvento };

const PALAVRA: Record<TipoEvento, { um: string; varios: string; meus: string }> = {
  campeonato: { um: 'campeonato', varios: 'Campeonatos', meus: 'Meus campeonatos' },
  torneio: { um: 'torneio', varios: 'Torneios', meus: 'Meus torneios' },
};

type Props = {
  campeonatos: CampeonatoDaLista[];
  ehCoordenacao: boolean;
  onAbrir?: (id: string) => void;
  /** Com tipo, a lista e o botão de criar são só daquele tipo. Sem tipo (painel do moderador), mostra os dois botões e o selo "Torneio". */
  tipo?: TipoEvento;
};

/** Lista de campeonatos e torneios do painel (os do moderador, ou todos para a coordenação) e o assistente de criação. */
export function MeusCampeonatos({ campeonatos, ehCoordenacao, onAbrir, tipo }: Props) {
  const router = useRouter();
  const [criando, setCriando] = useState<TipoEvento | null>(null);
  const lista = tipo ? campeonatos.filter((c) => c.tipo === tipo) : campeonatos;
  const botoes: TipoEvento[] = tipo ? [tipo] : ['campeonato', 'torneio'];
  const titulo = tipo ? (ehCoordenacao ? PALAVRA[tipo].varios : PALAVRA[tipo].meus) : ehCoordenacao ? 'Campeonatos e torneios' : 'Meus campeonatos e torneios';

  if (criando) {
    return (
      <div className="panel grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-extrabold uppercase">Novo {PALAVRA[criando].um}</h2>
          <button type="button" className="btn-leve" onClick={() => setCriando(null)}>
            Fechar
          </button>
        </div>
        <NovoCampeonato
          tipo={criando}
          gerirModalidades={ehCoordenacao}
          organiza={ehCoordenacao}
          onCriado={(id) => {
            setCriando(null);
            if (onAbrir) return onAbrir(id);
            router.push(`?campeonato=${id}`);
            router.refresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="panel grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-extrabold uppercase">{titulo}</h2>
        <div className="flex flex-wrap gap-2">
          {botoes.map((t) => (
            <button key={t} type="button" className="btn-forte" onClick={() => setCriando(t)}>
              + Novo {PALAVRA[t].um}
            </button>
          ))}
        </div>
      </div>
      {lista.length === 0 ? (
        <p className="text-av-cinza">{tipo === 'torneio' ? 'Nenhum torneio ainda. Crie o primeiro.' : tipo ? 'Nenhum campeonato ainda. Crie o primeiro.' : 'Nada por aqui ainda. Crie o primeiro.'}</p>
      ) : (
        <ul className="grid gap-2">
          {lista.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-av-linha bg-av-grafite-2 p-3">
              <span className="min-w-0 flex-1 basis-full sm:basis-0">
                <strong className="block truncate">
                  {c.nome}
                </strong>
                <span className="mt-1 flex flex-wrap gap-2">
                  {!tipo && c.tipo === 'torneio' && (
                    <span className="inline-block rounded-full border border-av-vermelho/60 px-3 py-0.5 font-rotulo text-xs font-bold uppercase tracking-wider text-av-branco">
                      Torneio
                    </span>
                  )}
                  {!c.visivel && (
                    <span className="inline-block rounded-full border border-av-amarelo/60 px-3 py-0.5 font-rotulo text-xs font-bold uppercase tracking-wider text-av-amarelo">
                      Aguardando liberação da ARENA VALE
                    </span>
                  )}
                </span>
              </span>
              <span className="flex w-full gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
                <Link href={caminhoDoEvento(c)} target="_blank" className="btn-leve">
                  Pré-visualizar
                </Link>
                {onAbrir ? (
                  <button type="button" className="btn-forte" onClick={() => onAbrir(c.id)}>
                    Abrir
                  </button>
                ) : (
                  <Link href={`?campeonato=${c.id}`} className="btn-forte">
                    Abrir
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
