'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { SorteioFeito } from '@/lib/campeonatos/sorteio';
import type { FormaDisputa } from '@/lib/campeonatos/tipos';
import type { TimeComEscudo } from './EscudoTime';
import { SorteioAoVivo } from './SorteioAoVivo';

const ESPERA_MS = 8000;

type Props = {
  campeonatoId: string;
  forma: FormaDisputa;
  sorteio: SorteioFeito | null;
  /** Grupos já nos jogos, de antes do sorteador: mostrados prontos, sem replay. */
  gruposProntos: Record<string, string[]>;
  /** O campeonato já tem jogos gerados (sorteio feito antes do sorteador, ou montado à mão). */
  jaTemJogos: boolean;
  times: Record<string, TimeComEscudo>;
};

/** Ordem A1, B1, A2, B2... que remonta grupos já prontos (para mostrar sem animação). */
function ordemDosGrupos(grupos: Record<string, string[]>): string[] {
  const letras = Object.keys(grupos).sort();
  const maior = Math.max(0, ...letras.map((l) => grupos[l].length));
  const r: string[] = [];
  for (let i = 0; i < maior; i++) for (const l of letras) if (grupos[l][i]) r.push(grupos[l][i]);
  return r;
}

/** Aba Sorteio da página do campeonato: espera o sorteio e mostra os times caindo nos grupos quando ele acontece. */
export function SorteioDoCampeonato({ campeonatoId, forma, sorteio, gruposProntos, jaTemJogos, times }: Props) {
  const router = useRouter();
  const caminho = usePathname();
  const [chegou, setChegou] = useState<SorteioFeito | null>(null);
  const esperando = !sorteio && !chegou && !jaTemJogos;

  useEffect(() => {
    if (!esperando) return;
    let vivo = true;
    const perguntar = async () => {
      try {
        const r = await fetch(`/api/campeonatos/${campeonatoId}/sorteio`, { cache: 'no-store' });
        const j = (await r.json()) as { feito?: boolean; ordem?: string[]; em?: string | null };
        if (vivo && j.feito && j.ordem?.length) setChegou({ ordem: j.ordem, em: j.em ?? null });
      } catch {
        // sem internet agora: tenta de novo na próxima volta
      }
    };
    const t = setInterval(perguntar, ESPERA_MS);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [esperando, campeonatoId]);

  if (chegou) {
    // No fim, a página se atualiza (jogos e classificação) e continua na aba Sorteio, com o resultado na tela.
    return (
      <SorteioAoVivo key={chegou.ordem.join()} forma={forma} ordem={chegou.ordem} times={times} em={chegou.em} tocar onFim={() => router.replace(`${caminho}?aba=sorteio`, { scroll: false })} />
    );
  }
  if (sorteio) return <SorteioAoVivo forma={forma} ordem={sorteio.ordem} times={times} em={sorteio.em} />;
  if (!esperando && forma.tipo === 'grupos_mata_mata' && Object.keys(gruposProntos).length) {
    return (
      <div className="grid gap-3">
        <p className="text-av-cinza">Os grupos deste campeonato foram definidos antes do sorteio ao vivo existir.</p>
        <SorteioAoVivo forma={forma} ordem={ordemDosGrupos(gruposProntos)} times={times} semReplay />
      </div>
    );
  }
  if (!esperando) return <p className="vazio">A chave deste campeonato já está montada: veja na aba Chave.</p>;
  return (
    <div className="sorteio-globo grid min-h-48 place-items-center gap-3 rounded-xl border border-av-linha p-6 text-center">
      <span className="sorteio-espera font-display text-2xl font-extrabold uppercase">Aguardando o sorteio</span>
      <p className="max-w-[48ch] text-av-cinza">
        Quando a organização fizer o sorteio, os times aparecem aqui, um a um, {forma.tipo === 'grupos_mata_mata' ? 'caindo em cada grupo' : 'formando os confrontos'}. Deixe esta página aberta para assistir ao vivo.
      </p>
    </div>
  );
}
