'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { caminhoNoBucket } from '@/lib/midia/bucket';
import { COLUNAS_PATROCINADOR } from '@/lib/midia/patrocinador-colunas';
import type { Patrocinador } from '@/lib/supabase/types';
import { CAMPO, ROTULO } from '@/components/campeonatos/painel/estilos';

const COTAS = ['Master', 'Ouro', 'Prata', 'Bronze', 'Apoio'];
type Form = {
  nome: string;
  cota: string;
  valor_mensal: string;
  logo_initials: string;
  logo_cor: string;
  categoria: string;
  descricao: string;
  site_url: string;
  ativo: boolean;
};

function formDe(p: Patrocinador | null): Form {
  return {
    nome: p?.nome ?? '',
    cota: p?.cota ?? 'Bronze',
    valor_mensal: p ? String(p.valor_mensal ?? '') : '',
    logo_initials: p?.logo_initials ?? '',
    logo_cor: p?.logo_cor ?? '#e50914',
    categoria: p?.categoria ?? '',
    descricao: p?.descricao ?? '',
    site_url: p?.site_url ?? '',
    ativo: p?.ativo ?? true,
  };
}

type PropsEditor = { patrocinador: Patrocinador | null; userId: string; onSalvo: (p: Patrocinador) => void; onFechar: () => void };

function Editor({ patrocinador, userId, onSalvo, onFechar }: PropsEditor) {
  const [f, setF] = useState<Form>(() => formDe(patrocinador));
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(patrocinador?.logo_url ?? null);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const muda = (k: keyof Form) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const cotas = COTAS.includes(f.cota) ? COTAS : [f.cota, ...COTAS];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onFechar]);

  function escolherLogo(e: ChangeEvent<HTMLInputElement>) {
    const a = e.target.files?.[0];
    if (!a) return;
    if (!a.type.startsWith('image/') || a.size > 5 * 1024 * 1024) return setErro('O logo precisa ser uma imagem de até 5 MB.');
    setErro('');
    setArquivo(a);
    const leitor = new FileReader();
    leitor.onloadend = () => setPrevia(leitor.result as string);
    leitor.readAsDataURL(a);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const site = f.site_url.trim();
    if (!f.nome.trim()) return setErro('Informe o nome.');
    if (site && !/^https?:\/\/\S+$/.test(site)) return setErro('O site começa com https://');
    setSalvando(true);
    const sb = createClient();
    let logo_url = patrocinador?.logo_url ?? null;
    if (arquivo) {
      const caminho = `logos/${Date.now()}-${Math.random().toString(36).slice(2)}.${arquivo.name.split('.').pop()}`;
      const { error } = await sb.storage.from('patrocinadores').upload(caminho, arquivo, { cacheControl: '3600', upsert: false });
      if (error) {
        setSalvando(false);
        return setErro(`Não consegui enviar o logo: ${error.message}`);
      }
      logo_url = sb.storage.from('patrocinadores').getPublicUrl(caminho).data.publicUrl;
    }
    const dados = {
      nome: f.nome.trim(),
      cota: f.cota,
      valor_mensal: Number.parseFloat(f.valor_mensal.replace(',', '.')) || 0,
      logo_initials: f.logo_initials.trim() || f.nome.trim().slice(0, 4).toUpperCase(),
      logo_cor: f.logo_cor,
      logo_url,
      categoria: f.categoria.trim() || null,
      descricao: f.descricao.trim() || null,
      site_url: site || null,
      ativo: f.ativo,
    };
    const r = patrocinador
      ? await sb.from('patrocinadores').update(dados).eq('id', patrocinador.id).select(COLUNAS_PATROCINADOR).single()
      : await sb.from('patrocinadores').insert({ ...dados, created_by: userId }).select(COLUNAS_PATROCINADOR).single();
    setSalvando(false);
    if (r.error || !r.data) return setErro(`Não consegui salvar${r.error ? `: ${r.error.message}` : '.'}`);
    // Logo trocado: só agora, com tudo salvo, apaga o arquivo antigo.
    const antigo = arquivo ? caminhoNoBucket('patrocinadores', patrocinador?.logo_url) : null;
    if (antigo) await sb.storage.from('patrocinadores').remove([antigo]);
    // O banco não devolve o valor (0034): vale o que acabou de ser salvo.
    onSalvo({ ...(r.data as unknown as Patrocinador), valor_mensal: dados.valor_mensal });
  }

  const titulo = patrocinador ? 'Editar patrocinador' : 'Novo patrocinador';
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onFechar}>
      <form
        onSubmit={salvar}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="grid max-h-[90vh] w-full max-w-lg gap-4 overflow-y-auto rounded-[22px] border border-av-linha bg-av-grafite p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold uppercase">{titulo}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="grid h-10 w-10 place-items-center rounded-full border border-av-linha">
            ✕
          </button>
        </div>
        <label className="grid h-32 w-full cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-av-linha hover:border-av-vermelho">
          {previa ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previa} alt="Prévia do logo" className="max-h-28 max-w-full object-contain" />
          ) : (
            <span className="px-4 text-center text-sm text-av-cinza">Clique para enviar o logo (até 5 MB)</span>
          )}
          <input type="file" accept="image/*" aria-label="Logo do patrocinador" onChange={escolherLogo} className="sr-only" />
        </label>
        {!previa && (
          <div className="grid grid-cols-2 gap-3">
            <label className={ROTULO}>
              Iniciais
              <input maxLength={8} value={f.logo_initials} onChange={(e) => setF({ ...f, logo_initials: e.target.value.toUpperCase() })} className={CAMPO} />
            </label>
            <label className={ROTULO}>
              Cor
              <input type="color" value={f.logo_cor} onChange={muda('logo_cor')} className="h-[50px] w-full cursor-pointer rounded-2xl border border-av-linha bg-[#08080a] p-1" />
            </label>
          </div>
        )}
        <label className={ROTULO}>
          Nome
          <input value={f.nome} maxLength={80} onChange={muda('nome')} className={CAMPO} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={ROTULO}>
            Cota
            <select value={f.cota} onChange={muda('cota')} className={CAMPO}>
              {cotas.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className={ROTULO}>
            Valor por mês (R$)
            <input inputMode="decimal" value={f.valor_mensal} onChange={muda('valor_mensal')} className={CAMPO} />
          </label>
          <label className={ROTULO}>
            Categoria
            <input value={f.categoria} maxLength={60} onChange={muda('categoria')} className={CAMPO} />
          </label>
          <label className={ROTULO}>
            Site
            <input value={f.site_url} onChange={muda('site_url')} placeholder="https://..." className={CAMPO} />
          </label>
        </div>
        <label className={ROTULO}>
          Descrição
          <textarea value={f.descricao} onChange={muda('descricao')} rows={2} maxLength={300} className={`${CAMPO} resize-none`} />
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} className="h-5 w-5 accent-[#e50914]" />
          Aparece no site
        </label>
        {erro && (
          <p role="alert" className="text-sm text-av-vermelho-claro">
            {erro}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="btn-leve">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="btn-forte disabled:opacity-50">
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Aba Patrocinadores: adicionar, editar, esconder e excluir. */
export function AbaPatrocinadores({ iniciais, userId }: { iniciais: Patrocinador[]; userId: string }) {
  const [lista, setLista] = useState(iniciais);
  const [editando, setEditando] = useState<Patrocinador | 'novo' | null>(null);
  const [erro, setErro] = useState('');
  const fechar = useCallback(() => setEditando(null), []);

  async function excluir(p: Patrocinador) {
    setErro('');
    if (!window.confirm(`Excluir ${p.nome}?`)) return;
    const sb = createClient();
    const { error } = await sb.from('patrocinadores').delete().eq('id', p.id);
    if (error) return setErro(`Não consegui excluir: ${error.message}`);
    const logo = caminhoNoBucket('patrocinadores', p.logo_url);
    if (logo) await sb.storage.from('patrocinadores').remove([logo]);
    setLista((l) => l.filter((x) => x.id !== p.id));
  }

  return (
    <div className="panel grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-extrabold uppercase">Patrocinadores</h2>
        <button type="button" onClick={() => setEditando('novo')} className="btn-forte">
          + Adicionar
        </button>
      </div>
      {erro && (
        <p role="alert" className="text-sm text-av-vermelho-claro">
          {erro}
        </p>
      )}
      {lista.length === 0 && <p className="text-av-cinza">Nenhum patrocinador cadastrado.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {lista.map((p) => (
          <li key={p.id} className="grid content-between gap-4 rounded-2xl border border-av-linha bg-av-grafite-2 p-4 text-center">
            <div className="grid gap-3">
              <div className="grid h-20 w-full place-items-center overflow-hidden rounded-xl border border-av-linha bg-white/[0.03]">
                {p.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.logo_url} alt={p.nome} className="max-h-20 max-w-full object-contain p-1" />
                ) : (
                  <span className="font-display text-lg font-black" style={{ color: p.logo_cor || '#e50914' }}>
                    {p.logo_initials}
                  </span>
                )}
              </div>
              <div className="grid gap-1">
                <strong className="truncate text-sm">{p.nome}</strong>
                <small className="text-xs text-av-cinza">
                  Cota {p.cota} · R$ {Number(p.valor_mensal).toLocaleString('pt-BR')}/mês
                </small>
                <small className={`text-xs ${p.ativo ? 'text-emerald-300' : 'text-av-cinza'}`}>{p.ativo ? 'No site' : 'Escondido'}</small>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setEditando(p)} aria-label={`Editar ${p.nome}`} className="btn-leve !px-3 !py-2 !text-xs">
                Editar
              </button>
              <button type="button" onClick={() => void excluir(p)} aria-label={`Excluir ${p.nome}`} className="btn-leve !px-3 !py-2 !text-xs">
                Excluir
              </button>
            </div>
          </li>
        ))}
      </ul>
      {editando && (
        <Editor
          patrocinador={editando === 'novo' ? null : editando}
          userId={userId}
          onFechar={fechar}
          onSalvo={(p) => {
            setLista((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [...l, p]));
            setEditando(null);
          }}
        />
      )}
    </div>
  );
}
