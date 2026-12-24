'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { TipoEvento } from '@/lib/campeonatos/tipos';
import { caminhoDoEvento } from '@/lib/campeonatos/caminho';
import { NovoCampeonato } from './NovoCampeonato';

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
  /** Depois de encerrar, reabrir ou excluir (só a coordenação vê esses botões): recarrega a lista. */
  onMudou?: () => void;
};

const SELO = 'inline-block rounded-full border px-3 py-0.5 font-rotulo text-xs font-bold uppercase tracking-wider';

/** Lista de campeonatos e torneios do painel (os do moderador, ou todos para a coordenação) e o assistente de criação. */
export function MeusCampeonatos({ campeonatos, ehCoordenacao, onAbrir, tipo, onMudou }: Props) {
  const router = useRouter();
  const [criando, setCriando] = useState<TipoEvento | null>(null);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ id: string; texto: string } | null>(null);

  function pedirExclusao(id: string | null) {
    setExcluindo(id);
    setMsg(null);
  }

  function depois() {
    if (onMudou) return onMudou();
    router.refresh();
  }

  /** Encerrar tira o evento de "Em andamento" e o guarda na aba Encerrados do site; Reabrir traz de volta. Nada é apagado. */
  async function mudarSituacao(c: CampeonatoDaLista, status: 'finalizado' | 'em_andamento') {
    setOcupado(c.id);
    setMsg(null);
    const { error } = await createClient().from('campeonatos').update({ status }).eq('id', c.id);
    setOcupado(null);
    if (error) return setMsg({ id: c.id, texto: `Não consegui ${status === 'finalizado' ? 'encerrar' : 'reabrir'}: ${error.message}` });
    depois();
  }

  /** Apaga o evento com os jogos e times inscritos nele (a mesma exclusão de dentro do campeonato). */
  async function excluir(c: CampeonatoDaLista) {
    setOcupado(c.id);
    setMsg(null);
    const { error } = await createClient().from('campeonatos').delete().eq('id', c.id);
    setOcupado(null);
    if (error) return setMsg({ id: c.id, texto: `Não consegui excluir: ${error.message}` });
    pedirExclusao(null);
    depois();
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
          {lista.map((c) => {
            const encerrado = c.status === 'finalizado' || c.status === 'cancelado';
            return (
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
                  {encerrado && (
                    <span className={`${SELO} border-av-linha text-av-cinza`}>{c.status === 'finalizado' ? 'Encerrado' : 'Cancelado'}</span>
                  )}
                </span>
              </span>
              <span className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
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
                {ehCoordenacao && (
                  <button
                    type="button"
                    className="btn-leve disabled:opacity-40"
                    disabled={ocupado === c.id}
                    aria-label={`${encerrado ? 'Reabrir' : 'Encerrar'} ${c.nome}`}
                    title={encerrado ? 'Volta para Em andamento no site' : 'Sai de Em andamento e vai para a aba Encerrados do site'}
                    onClick={() => void mudarSituacao(c, encerrado ? 'em_andamento' : 'finalizado')}
                  >
                    {encerrado ? 'Reabrir' : 'Encerrar'}
                  </button>
                )}
                {ehCoordenacao && (
                  <button
                    type="button"
                    className="btn-leve border-av-vermelho/60 text-av-vermelho-claro disabled:opacity-40"
                    disabled={excluindo === c.id}
                    aria-label={`Excluir ${c.nome}`}
                    onClick={() => pedirExclusao(c.id)}
                  >
                    Excluir
                  </button>
                )}
              </span>
              {excluindo === c.id && (
                <div role="alert" className="grid w-full gap-3 rounded-xl border border-av-vermelho/60 bg-av-vermelho/10 p-4">
                  <p className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-vermelho-claro">
                    Atenção: você vai excluir o {PALAVRA[c.tipo].um} {c.nome}
                  </p>
                  <p className="text-sm text-av-branco">
                    Ele some do painel e do site, com os jogos e os times inscritos. Não dá para desfazer.
                    {!encerrado && ' Para só tirar da página principal e guardar na aba Encerrados, use ENCERRAR.'}
                  </p>
                  <span className="flex flex-wrap gap-2">
                    <button type="button" className="btn-forte disabled:opacity-40" disabled={ocupado === c.id} onClick={() => void excluir(c)}>
                      Sim, excluir de vez
                    </button>
                    <button type="button" className="btn-leve" onClick={() => pedirExclusao(null)}>
                      Cancelar
                    </button>
                  </span>
                </div>
              )}
              {msg?.id === c.id && (
                <p role="status" className="w-full text-sm text-av-amarelo">
                  {msg.texto}
                </p>
              )}
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
