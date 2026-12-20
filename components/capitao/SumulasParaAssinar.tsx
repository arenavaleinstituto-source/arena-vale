'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { Sumula } from '@/lib/campeonatos/sumula';
import { CAMPO, ROTULO } from '@/components/campeonatos/painel/estilos';
import { Assinaturas, SeloSumula } from '@/components/jogo/Assinaturas';

export type SumulaDoCapitao = {
  jogoId: string;
  campeonato: string;
  casa: string;
  fora: string;
  placar: string;
  quando: string;
  jaAssinei: boolean;
  sumula: Sumula;
};

const LINHA = 'grid items-end gap-3 sm:grid-cols-[1fr_auto_auto]';

function Cartao({ s }: { s: SumulaDoCapitao }) {
  const id = useId();
  const router = useRouter();
  const [nome, setNome] = useState('');
  const [motivo, setMotivo] = useState('');
  const [contestando, setContestando] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const aberta = s.sumula.status === 'pendente_assinatura' && !s.jaAssinei;

  async function enviar(funcao: string, args: Record<string, unknown>) {
    setErro('');
    setOcupado(true);
    const { error } = await createClient().rpc(funcao, { p_jogo: s.jogoId, ...args });
    setOcupado(false);
    if (error) return setErro(error.message);
    setContestando(false);
    router.refresh();
  }

  return (
    <li className="grid gap-4 rounded-2xl border border-av-linha bg-av-grafite-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <strong className="block">
            {s.casa} {s.placar} {s.fora}
          </strong>
          <small className="text-xs text-av-cinza">
            {s.campeonato} · {s.quando}
          </small>
        </div>
        <SeloSumula status={s.sumula.status} />
      </div>
      {s.sumula.observacoes && <p className="text-sm text-av-cinza">Observações: {s.sumula.observacoes}</p>}
      <Assinaturas sumula={s.sumula} casa={s.casa} fora={s.fora} />
      {aberta && !contestando && (
        <form
          className={LINHA}
          onSubmit={(e) => {
            e.preventDefault();
            void enviar('assinar_sumula', { p_nome: nome });
          }}
        >
          <label htmlFor={`${id}-n`} className={ROTULO}>
            Seu nome completo
            <input id={`${id}-n`} className={CAMPO} required minLength={5} maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
          </label>
          <button type="submit" className="btn-forte min-h-[52px] disabled:opacity-50" disabled={ocupado}>
            Assinar
          </button>
          <button type="button" className="btn-leve min-h-[52px]" onClick={() => setContestando(true)}>
            Está errada
          </button>
        </form>
      )}
      {aberta && contestando && (
        <form
          className={LINHA}
          onSubmit={(e) => {
            e.preventDefault();
            void enviar('contestar_sumula', { p_motivo: motivo });
          }}
        >
          <label htmlFor={`${id}-m`} className={ROTULO}>
            O que está errado
            <input id={`${id}-m`} className={CAMPO} required minLength={5} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </label>
          <button type="submit" className="btn-forte min-h-[52px] disabled:opacity-50" disabled={ocupado}>
            Contestar
          </button>
          <button type="button" className="btn-leve min-h-[52px]" onClick={() => setContestando(false)}>
            Voltar
          </button>
        </form>
      )}
      <Link href={`/sumula/${s.jogoId}`} className="w-fit text-sm text-av-vermelho-claro hover:underline">
        Ver a súmula completa
      </Link>
      {erro && (
        <p role="alert" className="text-sm text-av-vermelho-claro">
          {erro}
        </p>
      )}
    </li>
  );
}

/** Súmulas dos jogos do capitão: assinar ou contestar. */
export function SumulasParaAssinar({ sumulas }: { sumulas: SumulaDoCapitao[] }) {
  if (!sumulas.length) return null;
  return (
    <section className="panel grid gap-4" aria-label="Súmulas dos meus jogos">
      <h2 className="font-display text-2xl font-extrabold uppercase">Súmulas dos meus jogos</h2>
      <ul className="grid gap-3">
        {sumulas.map((s) => (
          <Cartao key={s.jogoId} s={s} />
        ))}
      </ul>
    </section>
  );
}
