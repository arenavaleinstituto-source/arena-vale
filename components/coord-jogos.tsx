'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { recalcularVagas } from '@/components/campeonatos/painel/api';
import { AgendaTransmissoes } from '@/components/painel/AgendaTransmissoes';
import { mapearConfig } from '@/lib/midia/config-padrao';
import { lerRegulamento } from '@/lib/campeonatos/regulamento';
import { CAMPO, ROTULO } from '@/components/campeonatos/painel/estilos';
import { DetalhesDoJogo } from '@/components/jogo/DetalhesDoJogo';

const SITUACAO: Record<string, string> = { agendado: 'Agendado', ao_vivo: 'Ao vivo', finalizado: 'Finalizado', cancelado: 'Cancelado', adiado: 'Adiado' };

/** `transmissoes` vem como objeto único (jogo_id é único) ou lista, conforme a consulta. */
function temTransmissao(t: unknown): boolean {
  return Array.isArray(t) ? t.length > 0 : Boolean(t);
}

export function CoordJogos() {
  const supabase = createClient();

  const [jogos, setJogos] = useState<any[]>([]);
  const [times, setTimes] = useState<any[]>([]);
  const [campeonatos, setCampeonatos] = useState<any[]>([]);
  const [delegados, setDelegados] = useState<{ id: string; full_name: string | null; email: string | null }[]>([]);
  const [mensagem, setMensagem] = useState('');
  const [salvando, setSalvando] = useState(false);

  const [campeonatoId, setCampeonatoId] = useState('');
  const [timeCasaId, setTimeCasaId] = useState('');
  const [timeVisitanteId, setTimeVisitanteId] = useState('');
  const [data, setData] = useState('');
  const [local, setLocal] = useState('');
  const [delegadoId, setDelegadoId] = useState('');
  const [comTransmissao, setComTransmissao] = useState(false);

  useEffect(() => {
    carregar();
  }, []);

  async function carregar() {
    const [{ data: jogosData }, { data: timesData }, { data: campeonatosData }, { data: delegadosData }] =
      await Promise.all([
        supabase.from('jogos').select('*, delegado_id, transmissoes(id)').order('data', { ascending: true }),
        supabase.from('times').select('id, nome').order('nome'),
        supabase.from('campeonatos').select('id, nome, formato, modalidade, regulamento').order('nome'),
        supabase.from('profiles').select('id, full_name, email').eq('role', 'delegado').order('full_name'),
      ]);

    setJogos(jogosData || []);
    setTimes(timesData || []);
    setCampeonatos(campeonatosData || []);
    setDelegados((delegadosData as typeof delegados) || []);
  }

  function nomeTime(id: string | null) {
    if (!id) return 'A definir';
    return times.find((time) => time.id === id)?.nome || 'Time';
  }

  /** Vôlei e basquete não têm autor de gol: ali só os cartões são registrados. */
  function ehDeGols(campeonatoId: string | null) {
    const c = campeonatos.find((x) => x.id === campeonatoId);
    return lerRegulamento(c?.regulamento, { formatoAntigo: c?.formato ?? null, modalidade: c?.modalidade ?? null }).tipo_placar === 'gols';
  }

  async function aoApagar(jogo: any) {
    setMensagem('Jogo apagado.');
    if (jogo.campeonato_id) await recalcularVagas(jogo.campeonato_id);
    await carregar();
  }

  /** Link do canal para a linha de `transmissoes` (o player do site segue o canal do YouTube). */
  async function linkDoCanal(): Promise<string> {
    const { data: cfg } = await supabase.from('site_config').select('*').eq('id', 'main').maybeSingle();
    return `https://www.youtube.com/${mapearConfig(cfg as Record<string, unknown> | null).youtubeHandle}`;
  }

  /** Liga ou desliga a transmissão de um jogo de campeonato (tabela `transmissoes`). */
  async function marcarTransmissao(jogoId: string, ligar: boolean): Promise<boolean> {
    const { error } = ligar
      ? await supabase.from('transmissoes').insert({ jogo_id: jogoId, plataforma: 'youtube', url: await linkDoCanal() })
      : await supabase.from('transmissoes').delete().eq('jogo_id', jogoId);
    if (error) {
      setMensagem(`Erro: ${error.message}`);
      return false;
    }
    setJogos((prev) => prev.map((j) => (j.id === jogoId ? { ...j, transmissoes: ligar ? { id: 'nova' } : null } : j)));
    return true;
  }

  async function criarJogo() {
    if (!campeonatoId || !timeCasaId || !timeVisitanteId || !data) {
      setMensagem('Preencha campeonato, times e data.');
      return;
    }

    if (timeCasaId === timeVisitanteId) {
      setMensagem('Selecione dois times diferentes.');
      return;
    }

    setSalvando(true);
    setMensagem('');

    const { data: criado, error } = await supabase.from('jogos').insert({
      campeonato_id: campeonatoId,
      time_casa_id: timeCasaId,
      time_visitante_id: timeVisitanteId,
      // A coluna guarda o horário de Brasília, sem fuso: vai como foi digitado.
      data: `${data}:00`,
      local: local || null,
      delegado_id: delegadoId || null,
      placar_casa: 0,
      placar_visitante: 0,
      status: 'agendado',
    }).select('id').single();

    if (!error && comTransmissao && criado) {
      const { error: errT } = await supabase.from('transmissoes').insert({ jogo_id: (criado as { id: string }).id, plataforma: 'youtube', url: await linkDoCanal() });
      if (errT) setMensagem(`Jogo criado, mas a transmissão não foi marcada: ${errT.message}`);
    }

    if (error) {
      setMensagem(`Erro: ${error.message}`);
    } else {
      setMensagem((m) => m || 'Jogo criado.');
      setCampeonatoId('');
      setTimeCasaId('');
      setTimeVisitanteId('');
      setData('');
      setLocal('');
      setDelegadoId('');
      setComTransmissao(false);
      await carregar();
    }

    setSalvando(false);
  }

  async function atualizarPlacar(
    jogo: any,
    campo: 'placar_casa' | 'placar_visitante',
    valor: number
  ) {
    const novoValor = Math.max(0, valor);

    const { error } = await supabase
      .from('jogos')
      .update({ [campo]: novoValor })
      .eq('id', jogo.id);

    if (error) {
      setMensagem(`Erro: ${error.message}`);
      return;
    }

    setJogos((atual) =>
      atual.map((item) =>
        item.id === jogo.id ? { ...item, [campo]: novoValor } : item
      )
    );    // Todo resultado salvo recalcula as vagas dos jogos seguintes (spec 4.3).
    if (jogo.campeonato_id) void recalcularVagas(jogo.campeonato_id);
  }

  async function atribuirDelegado(jogoId: string, delegadoId: string | null) {
    const { error } = await supabase.from('jogos').update({ delegado_id: delegadoId }).eq('id', jogoId);
    if (error) return setMensagem(`Erro: ${error.message}`);
    setJogos((prev) => prev.map((j) => j.id === jogoId ? { ...j, delegado_id: delegadoId } : j));
  }

  async function finalizarJogo(jogo: any) {
    const { error } = await supabase
      .from('jogos')
      .update({ status: 'finalizado' })
      .eq('id', jogo.id);

    if (error) {
      setMensagem(`Erro: ${error.message}`);
      return;
    }

    setJogos((atual) =>
      atual.map((item) =>
        item.id === jogo.id ? { ...item, status: 'finalizado' } : item
      )
    );    if (jogo.campeonato_id) void recalcularVagas(jogo.campeonato_id);
  }

  return (
    <div className="grid gap-5">
      <div className="panel grid gap-4">
        <h2 className="font-display text-2xl font-extrabold uppercase">Cadastrar jogo</h2>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <label className={ROTULO}>
            Campeonato
            <select value={campeonatoId} onChange={(e) => setCampeonatoId(e.target.value)} className={CAMPO}>
              <option value="">Selecione o campeonato</option>
              {campeonatos.map((campeonato) => (
                <option key={campeonato.id} value={campeonato.id}>
                  {campeonato.nome}
                </option>
              ))}
            </select>
          </label>
          <label className={ROTULO}>
            Dia e horário
            <input type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} className={CAMPO} />
          </label>
          <label className={ROTULO}>
            Mandante
            <select value={timeCasaId} onChange={(e) => setTimeCasaId(e.target.value)} className={CAMPO}>
              <option value="">Time da casa</option>
              {times.map((time) => (
                <option key={time.id} value={time.id}>
                  {time.nome}
                </option>
              ))}
            </select>
          </label>
          <label className={ROTULO}>
            Visitante
            <select value={timeVisitanteId} onChange={(e) => setTimeVisitanteId(e.target.value)} className={CAMPO}>
              <option value="">Time visitante</option>
              {times.map((time) => (
                <option key={time.id} value={time.id}>
                  {time.nome}
                </option>
              ))}
            </select>
          </label>
          <label className={ROTULO}>
            Onde vai ser
            <input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Local da partida" className={CAMPO} />
          </label>
          {/* O delegado escolhido aqui entra com o próprio login e lança o placar na Mesa do Jogo. */}
          <label className={ROTULO}>
            Delegado (opcional)
            <select value={delegadoId} onChange={(e) => setDelegadoId(e.target.value)} className={CAMPO}>
              <option value="">{delegados.length ? 'Escolher depois' : 'Nenhum delegado cadastrado: convide na aba Delegados'}</option>
              {delegados.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name || d.email || 'Delegado'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-3 text-av-branco">
          <input type="checkbox" checked={comTransmissao} onChange={(e) => setComTransmissao(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#e50914]" />
          📺 Terá transmissão (aparece na página Transmissões, com link no rodapé)
        </label>
        <button type="button" onClick={criarJogo} disabled={salvando} className="btn-forte w-fit disabled:opacity-50">
          {salvando ? 'Salvando...' : '+ Criar jogo'}
        </button>
        {mensagem && (
          <p role="status" className="text-sm text-av-vermelho-claro">
            {mensagem}
          </p>
        )}
      </div>

      <AgendaTransmissoes />

      <div className="panel grid gap-4">
        <h2 className="font-display text-2xl font-extrabold uppercase">Jogos cadastrados</h2>
        {jogos.length === 0 && <p className="text-av-cinza">Nenhum jogo cadastrado.</p>}
        {jogos.map((jogo) => (
          <div key={jogo.id} className="grid gap-4 rounded-2xl border border-av-linha bg-av-grafite-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <strong className="block">
                  {nomeTime(jogo.time_casa_id)} x {nomeTime(jogo.time_visitante_id)}
                </strong>
                <small className="text-xs text-av-cinza">
                  {jogo.data ? new Date(jogo.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'A definir'} · {jogo.local || 'Local não informado'}
                </small>
              </div>
              <span className="rounded-full border border-av-linha px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider text-av-cinza">{SITUACAO[jogo.status] ?? jogo.status}</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ['placar_casa', jogo.time_casa_id],
                  ['placar_visitante', jogo.time_visitante_id],
                ] as const
              ).map(([campo, time]) => (
                <div key={campo} className="flex items-center gap-3 rounded-2xl border border-av-linha bg-av-preto px-4 py-2">
                  <strong className="min-w-0 flex-1 truncate text-sm">{nomeTime(time)}</strong>
                  <button type="button" onClick={() => atualizarPlacar(jogo, campo, (jogo[campo] ?? 0) - 1)} className="grid h-10 w-10 place-items-center rounded-full border border-av-linha">
                    −
                  </button>
                  <strong className="w-8 text-center font-display text-2xl font-extrabold tabular-nums">{jogo[campo] ?? 0}</strong>
                  <button type="button" onClick={() => atualizarPlacar(jogo, campo, (jogo[campo] ?? 0) + 1)} className="grid h-10 w-10 place-items-center rounded-full border border-av-linha">
                    +
                  </button>
                </div>
              ))}
            </div>

            <div className="grid items-end gap-3 sm:grid-cols-2">
              <label className={ROTULO}>
                Delegado do jogo
                <select value={jogo.delegado_id ?? ''} onChange={(e) => atribuirDelegado(jogo.id, e.target.value || null)} className={CAMPO}>
                  <option value="">Sem delegado</option>
                  {delegados.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name ?? d.email}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={temTransmissao(jogo.transmissoes)}
                    onChange={(e) => void marcarTransmissao(jogo.id, e.target.checked)}
                    className="h-5 w-5 accent-[#e50914]"
                  />
                  📺 Terá transmissão
                </label>
                {jogo.status !== 'finalizado' && (
                  <button type="button" onClick={() => finalizarJogo(jogo)} className="btn-forte">
                    ✓ Finalizar jogo
                  </button>
                )}
              </div>
            </div>

            <DetalhesDoJogo
              jogoId={jogo.id}
              campeonatoId={jogo.campeonato_id}
              casa={{ id: jogo.time_casa_id, nome: nomeTime(jogo.time_casa_id) }}
              fora={{ id: jogo.time_visitante_id, nome: nomeTime(jogo.time_visitante_id) }}
              placar={{ casa: jogo.placar_casa ?? 0, fora: jogo.placar_visitante ?? 0 }}
              comGols={ehDeGols(jogo.campeonato_id)}
              encerrado={jogo.status === 'finalizado'}
              ehCoordenacao
              jogo={jogo}
              jogos={jogos.filter((x) => x.campeonato_id === jogo.campeonato_id)}
              onApagado={() => aoApagar(jogo)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
