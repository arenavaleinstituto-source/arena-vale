import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { lerCargo } from '@/lib/auth/cargo';
import { CabecalhoEquipe } from '@/components/painel/CabecalhoEquipe';
import { lerRegulamento } from '@/lib/campeonatos/regulamento';
import { MesaDoJogo, type JogoDelegado } from '@/components/delegado/MesaDoJogo';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mesa do Jogo | ARENA VALE', robots: { index: false, follow: false } };

export default async function DelegadoPage() {
  const supabase = await createClient();
  const { cargo, userId } = await lerCargo(supabase);
  if (!userId) redirect('/login?next=/delegado');
  if (cargo !== 'delegado' && cargo !== 'coordenador') redirect('/acesso-negado');

  let q = supabase
    .from('jogos')
    .select('id, campeonato_id, data, local, status, placar_casa, placar_visitante, nome_casa_custom, nome_visitante_custom, casa:times!jogos_time_casa_id_fkey(id, nome), fora:times!jogos_time_visitante_id_fkey(id, nome), campeonato:campeonatos(formato, modalidade, regulamento)')
    .order('data', { ascending: true });
  if (cargo === 'delegado') q = (q as typeof q).eq('delegado_id', userId).not('status', 'in', '("finalizado","cancelado","adiado")');
  const { data } = await q;
  type Linha = JogoDelegado & { campeonato: { formato: string | null; modalidade: string | null; regulamento: unknown } | null };
  const jogos: JogoDelegado[] = ((data ?? []) as unknown as Linha[]).map(({ campeonato: c, ...j }) => ({
    ...j,
    comGols: lerRegulamento(c?.regulamento, { formatoAntigo: c?.formato ?? null, modalidade: c?.modalidade ?? null }).tipo_placar === 'gols',
  }));

  return (
    <>
      <CabecalhoEquipe titulo="Mesa do Jogo" subtitulo="Placar ao vivo" />
      <main className="mx-auto w-full max-w-2xl px-4 py-6">
        <MesaDoJogo jogos={jogos} ehCoordenador={cargo === 'coordenador'} />
      </main>
    </>
  );
}
