'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { SituacaoRecompras } from '@/lib/campeonatos/servico';
import { emReais } from '@/lib/pagamentos/pix';
import { fecharRecomprasApi, lerRecompras, mexerNaRecompraApi, registrarRecompraApi } from './api';
import { TITULO_BLOCO } from './estilos';

const SELO = 'rounded-full px-3 py-0.5 font-rotulo text-xs font-bold uppercase tracking-wider';

/** Aba Recompras do torneio (só a coordenação): quem pode voltar, as cobranças Pix e o fechamento com o sorteio da Repescagem. */
export function AbaRecompras({ campeonatoId, onMudou }: { campeonatoId: string; onMudou: () => void }) {
  const [s, setS] = useState<SituacaoRecompras | null | undefined>(undefined);
  const [msg, setMsg] = useState('');
  const [avisos, setAvisos] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const recarregar = useCallback(async () => setS(await lerRecompras(campeonatoId)), [campeonatoId]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const r = await lerRecompras(campeonatoId);
      if (vivo) setS(r);
    })();
    return () => {
      vivo = false;
    };
  }, [campeonatoId]);

  async function agir(acao: () => Promise<{ ok: true } | { ok: false; erro: string }>, depois?: () => void) {
    setMsg('');
    setOcupado(true);
    try {
      const r = await acao();
      if (!r.ok) return setMsg(r.erro);
      depois?.();
      await recarregar();
      onMudou();
    } finally {
      setOcupado(false);
    }
  }

  if (s === undefined) return <p className="text-av-cinza">Carregando…</p>;
  if (s === null) return <p className="text-av-cinza">Não consegui ler as recompras. Tente de novo.</p>;
  if (!s.temRecompra) return <p className="text-av-cinza">Este torneio não tem recompra. Ligue a recompra na aba Forma de disputa.</p>;

  const naoPagas = s.recompras.filter((r) => !r.paga);
  const lotado = s.ocupadas >= s.vagas;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-display text-xl font-extrabold uppercase">Recompras</h3>
        <span className={`${SELO} border border-av-vermelho/60 text-av-branco`}>Vagas de recompra: {s.ocupadas} de {s.vagas}</span>
        <span className="text-sm text-av-cinza">Valor: {emReais(s.valor)}</span>
      </div>

      {s.fechada ? (
        <p className="rounded-xl border border-av-linha bg-av-grafite-2 px-4 py-3 text-sm text-av-branco">As recompras foram fechadas e a Repescagem já foi sorteada.</p>
      ) : (
        <section aria-label="Podem fazer recompra" className="grid gap-2">
          <span className={TITULO_BLOCO}>Podem fazer recompra</span>
          {s.elegiveis.length === 0 ? (
            <p className="text-sm text-av-cinza">Nenhum time eliminado pode fazer recompra agora.</p>
          ) : (
            <ul className="grid gap-2">
              {s.elegiveis.map((e) => (
                <li key={e.time} className="flex flex-wrap items-center gap-3 rounded-xl border border-av-linha bg-av-grafite-2 p-3">
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate">{e.nome}</strong>
                    <span className="text-xs text-av-cinza">Caiu na Rodada {e.rodada} dos perdedores</span>
                  </span>
                  <button type="button" className="btn-forte" disabled={ocupado || lotado} onClick={() => void agir(() => registrarRecompraApi(campeonatoId, e.time))}>
                    Recompra
                  </button>
                </li>
              ))}
            </ul>
          )}
          {lotado && s.elegiveis.length > 0 && <p className="text-sm text-av-amarelo">As vagas de recompra acabaram.</p>}
        </section>
      )}

      <section aria-label="Recompras feitas" className="grid gap-2">
        <span className={TITULO_BLOCO}>Recompras feitas</span>
        {s.recompras.length === 0 ? (
          <p className="text-sm text-av-cinza">Nenhuma recompra ainda.</p>
        ) : (
          <ul className="grid gap-2">
            {s.recompras.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-av-linha bg-av-grafite-2 p-3">
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{r.nome}</strong>
                  {r.paga ? (
                    <span className={`${SELO} mt-1 inline-block border border-emerald-500/40 text-emerald-300`}>Paga</span>
                  ) : (
                    <span className={`${SELO} mt-1 inline-block border border-av-amarelo/60 text-av-amarelo`}>Aguardando pagamento</span>
                  )}
                </span>
                {r.cobrancaId && (
                  <Link href={`/pagar/${r.cobrancaId}`} target="_blank" className="btn-leve">
                    Ver cobrança Pix
                  </Link>
                )}
                {!s.fechada && !r.paga && (
                  <>
                    <button type="button" className="btn-forte" disabled={ocupado} onClick={() => void agir(() => mexerNaRecompraApi(campeonatoId, r.id, 'pagar'))}>
                      Marcar como pago
                    </button>
                    <button type="button" className="btn-leve" disabled={ocupado} onClick={() => void agir(() => mexerNaRecompraApi(campeonatoId, r.id, 'cancelar'))}>
                      Cancelar
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {!s.fechada && (
        <div className="grid gap-2">
          <button type="button" className="btn-forte w-fit" disabled={!s.podeFechar || ocupado} onClick={() => setConfirmando(true)}>
            Fechar recompras e sortear repescagem
          </button>
          {!s.podeFechar && <p className="text-sm text-av-cinza">Libera quando terminarem os jogos da rodada da recompra.</p>}
        </div>
      )}

      {confirmando && (
        <div role="alertdialog" aria-label="Confirmar fechamento" className="grid gap-3 rounded-xl border border-av-amarelo/50 bg-av-amarelo/10 p-4">
          <p className="text-sm text-av-branco">
            Depois de fechar, ninguém mais faz recompra e o site sorteia quem entra em cada jogo da Repescagem.
          </p>
          {naoPagas.length > 0 ? (
            <p className="text-sm text-av-amarelo">Recompras ainda não pagas serão canceladas: {naoPagas.map((r) => r.nome).join(', ')}.</p>
          ) : (
            <p className="text-sm text-av-cinza">Todas as recompras estão pagas.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-forte"
              disabled={ocupado}
              onClick={() =>
                void agir(
                  async () => {
                    const r = await fecharRecomprasApi(campeonatoId);
                    if (r.ok) setAvisos(r.avisos);
                    return r;
                  },
                  () => setConfirmando(false),
                )
              }
            >
              Sim, fechar e sortear
            </button>
            <button type="button" className="btn-leve" disabled={ocupado} onClick={() => setConfirmando(false)}>
              Voltar
            </button>
          </div>
        </div>
      )}

      {avisos.map((a) => (
        <p key={a} className="text-sm text-av-amarelo">
          {a}
        </p>
      ))}
      {msg && (
        <p role="alert" className="text-sm text-av-vermelho-claro">
          {msg}
        </p>
      )}
    </div>
  );
}
