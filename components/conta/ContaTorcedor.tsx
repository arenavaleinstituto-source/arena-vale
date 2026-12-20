'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { cargoDaSessao } from '@/lib/auth/cargo';
import { destinoPorCargo, type Cargo } from '@/lib/auth/rotas';
import { MSG, mensagemDeErroEmail, mensagemDeErroLogin } from '@/lib/auth/mensagens';

type Pessoa = { nome: string; email: string; cargo: Cargo; desativado: boolean };
type Aviso = { texto: string; erro: boolean } | null;

/** Só volta para uma notícia do próprio site. */
export function voltaSegura(v: string | null): string | null {
  return v && /^\/noticias\/[0-9a-f-]{36}$/i.test(v) ? v : null;
}

function mensagemDeCadastro(erro: { code?: string; message?: string; status?: number }): string {
  const t = `${erro.code ?? ''} ${erro.message ?? ''}`;
  if (/already|exists/i.test(t)) return 'Já existe uma conta com este e-mail. Use "Já tenho conta".';
  if (/weak_password|password/i.test(t)) return 'Escolha uma senha mais forte, com letras e números.';
  if (/rate|limit/i.test(t)) return 'Muitas tentativas seguidas. Espere alguns minutos.';
  if (/signup.*disabled|not allowed/i.test(t)) return 'A criação de contas está fechada no momento.';
  if (/email.*invalid|invalid.*email/i.test(t)) return 'Este e-mail não é válido.';
  return erro.status ? 'Não consegui criar a conta agora. Tente de novo.' : MSG.conexao;
}

export function ContaTorcedor() {
  const volta = voltaSegura(useSearchParams()?.get('volta') ?? null);
  const [pessoa, setPessoa] = useState<Pessoa | null | undefined>(undefined);
  const [modo, setModo] = useState<'criar' | 'entrar'>('criar');
  const [f, setF] = useState({ nome: '', email: '', senha: '' });
  const [mostrar, setMostrar] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [ocupado, setOcupado] = useState(false);

  async function quemEsta(): Promise<Pessoa | null> {
    const sb = createClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) return null;
    const [{ cargo, desativado }, { data }] = await Promise.all([cargoDaSessao(sb), sb.from('profiles').select('full_name').eq('id', user.id).maybeSingle()]);
    return { nome: (data as { full_name?: string } | null)?.full_name ?? '', email: user.email ?? '', cargo, desativado };
  }

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const p = await quemEsta().catch(() => null);
      if (vivo) setPessoa(p);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  /** Troca completa de página: o cabeçalho também passa a mostrar a conta. */
  const seguir = () => window.location.assign(volta ?? '/conta');

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    const email = f.email.trim();
    const nome = f.nome.replace(/\s+/g, ' ').trim();
    if (modo === 'criar' && nome.length < 3) return setAviso({ texto: 'Informe o seu nome.', erro: true });
    if (modo === 'criar' && f.senha.length < 8) return setAviso({ texto: 'A senha precisa ter pelo menos 8 letras ou números.', erro: true });
    setOcupado(true);
    try {
      const sb = createClient();
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email, password: f.senha });
        if (error) return setAviso({ texto: mensagemDeErroLogin(error), erro: true });
        return seguir();
      }
      const { data, error } = await sb.auth.signUp({
        email,
        password: f.senha,
        options: { data: { full_name: nome }, emailRedirectTo: `${window.location.origin}/auth/confirm?next=${encodeURIComponent(volta ? `/conta?volta=${encodeURIComponent(volta)}` : '/conta')}` },
      });
      if (error) return setAviso({ texto: mensagemDeCadastro(error), erro: true });
      if (data.session) return seguir();
      setModo('entrar');
      setF((x) => ({ ...x, senha: '' }));
      setAviso({ texto: 'Conta criada. Enviamos um e-mail para você confirmar; depois é só entrar.', erro: false });
    } catch {
      setAviso({ texto: MSG.conexao, erro: true });
    } finally {
      setOcupado(false);
    }
  }

  async function esqueci() {
    setAviso(null);
    if (!f.email.trim()) return setAviso({ texto: MSG.informeEmail, erro: true });
    const { error } = await createClient().auth.resetPasswordForEmail(f.email.trim(), { redirectTo: `${window.location.origin}/auth/confirm?next=/criar-senha` });
    setAviso(error ? { texto: mensagemDeErroEmail(error), erro: true } : { texto: MSG.resetEnviado, erro: false });
  }

  async function sair() {
    await createClient().auth.signOut();
    window.location.assign('/');
  }

  async function excluir() {
    setAviso(null);
    if (!window.confirm('Excluir a sua conta? As suas curtidas e os seus comentários somem junto. Não dá para desfazer.')) return;
    setOcupado(true);
    const r = await fetch('/api/conta', { method: 'DELETE' }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { erro?: string } | null;
    if (r?.ok) return window.location.assign('/');
    setOcupado(false);
    setAviso({ texto: j?.erro ?? MSG.conexao, erro: true });
  }

  const faixa = aviso && (
    <p
      role={aviso.erro ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3 !text-sm ${aviso.erro ? 'border-av-vermelho/50 bg-av-vermelho/10 !text-av-vermelho-claro' : 'border-emerald-500/40 bg-emerald-500/10 !text-emerald-300'}`}
    >
      {aviso.texto}
    </p>
  );

  if (pessoa === undefined) return <div className="quadro min-h-80" aria-busy="true" />;

  if (pessoa) {
    const painel = destinoPorCargo(pessoa.cargo);
    return (
      <section className="quadro">
        <h1>Minha conta</h1>
        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            ['Nome', pessoa.nome || '-'],
            ['E-mail', pessoa.email],
          ].map(([r, v]) => (
            <div key={r} className="min-w-0 rounded-2xl border border-[#262633] bg-[#0b0b10] px-4 py-3">
              <dt className="text-sm text-av-cinza">{r}</dt>
              <dd className="truncate font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        {pessoa.desativado ? <p>{MSG.desativado}</p> : <p>Com a sua conta você curte e comenta as notícias. O comentário aparece depois que a coordenação libera.</p>}
        {faixa}
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href={painel ?? volta ?? '/noticias'} className="acao">
            {painel ? 'Abrir meu painel' : volta ? 'Voltar para a notícia' : 'Ver as notícias'}
          </Link>
          <button type="button" className="acao neutra" onClick={() => void sair()}>
            Sair
          </button>
        </div>
        {!painel && !pessoa.desativado && (
          <button type="button" className="min-h-11 justify-self-start text-sm text-av-cinza underline hover:text-av-branco" disabled={ocupado} onClick={() => void excluir()}>
            Excluir minha conta
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="quadro">
      <h1>{modo === 'criar' ? 'Crie sua conta' : 'Entre na sua conta'}</h1>
      <p>Curta e comente as notícias da Arena Vale.</p>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['criar', 'Criar conta'],
            ['entrar', 'Já tenho conta'],
          ] as const
        ).map(([m, texto]) => (
          <button
            key={m}
            type="button"
            aria-pressed={modo === m}
            onClick={() => {
              setModo(m);
              setAviso(null);
            }}
            className={`min-h-[52px] rounded-2xl border px-3 text-sm font-bold ${modo === m ? 'border-av-vermelho bg-av-vermelho/10 text-av-branco' : 'border-[#262633] bg-[#0b0b10] text-av-cinza'}`}
          >
            {texto}
          </button>
        ))}
      </div>
      <form onSubmit={enviar} className="grid gap-4">
        {modo === 'criar' && (
          <label className="campo-loja">
            Nome (aparece nos comentários)
            <input className="input" required maxLength={60} autoComplete="name" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          </label>
        )}
        <label className="campo-loja">
          E-mail
          <input className="input" type="email" required autoComplete="email" maxLength={120} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </label>
        <label className="campo-loja">
          Senha
          <span className="relative">
            <input
              className="input !pr-24"
              type={mostrar ? 'text' : 'password'}
              required
              autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
              value={f.senha}
              onChange={(e) => setF({ ...f, senha: e.target.value })}
            />
            <button type="button" onClick={() => setMostrar((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl bg-[#1a1a24] px-3 py-2 text-xs text-[#e4e4e8]">
              {mostrar ? 'Ocultar' : 'Mostrar'}
            </button>
          </span>
        </label>
        {faixa}
        <button type="submit" className="acao disabled:opacity-60" disabled={ocupado}>
          {modo === 'criar' ? 'Criar conta' : 'Entrar'}
        </button>
      </form>
      {modo === 'entrar' ? (
        <button type="button" className="min-h-11 justify-self-start text-sm text-av-vermelho-claro hover:underline" onClick={() => void esqueci()}>
          Esqueci minha senha
        </button>
      ) : (
        <p className="!text-sm">
          Ao criar a conta você concorda com a{' '}
          <Link href="/privacidade" className="underline">
            política de privacidade
          </Link>
          .
        </p>
      )}
    </section>
  );
}
