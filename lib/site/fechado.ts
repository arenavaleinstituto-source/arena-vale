/**
 * Site fechado ao público (pedido do proprietário, 21/12/2026).
 *
 * Em produção o site fica fechado até a Vercel ter SITE_ABERTO=1: quem chega vê só a tela "EM BREVE".
 * Passam sempre: login e criação de senha, as áreas da equipe (que têm o próprio porteiro), as rotas de
 * servidor (robôs, rotina diária, painel), os links de pagamento Pix e os arquivos de imagem/fonte.
 * Veem o site inteiro: quem abriu o link secreto (/previa?chave=…) e quem está logado com cargo da equipe.
 *
 * Arquivo puro: o proxy.ts liga isto ao pedido de verdade.
 */

export const COOKIE_PREVIA = 'av_previa';
export const CAMINHO_PREVIA = '/previa';

export function siteFechado(env: Record<string, string | undefined>): boolean {
  return env.VERCEL_ENV === 'production' && env.SITE_ABERTO !== '1';
}

const AREAS_DA_EQUIPE = ['/painel', '/coordenador', '/proprietario', '/moderador', '/capitao', '/delegado'];
const SEMPRE_ABERTAS = ['/login', '/criar-senha', '/auth', '/acesso-negado', '/pagar', ...AREAS_DA_EQUIPE];

/** Rotas de servidor que mostram dados do site a qualquer um: fechadas junto com as páginas. */
const API_PUBLICAS = [/^\/api\/galeria\//, /^\/api\/lembrete(\/|$)/, /^\/api\/campeonatos\/[^/]+\/sorteio$/];

/** Imagens, vídeos, fontes e o manifesto. robots.txt passa e diz aos buscadores para não entrar. */
const ARQUIVO = /\.(png|jpe?g|webp|gif|svg|ico|avif|mp4|webm|woff2?|ttf|otf|css|js|map|json|webmanifest)$/i;

const dentro = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

export function ehAreaDaEquipe(pathname: string): boolean {
  return AREAS_DA_EQUIPE.some((b) => dentro(pathname, b));
}

/** 'livre': segue normalmente. 'fechado': só passa com o link secreto ou login da equipe. */
export function decidirPeloFechamento(pathname: string, metodo: string): 'livre' | 'fechado' {
  if (pathname.startsWith('/_next/') || pathname === '/robots.txt' || ARQUIVO.test(pathname)) return 'livre';
  if (SEMPRE_ABERTAS.some((b) => dentro(pathname, b))) return 'livre';
  if (pathname.startsWith('/api/')) {
    return metodo === 'GET' && API_PUBLICAS.some((r) => r.test(pathname)) ? 'fechado' : 'livre';
  }
  return 'fechado';
}

const CARGOS_DA_EQUIPE = new Set(['coordenador', 'moderador', 'capitao', 'delegado']);
export const ehDaEquipe = (cargo: string) => CARGOS_DA_EQUIPE.has(cargo);

/** O cookie guarda o resumo da chave, nunca a chave. */
export async function resumoDaChave(chave: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`arena-vale-previa:${chave}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Compara sem deixar o tempo de resposta revelar quantas letras acertou. */
export function mesmaChave(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

export function paginaEmBreve(): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>ARENA VALE · Em breve</title>
<meta property="og:title" content="ARENA VALE">
<meta property="og:description" content="Em breve.">
<link rel="icon" href="/logo.png">
<style>
  @font-face{font-family:"Barlow Condensed";src:url("/fontes/BarlowCondensed-Bold.ttf") format("truetype");font-weight:700;font-display:swap}
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{height:100%}
  body{min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:32px 20px;
    background:radial-gradient(ellipse 70% 55% at 50% 0%,rgba(229,9,20,.22),transparent 70%),#0b0b0c;color:#f4f4f5;
    font-family:"Barlow Condensed","Arial Narrow",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
  main{width:100%;max-width:520px;display:flex;flex-direction:column;align-items:center;gap:20px}
  img{width:200px;max-width:60vw;height:auto}
  h1{font-size:clamp(44px,12vw,72px);line-height:.95;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
  h1 span{color:#e50914}
  p{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:17px;line-height:1.5;color:#a1a1aa}
</style>
</head>
<body>
<main>
  <img src="/logo-transparente.png" alt="ARENA VALE" width="200" height="200">
  <h1>EM <span>BREVE</span></h1>
  <p>O novo site da ARENA VALE está quase pronto.</p>
</main>
</body>
</html>`;
}
