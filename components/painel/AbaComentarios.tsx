'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { quandoFoi } from '@/lib/campeonatos/sumula';

type Status = 'pendente' | 'aprovado' | 'recusado';
type Comentario = { id: string; autor_nome: string; texto: string; status: Status; created_at: string; noticia: { id: string; titulo: string } | null };

const FILTROS: [Status, string][] = [
  ['pendente', 'Esperando'],
  ['aprovado', 'No site'],
  ['recusado', 'Recusados'],
];
const BOTAO = '!px-4 !py-2 !text-xs';

/** Comentários dos torcedores: só aparecem no site depois de aprovados aqui. */
export function AbaComentarios() {
  const [lista, setLista] = useState<Comentario[] | null>(null);
  const [filtro, setFiltro] = useState<Status>('pendente');
  const [erro, setErro] = useState('');

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const { data, error } = await createClient()
        .from('noticia_comentarios')
        .select('id, autor_nome, texto, status, created_at, noticia:noticias(id, titulo)')
        .order('created_at', { ascending: false })
        .limit(300);
      if (!vivo) return;
      if (error) setErro('Não consegui carregar os comentários. Atualize a página.');
      setLista((data ?? []) as unknown as Comentario[]);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  async function mudar(c: Comentario, status: Status) {
    setErro('');
    const { error } = await createClient().from('noticia_comentarios').update({ status }).eq('id', c.id);
    if (error) return setErro('Não consegui salvar. Tente de novo.');
    setLista((l) => (l ?? []).map((x) => (x.id === c.id ? { ...x, status } : x)));
  }

  async function apagar(c: Comentario) {
    setErro('');
    if (!window.confirm(`Apagar o comentário de ${c.autor_nome}?`)) return;
    const { error } = await createClient().from('noticia_comentarios').delete().eq('id', c.id);
    if (error) return setErro('Não consegui apagar. Tente de novo.');
    setLista((l) => (l ?? []).filter((x) => x.id !== c.id));
  }

  const visiveis = (lista ?? []).filter((c) => c.status === filtro);
  return (
    <div className="panel grid gap-4">
      <div className="grid gap-1">
        <h2 className="font-display text-2xl font-extrabold uppercase">Comentários</h2>
        <p className="text-sm text-av-cinza">O comentário do torcedor só aparece na notícia depois de aprovado.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTROS.map(([s, rotulo]) => (
          <button
            key={s}
            type="button"
            aria-pressed={filtro === s}
            onClick={() => setFiltro(s)}
            className={`rounded-full border px-4 py-2 font-rotulo text-sm font-bold uppercase tracking-wider ${filtro === s ? 'border-av-vermelho bg-av-vermelho text-white' : 'border-av-linha text-av-cinza'}`}
          >
            {rotulo} ({(lista ?? []).filter((c) => c.status === s).length})
          </button>
        ))}
      </div>
      {erro && (
        <p role="alert" className="text-sm text-av-vermelho-claro">
          {erro}
        </p>
      )}
      {lista === null ? (
        <p className="text-av-cinza">Carregando…</p>
      ) : visiveis.length === 0 ? (
        <p className="text-av-cinza">Nenhum comentário aqui.</p>
      ) : (
        <ul className="grid gap-3">
          {visiveis.map((c) => (
            <li key={c.id} className="grid gap-3 rounded-2xl border border-av-linha bg-av-grafite-2 p-4">
              <div className="min-w-0">
                <strong className="block truncate">{c.autor_nome}</strong>
                <small className="text-xs text-av-cinza">
                  {quandoFoi(c.created_at)} · em{' '}
                  <a href={`/noticias/${c.noticia?.id ?? ''}`} target="_blank" rel="noreferrer" className="underline">
                    {c.noticia?.titulo ?? 'notícia'}
                  </a>
                </small>
              </div>
              <p className="whitespace-pre-line break-words text-sm">{c.texto}</p>
              <div className="flex flex-wrap gap-2">
                {c.status !== 'aprovado' && (
                  <button type="button" className={`btn-forte ${BOTAO}`} onClick={() => void mudar(c, 'aprovado')}>
                    Aprovar
                  </button>
                )}
                {c.status !== 'recusado' && (
                  <button type="button" className={`btn-leve ${BOTAO}`} onClick={() => void mudar(c, 'recusado')}>
                    {c.status === 'aprovado' ? 'Tirar do site' : 'Recusar'}
                  </button>
                )}
                <button type="button" className={`btn-leve ${BOTAO}`} onClick={() => void apagar(c)}>
                  Apagar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
