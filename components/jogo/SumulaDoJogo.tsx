'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { COLUNAS_SUMULA, type Sumula } from '@/lib/campeonatos/sumula';
import { CAMPO, ROTULO, TITULO_BLOCO } from '@/components/campeonatos/painel/estilos';
import { Assinaturas, SeloSumula } from './Assinaturas';

type Props = { jogoId: string; casa: string; fora: string; encerrado: boolean; ehCoordenacao: boolean };

/** Súmula no painel: salvar, pedir a assinatura dos capitães e validar (coordenação ou moderador do campeonato). */
export function SumulaDoJogo({ jogoId, casa, fora, encerrado, ehCoordenacao }: Props) {
  const [sumula, setSumula] = useState<Sumula | null | undefined>(undefined);
  const [arbitro, setArbitro] = useState('');
  const [obs, setObs] = useState('');
  const [msg, setMsg] = useState<{ texto: string; erro: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const ler = useCallback(async () => {
    const { data } = await createClient().from('sumulas').select(COLUNAS_SUMULA).eq('jogo_id', jogoId).maybeSingle();
    return (data as unknown as Sumula | null) ?? null;
  }, [jogoId]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const s = await ler();
      if (!vivo) return;
      setSumula(s);
      setArbitro(s?.arbitro_nome ?? '');
      setObs(s?.observacoes ?? '');
    })();
    return () => {
      vivo = false;
    };
  }, [ler]);

  async function chamar(funcao: string, args: Record<string, unknown>, ok: string) {
    setMsg(null);
    setOcupado(true);
    const { error } = await createClient().rpc(funcao, { p_jogo: jogoId, ...args });
    setOcupado(false);
    if (error) return setMsg({ texto: error.message, erro: true });
    setSumula(await ler());
    setMsg({ texto: ok, erro: false });
  }

  if (sumula === undefined) return <p className="text-sm text-av-cinza">Carregando a súmula…</p>;
  const status = sumula?.status ?? null;
  const completa = Boolean(sumula?.assinada_casa_em && sumula?.assinada_visitante_em);

  function salvar() {
    if (status && status !== 'rascunho' && !window.confirm('Salvar de novo apaga as assinaturas desta súmula. Continuar?')) return;
    void chamar('salvar_sumula', { p_arbitro: arbitro, p_observacoes: obs }, 'Súmula salva.');
  }

  function validar() {
    if (!completa && !window.confirm('Falta assinatura de capitão. Validar mesmo assim?')) return;
    void chamar('validar_sumula', { p_sem_assinaturas: !completa }, 'Súmula validada. Já aparece como oficial no site.');
  }

  return (
    <section aria-label="Súmula" className="grid gap-3 border-t border-av-linha pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className={TITULO_BLOCO}>Súmula</h4>
        {status && <SeloSumula status={status} />}
      </div>
      {status === 'contestada' && sumula?.motivo_contestacao && (
        <p className="rounded-2xl border border-av-vermelho/40 bg-av-vermelho/10 px-4 py-3 text-sm">
          <strong>Contestada pelo capitão:</strong> {sumula.motivo_contestacao}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={ROTULO}>
          Árbitro
          <input className={CAMPO} value={arbitro} maxLength={80} onChange={(e) => setArbitro(e.target.value)} />
        </label>
        <label className={ROTULO}>
          Observações
          <input className={CAMPO} value={obs} maxLength={500} onChange={(e) => setObs(e.target.value)} />
        </label>
      </div>
      {sumula && status !== 'rascunho' && <Assinaturas sumula={sumula} casa={casa} fora={fora} />}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-leve disabled:opacity-50" disabled={ocupado} onClick={salvar}>
          Salvar súmula
        </button>
        {sumula && encerrado && (status === 'rascunho' || status === 'contestada') && (
          <button
            type="button"
            className="btn-forte disabled:opacity-50"
            disabled={ocupado}
            onClick={() => void chamar('liberar_sumula', {}, 'Pronto: os dois capitães já podem assinar no painel deles.')}
          >
            Pedir assinaturas
          </button>
        )}
        {status === 'pendente_assinatura' && (completa || ehCoordenacao) && (
          <button type="button" className="btn-forte disabled:opacity-50" disabled={ocupado} onClick={validar}>
            Validar súmula
          </button>
        )}
        <a href={`/sumula/${jogoId}`} target="_blank" rel="noreferrer" className="btn-leve">
          Ver no site
        </a>
      </div>
      {!encerrado && <p className="text-xs text-av-cinza">As assinaturas são pedidas depois que o jogo é finalizado.</p>}
      {msg && (
        <p role={msg.erro ? 'alert' : 'status'} className={`text-sm ${msg.erro ? 'text-av-vermelho-claro' : 'text-emerald-300'}`}>
          {msg.texto}
        </p>
      )}
    </section>
  );
}
