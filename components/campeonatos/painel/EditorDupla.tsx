'use client';

import type { FormaDisputa, TipoPlacar } from '@/lib/campeonatos/tipos';
import { MIN_TIMES, rodadaPadraoDaRecompra, rodadasPossiveisDaRecompra } from '@/lib/campeonatos/dupla';
import { CAIXA, CAMPO, CAMPO_CURTO, ROTULO, TITULO_BLOCO } from './estilos';

type Dupla = Extract<FormaDisputa, { tipo: 'dupla_eliminacao' }>;
type Props = { valor: Dupla; tipoPlacar: TipoPlacar; quantosTimes?: number; onChange: (f: Dupla) => void };

/** Opções do torneio em dupla eliminação: desempate de cada jogo e a recompra. */
export function EditorDupla({ valor, tipoPlacar, quantosTimes, onChange }: Props) {
  const n = Math.max(quantosTimes ?? MIN_TIMES, MIN_TIMES);
  const muda = (p: Partial<Dupla>) => onChange({ ...valor, ...p });
  const des = (p: Partial<Dupla['desempate']>) => muda({ desempate: { ...valor.desempate, ...p } });
  const recompra = valor.recompra;
  // Só rodadas com jogos, antes da final dos perdedores (a escolhida antes continua na lista).
  const rodadas = [...new Set([...rodadasPossiveisDaRecompra(n), ...(recompra ? [recompra.ate_rodada] : [])])].sort((a, b) => a - b);

  return (
    <div className="grid gap-4">
      <div className="grid gap-1 rounded-xl border border-av-vermelho/50 bg-av-vermelho/10 px-4 py-3">
        <span className={TITULO_BLOCO}>Dupla eliminação</span>
        <p className="text-sm text-av-cinza">
          Quem perde a primeira vai para a chave dos perdedores; quem perde duas está fora. O campeão da chave principal enfrenta o campeão da chave dos perdedores na Final.
        </p>
      </div>

      <fieldset className="grid gap-3 rounded-xl border border-av-linha p-4">
        <legend className={`px-2 ${TITULO_BLOCO}`}>Empate</legend>
        {tipoPlacar === 'gols' && (
          <>
            <label className={CAIXA}>
              <input type="checkbox" checked={valor.desempate.prorrogacao} onChange={(e) => des({ prorrogacao: e.target.checked })} />
              Prorrogação no jogo único
            </label>
            <p className="text-sm text-av-cinza">Se continuar empatado, a vaga sai nos pênaltis.</p>
          </>
        )}
        {tipoPlacar === 'sets' && (
          <label className={ROTULO}>
            Melhor de
            <select className={CAMPO} value={valor.sets_melhor_de} onChange={(e) => muda({ sets_melhor_de: Number(e.target.value) === 5 ? 5 : 3 })}>
              <option value={3}>3 sets</option>
              <option value={5}>5 sets</option>
            </select>
          </label>
        )}
        {tipoPlacar === 'cestas' && <p className="text-sm text-av-cinza">No basquete não há empate: a prorrogação entra no placar.</p>}
      </fieldset>

      <fieldset className="grid gap-3 rounded-xl border border-av-linha p-4">
        <legend className={`px-2 ${TITULO_BLOCO}`}>Recompra</legend>
        <label className={CAIXA}>
          <input
            type="checkbox"
            checked={recompra != null}
            onChange={(e) => muda({ recompra: e.target.checked ? { valor: 0, ate_rodada: rodadaPadraoDaRecompra(n) } : null })}
          />
          Permitir recompra
        </label>
        <p className="text-sm text-av-cinza">
          Quem cai cedo na chave dos perdedores pode pagar para voltar. As vagas são sorteadas na Repescagem, sem repetir quem eliminou o time.
        </p>
        {recompra && (
          <div className="flex flex-wrap gap-4">
            <label className={ROTULO}>
              Valor da recompra (R$)
              <input
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                className={CAMPO_CURTO}
                value={recompra.valor > 0 ? recompra.valor : ''}
                onChange={(e) => muda({ recompra: { ...recompra, valor: Math.max(0, Number(e.target.value) || 0) } })}
              />
            </label>
            <label className={ROTULO}>
              A recompra vale até
              <select className={CAMPO} value={recompra.ate_rodada} onChange={(e) => muda({ recompra: { ...recompra, ate_rodada: Number(e.target.value) } })}>
                {rodadas.map((r) => (
                  <option key={r} value={r}>
                    Até a Rodada {r} dos perdedores
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </fieldset>
    </div>
  );
}
