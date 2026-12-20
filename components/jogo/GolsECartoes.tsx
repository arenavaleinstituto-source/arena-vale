'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { COLUNAS_EVENTO, descreverEvento, ROTULO_EVENTO, type EventoJogo, type TipoEvento } from '@/lib/campeonatos/artilharia';
import { COLUNAS_ELENCO, paraElenco, type AtletaDoElenco } from '@/lib/atletas/elenco-campeonato';
import { CAMPO, ROTULO, TITULO_BLOCO } from '@/components/campeonatos/painel/estilos';

type Time = { id: string; nome: string };
export type PropsGols = {
  jogoId: string;
  campeonatoId: string | null;
  casa: Time;
  fora: Time;
  placar: { casa: number; fora: number } | null;
  /** Falso em vôlei e basquete: ali só os cartões são registrados. */
  comGols?: boolean;
  /** Muda quando um gol é marcado por outro botão da tela (Mesa do Jogo), para abrir já no time certo. */
  golDe?: { time: string; vez: number } | null;
};

const CONTRA = 'contra';

/** Elenco do time no campeonato; sem elenco cadastrado, usa os atletas do time. */
async function lerElenco(campeonatoId: string | null, timeId: string): Promise<AtletaDoElenco[]> {
  const sb = createClient();
  if (campeonatoId) {
    const { data: insc } = await sb.from('inscricoes').select('id').eq('campeonato_id', campeonatoId).eq('time_id', timeId).maybeSingle();
    if (insc) {
      const { data } = await sb.from('inscricao_atletas').select(COLUNAS_ELENCO).eq('inscricao_id', (insc as { id: string }).id);
      const elenco = paraElenco(data as unknown[] | null);
      if (elenco.length) return elenco;
    }
  }
  const { data } = await sb.from('jogadores').select('id, nome, posicao, numero_camisa, foto_url').eq('time_id', timeId).order('nome');
  return ((data ?? []) as Omit<AtletaDoElenco, 'linha'>[]).map((a) => ({ ...a, linha: a.id }));
}

/** Quem fez os gols e recebeu os cartões. Não muda o placar: avisa quando a conta não bate. */
export function GolsECartoes({ jogoId, campeonatoId, casa, fora, placar, comGols = true, golDe = null }: PropsGols) {
  const id = useId();
  const [eventos, setEventos] = useState<EventoJogo[] | null>(null);
  const [elencos, setElencos] = useState<Record<string, AtletaDoElenco[]>>({});
  const [tipo, setTipo] = useState<TipoEvento>(comGols ? 'gol' : 'cartao_amarelo');
  const [time, setTime] = useState(casa.id);
  const [atleta, setAtleta] = useState('');
  const [minuto, setMinuto] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [vez, setVez] = useState(golDe?.vez ?? 0);

  // Gol marcado pelo botão grande: o formulário já abre em "Gol" e no time que marcou.
  if (golDe && golDe.vez !== vez) {
    setVez(golDe.vez);
    setTipo('gol');
    setTime(golDe.time);
    setAtleta('');
  }

  const lerEventos = useCallback(async () => {
    const { data } = await createClient().from('eventos_jogo').select(COLUNAS_EVENTO).eq('jogo_id', jogoId).in('tipo', ['gol', 'cartao_amarelo', 'cartao_vermelho']).order('created_at');
    return (data ?? []) as EventoJogo[];
  }, [jogoId]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [evs, a, b] = await Promise.all([lerEventos(), lerElenco(campeonatoId, casa.id), lerElenco(campeonatoId, fora.id)]);
      if (!vivo) return;
      setEventos(evs);
      setElencos({ [casa.id]: a, [fora.id]: b });
    })();
    return () => {
      vivo = false;
    };
  }, [lerEventos, campeonatoId, casa.id, fora.id]);

  async function registrar() {
    setErro('');
    if (!atleta && tipo !== 'gol') return setErro('Escolha o atleta que recebeu o cartão.');
    setSalvando(true);
    const contra = atleta === CONTRA;
    const { error } = await createClient()
      .from('eventos_jogo')
      .insert({ jogo_id: jogoId, tipo, time_id: time, jogador_id: contra || !atleta ? null : atleta, contra, minuto: minuto.trim() ? Math.min(200, Math.max(0, Number.parseInt(minuto, 10) || 0)) : null });
    setSalvando(false);
    if (error) return setErro(`Não consegui registrar: ${error.message}`);
    setAtleta('');
    setMinuto('');
    setEventos(await lerEventos());
  }

  async function apagar(e: EventoJogo) {
    setErro('');
    const { error } = await createClient().from('eventos_jogo').delete().eq('id', e.id);
    if (error) return setErro(`Não consegui apagar: ${error.message}`);
    setEventos(await lerEventos());
  }

  const golsDe = (t: string) => (eventos ?? []).filter((e) => e.tipo === 'gol' && e.time_id === t).length;
  const naoBate = comGols && placar && eventos && eventos.some((e) => e.tipo === 'gol') && (golsDe(casa.id) !== placar.casa || golsDe(fora.id) !== placar.fora);
  const tipos: TipoEvento[] = comGols ? ['gol', 'cartao_amarelo', 'cartao_vermelho'] : ['cartao_amarelo', 'cartao_vermelho'];

  return (
    <section aria-label="Gols e cartões" className="grid gap-3 border-t border-av-linha pt-4">
      <h4 className={TITULO_BLOCO}>{comGols ? 'Gols e cartões' : 'Cartões'}</h4>
      {eventos === null ? (
        <p className="text-sm text-av-cinza">Carregando…</p>
      ) : eventos.length === 0 ? (
        <p className="text-sm text-av-cinza">Nada registrado ainda.</p>
      ) : (
        <ul className="grid gap-2">
          {eventos.map((e) => (
            <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-av-linha bg-av-preto px-4 py-2 text-sm">
              <Marca tipo={e.tipo} />
              <span className="min-w-0 flex-1">
                <strong className="block truncate">{descreverEvento(e)}</strong>
                <small className="block truncate text-xs text-av-cinza">{e.time_id === casa.id ? casa.nome : e.time_id === fora.id ? fora.nome : ''}</small>
              </span>
              <button type="button" className="btn-leve !px-3 !py-1.5 !text-xs" aria-label={`Apagar: ${ROTULO_EVENTO[e.tipo]}, ${descreverEvento(e)}`} onClick={() => void apagar(e)}>
                Apagar
              </button>
            </li>
          ))}
        </ul>
      )}
      {naoBate && placar && (
        <p role="status" className="rounded-2xl border border-av-amarelo/40 bg-av-amarelo/10 px-4 py-2 text-sm text-av-amarelo">
          Os gols registrados ({golsDe(casa.id)} x {golsDe(fora.id)}) não batem com o placar ({placar.casa} x {placar.fora}).
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${ROTULO} flex-[1_1_150px]`} htmlFor={`${id}-o`}>
          O que foi
          <select id={`${id}-o`} className={CAMPO} value={tipo} onChange={(e) => (setTipo(e.target.value as TipoEvento), atleta === CONTRA && setAtleta(''))}>
            {tipos.map((t) => (
              <option key={t} value={t}>{ROTULO_EVENTO[t]}</option>
            ))}
          </select>
        </label>
        <label className={`${ROTULO} flex-[1_1_170px]`} htmlFor={`${id}-t`}>
          Time
          <select id={`${id}-t`} className={CAMPO} value={time} onChange={(e) => (setTime(e.target.value), setAtleta(''))}>
            <option value={casa.id}>{casa.nome}</option>
            <option value={fora.id}>{fora.nome}</option>
          </select>
        </label>
        <label className={`${ROTULO} flex-[1.4_1_190px]`} htmlFor={`${id}-a`}>
          Atleta
          <select id={`${id}-a`} className={CAMPO} value={atleta} onChange={(e) => setAtleta(e.target.value)}>
            <option value="">{tipo === 'gol' ? 'Não informado' : 'Escolha'}</option>
            {(elencos[time] ?? []).map((a) => (
              <option key={a.id} value={a.id}>{a.numero_camisa != null ? `${a.numero_camisa} · ${a.nome}` : a.nome}</option>
            ))}
            {tipo === 'gol' && <option value={CONTRA}>Gol contra</option>}
          </select>
        </label>
        <label className={`${ROTULO} flex-[0_1_96px]`} htmlFor={`${id}-m`}>
          Minuto
          <input id={`${id}-m`} className={CAMPO} inputMode="numeric" maxLength={3} value={minuto} onChange={(e) => setMinuto(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button type="button" className="btn-forte min-h-[52px] flex-[1_0_130px] disabled:opacity-50 lg:flex-none" disabled={salvando} onClick={() => void registrar()}>
          Registrar
        </button>
      </div>
      {erro && <p role="alert" className="text-sm text-av-vermelho-claro">{erro}</p>}
    </section>
  );
}

/** Bolinha do gol ou o cartão na cor dele, com o nome para leitor de tela. */
export function Marca({ tipo }: { tipo: TipoEvento }) {
  return (
    <span className="grid w-5 shrink-0 place-items-center">
      {tipo === 'gol' ? <span aria-hidden="true">⚽</span> : <span aria-hidden="true" className={`block h-5 w-3.5 rounded-[3px] ${tipo === 'cartao_amarelo' ? 'bg-av-amarelo' : 'bg-av-vermelho'}`} />}
      <span className="sr-only">{ROTULO_EVENTO[tipo]}</span>
    </span>
  );
}
