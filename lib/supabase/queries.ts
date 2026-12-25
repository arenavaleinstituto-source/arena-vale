// Helpers de query — todas usam o client SSR
import { createClient } from './server';
import { COLUNAS_PATROCINADOR } from '@/lib/midia/patrocinador-colunas';
import type { Campeonato, Time, Jogo, Sumula, Patrocinador, Inscricao } from './types';

// Dashboard do coordenador
export async function getDashboardStats() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Não autenticado');
  const { data: staff } = await supabase.rpc('is_staff');
  if (staff !== true) throw new Error('Sem permissão');

  const [insc, pedidos, campeonatos, times, jogos] = await Promise.all([
    supabase.from('inscricoes').select('id', { count: 'exact', head: true }).eq('status', 'pendente'),
    supabase.from('solicitacoes_inscricao').select('id', { count: 'exact', head: true }).eq('status', 'pendente'),
    supabase.from('campeonatos').select('id', { count: 'exact', head: true }),
    supabase.from('times').select('id', { count: 'exact', head: true }),
    supabase.from('jogos').select('id', { count: 'exact', head: true }),
  ]);

  return {
    inscricoes_pendentes: (insc.count ?? 0) + (pedidos.count ?? 0),
    campeonatos: campeonatos.count ?? 0,
    equipes: times.count ?? 0,
    jogos: jogos.count ?? 0,
  };
}

export async function getCampeonatos() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('campeonatos')
    .select('*')
    .order('ano', { ascending: false })
    .order('nome');
  if (error) throw error;
  return data as Campeonato[];
}

export async function getTimes() {
  const supabase = await createClient();
  const { data, error } = await supabase.from('times').select('*').order('nome');
  if (error) throw error;
  return data as Time[];
}

export async function getJogos({ status, campeonatoId }: { status?: string; campeonatoId?: string } = {}) {
  const supabase = await createClient();
  let q = supabase
    .from('jogos')
    .select(`
      *,
      time_casa:times!time_casa_id(id, nome, sigla, escudo_cor),
      time_visitante:times!time_visitante_id(id, nome, sigla, escudo_cor),
      campeonato:campeonatos(id, nome)
    `)
    .order('data', { ascending: false });
  if (status) q = q.eq('status', status);
  if (campeonatoId) q = q.eq('campeonato_id', campeonatoId);
  const { data, error } = await q.limit(50);
  if (error) throw error;
  return data;
}

export async function getClassificacao(campeonatoId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('v_classificacao')
    .select('*')
    .eq('campeonato_id', campeonatoId)
    .order('pontos', { ascending: false })
    .order('gols_pro', { ascending: false });
  if (error) throw error;
  return data;
}

/** Todos os patrocinadores com o valor, para o painel: só a coordenação pode ler o valor (0034). */
export async function getPatrocinadores() {
  const supabase = await createClient();
  const [lista, valores] = await Promise.all([
    supabase.from('patrocinadores').select(COLUNAS_PATROCINADOR),
    supabase.rpc('valores_dos_patrocinadores'),
  ]);
  if (lista.error) throw lista.error;
  if (valores.error) throw valores.error;
  const porId = new Map((valores.data as { id: string; valor_mensal: number }[]).map((v) => [v.id, Number(v.valor_mensal)]));
  return (lista.data as unknown as Patrocinador[])
    .map((p) => ({ ...p, valor_mensal: porId.get(p.id) ?? 0 }))
    .sort((a, b) => b.valor_mensal - a.valor_mensal);
}

export async function getAtletasDestaque() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('atletas_destaque')
    .select('*')
    .eq('ativo', true)
    .order('ordem', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) throw error;

  return data || [];
}

export async function getInscricoes(status?: Inscricao['status']) {
  const supabase = await createClient();
  let q = supabase
    .from('inscricoes')
    .select(`
      *,
      time:times(id, nome, sigla),
      campeonato:campeonatos(id, nome, ano)
    `)
    .order('submitted_at', { ascending: false });
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

export async function approveInscricao(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('inscricoes')
    .update({
      status: 'aprovada',
      approved_at: new Date().toISOString(),
      approved_by: (await supabase.auth.getUser()).data.user?.id,
    })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function getSumula(jogoId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sumulas')
    .select(`
      *,
      jogo:jogos(
        *,
        time_casa:times!time_casa_id(nome, sigla, escudo_cor),
        time_visitante:times!time_visitante_id(nome, sigla, escudo_cor)
      )
    `)
    .eq('jogo_id', jogoId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function upsertSumula(jogoId: string, content: Omit<Sumula, 'id' | 'jogo_id' | 'created_at'>) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sumulas')
    .upsert(
      { jogo_id: jogoId, ...content },
      { onConflict: 'jogo_id' }
    )
    .select()
    .single();
  if (error) throw error;
  return data;
}

