'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { TipoEvento } from '@/lib/campeonatos/tipos';
import { caminhoDoEvento } from '@/lib/campeonatos/caminho';
import { NovoCampeonato } from './NovoCampeonato';
import { CAMPO, ROTULO } from './estilos';

export type CampeonatoDaLista = { id: string; nome: string; ano: number; slug: string; visivel: boolean; modalidade: string | null; tipo: TipoEvento; status?: string | null };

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
  /** Depois de excluir (só a coordenação vê o botão): recarrega a lista. */
  onExcluido?: () => void;
};

const SELO = 'inline-block rounded-full border px-3 py-0.5 font-rotulo text-xs font-bold uppercase tracking-wider';

/** Lista de campeonatos e torneios do painel (os do moderador, ou todos para a coordenação) e o assistente de criação. */
export function MeusCampeonatos({ campeonatos, ehCoordenacao, onAbrir, tipo, onExcluido }: Props) {
  const router = useRouter();
  const [criando, setCriando] = useState<TipoEvento | null>(null);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [confirmaNome, setConfirmaNome] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');

  function pedirExclusao(id: string | null) {
    setExcluindo(id);
    setConfirmaNome('');
    setMsg('');
  }

  /** Apaga o evento com os jogos e times inscritos nele (a mesma exclusão de dentro do campeonato). */
  async function excluir(c: CampeonatoDaLista) {
    setOcupado(true);
    setMsg('');
    const { error } = await createClient().from('campeonatos').delete().eq('id', c.id);
    setOcupado(false);
    if (error) return setMsg(`Não consegui excluir: ${error.message}`);
    pedirExclusao(null);
    if (onExcluido) return onExcluido();
    router.refresh();
  }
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
                    <span className={`${SELO} border-av-vermelho/60 text-av-branco`}>
                      Torneio
                    </span>
                  )}
                  {!c.visivel && <span className={`${SELO} border-av-amarelo/60 text-av-amarelo`}>Aguardando liberação da ARENA VALE</span>}
                  {(c.status === 'finalizado' || c.status === 'cancelado') && (
                    <span className={`${SELO} border-av-linha text-av-cinza`}>{c.status === 'finalizado' ? 'Encerrado' : 'Cancelado'}</span>
                  )}
                </span>
              </span>
              <span className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-nowrap [&>*]:flex-1 sm:[&>*]:flex-none">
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
                {ehCoordenacao && excluindo !== c.id && (
                  <button type="button" className="btn-leve basis-full border-av-vermelho/60 text-av-vermelho-claro sm:basis-auto" aria-label={`Excluir ${c.nome}`} onClick={() => pedirExclusao(c.id)}>
                    Excluir
                  </button>
                )}
              </span>
              {excluindo === c.id && (
                <div className="grid w-full gap-2 border-t border-av-linha pt-3">
                  <p className="text-sm text-av-cinza">Some do painel e do site, com os jogos e os times inscritos. Não dá para desfazer.</p>
                  <label className={ROTULO}>
                    Para excluir, digite o nome do {PALAVRA[c.tipo].um}: {c.nome}
                    <input className={CAMPO} value={confirmaNome} onChange={(e) => setConfirmaNome(e.target.value)} />
                  </label>
                  <span className="flex flex-wrap gap-2">
                    <button type="button" className="btn-forte disabled:opacity-40" disabled={ocupado || confirmaNome.trim() !== c.nome} onClick={() => void excluir(c)}>
                      Excluir de vez
                    </button>
                    <button type="button" className="btn-leve" onClick={() => pedirExclusao(null)}>
                      Cancelar
                    </button>
                  </span>
                  {msg && <p role="status" className="text-sm text-av-amarelo">{msg}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
