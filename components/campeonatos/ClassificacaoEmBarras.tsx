import type { CSSProperties } from 'react';
import type { LinhaTabela } from '@/lib/campeonatos/classificacao';
import type { TimeDaPagina } from '@/lib/campeonatos/busca';
import type { TipoPlacar } from '@/lib/campeonatos/tipos';
import { EscudoTime } from './EscudoTime';

type Props = { titulo?: string; linhas: LinhaTabela[]; times: Record<string, TimeDaPagina>; tipoPlacar: TipoPlacar; classificam: number };

const fmtMedia = (pro: number, contra: number) => (contra === 0 ? (pro > 0 ? '∞' : '0') : (pro / contra).toFixed(2));

/**
 * Classificação com uma barra de aproveitamento por equipe (ideia tirada do
 * modelo "Leaderboard Table" do 21st.dev, refeita para o Arena Vale).
 * As barras crescem da esquerda ao abrir a aba, uma depois da outra; com o
 * mouse em cima de uma linha, as outras ficam apagadas. Sem movimento para
 * quem pede menos movimento (regras em app/midia.css, prefixo .cb-).
 * No celular ficam #, Time (com a barra embaixo do nome), P, J e Saldo.
 */
export function ClassificacaoEmBarras({ titulo, linhas, times, tipoPlacar, classificam }: Props) {
  const sets = tipoPlacar === 'sets';
  const unidade = tipoPlacar === 'gols' ? 'Gols' : tipoPlacar === 'sets' ? 'Sets' : 'Cestas';
  const pendente = linhas.some((l) => l.aguardando_sorteio);
  const soNoComputador = 'hidden sm:table-cell';
  return (
    <div className="grid gap-2">
      {titulo && <h3 className="font-display text-xl font-extrabold uppercase">{titulo}</h3>}
      <div className="rounded-xl border border-av-linha">
        <table className="cb-tabela w-full table-fixed text-sm tabular-nums">
          <caption className="sr-only">{titulo ? `Classificação: ${titulo}` : 'Classificação'}</caption>
          <thead className="bg-av-grafite font-rotulo text-xs uppercase tracking-wider text-av-cinza">
            <tr>
              <th scope="col" className="w-9 py-2 pl-3 pr-1 text-left">#</th>
              <th scope="col" className="px-2 py-2 text-left">Time</th>
              <th scope="col" className={`w-[30%] px-2 py-2 text-left ${soNoComputador}`} title="Pontos ganhos sobre os pontos possíveis">Aproveitamento</th>
              <th scope="col" className="w-10 px-1 py-2 sm:w-12" title="Pontos">P</th>
              <th scope="col" className="w-9 px-1 py-2 sm:w-12" title="Jogos">J</th>
              <th scope="col" className={`w-12 px-1 py-2 sm:w-14 ${soNoComputador}`} title="Vitórias">V</th>
              {tipoPlacar === 'gols' && <th scope="col" className={`w-12 px-1 py-2 sm:w-14 ${soNoComputador}`} title="Empates">E</th>}
              <th scope="col" className={`w-12 px-1 py-2 sm:w-14 ${soNoComputador}`} title="Derrotas">D</th>
              <th scope="col" className={`w-12 px-1 py-2 sm:w-14 ${soNoComputador}`} title={`${unidade} pró`}>{sets ? 'SP' : 'Pró'}</th>
              <th scope="col" className={`w-12 px-1 py-2 sm:w-14 ${soNoComputador}`} title={`${unidade} contra`}>{sets ? 'SC' : 'Contra'}</th>
              <th scope="col" className="w-11 py-2 pl-1 pr-3 sm:w-14" title="Saldo">SG</th>
              {sets && <th scope="col" className={`w-12 px-1 py-2 sm:w-14 ${soNoComputador}`} title="Média de sets">Média</th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => {
              const t = times[l.time_id] ?? { nome: 'Time', sigla: null, escudo_url: null, escudo_cor: null };
              const classifica = l.posicao <= classificam;
              const pct = Math.round(Math.min(1, Math.max(0, l.aproveitamento)) * 100);
              const barra = (
                <span className="flex items-center gap-2">
                  <span className="cb-trilho relative h-2.5 min-w-10 flex-1 overflow-hidden rounded-full bg-av-linha" aria-hidden="true">
                    <span className={`cb-barra absolute inset-y-0 left-0 rounded-full ${classifica ? 'bg-av-vermelho' : 'bg-av-cinza/60'}`} style={{ width: `${pct}%` }} />
                  </span>
                  <span className="cb-numero w-9 shrink-0 text-right text-xs text-av-cinza">
                    {pct}%<span className="sr-only"> de aproveitamento</span>
                  </span>
                </span>
              );
              return (
                <tr key={l.time_id} className="cb-linha border-t border-av-linha" style={{ '--cb-atraso': `${i * 55}ms` } as CSSProperties}>
                  <td className={`py-2.5 pl-3 pr-1 font-display font-extrabold ${classifica ? 'text-av-vermelho' : 'text-av-cinza'}`}>{l.posicao}</td>
                  <td className="overflow-hidden px-2 py-2.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <EscudoTime time={t} tamanho={24} />
                      <span className="truncate font-bold">{t.nome}</span>
                      {l.aguardando_sorteio && <span className="text-av-amarelo" aria-hidden="true">*</span>}
                    </span>
                    {/* no celular a barra fica embaixo do nome */}
                    <span className="mt-1.5 block pl-8 sm:hidden">{barra}</span>
                  </td>
                  <td className={`px-2 py-2.5 ${soNoComputador}`}>{barra}</td>
                  <td className="px-1 py-2.5 text-center font-display font-extrabold">{l.pontos}</td>
                  <td className="px-1 py-2.5 text-center">{l.jogos}</td>
                  <td className={`px-1 py-2.5 text-center ${soNoComputador}`}>{l.vitorias}</td>
                  {tipoPlacar === 'gols' && <td className={`px-1 py-2.5 text-center ${soNoComputador}`}>{l.empates}</td>}
                  <td className={`px-1 py-2.5 text-center ${soNoComputador}`}>{l.derrotas}</td>
                  <td className={`px-1 py-2.5 text-center ${soNoComputador}`}>{l.pro}</td>
                  <td className={`px-1 py-2.5 text-center ${soNoComputador}`}>{l.contra}</td>
                  <td className="py-2.5 pl-1 pr-3 text-center">{l.saldo}</td>
                  {sets && <td className={`px-1 py-2.5 text-center ${soNoComputador}`}>{fmtMedia(l.sets_pro, l.sets_contra)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {(classificam > 0 || pendente) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-av-cinza">
          {classificam > 0 && (
            <span>
              <span className="mr-1.5 inline-block h-2 w-4 rounded-full bg-av-vermelho align-middle" aria-hidden="true" />
              Zona de classificação
            </span>
          )}
          {pendente && <span className="text-av-amarelo">* Empate, aguardando sorteio</span>}
        </p>
      )}
    </div>
  );
}
