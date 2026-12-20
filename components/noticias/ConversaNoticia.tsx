'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { quandoFoi } from '@/lib/campeonatos/sumula';

type Comentario = { id: string; autor_nome: string; texto: string; status: 'pendente' | 'aprovado'; created_at: string; meu: boolean };
type Dados = { logado: boolean; total: number; minha: boolean; comentarios: Comentario[] };

/** Curtidas e comentários no fim da notícia. Comentário de torcedor espera a coordenação liberar. */
export function ConversaNoticia({ noticiaId }: { noticiaId: string }) {
  const id = useId();
  const [d, setD] = useState<Dados | null>(null);
  const [indisponivel, setIndisponivel] = useState(false);
  const [texto, setTexto] = useState('');
  const [msg, setMsg] = useState<{ texto: string; erro: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const ler = useCallback(async (): Promise<Dados | null> => {
    const sb = createClient();
    const [u, c, l] = await Promise.all([
      sb.auth.getUser(),
      sb.rpc('curtidas_da_noticia', { p_noticia: noticiaId }),
      sb.rpc('comentarios_da_noticia', { p_noticia: noticiaId }),
    ]);
    if (c.error || l.error) return null;
    const linha = (c.data as { total: number; minha: boolean }[] | null)?.[0];
    return { logado: Boolean(u.data.user), total: linha?.total ?? 0, minha: linha?.minha ?? false, comentarios: (l.data ?? []) as Comentario[] };
  }, [noticiaId]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const r = await ler().catch(() => null);
      if (!vivo) return;
      setD(r);
      setIndisponivel(!r);
    })();
    return () => {
      vivo = false;
    };
  }, [ler]);

  // Sem resposta do banco, a notícia segue inteira, só sem a conversa.
  if (indisponivel) return null;

  async function curtir() {
    if (!d || ocupado) return;
    setMsg(null);
    setOcupado(true);
    const curtir = !d.minha;
    const { error } = await createClient().rpc('curtir_noticia', { p_noticia: noticiaId, p_curtir: curtir });
    setOcupado(false);
    if (error) return setMsg({ texto: error.message, erro: true });
    setD({ ...d, minha: curtir, total: Math.max(0, d.total + (curtir ? 1 : -1)) });
  }

  async function comentar(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setOcupado(true);
    const { data, error } = await createClient().rpc('comentar_noticia', { p_noticia: noticiaId, p_texto: texto });
    if (error) {
      setOcupado(false);
      return setMsg({ texto: error.message, erro: true });
    }
    setTexto('');
    const r = await ler();
    if (r) setD(r);
    setOcupado(false);
    setMsg({ texto: data === 'aprovado' ? 'Comentário publicado.' : 'Comentário enviado. Aparece para todos depois que a coordenação liberar.', erro: false });
  }

  async function apagar(c: Comentario) {
    setMsg(null);
    if (!d || !window.confirm('Apagar o seu comentário?')) return;
    const { error } = await createClient().rpc('apagar_meu_comentario', { p_comentario: c.id });
    if (error) return setMsg({ texto: error.message, erro: true });
    setD({ ...d, comentarios: d.comentarios.filter((x) => x.id !== c.id) });
  }

  const entrar = `/conta?volta=${encodeURIComponent(`/noticias/${noticiaId}`)}`;
  const liberados = d?.comentarios.filter((c) => c.status === 'aprovado').length ?? 0;
  const curtidas = d?.total === 1 ? '1 curtida' : `${d?.total ?? 0} curtidas`;

  return (
    <section aria-label="Comentários" className="grid min-h-40 content-start gap-5 border-t border-av-linha pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-extrabold uppercase">Comentários{d ? ` (${liberados})` : ''}</h2>
        {d &&
          (d.logado ? (
            <button type="button" aria-pressed={d.minha} disabled={ocupado} onClick={() => void curtir()} className={`${d.minha ? 'btn-forte' : 'btn-leve'} tabular-nums`}>
              <Coracao cheio={d.minha} /> {curtidas}
            </button>
          ) : (
            <Link href={entrar} className="btn-leve tabular-nums" aria-label={`${curtidas}. Entre para curtir`}>
              <Coracao cheio={false} /> {curtidas}
            </Link>
          ))}
      </div>

      {d?.logado && (
        <form onSubmit={comentar} className="grid gap-3">
          <label htmlFor={`${id}-c`} className="grid gap-1.5 text-sm text-av-cinza">
            Seu comentário
            <textarea id={`${id}-c`} className="input min-h-24 resize-y" required minLength={2} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
          <div className="flex items-center justify-between gap-3">
            <small className="text-xs tabular-nums text-av-cinza">{texto.length}/500</small>
            <button type="submit" className="btn-forte disabled:opacity-50" disabled={ocupado || texto.trim().length < 2}>
              Comentar
            </button>
          </div>
        </form>
      )}
      {d && !d.logado && (
        <p className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-av-linha bg-av-grafite-2 px-4 py-3 text-sm text-av-cinza">
          Entre na sua conta para curtir e comentar.
          <Link href={entrar} className="btn-forte">
            Entrar ou criar conta
          </Link>
        </p>
      )}
      {msg && (
        <p role={msg.erro ? 'alert' : 'status'} className={`text-sm ${msg.erro ? 'text-av-vermelho-claro' : 'text-emerald-300'}`}>
          {msg.texto}
        </p>
      )}

      {d && d.comentarios.length === 0 && <p className="text-sm text-av-cinza">Ninguém comentou ainda.</p>}
      {d && d.comentarios.length > 0 && (
        <ul className="grid gap-3">
          {d.comentarios.map((c) => (
            <li key={c.id} className="grid gap-2 rounded-2xl border border-av-linha bg-av-grafite-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <strong className="block truncate text-sm">{c.autor_nome}</strong>
                  <small className="text-xs text-av-cinza">
                    {quandoFoi(c.created_at)}
                    {c.status === 'pendente' ? ' · esperando a coordenação liberar' : ''}
                  </small>
                </div>
                {c.meu && (
                  <button type="button" className="btn-leve !px-3 !py-1.5 !text-xs" onClick={() => void apagar(c)}>
                    Apagar
                  </button>
                )}
              </div>
              <p className="whitespace-pre-line break-words text-base leading-relaxed text-[#d4d4da]">{c.texto}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Coracao({ cheio }: { cheio: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-4 w-4 ${cheio ? 'fill-current' : 'fill-none stroke-current stroke-2'}`}>
      <path d="M12 20.5S3.5 15.6 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.3-8.5 11.2-8.5 11.2Z" />
    </svg>
  );
}
