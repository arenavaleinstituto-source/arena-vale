'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { detalhes, frase, GRUPOS, intervalo, quemFez, rotuloCargo, type LinhaHistorico } from '@/lib/historico/texto';

type Opcao = { id: string; nome: string };
type Filtros = { pessoa: string; campeonato: string; grupo: string; de: string; ate: string };

const VAZIO: Filtros = { pessoa: '', campeonato: '', grupo: '', de: '', ate: '' };
const POR_VEZ = 50;
const campo = 'w-full rounded-2xl border border-white/10 bg-[#08080a] px-4 py-3 text-white focus:border-[#e50914] focus:outline-none';
const botao = 'rounded-full border border-white/20 px-5 py-2.5 text-sm font-black uppercase tracking-wider text-white transition hover:border-[#e50914] disabled:cursor-not-allowed disabled:opacity-50';
const FORMATO = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

async function buscar(f: Filtros, antesDe?: number): Promise<{ linhas: LinhaHistorico[]; erro: boolean }> {
  const { inicio, fim } = intervalo(f.de, f.ate);
  let q = createClient().from('historico').select('*');
  if (f.pessoa) q = q.eq('pessoa_id', f.pessoa);
  if (f.campeonato) q = q.eq('campeonato_id', f.campeonato);
  const grupo = GRUPOS.find((g) => g.id === f.grupo);
  if (grupo) q = q.in('tipo', [...grupo.tipos]);
  if (inicio) q = q.gte('quando', inicio);
  if (fim) q = q.lte('quando', fim);
  if (antesDe) q = q.lt('id', antesDe);
  const { data, error } = await q.order('id', { ascending: false }).limit(POR_VEZ);
  return { linhas: (data ?? []) as LinhaHistorico[], erro: Boolean(error) };
}

/** Quem entrou e quem mudou o quê, do mais recente para o mais antigo. Só leitura. */
export function Historico() {
  const [filtros, setFiltros] = useState<Filtros>(VAZIO);
  const [opcoes, setOpcoes] = useState<{ pessoas: Opcao[]; campeonatos: Opcao[] }>({ pessoas: [], campeonatos: [] });
  const [linhas, setLinhas] = useState<LinhaHistorico[] | null>(null);
  const [temMais, setTemMais] = useState(false);
  const [erro, setErro] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data } = await createClient().rpc('historico_filtros');
      if (vivo && data) setOpcoes(data as { pessoas: Opcao[]; campeonatos: Opcao[] });
    })();
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const r = await buscar(filtros).catch(() => ({ linhas: [], erro: true }));
      if (!vivo) return;
      setErro(r.erro);
      setLinhas(r.linhas);
      setTemMais(r.linhas.length === POR_VEZ);
    })();
    return () => {
      vivo = false;
    };
  }, [filtros]);

  function filtrar(mudanca: Partial<Filtros>) {
    setLinhas(null);
    setFiltros((f) => ({ ...f, ...mudanca }));
  }

  async function carregarMais() {
    if (!linhas?.length) return;
    setOcupado(true);
    const r = await buscar(filtros, linhas[linhas.length - 1].id).catch(() => ({ linhas: [], erro: true }));
    setErro(r.erro);
    if (!r.erro) {
      setLinhas([...linhas, ...r.linhas]);
      setTemMais(r.linhas.length === POR_VEZ);
    }
    setOcupado(false);
  }

  const filtrando = Object.values(filtros).some(Boolean);

  return (
    <div className="grid gap-6">
      <section aria-label="Filtros" className="grid gap-3 rounded-[24px] border border-white/10 bg-[#151517] p-6 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm text-white/60">
          Pessoa
          <select className={campo} value={filtros.pessoa} onChange={(e) => filtrar({ pessoa: e.target.value })}>
            <option value="">Todas</option>
            {opcoes.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-white/60">
          Campeonato
          <select className={campo} value={filtros.campeonato} onChange={(e) => filtrar({ campeonato: e.target.value })}>
            <option value="">Todos</option>
            {opcoes.campeonatos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-white/60 sm:col-span-2">
          O que fez
          <select className={campo} value={filtros.grupo} onChange={(e) => filtrar({ grupo: e.target.value })}>
            <option value="">Tudo</option>
            {GRUPOS.map((g) => <option key={g.id} value={g.id}>{g.rotulo}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-white/60">
          De
          <input type="date" className={`${campo} [color-scheme:dark]`} value={filtros.de} max={filtros.ate || undefined} onChange={(e) => filtrar({ de: e.target.value })} />
        </label>
        <label className="grid gap-1.5 text-sm text-white/60">
          Até
          <input type="date" className={`${campo} [color-scheme:dark]`} value={filtros.ate} min={filtros.de || undefined} onChange={(e) => filtrar({ ate: e.target.value })} />
        </label>
        {filtrando && <button type="button" className={`${botao} w-fit`} onClick={() => filtrar(VAZIO)}>Limpar filtros</button>}
      </section>

      {erro && <p role="alert" className="rounded-2xl bg-[#e50914]/10 px-4 py-3 text-sm text-[#ff6b73]">Não foi possível carregar o histórico. Verifique sua conexão e abra a página de novo.</p>}
      {linhas === null && <p role="status" className="text-sm text-white/60">Carregando…</p>}
      {linhas?.length === 0 && !erro && (
        <p className="rounded-2xl bg-white/[0.04] px-4 py-6 text-center text-sm text-white/60">
          {filtrando ? 'Nada encontrado com esses filtros.' : 'Ainda não há nada registrado. As entradas e mudanças aparecem aqui a partir de agora.'}
        </p>
      )}

      {linhas && linhas.length > 0 && (
        <ol aria-label="Histórico" className="grid gap-3">
          {linhas.map((l) => {
            const mudou = detalhes(l);
            return (
              <li key={l.id} className="grid gap-2 rounded-2xl border border-white/10 bg-[#151517] px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="min-w-0 break-words font-bold text-white">
                    {quemFez(l)}
                    {l.pessoa_cargo && <span className="ml-2 text-xs font-black uppercase tracking-wider text-white/50">{rotuloCargo(l.pessoa_cargo)}</span>}
                  </p>
                  <time dateTime={l.quando} className="text-sm tabular-nums text-white/60">{FORMATO.format(new Date(l.quando)).replace(',', '')}</time>
                </div>
                <p className={`break-words ${l.acao === 'apagou' || l.acao === 'entrou_desativado' ? 'text-[#ff6b73]' : 'text-white/90'}`}>{frase(l)}</p>
                {mudou.length > 0 && (
                  <ul className="grid gap-1 text-sm text-white/60">
                    {mudou.map((d) => (
                      <li key={d.campo} className="break-words">
                        {d.campo}: <span className="line-through decoration-white/40">{d.antes}</span> <span aria-label="mudou para">→</span> <strong className="text-white">{d.depois}</strong>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="break-words text-xs text-white/50">
                  {[l.pessoa_nome?.trim() ? l.pessoa_email : null, l.tipo === 'campeonatos' ? null : l.campeonato_nome].filter(Boolean).join(' · ')}
                </p>
              </li>
            );
          })}
        </ol>
      )}
      {temMais && <button type="button" className={`${botao} mx-auto`} disabled={ocupado} onClick={carregarMais}>{ocupado ? 'Carregando…' : 'Ver mais antigos'}</button>}
    </div>
  );
}
