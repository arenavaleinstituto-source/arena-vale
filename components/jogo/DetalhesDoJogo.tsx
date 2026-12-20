'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { impedeApagarJogo } from '@/lib/campeonatos/apagar-jogo';
import { GolsECartoes, type PropsGols } from './GolsECartoes';
import { SumulaDoJogo } from './SumulaDoJogo';

type Props = Omit<PropsGols, 'golDe'> & {
  encerrado: boolean;
  ehCoordenacao: boolean;
  /** Os jogos que podem depender deste (mesmo campeonato), para saber se dá para apagar. */
  jogo: Parameters<typeof impedeApagarJogo>[0];
  jogos: Parameters<typeof impedeApagarJogo>[1];
  onApagado: () => void | Promise<void>;
};

/** Rodapé do jogo no painel: abre gols, cartões e súmula, e apaga o jogo. */
export function DetalhesDoJogo({ encerrado, ehCoordenacao, jogo, jogos, onApagado, ...gols }: Props) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const comTimes = Boolean(gols.casa.id && gols.fora.id);

  async function apagar() {
    setErro('');
    const motivo = impedeApagarJogo(jogo, jogos);
    if (motivo) return setErro(motivo);
    if (!window.confirm(`Apagar o jogo ${gols.casa.nome} x ${gols.fora.nome}? O placar, os gols, os cartões e a súmula somem junto. Não dá para desfazer.`)) return;
    setOcupado(true);
    const { error } = await createClient().from('jogos').delete().eq('id', jogo.id);
    setOcupado(false);
    if (error) return setErro(`Não consegui apagar: ${error.message}`);
    await onApagado();
  }

  return (
    <div className="grid gap-4 border-t border-av-linha pt-4">
      <div className="flex flex-wrap gap-2">
        {comTimes && (
          <button type="button" className="btn-leve" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
            {aberto ? 'Fechar gols e súmula' : 'Gols, cartões e súmula'}
          </button>
        )}
        <button type="button" className="btn-leve disabled:opacity-50" disabled={ocupado} onClick={() => void apagar()}>
          Apagar jogo
        </button>
      </div>
      {erro && (
        <p role="alert" className="text-sm text-av-vermelho-claro">
          {erro}
        </p>
      )}
      {aberto && comTimes && (
        <>
          <GolsECartoes {...gols} />
          <SumulaDoJogo jogoId={jogo.id} casa={gols.casa.nome} fora={gols.fora.nome} encerrado={encerrado} ehCoordenacao={ehCoordenacao} />
        </>
      )}
    </div>
  );
}
