import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { lerCargo, type QuemEsta } from '@/lib/auth/cargo';
import { decidirRota, enderecoDeLogin } from '@/lib/auth/rotas';
import {
  CAMINHO_PREVIA,
  COOKIE_PREVIA,
  decidirPeloFechamento,
  ehAreaDaEquipe,
  ehDaEquipe,
  mesmaChave,
  paginaEmBreve,
  resumoDaChave,
  siteFechado,
} from '@/lib/site/fechado';

/**
 * Porteiro do site.
 *
 * 1. Site fechado ao público (lib/site/fechado.ts): sem o link secreto ou login da equipe, só "EM BREVE".
 * 2. Áreas da equipe (spec 5.5). O cargo vem sempre do banco.
 *    - sem login          → /login?next=<rota>
 *    - cargo insuficiente → /acesso-negado
 *    - /proprietario para quem não é o dono → 404 comum (a área "não existe")
 *    Cada página repete a checagem no servidor e o RLS é a barreira final.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const fechado = siteFechado(process.env);
  const chave = process.env.SITE_CHAVE_PREVIA?.trim() ?? '';

  if (pathname === CAMINHO_PREVIA) return await abrirPrevia(request, chave);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let resposta = NextResponse.next({ request });
  let quem: QuemEsta | null = null;
  const quemEsta = async (): Promise<QuemEsta> => {
    if (quem) return quem;
    if (!url || !anon) return (quem = { cargo: 'visitante', ehDono: false, userId: null });
    const supabase = createServerClient(url, anon, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookies: { name: string; value: string; options?: CookieOptions }[]) {
          cookies.forEach(({ name, value }) => request.cookies.set(name, value));
          resposta = NextResponse.next({ request });
          cookies.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
        },
      },
    });
    return (quem = await lerCargo(supabase));
  };

  if (fechado && decidirPeloFechamento(pathname, request.method) === 'fechado') {
    const temPrevia = chave !== '' && mesmaChave(request.cookies.get(COOKIE_PREVIA)?.value ?? '', await resumoDaChave(chave));
    const temSessao = request.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));
    if (!temPrevia && !(temSessao && ehDaEquipe((await quemEsta()).cargo))) return emBreve(pathname);
  }

  if (!ehAreaDaEquipe(pathname)) return resposta;

  const naoEncontrado = () => NextResponse.rewrite(new URL('/_nao-existe', request.url));
  if (!url || !anon) {
    if (pathname.startsWith('/proprietario')) return naoEncontrado();
    return NextResponse.redirect(new URL('/login', request.url));
  }
  const { cargo, ehDono } = await quemEsta();
  const decisao = decidirRota(pathname, cargo, ehDono);

  if (decisao === 'nao-encontrado') return naoEncontrado();
  if (decisao === 'login') {
    return NextResponse.redirect(new URL(enderecoDeLogin(pathname, request.nextUrl.search), request.url));
  }
  if (decisao === 'negado') return NextResponse.redirect(new URL('/acesso-negado', request.url));
  return resposta;
}

function emBreve(pathname: string): NextResponse {
  const cabecalhos = { 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'private, no-store' };
  if (pathname.startsWith('/api/')) return NextResponse.json({ erro: 'Não encontrado.' }, { status: 404, headers: cabecalhos });
  return new NextResponse(paginaEmBreve(), { status: 200, headers: { ...cabecalhos, 'content-type': 'text/html; charset=utf-8' } });
}

/** /previa?chave=… guarda o passe no aparelho; /previa?sair=1 tira. */
async function abrirPrevia(request: NextRequest, chave: string): Promise<NextResponse> {
  const inicio = NextResponse.redirect(new URL('/', request.url));
  if (request.nextUrl.searchParams.has('sair')) {
    inicio.cookies.delete(COOKIE_PREVIA);
    return inicio;
  }
  const enviada = request.nextUrl.searchParams.get('chave') ?? '';
  if (!chave || !mesmaChave(await resumoDaChave(enviada), await resumoDaChave(chave))) return emBreve(CAMINHO_PREVIA);
  inicio.cookies.set(COOKIE_PREVIA, await resumoDaChave(chave), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
  });
  return inicio;
}

export const config = {
  // Tudo, menos os arquivos internos do Next (o resto é decidido em lib/site/fechado.ts).
  matcher: ['/((?!_next/static|_next/image).*)'],
};
