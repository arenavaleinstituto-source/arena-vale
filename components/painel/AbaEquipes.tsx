'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { EscudoTime } from '@/components/campeonatos/EscudoTime';
import { CAMPO } from '@/components/campeonatos/painel/estilos';

type Equipe = { id: string; nome: string; sigla: string | null; cidade: string | null; escudo_url: string | null; escudo_cor: string | null };
type LadosDoJogo = { time_casa_id: string | null; time_visitante_id: string | null };

/** Todos os times do cadastro: achar, ver no site e apagar os que nunca jogaram. */
export function AbaEquipes() {
  const [times, setTimes] = useState<Equipe[] | null>(null);
  const [comJogos, setComJogos] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState('');
  const [msg, setMsg] = useState<{ texto: string; erro: boolean } | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const sb = createClient();
      const [t, j] = await Promise.all([
        sb.from('times').select('id, nome, sigla, cidade, escudo_url, escudo_cor').order('nome'),
        sb.from('jogos').select('time_casa_id, time_visitante_id'),
      ]);
      if (!vivo) return;
      setTimes((t.data ?? []) as Equipe[]);
      setComJogos(new Set(((j.data ?? []) as LadosDoJogo[]).flatMap((x) => [x.time_casa_id, x.time_visitante_id]).filter((x): x is string => !!x)));
      if (t.error) setMsg({ texto: 'Não consegui carregar as equipes. Atualize a página.', erro: true });
    })();
    return () => {
      vivo = false;
    };
  }, []);

  async function apagar(t: Equipe) {
    setMsg(null);
    if (!window.confirm(`Apagar ${t.nome} do cadastro? Os atletas que são só deste time também saem. Não dá para desfazer.`)) return;
    const { error } = await createClient().rpc('apagar_time', { p_time: t.id });
    if (error) return setMsg({ texto: error.message, erro: true });
    setTimes((l) => (l ?? []).filter((x) => x.id !== t.id));
    setMsg({ texto: `${t.nome} foi apagado.`, erro: false });
  }

  const termo = busca.trim().toLowerCase();
  const visiveis = (times ?? []).filter((t) => !termo || t.nome.toLowerCase().includes(termo));
  return (
    <div className="panel grid gap-4">
      <div className="grid gap-1">
        <h2 className="font-display text-2xl font-extrabold uppercase">Equipes</h2>
        <p className="text-sm text-av-cinza">Só dá para apagar time que não tem nenhum jogo.</p>
      </div>
      <input aria-label="Buscar equipe" placeholder="Buscar equipe" className={CAMPO} value={busca} onChange={(e) => setBusca(e.target.value)} />
      {msg && (
        <p role={msg.erro ? 'alert' : 'status'} className={`text-sm ${msg.erro ? 'text-av-vermelho-claro' : 'text-emerald-300'}`}>
          {msg.texto}
        </p>
      )}
      {times === null ? (
        <p className="text-av-cinza">Carregando…</p>
      ) : visiveis.length === 0 ? (
        <p className="text-av-cinza">{termo ? 'Nenhuma equipe com esse nome.' : 'Nenhuma equipe cadastrada.'}</p>
      ) : (
        <ul className="grid gap-2">
          {visiveis.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-av-linha bg-av-grafite-2 px-4 py-3">
              <EscudoTime time={t} tamanho={40} />
              <span className="min-w-0 flex-1 basis-40">
                <strong className="block truncate">{t.nome}</strong>
                <small className="text-xs text-av-cinza">{[t.sigla, t.cidade].filter(Boolean).join(' · ')}</small>
              </span>
              <a href={`/equipes/${t.id}`} target="_blank" rel="noreferrer" className="btn-leve !px-4 !py-2 !text-xs">
                Ver no site
              </a>
              {comJogos.has(t.id) ? (
                <span className="w-[92px] text-center text-xs text-av-cinza">Tem jogos</span>
              ) : (
                <button type="button" className="btn-leve w-[92px] !px-3 !py-2 !text-xs" aria-label={`Apagar ${t.nome}`} onClick={() => void apagar(t)}>
                  Apagar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
