'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { emReais, lerValor, normalizarChavePix } from '@/lib/pagamentos/pix';
import { CAMPO, ROTULO } from '@/components/campeonatos/painel/estilos';

type Status = 'aberta' | 'informada' | 'paga' | 'cancelada';
type Cobranca = { id: string; descricao: string; pagador_nome: string; valor: number; status: Status; created_at: string };
type Config = { pix_chave: string; pix_nome: string; pix_cidade: string };

const COLUNAS = 'id, descricao, pagador_nome, valor, status, created_at';
const TITULO = 'font-display text-2xl font-extrabold uppercase';
const BOTAO = '!px-4 !py-2 !text-xs';
const SELO: Record<Status, { texto: string; classe: string }> = {
  aberta: { texto: 'Esperando pagar', classe: 'border-av-linha text-av-cinza' },
  informada: { texto: 'Disse que pagou', classe: 'border-av-amarelo/50 bg-av-amarelo/10 text-av-amarelo' },
  paga: { texto: 'Pago', classe: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  cancelada: { texto: 'Cancelada', classe: 'border-av-linha text-av-cinza' },
};

/** Cobranças por Pix: cria o link, confere o dinheiro no banco e marca como pago. */
export function AbaPagamentos() {
  const [lista, setLista] = useState<Cobranca[] | null>(null);
  const [config, setConfig] = useState<Config>({ pix_chave: '', pix_nome: '', pix_cidade: '' });
  const [temChave, setTemChave] = useState(false);
  const [nova, setNova] = useState({ descricao: '', pagador: '', valor: '' });
  const [msg, setMsg] = useState<{ texto: string; erro: boolean } | null>(null);
  const deuErro = (texto: string) => setMsg({ texto, erro: true });

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const sb = createClient();
      const [c, l] = await Promise.all([
        sb.from('pagamento_config').select('pix_chave, pix_nome, pix_cidade').eq('id', 'main').maybeSingle(),
        sb.from('cobrancas').select(COLUNAS).order('created_at', { ascending: false }).limit(300),
      ]);
      if (!vivo) return;
      const cfg = c.data as Partial<Config> | null;
      if (cfg) setConfig({ pix_chave: cfg.pix_chave ?? '', pix_nome: cfg.pix_nome ?? '', pix_cidade: cfg.pix_cidade ?? '' });
      setTemChave(Boolean(cfg?.pix_chave));
      setLista((l.data ?? []) as Cobranca[]);
      if (l.error) setMsg({ texto: 'Não consegui carregar as cobranças. Atualize a página.', erro: true });
    })();
    return () => {
      vivo = false;
    };
  }, []);

  async function salvarConfig(e: FormEvent) {
    e.preventDefault();
    const chave = normalizarChavePix(config.pix_chave);
    if (!chave) return deuErro('A chave Pix não parece certa. Se for celular, comece com +55.');
    const dados = { pix_chave: chave, pix_nome: config.pix_nome.trim(), pix_cidade: config.pix_cidade.trim() };
    if (!dados.pix_nome || !dados.pix_cidade) return deuErro('Informe o nome e a cidade de quem recebe.');
    const { error } = await createClient().from('pagamento_config').upsert({ id: 'main', ...dados, updated_at: new Date().toISOString() });
    if (error) return deuErro('Não consegui salvar a chave.');
    setConfig(dados);
    setTemChave(true);
    setMsg({ texto: 'Chave Pix salva.', erro: false });
  }

  async function criar(e: FormEvent) {
    e.preventDefault();
    const valor = lerValor(nova.valor);
    if (nova.descricao.trim().length < 3 || nova.pagador.trim().length < 2) return deuErro('Informe o que está sendo cobrado e de quem.');
    if (!valor) return deuErro('Informe um valor maior que zero.');
    const { data, error } = await createClient()
      .from('cobrancas')
      .insert({ descricao: nova.descricao.trim(), pagador_nome: nova.pagador.trim(), valor })
      .select(COLUNAS)
      .single();
    if (error || !data) return deuErro('Não consegui criar a cobrança.');
    setLista((l) => [data as Cobranca, ...(l ?? [])]);
    setNova({ descricao: '', pagador: '', valor: '' });
    setMsg({ texto: 'Cobrança criada. Copie o link e mande para quem vai pagar.', erro: false });
  }

  async function mudar(c: Cobranca, status: Status) {
    const { error } = await createClient()
      .from('cobrancas')
      .update({ status, paga_em: status === 'paga' ? new Date().toISOString() : null })
      .eq('id', c.id);
    if (error) return deuErro('Não consegui salvar. Tente de novo.');
    setLista((l) => (l ?? []).map((x) => (x.id === c.id ? { ...x, status } : x)));
    setMsg(null);
  }

  async function copiar(c: Cobranca) {
    const link = `${window.location.origin}/pagar/${c.id}`;
    try {
      await navigator.clipboard.writeText(link);
      setMsg({ texto: `Link de ${c.pagador_nome} copiado.`, erro: false });
    } catch {
      setMsg({ texto: `Copie o link: ${link}`, erro: false });
    }
  }

  return (
    <div className="grid gap-5">
      {msg && (
        <p
          role={msg.erro ? 'alert' : 'status'}
          className={`break-words rounded-2xl border px-4 py-3 text-sm ${msg.erro ? 'border-av-vermelho/40 bg-av-vermelho/10 text-av-vermelho-claro' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'}`}
        >
          {msg.texto}
        </p>
      )}
      <form onSubmit={criar} className="panel grid gap-4">
        <h2 className={TITULO}>Nova cobrança</h2>
        {!temChave && lista !== null && <p className="text-sm text-av-amarelo">Cadastre a chave Pix, no fim desta página, antes de mandar o link.</p>}
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_9rem_auto]">
          <label className={ROTULO}>
            O que é
            <input className={CAMPO} value={nova.descricao} maxLength={120} placeholder="Taxa de inscrição" onChange={(e) => setNova({ ...nova, descricao: e.target.value })} />
          </label>
          <label className={ROTULO}>
            Quem paga
            <input className={CAMPO} value={nova.pagador} maxLength={120} placeholder="Equipe ou empresa" onChange={(e) => setNova({ ...nova, pagador: e.target.value })} />
          </label>
          <label className={ROTULO}>
            Valor (R$)
            <input className={CAMPO} value={nova.valor} inputMode="decimal" placeholder="150,00" onChange={(e) => setNova({ ...nova, valor: e.target.value })} />
          </label>
          <button type="submit" className="btn-forte min-h-[52px]">
            Criar
          </button>
        </div>
      </form>

      <section className="panel grid gap-4" aria-label="Cobranças">
        <div className="grid gap-1">
          <h2 className={TITULO}>Cobranças</h2>
          <p className="text-sm text-av-cinza">Antes de marcar como pago, confira no aplicativo do banco se o dinheiro caiu.</p>
        </div>
        {lista === null ? (
          <p className="text-av-cinza">Carregando…</p>
        ) : lista.length === 0 ? (
          <p className="text-av-cinza">Nenhuma cobrança ainda.</p>
        ) : (
          <ul className="grid gap-3">
            {lista.map((c) => (
              <li key={c.id} className="grid items-center gap-3 rounded-2xl border border-av-linha bg-av-grafite-2 p-4 lg:grid-cols-[1fr_280px_300px]">
                <div className="min-w-0">
                  <strong className="block truncate">{c.pagador_nome}</strong>
                  <small className="block truncate text-xs text-av-cinza">{c.descricao}</small>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <strong className="font-display text-xl font-extrabold tabular-nums">{emReais(Number(c.valor))}</strong>
                  <span className={`rounded-full border px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider ${SELO[c.status].classe}`}>{SELO[c.status].texto}</span>
                </div>
                <div className="flex flex-wrap gap-2 lg:justify-end">
                  {c.status === 'aberta' || c.status === 'informada' ? (
                    <>
                      <button type="button" className={`btn-forte ${BOTAO}`} onClick={() => void mudar(c, 'paga')}>
                        Pago
                      </button>
                      <button type="button" className={`btn-leve ${BOTAO}`} onClick={() => void copiar(c)}>
                        Copiar link
                      </button>
                      <button type="button" className={`btn-leve ${BOTAO}`} onClick={() => void mudar(c, 'cancelada')}>
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button type="button" className={`btn-leve ${BOTAO}`} onClick={() => void mudar(c, 'aberta')}>
                      Reabrir
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={salvarConfig} className="panel grid gap-4">
        <div className="grid gap-1">
          <h2 className={TITULO}>Chave Pix</h2>
          <p className="text-sm text-av-cinza">Só aparece para quem abre o link da cobrança. Prefira o CNPJ ou uma chave aleatória, não o seu CPF.</p>
        </div>
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.2fr_1fr_auto]">
          <label className={ROTULO}>
            Chave
            <input className={CAMPO} value={config.pix_chave} maxLength={77} onChange={(e) => setConfig({ ...config, pix_chave: e.target.value })} />
          </label>
          <label className={ROTULO}>
            Nome de quem recebe
            <input className={CAMPO} value={config.pix_nome} maxLength={25} onChange={(e) => setConfig({ ...config, pix_nome: e.target.value })} />
          </label>
          <label className={ROTULO}>
            Cidade
            <input className={CAMPO} value={config.pix_cidade} maxLength={15} onChange={(e) => setConfig({ ...config, pix_cidade: e.target.value })} />
          </label>
          <button type="submit" className="btn-leve min-h-[52px]">
            Salvar chave
          </button>
        </div>
      </form>
    </div>
  );
}
