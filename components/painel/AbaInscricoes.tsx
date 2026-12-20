'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatarCpf } from '@/lib/atletas/cpf';
import { quandoFoi } from '@/lib/campeonatos/sumula';
import type { AtletaDoPedido } from '@/lib/inscricao/pedido';
import { CAMPO, ROTULO } from '@/components/campeonatos/painel/estilos';

type Pedido = {
  id: string;
  equipe_nome: string;
  modalidade: string | null;
  categoria: string;
  cidade: string | null;
  responsavel_nome: string;
  responsavel_cpf: string;
  responsavel_telefone: string;
  responsavel_email: string | null;
  campeonato_id: string | null;
  atletas: AtletaDoPedido[];
  created_at: string;
};
type Inscricao = { id: string; time: { nome: string } | null; campeonato: { nome: string; ano: number } | null };
type Camp = { id: string; nome: string; ano: number };

const COLUNAS_PEDIDO =
  'id, equipe_nome, modalidade, categoria, cidade, responsavel_nome, responsavel_cpf, responsavel_telefone, responsavel_email, campeonato_id, atletas, created_at';
const LINHA = 'grid items-end gap-3 sm:grid-cols-[1fr_auto_auto]';
const CARTAO = 'grid gap-4 rounded-2xl border border-av-linha bg-av-grafite-2 p-4';

/** Caixa da recusa: o motivo é obrigatório. */
function Recusar({ onRecusar, onFechar }: { onRecusar: (motivo: string) => Promise<void>; onFechar: () => void }) {
  const [motivo, setMotivo] = useState('');
  return (
    <form
      className={LINHA}
      onSubmit={(e) => {
        e.preventDefault();
        void onRecusar(motivo);
      }}
    >
      <label className={ROTULO}>
        Motivo da recusa
        <input className={CAMPO} required minLength={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </label>
      <button type="submit" className="btn-forte min-h-[52px]">
        Confirmar recusa
      </button>
      <button type="button" className="btn-leve min-h-[52px]" onClick={onFechar}>
        Voltar
      </button>
    </form>
  );
}

function CartaoPedido({ p, campeonatos, onRespondido }: { p: Pedido; campeonatos: Camp[]; onRespondido: (msg: string) => void }) {
  const [camp, setCamp] = useState(p.campeonato_id ?? '');
  const [recusando, setRecusando] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const zap = p.responsavel_telefone.length <= 11 ? `55${p.responsavel_telefone}` : p.responsavel_telefone;

  async function aprovar() {
    setErro('');
    if (!camp) return setErro('Escolha em qual campeonato a equipe entra.');
    setOcupado(true);
    const { data, error } = await createClient().rpc('aprovar_solicitacao', { p_solicitacao: p.id, p_campeonato: camp });
    setOcupado(false);
    if (error) return setErro(error.message);
    const r = (data ?? {}) as { incluidos?: number; pulados?: number };
    const fora = r.pulados ? ` ${r.pulados} já estavam em outro time deste campeonato e ficaram de fora.` : '';
    onRespondido(`${p.equipe_nome} aprovada, com ${r.incluidos ?? 0} atleta(s) no elenco.${fora}`);
  }

  async function recusar(motivo: string) {
    setErro('');
    const { error } = await createClient().rpc('recusar_solicitacao', { p_solicitacao: p.id, p_motivo: motivo });
    if (error) return setErro(error.message);
    onRespondido(`Inscrição de ${p.equipe_nome} recusada. Avise o responsável pelo WhatsApp.`);
  }

  return (
    <li className={CARTAO}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <strong className="block">{p.equipe_nome}</strong>
          <small className="text-xs text-av-cinza">{[p.modalidade, p.categoria, p.cidade, quandoFoi(p.created_at)].filter(Boolean).join(' · ')}</small>
        </div>
        <a href={`https://wa.me/${zap}`} target="_blank" rel="noopener noreferrer" className="btn-leve">
          Falar no WhatsApp
        </a>
      </div>
      <p className="text-sm text-av-cinza">
        Responsável: <span className="text-av-branco">{p.responsavel_nome}</span> · CPF {formatarCpf(p.responsavel_cpf)}
        {p.responsavel_email ? ` · ${p.responsavel_email}` : ''}
      </p>
      <details className="rounded-2xl border border-av-linha bg-av-preto px-4 py-3 text-sm">
        <summary className="cursor-pointer font-bold">Atletas ({p.atletas.length})</summary>
        <ol className="mt-3 grid gap-1.5 text-av-cinza">
          {p.atletas.map((a, i) => (
            <li key={i}>{[`${i + 1}. ${a.nome}`, a.camisa && `nº ${a.camisa}`, a.posicao, a.documento].filter(Boolean).join(' · ')}</li>
          ))}
        </ol>
      </details>
      {recusando ? (
        <Recusar onRecusar={recusar} onFechar={() => setRecusando(false)} />
      ) : (
        <div className={LINHA}>
          <label className={ROTULO}>
            Entra em qual campeonato
            <select className={CAMPO} value={camp} onChange={(e) => setCamp(e.target.value)}>
              <option value="">Escolha</option>
              {campeonatos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} {c.ano}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-forte min-h-[52px] disabled:opacity-50" disabled={ocupado} onClick={() => void aprovar()}>
            Aprovar
          </button>
          <button type="button" className="btn-leve min-h-[52px]" onClick={() => setRecusando(true)}>
            Recusar
          </button>
        </div>
      )}
      {erro && (
        <p role="alert" className="text-sm text-av-vermelho-claro">
          {erro}
        </p>
      )}
    </li>
  );
}

/** Aba Inscrições: pedidos da página /inscricao e times cadastrados pelos capitães. */
export function AbaInscricoes() {
  const [dados, setDados] = useState<{ pedidos: Pedido[]; inscricoes: Inscricao[]; camps: Camp[] } | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [recusando, setRecusando] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const sb = createClient();
      const [a, b, c] = await Promise.all([
        sb.from('solicitacoes_inscricao').select(COLUNAS_PEDIDO).eq('status', 'pendente').order('created_at'),
        sb.from('inscricoes').select('id, time:times(nome), campeonato:campeonatos(nome, ano)').eq('status', 'pendente').order('submitted_at'),
        sb.from('campeonatos').select('id, nome, ano').order('ano', { ascending: false }).order('nome'),
      ]);
      if (!vivo) return;
      setFalhou(Boolean(a.error || b.error));
      setDados({ pedidos: (a.data ?? []) as unknown as Pedido[], inscricoes: (b.data ?? []) as unknown as Inscricao[], camps: (c.data ?? []) as Camp[] });
    })();
    return () => {
      vivo = false;
    };
  }, []);

  async function decidir(i: Inscricao, aprovar: boolean, motivo?: string) {
    setErro('');
    setMsg('');
    const { error } = await createClient().rpc('decidir_inscricao', { p_inscricao: i.id, p_aprovar: aprovar, p_motivo: motivo ?? null });
    if (error) return setErro(error.message);
    setRecusando(null);
    setDados((d) => d && { ...d, inscricoes: d.inscricoes.filter((x) => x.id !== i.id) });
    setMsg(`${i.time?.nome ?? 'Time'}: ${aprovar ? 'inscrição aprovada.' : 'inscrição recusada. O capitão vê o motivo no painel dele.'}`);
  }

  if (!dados) return <p className="panel text-av-cinza">Carregando…</p>;
  return (
    <div className="grid gap-5">
      {falhou && (
        <p role="alert" className="panel text-av-vermelho-claro">
          Não consegui carregar as inscrições. Atualize a página.
        </p>
      )}
      {msg && (
        <p role="status" className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {msg}
        </p>
      )}
      <section className="panel grid gap-4" aria-label="Pedidos feitos pelo site">
        <h2 className="font-display text-2xl font-extrabold uppercase">Pedidos feitos pelo site ({dados.pedidos.length})</h2>
        {dados.pedidos.length === 0 ? (
          <p className="text-av-cinza">Nenhum pedido esperando resposta.</p>
        ) : (
          <ul className="grid gap-3">
            {dados.pedidos.map((p) => (
              <CartaoPedido
                key={p.id}
                p={p}
                campeonatos={dados.camps}
                onRespondido={(m) => {
                  setMsg(m);
                  setDados((d) => d && { ...d, pedidos: d.pedidos.filter((x) => x.id !== p.id) });
                }}
              />
            ))}
          </ul>
        )}
      </section>
      <section className="panel grid gap-4" aria-label="Times cadastrados pelos capitães">
        <h2 className="font-display text-2xl font-extrabold uppercase">Times dos capitães ({dados.inscricoes.length})</h2>
        {dados.inscricoes.length === 0 ? (
          <p className="text-av-cinza">Nenhum time esperando aprovação.</p>
        ) : (
          <ul className="grid gap-3">
            {dados.inscricoes.map((i) => (
              <li key={i.id} className={CARTAO}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <strong className="block">{i.time?.nome ?? '-'}</strong>
                    <small className="text-xs text-av-cinza">{i.campeonato ? `${i.campeonato.nome} ${i.campeonato.ano}` : '-'}</small>
                  </div>
                  {recusando !== i.id && (
                    <div className="flex gap-2">
                      <button type="button" className="btn-forte" onClick={() => void decidir(i, true)}>
                        Aprovar
                      </button>
                      <button type="button" className="btn-leve" onClick={() => setRecusando(i.id)}>
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
                {recusando === i.id && <Recusar onRecusar={(m) => decidir(i, false, m)} onFechar={() => setRecusando(null)} />}
              </li>
            ))}
          </ul>
        )}
        {erro && (
          <p role="alert" className="text-sm text-av-vermelho-claro">
            {erro}
          </p>
        )}
      </section>
    </div>
  );
}
