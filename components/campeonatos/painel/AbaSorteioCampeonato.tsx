'use client';

import { useState } from 'react';
import { lerSorteio, precisaDeSorteio, type SorteioFeito } from '@/lib/campeonatos/sorteio';
import type { Regulamento, Sorteios } from '@/lib/campeonatos/tipos';
import { SorteioAoVivo } from '../SorteioAoVivo';
import { MontagemManual } from './MontagemManual';
import type { TimeInscrito } from './TimesDoCampeonato';
import { sortearChaves } from './api';

type Props = {
  campeonato: { id: string; visivel: boolean; regulamento: Regulamento; ordem_sorteio: Sorteios };
  times: TimeInscrito[];
  temJogos: boolean;
  /** Há resultado: nem a coordenação refaz o sorteio. */
  travada: boolean;
  ehCoordenacao: boolean;
  onMudou: () => void;
  onIrParaForma: () => void;
};

const AVISO = 'rounded-xl border px-4 py-3 text-sm';

/** Aba Sorteio do painel: o organizador sorteia os grupos (ou a chave) e todos assistem; vale o primeiro sorteio. */
export function AbaSorteioCampeonato({ campeonato, times, temJogos, travada, ehCoordenacao, onMudou, onIrParaForma }: Props) {
  const forma = campeonato.regulamento.forma;
  const [agora, setAgora] = useState<SorteioFeito | null>(null);
  const [tocando, setTocando] = useState(false);
  // O sorteio que acabou de ser feito vale até o painel recarregar os dados.
  const feito = agora ?? lerSorteio(campeonato.ordem_sorteio);
  const [cabecas, setCabecas] = useState<string[]>([]);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const mapa = Object.fromEntries(times.map((t) => [t.id, t]));

  async function sortear(refazer: boolean) {
    setErro('');
    const pergunta = refazer
      ? 'Refazer o sorteio? Os jogos que ainda não foram disputados serão gerados de novo com o novo sorteio.'
      : `Fazer o sorteio agora, com ${times.length} times? O primeiro sorteio é o que vale.`;
    if (!window.confirm(pergunta)) return;
    setOcupado(true);
    const r = await sortearChaves(campeonato.id, { cabecas, refazer });
    setOcupado(false);
    if (!r.ok) return setErro(r.erro);
    setAgora({ ordem: r.ordem, em: r.em });
    setTocando(true);
  }

  if (agora && tocando) {
    return (
      <SorteioAoVivo
        key={agora.ordem.join()}
        forma={forma}
        ordem={agora.ordem}
        times={mapa}
        em={agora.em}
        tocar
        onFim={() => {
          setTocando(false);
          onMudou();
        }}
      />
    );
  }

  if (!precisaDeSorteio(forma) && !feito) {
    return (
      <div className="grid gap-3">
        <p className="text-av-cinza">A forma de disputa deste campeonato não tem sorteio. Para o site sortear, escolha grupos sorteados ou mata-mata com chave sorteada.</p>
        <button type="button" className="btn-leve w-fit" onClick={onIrParaForma}>
          Ir para Forma de disputa
        </button>
      </div>
    );
  }

  const refazer = ehCoordenacao && !travada && (
    <div className="grid gap-2 border-t border-av-linha pt-4">
      <p className="text-sm text-av-cinza">Só a coordenação vê este botão. Use apenas se o sorteio precisar mesmo ser refeito (por exemplo, um time saiu).</p>
      <button type="button" className="btn-leve w-fit" disabled={ocupado} onClick={() => sortear(true)}>
        Refazer sorteio
      </button>
    </div>
  );

  if (feito) {
    return (
      <div className="grid gap-5">
        <SorteioAoVivo forma={forma} ordem={feito.ordem} times={mapa} em={feito.em} />
        {erro && <p role="alert" className="text-sm text-av-vermelho-claro">{erro}</p>}
        {refazer}
      </div>
    );
  }

  if (temJogos) {
    return (
      <div className="grid gap-4">
        <p className="text-av-cinza">Os {forma.tipo === 'grupos_mata_mata' ? 'grupos' : 'confrontos'} deste campeonato já foram definidos antes do sorteio ao vivo existir. Veja na aba Jogos.</p>
        {erro && <p role="alert" className="text-sm text-av-vermelho-claro">{erro}</p>}
        {refazer}
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <h3 className="font-display text-xl font-extrabold uppercase">Sorteio das chaves</h3>
        <p className="text-av-cinza">
          O site sorteia {forma.tipo === 'grupos_mata_mata' ? `os ${times.length} times em ${forma.grupos} grupos` : `os confrontos entre os ${times.length} times`} e já gera os jogos. Quem estiver com a página do
          campeonato aberta assiste aos times caindo, um a um.
        </p>
      </div>

      <p className={`${AVISO} border-av-vermelho/50 bg-av-vermelho/10`}>
        <strong>Vale o primeiro sorteio.</strong> Depois de sortear, só a coordenação da ARENA VALE pode refazer. Confira os times antes.
      </p>
      {!campeonato.visivel && (
        <p className={`${AVISO} border-av-amarelo/40 bg-av-amarelo/10 text-av-amarelo`}>
          O campeonato ainda não está liberado no site: o público não vai conseguir assistir ao vivo. Se quiser plateia, peça a liberação à ARENA VALE antes de sortear.
        </p>
      )}

      <div className="grid gap-2">
        <span className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-cinza">Times no sorteio ({times.length})</span>
        <ul className="flex flex-wrap gap-2">
          {times.map((t) => (
            <li key={t.id} className="rounded-full border border-av-linha px-3 py-1 text-sm">
              {t.nome}
            </li>
          ))}
        </ul>
      </div>

      <MontagemManual forma={forma} times={times} grupos={{}} sementes={cabecas} onGrupos={() => {}} onSementes={setCabecas} />

      {times.length < 2 ? (
        <p className="text-av-cinza">Inscreva pelo menos 2 times na aba Times para sortear.</p>
      ) : (
        <button type="button" className="btn-forte w-fit" disabled={ocupado} onClick={() => sortear(false)}>
          {ocupado ? 'Sorteando…' : 'Sortear agora'}
        </button>
      )}
      {erro && <p role="alert" className="text-sm text-av-vermelho-claro">{erro}</p>}
    </div>
  );
}
