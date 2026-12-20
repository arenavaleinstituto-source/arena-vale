'use client';

import { useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CapitaoElenco, type AtletaDoElenco, type OutraInscricao } from '@/components/capitao-elenco';
import { EscudoDoTime } from '@/components/campeonatos/painel/EscudoDoTime';

export type TimeDoCapitao = { id: string; nome: string; sigla: string | null; escudo_url: string | null; escudo_cor: string | null };

export type ConviteCapitao = {
  campeonatoId: string;
  campeonatoNome: string;
  time: TimeDoCapitao | null;
  /** Inscrição do time neste campeonato (o elenco é por inscrição). */
  inscricaoId: string | null;
  /** 'pendente' | 'aprovada' | 'recusada' (nulo sem inscrição). */
  situacao?: string | null;
  motivoRecusa?: string | null;
  /** Outras inscrições do mesmo time, para copiar o elenco. */
  outrasInscricoes: OutraInscricao[];
  elenco: AtletaDoElenco[];
};

/** Aviso da inscrição: esperando a coordenação ou recusada, com o motivo e o botão para enviar de novo. */
function SituacaoInscricao({ convite }: { convite: ConviteCapitao }) {
  const router = useRouter();
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (convite.situacao === 'pendente') {
    return <p className="rounded-2xl border border-av-amarelo/40 bg-av-amarelo/10 px-4 py-3 text-sm text-av-amarelo">Inscrição enviada: esperando a aprovação da coordenação.</p>;
  }
  if (convite.situacao !== 'recusada') return null;

  async function reenviar() {
    setErro('');
    setEnviando(true);
    const { error } = await createClient().rpc('reenviar_inscricao', { p_inscricao: convite.inscricaoId });
    setEnviando(false);
    if (error) setErro(error.message);
    else router.refresh();
  }

  return (
    <div className="grid gap-3 rounded-2xl border border-av-vermelho/40 bg-av-vermelho/10 px-4 py-3 text-sm">
      <p>
        <strong>Inscrição recusada.</strong> {convite.motivoRecusa ?? 'Fale com a coordenação para saber o motivo.'}
      </p>
      <p className="text-av-cinza">Corrija o que foi pedido e envie de novo.</p>
      <button type="button" className="btn-forte w-fit disabled:opacity-50" disabled={enviando} onClick={() => void reenviar()}>
        Enviar de novo
      </button>
      {erro && <p role="alert" className="text-av-vermelho-claro">{erro}</p>}
    </div>
  );
}

function CadastrarEquipe({ convite }: { convite: ConviteCapitao }) {
  const router = useRouter();
  const id = useId();
  const [nome, setNome] = useState('');
  const [sigla, setSigla] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function cadastrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const { error } = await createClient().rpc('criar_minha_equipe', {
        campeonato: convite.campeonatoId,
        nome: nome.trim(),
        sigla: sigla.trim(),
        escudo_url: null,
      });
      if (error) setErro(error.message);
      else router.refresh();
    } catch {
      setErro('Não foi possível cadastrar. Verifique sua conexão.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={cadastrar} className="grid gap-3">
      <h3 className="text-lg font-black uppercase">CADASTRAR MINHA EQUIPE</h3>
      <label htmlFor={`${id}-n`} className="grid gap-1.5 text-sm">Nome da equipe
        <input id={`${id}-n`} required value={nome} onChange={(e) => setNome(e.target.value)} className="input" />
      </label>
      <label htmlFor={`${id}-s`} className="grid gap-1.5 text-sm">Sigla
        <input id={`${id}-s`} required maxLength={4} value={sigla} onChange={(e) => setSigla(e.target.value)} className="input w-28 uppercase" />
      </label>
      {erro && <p role="alert" className="text-sm text-red-400">{erro}</p>}
      <button type="submit" disabled={enviando} className="btn-forte w-fit disabled:opacity-50">Cadastrar equipe</button>
    </form>
  );
}

/** Painel do capitão: a própria equipe e o elenco em cada campeonato convidado (spec 5.1). */
export function MinhaEquipe({ convites }: { convites: ConviteCapitao[] }) {
  if (convites.length === 0) {
    return <p className="panel text-center">Você ainda não foi convidado como capitão em nenhum campeonato. Fale com a coordenação.</p>;
  }
  return (
    <div className="grid gap-5">
      {convites.map((c) => (
        <section key={c.campeonatoId} className="panel grid gap-5">
          <h2 className="font-display text-2xl font-extrabold uppercase">{c.campeonatoNome}</h2>
          {c.time ? (
            <>
              <p className="text-sm text-[var(--text-dim)]">Equipe: <strong className="text-white">{c.time.nome}</strong></p>
              <SituacaoInscricao convite={c} />
              <EscudoDoTime time={c.time} />
              {c.inscricaoId ? (
                <CapitaoElenco timeId={c.time.id} inscricaoId={c.inscricaoId} elencoInicial={c.elenco} outrasInscricoes={c.outrasInscricoes} />
              ) : (
                <p className="text-av-cinza">A inscrição da sua equipe neste campeonato ainda não apareceu. Fale com a coordenação.</p>
              )}
            </>
          ) : (
            <CadastrarEquipe convite={c} />
          )}
        </section>
      ))}
    </div>
  );
}
