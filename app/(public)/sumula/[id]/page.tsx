import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { buscarElenco } from '@/lib/atletas/elenco';
import { COLUNAS_EVENTO, descreverEvento, type EventoJogo } from '@/lib/campeonatos/artilharia';
import { COLUNAS_SUMULA, quandoFoi, type Sumula } from '@/lib/campeonatos/sumula';
import { TopoPagina } from '@/components/midia/TopoPagina';
import { ElencoEquipe } from '@/components/atletas/ElencoEquipe';
import { EscudoTime } from '@/components/campeonatos/EscudoTime';
import { dataDoJogo } from '@/components/campeonatos/formatar';
import { Assinaturas, SeloSumula } from '@/components/jogo/Assinaturas';
import { Marca } from '@/components/jogo/GolsECartoes';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Súmula | ARENA VALE' };

type Time = { nome: string; sigla: string | null; escudo_url: string | null; escudo_cor: string | null };
type Jogo = {
  id: string;
  fase: string | null;
  rodada: number | null;
  data: string | null;
  local: string | null;
  status: string;
  placar_casa: number | null;
  placar_visitante: number | null;
  penaltis_casa: number | null;
  penaltis_visitante: number | null;
  arbitro: string | null;
  time_casa_id: string | null;
  time_visitante_id: string | null;
  casa: Time | null;
  fora: Time | null;
  campeonato: { nome: string; ano: number } | null;
};

const TITULO = 'font-display text-2xl font-extrabold uppercase';
const SEM_ESCUDO = { sigla: null, escudo_url: null, escudo_cor: null };

/**
 * Súmula pública de um jogo: o `[id]` é o ID do JOGO (é o que o QR Code aponta).
 * O banco só mostra a súmula validada ao público; a equipe vê também as que estão em andamento.
 */
export default async function SumulaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from('jogos')
    .select(
      `id, fase, rodada, data, local, status, placar_casa, placar_visitante, penaltis_casa, penaltis_visitante, arbitro, time_casa_id, time_visitante_id,
       casa:times!time_casa_id(nome, sigla, escudo_url, escudo_cor), fora:times!time_visitante_id(nome, sigla, escudo_url, escudo_cor), campeonato:campeonatos(nome, ano)`,
    )
    .eq('id', id)
    .maybeSingle();
  const jogo = data as unknown as Jogo | null;

  if (!jogo) {
    return (
      <main className="w-full overflow-x-clip bg-av-preto text-av-branco">
        <TopoPagina chapeu="Súmula" titulo="Súmula não encontrada" subtitulo="Não existe um jogo para o código informado. Confira o QR Code." />
        <div className="mx-auto w-fit px-5 py-10">
          <Link href="/sumula" className="btn-forte">
            Ver todas as súmulas
          </Link>
        </div>
      </main>
    );
  }

  const [{ data: linha }, { data: linhasEventos }, elencoCasa, elencoFora] = await Promise.all([
    supabase.from('sumulas').select(COLUNAS_SUMULA).eq('jogo_id', id).maybeSingle(),
    supabase.from('eventos_jogo').select(COLUNAS_EVENTO).eq('jogo_id', id).in('tipo', ['gol', 'cartao_amarelo', 'cartao_vermelho']).order('created_at'),
    jogo.time_casa_id ? buscarElenco(jogo.time_casa_id) : [],
    jogo.time_visitante_id ? buscarElenco(jogo.time_visitante_id) : [],
  ]);
  const sumula = linha as unknown as Sumula | null;
  const eventos = (linhasEventos ?? []) as EventoJogo[];
  const casa = jogo.casa ?? { nome: 'A definir', ...SEM_ESCUDO };
  const fora = jogo.fora ?? { nome: 'A definir', ...SEM_ESCUDO };
  const comecou = jogo.status === 'finalizado' || jogo.status === 'ao_vivo';
  const penaltis = jogo.penaltis_casa != null && jogo.penaltis_visitante != null ? `Pênaltis: ${jogo.penaltis_casa} x ${jogo.penaltis_visitante}` : null;

  const dados = [
    { rotulo: 'Campeonato', valor: jogo.campeonato?.nome ?? '-' },
    { rotulo: 'Fase', valor: (jogo.fase ?? '-').replace(/_/g, ' ') },
    { rotulo: 'Rodada', valor: jogo.rodada ? `${jogo.rodada}ª` : '-' },
    { rotulo: 'Local', valor: jogo.local ?? '-' },
    { rotulo: 'Data', valor: dataDoJogo(jogo.data) },
    { rotulo: 'Árbitro', valor: sumula?.arbitro_nome ?? jogo.arbitro ?? '-' },
  ];

  return (
    <main className="w-full overflow-x-clip bg-av-preto text-av-branco">
      <TopoPagina chapeu={jogo.campeonato?.nome ?? 'Jogo'} titulo="Súmula" />
      <div className="mx-auto grid w-full max-w-5xl gap-5 px-5 py-10">
        <section className="panel grid justify-items-center gap-6" aria-label="Placar">
          {sumula ? (
            <SeloSumula status={sumula.status} />
          ) : (
            <span className="rounded-full border border-av-linha px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider text-av-cinza">Em preparação</span>
          )}
          <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-4 text-center">
            <div className="grid min-w-0 justify-items-center gap-3">
              <EscudoTime time={casa} tamanho={96} />
              <strong className="break-words text-sm uppercase sm:text-base">{casa.nome}</strong>
            </div>
            <div className="grid gap-2">
              <span className="whitespace-nowrap font-display text-4xl font-extrabold tabular-nums sm:text-6xl">{comecou ? `${jogo.placar_casa ?? 0} x ${jogo.placar_visitante ?? 0}` : 'x'}</span>
              {penaltis && <small className="text-xs text-av-cinza">{penaltis}</small>}
            </div>
            <div className="grid min-w-0 justify-items-center gap-3">
              <EscudoTime time={fora} tamanho={96} />
              <strong className="break-words text-sm uppercase sm:text-base">{fora.nome}</strong>
            </div>
          </div>
        </section>

        <section className="panel grid gap-4" aria-label="Dados da partida">
          <h2 className={TITULO}>Dados da partida</h2>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {dados.map((d) => (
              <div key={d.rotulo} className="rounded-2xl border border-av-linha bg-av-preto px-4 py-3">
                <dt className="text-xs text-av-cinza">{d.rotulo}</dt>
                <dd className="mt-1 text-sm font-bold">{d.valor}</dd>
              </div>
            ))}
          </dl>
        </section>

        {eventos.length > 0 && (
          <section className="panel grid gap-4" aria-label="Gols e cartões">
            <h2 className={TITULO}>Gols e cartões</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              {[
                { time: casa.nome, id: jogo.time_casa_id },
                { time: fora.nome, id: jogo.time_visitante_id },
              ].map((l, i) => {
                const doTime = eventos.filter((e) => e.time_id === l.id);
                return (
                  <div key={i} className="grid content-start gap-2">
                    <strong className="text-sm text-av-cinza">{l.time}</strong>
                    {doTime.length === 0 && <span className="text-sm text-av-cinza">-</span>}
                    <ul className="grid gap-2">
                      {doTime.map((e) => (
                        <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-av-linha bg-av-preto px-4 py-2 text-sm">
                          <Marca tipo={e.tipo} />
                          <span className="min-w-0 truncate">{descreverEvento(e)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="panel grid gap-4" aria-label="Assinaturas">
          <h2 className={TITULO}>Assinaturas</h2>
          {sumula && sumula.status !== 'rascunho' ? (
            <Assinaturas sumula={sumula} casa={casa.nome} fora={fora.nome} />
          ) : (
            <p className="text-sm text-av-cinza">A súmula aparece aqui depois de validada pela coordenação.</p>
          )}
          {sumula?.observacoes && (
            <p className="rounded-2xl border border-av-linha bg-av-preto px-4 py-3 text-sm">
              <span className="block text-xs text-av-cinza">Observações</span>
              {sumula.observacoes}
            </p>
          )}
        </section>

        {/* Pedido do dono: atletas com o CPF mascarado. */}
        <section className="panel grid gap-4" aria-label="Elencos">
          <h2 className={TITULO}>Elencos</h2>
          <div className="grid gap-8 lg:grid-cols-2">
            {[
              { lado: 'casa', nome: casa.nome, atletas: elencoCasa },
              { lado: 'fora', nome: fora.nome, atletas: elencoFora },
            ].map((eq) => (
              <div key={eq.lado} className="grid content-start gap-3">
                <strong className="font-display text-lg uppercase">{eq.nome}</strong>
                <ElencoEquipe atletas={eq.atletas} />
              </div>
            ))}
          </div>
        </section>

        {sumula?.status === 'validada' && (
          <section className="panel grid gap-3" aria-label="Código de conferência">
            <h2 className={TITULO}>Código de conferência</h2>
            <p className="text-sm text-av-cinza">
              Se o placar, os gols ou as assinaturas mudarem, este código muda.{sumula.validada_em ? ` Validada em ${quandoFoi(sumula.validada_em)}.` : ''}
            </p>
            <code className="block break-all rounded-2xl border border-av-linha bg-av-preto px-4 py-3 text-xs text-av-cinza">{sumula.hash_conteudo}</code>
          </section>
        )}
      </div>
    </main>
  );
}
