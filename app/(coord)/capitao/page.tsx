import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { lerCargo } from '@/lib/auth/cargo';
import { CabecalhoEquipe } from '@/components/painel/CabecalhoEquipe';
import { MinhaEquipe, type ConviteCapitao, type TimeDoCapitao } from '@/components/capitao/MinhaEquipe';
import { SumulasParaAssinar, type SumulaDoCapitao } from '@/components/capitao/SumulasParaAssinar';
import { COLUNAS_SUMULA, type Sumula } from '@/lib/campeonatos/sumula';
import { dataDoJogo } from '@/components/campeonatos/formatar';
import { COLUNAS_ELENCO, paraElenco } from '@/lib/atletas/elenco-campeonato';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Minha equipe | ARENA VALE', robots: { index: false, follow: false } };

/** Painel do capitão: cadastra a própria equipe e o elenco em cada campeonato convidado. */
export default async function CapitaoPage() {
  const supabase = await createClient();
  const { cargo, userId } = await lerCargo(supabase);
  if (!userId) redirect('/login?next=/capitao');
  if (cargo !== 'capitao' && cargo !== 'coordenador') redirect('/acesso-negado');

  const { data } = await supabase
    .from('time_capitaes')
    .select('campeonato_id, time_id, campeonatos(nome), times(id, nome, sigla, escudo_url, escudo_cor)')
    .eq('profile_id', userId);

  const convites: ConviteCapitao[] = await Promise.all(
    ((data ?? []) as Record<string, unknown>[])
      .filter((v) => v.campeonato_id)
      .map(async (v) => {
        const time = (v.times as TimeDoCapitao | null) ?? null;
        const campeonatoId = v.campeonato_id as string;
        const { data: inscricoes } = time
          ? await supabase.from('inscricoes').select('id, campeonato_id, status, campeonatos(nome), recusa:inscricao_recusas(motivo)').eq('time_id', time.id)
          : { data: [] };
        const lista = (inscricoes ?? []) as unknown as { id: string; campeonato_id: string; status: string; campeonatos: { nome?: string } | null; recusa: { motivo: string } | { motivo: string }[] | null }[];
        const inscricao = lista.find((i) => i.campeonato_id === campeonatoId) ?? null;
        const { data: elenco } = inscricao
          ? await supabase.from('inscricao_atletas').select(COLUNAS_ELENCO).eq('inscricao_id', inscricao.id)
          : { data: [] };
        const recusa = Array.isArray(inscricao?.recusa) ? inscricao.recusa[0] : inscricao?.recusa;
        return {
          campeonatoId,
          campeonatoNome: (v.campeonatos as { nome?: string } | null)?.nome ?? 'Campeonato',
          time,
          inscricaoId: inscricao?.id ?? null,
          situacao: inscricao?.status ?? null,
          motivoRecusa: recusa?.motivo ?? null,
          outrasInscricoes: lista.filter((i) => i.id !== inscricao?.id).map((i) => ({ id: i.id, campeonatoNome: i.campeonatos?.nome ?? 'Campeonato' })),
          elenco: paraElenco(elenco as unknown[] | null),
        };
      }),
  );

  // Súmulas dos jogos dos times deste capitão (o banco só devolve as dele).
  const meusTimes = new Map(convites.filter((c) => c.time).map((c) => [`${c.campeonatoId}:${c.time!.id}`, true]));
  const ids = [...new Set(convites.map((c) => c.time?.id).filter((x): x is string => !!x))];
  const lista = ids.join(',');
  const { data: linhas } = ids.length
    ? await supabase
        .from('jogos')
        .select(
          `id, campeonato_id, data, placar_casa, placar_visitante, time_casa_id, time_visitante_id, campeonato:campeonatos(nome), casa:times!jogos_time_casa_id_fkey(nome), fora:times!jogos_time_visitante_id_fkey(nome), sumulas!inner(${COLUNAS_SUMULA})`,
        )
        .or(`time_casa_id.in.(${lista}),time_visitante_id.in.(${lista})`)
        .order('data', { ascending: false })
    : { data: [] };
  type Linha = {
    id: string; campeonato_id: string; data: string | null; placar_casa: number | null; placar_visitante: number | null; time_casa_id: string; time_visitante_id: string;
    campeonato: { nome: string } | null; casa: { nome: string } | null; fora: { nome: string } | null; sumulas: Sumula | Sumula[];
  };
  const sumulas: SumulaDoCapitao[] = ((linhas ?? []) as unknown as Linha[]).flatMap((j) => {
    const s = Array.isArray(j.sumulas) ? j.sumulas[0] : j.sumulas;
    const souCasa = meusTimes.has(`${j.campeonato_id}:${j.time_casa_id}`);
    const souFora = meusTimes.has(`${j.campeonato_id}:${j.time_visitante_id}`);
    if (!s || s.status === 'rascunho' || (!souCasa && !souFora)) return [];
    return [
      {
        jogoId: j.id,
        campeonato: j.campeonato?.nome ?? '',
        casa: j.casa?.nome ?? 'Time da casa',
        fora: j.fora?.nome ?? 'Time visitante',
        placar: `${j.placar_casa ?? 0} x ${j.placar_visitante ?? 0}`,
        quando: dataDoJogo(j.data),
        jaAssinei: souCasa ? Boolean(s.assinada_casa_em) : Boolean(s.assinada_visitante_em),
        sumula: s,
      },
    ];
  });

  return (
    <>
      <CabecalhoEquipe titulo="Minha equipe" subtitulo="Área do capitão" />
      <main className="mx-auto w-full max-w-5xl gap-5 px-5 py-8 grid">
        <SumulasParaAssinar sumulas={sumulas} />
        <MinhaEquipe convites={convites} />
      </main>
    </>
  );
}
