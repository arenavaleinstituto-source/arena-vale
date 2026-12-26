'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { caminhoNoBucket } from '@/lib/midia/bucket';
import { CATEGORIAS_MIDIA, mapearNoticiaMidia, type ModoVideo, type NoticiaMidia } from '@/lib/midia/noticias';
import { EditorNoticia } from './EditorNoticia';
import { VincularTelegram } from './VincularTelegram';
import { VincularWhatsApp } from './VincularWhatsApp';

type Filtro = { aba: '' | 'arena' | 'mundo'; categoria: string; status: '' | 'rascunho' | 'publicado'; telegram: boolean };
const SEM_FILTRO: Filtro = { aba: '', categoria: '', status: '', telegram: false };
const CAMPO = 'rounded-full border border-av-linha bg-[#08080a] px-4 py-2 text-sm text-av-branco outline-none focus:border-av-vermelho';

/** Aba "Notícias" do painel (spec 2026-11-08, 4.3; Fase 3, seção 10). */
export function AbaNoticias() {
  const router = useRouter();
  const pathname = usePathname() ?? '/coordenador';
  const params = useSearchParams();
  const [lista, setLista] = useState<NoticiaMidia[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>(SEM_FILTRO);
  const [modo, setModo] = useState<{ modo: ModoVideo; dias: number }>({ modo: 'guardar_arquivo', dias: 30 });
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set());
  const [excluindo, setExcluindo] = useState(false);
  const [aviso, setAviso] = useState('');
  const [editando, setEditando] = useState<string | 'nova' | null>(() => params?.get('editar') ?? null);

  useEffect(() => {
    let vivo = true;
    const sb = createClient();
    (async () => {
      try {
        const [r, rm] = await Promise.all([sb.from('noticias').select('*').order('created_at', { ascending: false }).limit(300), sb.rpc('modo_video_atual')]);
        if (!vivo) return;
        if (r.error) throw r.error;
        setLista(((r.data ?? []) as Record<string, unknown>[]).map(mapearNoticiaMidia));
        const m = (rm.data as { modo?: ModoVideo; dias?: number }[] | null)?.[0];
        if (m?.modo) setModo({ modo: m.modo, dias: m.dias ?? 30 });
      } catch {
        if (vivo) setErro(true);
      } finally {
        if (vivo) setCarregado(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  function abrir(id: string | 'nova' | null) {
    setEditando(id);
    router.replace(id && id !== 'nova' ? `${pathname}?aba=noticias&editar=${id}` : `${pathname}?aba=noticias`, { scroll: false });
  }

  const doRobo = (n: NoticiaMidia) => (n.origem === 'telegram' || n.origem === 'whatsapp') && n.status === 'rascunho';
  const dosRobos = lista.filter(doRobo).length;
  const visiveis = useMemo(
    () =>
      lista.filter(
        (n) =>
          (!filtro.aba || n.aba === filtro.aba) &&
          (!filtro.categoria || n.categoria === filtro.categoria) &&
          (!filtro.status || n.status === filtro.status) &&
          (!filtro.telegram || doRobo(n)),
      ),
    [lista, filtro],
  );

  // Só contam as marcadas que aparecem com o filtro atual: ninguém apaga o que não está vendo.
  const selecionadas = visiveis.filter((n) => marcadas.has(n.id));
  const todasMarcadas = visiveis.length > 0 && selecionadas.length === visiveis.length;

  function marcar(id: string) {
    setAviso('');
    setMarcadas((m) => {
      const nova = new Set(m);
      if (!nova.delete(id)) nova.add(id);
      return nova;
    });
  }

  /** Apaga de vez as notícias marcadas e os arquivos delas (cartaz e vídeo) guardados no site. */
  async function excluirSelecionadas() {
    if (!selecionadas.length) return;
    const noAr = selecionadas.filter((n) => n.status === 'publicado').length;
    const quantas = selecionadas.length === 1 ? 'a notícia selecionada' : `as ${selecionadas.length} notícias selecionadas`;
    const alerta = noAr ? ` ${noAr === 1 ? 'Uma delas está' : `${noAr} delas estão`} no ar e sai do site.` : '';
    if (!window.confirm(`Excluir ${quantas}?${alerta} As curtidas e os comentários somem junto. Não dá para desfazer.`)) return;
    setExcluindo(true);
    setAviso('');
    const sb = createClient();
    const { data, error } = await sb.from('noticias').delete().in('id', selecionadas.map((n) => n.id)).select('id');
    const apagadas = new Set(((data ?? []) as { id: string }[]).map((d) => d.id));
    const foram = selecionadas.filter((n) => apagadas.has(n.id));
    const arquivos = foram.flatMap((n) => [n.imagem_url, n.video_url]).map((u) => caminhoNoBucket('noticias', u)).filter((c): c is string => !!c);
    if (arquivos.length) await sb.storage.from('noticias').remove(arquivos).catch(() => null);
    if (foram.some((n) => n.status === 'publicado')) await fetch('/api/noticias/atualizar', { method: 'POST' }).catch(() => null);
    setLista((l) => l.filter((n) => !apagadas.has(n.id)));
    setMarcadas((m) => new Set([...m].filter((id) => !apagadas.has(id))));
    setExcluindo(false);
    if (error || foram.length < selecionadas.length) setAviso(foram.length ? `Excluí ${foram.length}, mas não consegui excluir as outras.` : 'Não consegui excluir as notícias selecionadas.');
    else setAviso(foram.length === 1 ? 'Notícia excluída.' : `${foram.length} notícias excluídas.`);
  }

  if (editando) {
    const noticia = editando === 'nova' ? null : (lista.find((n) => n.id === editando) ?? null);
    if (editando !== 'nova' && !noticia) {
      return <div className="panel text-av-cinza">{carregado ? 'Notícia não encontrada.' : 'Carregando…'}</div>;
    }
    return (
      <div className="panel">
        {/* Sem `key` pelo id: ao salvar uma notícia nova o id muda, e o editor recomeçaria sem o aviso "Rascunho salvo.". */}
        <EditorNoticia
          noticia={noticia}
          modo={modo.modo}
          diasVideo={modo.dias}
          onFechar={() => abrir(null)}
          onApagada={(id) => {
            setLista((l) => l.filter((x) => x.id !== id));
            abrir(null);
          }}
          onSalvo={(salva) => {
            const n = mapearNoticiaMidia(salva as unknown as Record<string, unknown>);
            setLista((l) => (l.some((x) => x.id === n.id) ? l.map((x) => (x.id === n.id ? n : x)) : [n, ...l]));
            if (editando === 'nova') abrir(n.id);
          }}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <VincularTelegram />
      <VincularWhatsApp />
      <div className="panel grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-extrabold uppercase">Notícias</h2>
          <button type="button" className="btn-forte" onClick={() => abrir('nova')}>
            + Nova notícia
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={filtro.telegram}
            onClick={() => setFiltro((f) => ({ ...SEM_FILTRO, telegram: !f.telegram }))}
            className={`rounded-full border px-4 py-2 font-rotulo text-sm font-bold uppercase tracking-wider ${filtro.telegram ? 'border-av-amarelo bg-av-amarelo text-black' : 'border-av-amarelo/50 text-av-amarelo'}`}
          >
            Rascunhos do Telegram/WhatsApp ({dosRobos})
          </button>
          <select aria-label="Filtrar por aba" className={CAMPO} value={filtro.aba} onChange={(e) => setFiltro((f) => ({ ...f, telegram: false, aba: e.target.value as Filtro['aba'] }))}>
            <option value="">Todas as abas</option>
            <option value="arena">Notícias do Vale</option>
            <option value="mundo">Esporte Mundial</option>
          </select>
          <select aria-label="Filtrar por categoria" className={CAMPO} value={filtro.categoria} onChange={(e) => setFiltro((f) => ({ ...f, telegram: false, categoria: e.target.value }))}>
            <option value="">Todas as categorias</option>
            {CATEGORIAS_MIDIA.map((c) => (
              <option key={c.valor} value={c.valor}>
                {c.rotulo}
              </option>
            ))}
          </select>
          <select aria-label="Filtrar por situação" className={CAMPO} value={filtro.status} onChange={(e) => setFiltro((f) => ({ ...f, telegram: false, status: e.target.value as Filtro['status'] }))}>
            <option value="">Publicadas e rascunhos</option>
            <option value="publicado">Publicadas</option>
            <option value="rascunho">Rascunhos</option>
          </select>
        </div>

        {carregado && !erro && visiveis.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-av-cinza">
              <input
                type="checkbox"
                className="h-5 w-5 accent-av-vermelho"
                checked={todasMarcadas}
                onChange={() => {
                  setAviso('');
                  setMarcadas(todasMarcadas ? new Set() : new Set(visiveis.map((n) => n.id)));
                }}
              />
              Selecionar todas
            </label>
            {selecionadas.length > 0 && (
              <>
                <span className="text-sm text-av-branco">
                  {selecionadas.length === 1 ? '1 selecionada' : `${selecionadas.length} selecionadas`}
                </span>
                <button type="button" disabled={excluindo} onClick={() => void excluirSelecionadas()} className="btn-leve !border-av-vermelho/50 !text-av-vermelho-claro disabled:opacity-50">
                  {excluindo ? 'Excluindo…' : 'Excluir selecionadas'}
                </button>
                <button type="button" disabled={excluindo} onClick={() => setMarcadas(new Set())} className="btn-leve disabled:opacity-50">
                  Desmarcar
                </button>
              </>
            )}
          </div>
        )}
        {aviso && (
          <p role="status" className="text-sm text-av-cinza">
            {aviso}
          </p>
        )}

        {!carregado ? (
          <p className="text-av-cinza">Carregando…</p>
        ) : erro ? (
          <p className="text-[#ff8a8f]" role="alert">
            Não consegui carregar as notícias. Verifique a conexão e abra a aba de novo.
          </p>
        ) : visiveis.length === 0 ? (
          <p className="text-av-cinza">Nenhuma notícia com esse filtro.</p>
        ) : (
          <ul aria-label="Notícias" className="grid gap-2">
            {visiveis.map((n) => (
              <li key={n.id} className={`flex min-w-0 items-center gap-2 rounded-2xl border bg-av-grafite-2 pl-3 hover:border-av-vermelho ${marcadas.has(n.id) ? 'border-av-vermelho' : 'border-av-linha'}`}>
                <input
                  type="checkbox"
                  aria-label={`Selecionar "${n.titulo || 'Sem título'}"`}
                  className="h-5 w-5 shrink-0 cursor-pointer accent-av-vermelho"
                  checked={marcadas.has(n.id)}
                  onChange={() => marcar(n.id)}
                />
                <button type="button" onClick={() => abrir(n.id)} className="flex min-w-0 flex-1 items-center gap-4 p-3 pl-1 text-left">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={n.imagem_url || '/og-banner.jpg'} alt="" className="h-16 w-11 shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate">{n.titulo || 'Sem título'}</strong>
                    <small className="text-xs text-av-cinza">
                      {n.aba === 'mundo' ? 'Esporte Mundial' : 'Notícias do Vale'} · {CATEGORIAS_MIDIA.find((c) => c.valor === n.categoria)?.rotulo}
                      {n.origem === 'telegram' ? ' · Telegram' : n.origem === 'whatsapp' ? ' · WhatsApp' : ''}
                      {n.destaque && n.status === 'publicado' ? ' · ★ Tela inicial' : ''}
                    </small>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider ${n.status === 'publicado' ? 'bg-av-vermelho text-white' : 'border border-av-amarelo/60 text-av-amarelo'}`}
                  >
                    {n.status === 'publicado' ? 'No ar' : 'Rascunho'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
