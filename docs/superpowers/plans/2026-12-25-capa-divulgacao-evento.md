# Arte de divulgação do evento na lista — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A coordenação e o moderador do evento enviam a arte de divulgação (deitada) no painel, e as listas públicas de campeonatos/torneios viram linhas com a arte à esquerda e o nome à direita.

**Architecture:** Nova coluna `campeonatos.capa_url` (migração 0032, auditada no histórico). Envio pelo servidor, igual ao escudo: `POST/DELETE /api/campeonatos/[id]/capa` confere `pode_editar_campeonato` e grava no bucket `campeonatos` (pasta `capas/`) com `createAdminClient(user.id)`. A aba Dados ganha o bloco da arte; `CartaoCampeonato` vira uma linha com moldura 4:3 (arte ou escudo), usada em `/campeonatos`, `/torneios` e `/modalidades/[slug]`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Supabase (Postgres + Storage), Tailwind `av-*`, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-capa-divulgacao-evento-design.md`

## Global Constraints

- Interface e código em português; botões, títulos e selos em CAIXA ALTA (`btn-forte`, `btn-leve`, `font-rotulo uppercase tracking-wider`).
- Campo de arquivo com `.input-arquivo`; rótulos com `ROTULO` de `components/campeonatos/painel/estilos.ts`.
- Sem emoji como ícone e sem seta grudada em texto.
- Moldura da arte: proporção 4:3, `object-cover` centrado, cantos `rounded-xl`, borda `border-av-linha` (vermelha no hover/foco). Computador: **240 px** de largura. Celular: largura total, em cima dos textos.
- Imagem até 5 MB (`LIMITE_ESCUDO` de `lib/imagem/receber-escudo.ts`), só `image/*`.
- Migração idempotente; TESTES antes de produção; produção, publicação e GitHub só com autorização do proprietário.
- Arquivos novos: `react-hooks/*` como erro (ESLint). Testes rodam a partir de `C:\` maiúsculo.

## Review Focus

1. Nome muito longo ("JASC 2026 - FASE ESTADUAL" e maiores) no celular: quebra em várias linhas sem empurrar a página para o lado. Teste: o `strong` do nome não tem `truncate`/`whitespace-nowrap` e tem `break-words` (Task 4).
2. Moderador de outro evento tentando enviar ou tirar a arte por fora da tela: 403 nos dois métodos (Task 2).
3. Trocar a arte e a lista continuar com a antiga por cache: nome do arquivo com `Date.now()`; duas gravações seguidas geram caminhos diferentes (Task 2).
4. Lista com eventos com e sem arte misturados: todas as molduras com o mesmo tamanho. Teste: com e sem `capa_url`, o elemento da moldura tem as mesmas classes de tamanho (`aspect-[4/3]` e `sm:w-60`) (Task 4).
5. Falha no envio (sem conexão, arquivo grande): a prévia anterior continua, a mensagem de erro aparece e o campo volta a ficar habilitado (Task 3).

---

### Task 1: Migração 0032 (coluna + histórico)

**Files:**
- Create: `supabase/migrations/0032_capa_evento.sql`
- Modify: `lib/historico/texto.ts`
- Test: `lib/historico/texto.test.ts`

**Interfaces:**
- Produces: coluna `public.campeonatos.capa_url text null`; o histórico registra `capa_url` nas mudanças de `campeonatos`.

- [ ] **Step 1: Teste das frases** — no estilo dos casos de `logo_url` em `texto.test.ts`: mudança só de `capa_url` com valor → `"Trocou a arte de divulgação do campeonato <alvo>"`; de valor para `null` → `"Tirou a arte de divulgação do campeonato <alvo>"`; o endereço não aparece no detalhe.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run lib/historico` → FAIL nas duas frases.
- [ ] **Step 3: Implementar** — `'capa_url'` em `SEM_VALOR`; logo após a linha de `logo_url` no `case 'campeonatos'`: `if (so('capa_url')) return m.capa_url.depois ? \`Trocou a arte de divulgação do campeonato ${alvo}\` : \`Tirou a arte de divulgação do campeonato ${alvo}\`;`
- [ ] **Step 4: Migração** — `alter table public.campeonatos add column if not exists capa_url text;` e `create or replace function public.anotar_historico()` copiada **inteira e sem outra mudança** da versão mais recente (`0030_pacote_organizacao.sql`, a partir da linha 51), acrescentando `'capa_url'` ao fim do array de `when 'campeonatos' then array[...]`; repetir `revoke all on function public.anotar_historico() from public, anon, authenticated, service_role;` e terminar com `notify pgrst, 'reload schema';`. Nenhuma política nova (escrita pela rota com service role; leitura já pública pelo RLS de `campeonatos`).
- [ ] **Step 5: Rodar** — `npx vitest run lib/historico` → PASS; `npm run test:db` → PASS; depois `npm run db:teste:popular`.
- [ ] **Step 6: Commit** — `git add -- supabase/migrations/0032_capa_evento.sql lib/historico/texto.ts lib/historico/texto.test.ts && git commit -m "feat(campeonatos): coluna capa_url e histórico da arte de divulgação"`

### Task 2: Rota `POST/DELETE /api/campeonatos/[id]/capa`

**Files:**
- Create: `lib/imagem/receber-capa.ts`
- Create: `app/api/campeonatos/[id]/capa/route.ts`
- Test: `app/api/campeonatos/[id]/capa/route.test.ts`

**Interfaces:**
- Consumes: `lerArquivoDoFormulario` (`lib/imagem/receber-escudo.ts`); `UUID_RE` (`lib/midia/galeria`); RPC `pode_editar_campeonato({ c: id })`.
- Produces:
  - `guardarCapa(admin: SupabaseClient, id: string, arquivo: Blob): Promise<string>` — grava os bytes como vieram em `capas/${id}-${Date.now()}.jpg` no bucket `campeonatos`, `contentType: arquivo.type || 'image/jpeg'`, `upsert: true`; devolve a URL pública.
  - `POST` (multipart `arquivo`) → `{ ok: true, url }` e `campeonatos.capa_url = url`.
  - `DELETE` → `{ ok: true }` e `campeonatos.capa_url = null` (o arquivo antigo fica no bucket, como no escudo).
  - Erros `{ ok: false, erro }`: 400 `'Campeonato inválido.'`, 401 `'Entre de novo no painel.'`, 403 `'Sem permissão.'`, 400 do `lerArquivoDoFormulario`, 500 `'Não consegui guardar a arte.'` / `'Não consegui tirar a arte.'`.

- [ ] **Step 1: Testes** — esqueleto de mocks de `app/api/times/[id]/escudo/route.test.ts` (sem `prepararEscudo`). Casos: `POST` sem login → 401; `POST` com `pode=false` → 403 e nenhum upload; id `'abc'` → 400; arquivo de `5*1024*1024+1` bytes → 400 `'A imagem passa de 5 MB.'`; tipo `text/plain` → 400; `POST` válido → 200, upload com caminho que casa `/^capas\/<ID>-\d+\.jpg$/` e `updates` = `[{ capa_url: 'https://cdn.test/capas/...' }]`; dois `POST` com `vi.spyOn(Date, 'now')` devolvendo 1 e 2 → caminhos diferentes; `DELETE` com `pode=false` → 403; `DELETE` válido → 200 e `updates` = `[{ capa_url: null }]`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run "app/api/campeonatos/[id]/capa"` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar** `guardarCapa` e a rota no formato de `app/api/campeonatos/[id]/escudo/route.ts` (`dynamic = 'force-dynamic'`, `maxDuration = 60`, `erro(status, mensagem)`); login + permissão numa função local usada pelos dois métodos.
- [ ] **Step 4: Rodar** — mesmo comando → PASS.
- [ ] **Step 5: Commit** — `git add -- lib/imagem/receber-capa.ts "app/api/campeonatos/[id]/capa" && git commit -m "feat(campeonatos): rota para enviar e tirar a arte de divulgação"`

### Task 3: Bloco da arte na aba Dados do painel

**Files:**
- Modify: `components/campeonatos/painel/api.ts`
- Modify: `components/campeonatos/painel/AbaDadosCampeonato.tsx`
- Modify: `components/campeonatos/painel/GerenciarCampeonato.tsx` (tipo na linha ~34 e `select` da linha ~66 ganham `capa_url`)
- Test: `components/campeonatos/painel/abas.test.tsx` (`describe('AbaDadosCampeonato')`)

**Interfaces:**
- Consumes: rota do Task 2; `reduzirImagem(arquivo: File, max = 1200): Promise<Blob>` (`lib/ui/imagem.ts`); `MolduraDaArte` do Task 4 — **por isso o Task 4 vem antes deste na execução** (ver ordem no fim).
- Produces:
  - `enviarCapa(id: string, imagem: Blob): Promise<{ ok: true; url: string } | { ok: false; erro: string }>` — `FormData` com `arquivo` (`'arte.jpg'`), `POST /api/campeonatos/${id}/capa`; falha de rede → `'Não consegui enviar a arte. Verifique a conexão.'`.
  - `tirarCapa(id: string): Promise<{ ok: true } | { ok: false; erro: string }>` — `DELETE`; falha de rede → `'Não consegui tirar a arte. Verifique a conexão.'`.
  - Prop `campeonato` de `AbaDadosCampeonato` ganha `capa_url: string | null`.

- [ ] **Step 1: Testes** (mock de `./api` e de `@/lib/ui/imagem` com `reduzirImagem: async (f) => f`):
  - sem arte: campo com rótulo `'Enviar a arte de divulgação'`; sem botão `'Tirar a arte'`;
  - escolher um PNG → `enviarCapa(campeonato.id, <blob>)`; a `img` `alt="Arte de divulgação de <nome>"` passa a ter a URL devolvida; aparece `'Arte atualizada.'`; `onMudou` chamado;
  - com `capa_url`: rótulo `'Trocar a arte de divulgação'`; clicar `'Tirar a arte'` → `tirarCapa(id)`, a `img` some (volta o escudo na moldura), `'Arte retirada.'`;
  - `enviarCapa` → `{ ok: false, erro: 'A imagem passa de 5 MB.' }`: mensagem exibida, prévia anterior mantida, campo habilitado;
  - `text/plain` ou acima de 5 MB → `'A arte precisa ser uma imagem de até 5 MB.'` e `enviarCapa` não é chamado.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run components/campeonatos/painel/abas.test.tsx` → FAIL.
- [ ] **Step 3: Implementar** — bloco `grid gap-3 border-t border-av-linha pt-4` abaixo do escudo: `h3` `'Arte de divulgação'` (`font-rotulo uppercase tracking-wider`); ajuda em `text-av-cinza`: `'Aparece ao lado do nome na lista de campeonatos e torneios. Tamanho ideal: 1200 x 900.'`; prévia com `<MolduraDaArte campeonato={{ nome, logo_url, capa_url }} />` (mesma moldura da lista); `<label className={ROTULO}>` com `input type="file" accept="image/png,image/jpeg,image/webp" className="input-arquivo"`; `btn-leve` `'Tirar a arte'` quando houver arte. Enquanto envia: input `disabled` e `'Enviando a arte...'`; no fim sempre reabilita e limpa o input. `reduzirImagem(arquivo, 1200)` antes de `enviarCapa`. Reaproveita o `msg` existente. `GerenciarCampeonato` passa `capa_url`.
- [ ] **Step 4: Rodar** — `npx vitest run components/campeonatos/painel` → PASS.
- [ ] **Step 5: Commit** — `git add -- components/campeonatos/painel/api.ts components/campeonatos/painel/AbaDadosCampeonato.tsx components/campeonatos/painel/GerenciarCampeonato.tsx components/campeonatos/painel/abas.test.tsx && git commit -m "feat(painel): enviar, trocar e tirar a arte de divulgação do evento"`

### Task 4: Lista em linhas com a arte

**Files:**
- Modify: `lib/campeonatos/busca.ts` (`ResumoCampeonato` ganha `capa_url: string | null`; `paraResumo` lê `(c.capa_url as string | null) ?? null`; `COLUNAS` e `COLUNAS_PAGINA` ganham `capa_url`)
- Modify: `components/campeonatos/CartaoCampeonato.tsx`
- Modify: `components/campeonatos/ListaDeEventos.tsx` e `app/modalidades/[slug]/page.tsx` (contêiner da lista)
- Test: `components/campeonatos/campeonatos.test.tsx` (e os objetos `ResumoCampeonato` de outros testes ganham `capa_url: null` se o `typecheck` pedir)

**Interfaces:**
- Consumes: `capa_url` do Task 1.
- Produces (em `CartaoCampeonato.tsx`):
  - `MolduraDaArte({ campeonato }: { campeonato: { nome: string; logo_url: string | null; capa_url: string | null } })` — `div` `relative aspect-[4/3] w-full sm:w-60 shrink-0 overflow-hidden rounded-xl border border-av-linha bg-av-grafite-2 grid place-items-center`; com arte: `img` `alt="Arte de divulgação de <nome>"`, `h-full w-full object-cover`, `loading="lazy"`; sem arte: `EscudoCampeonato` 112 px.
  - `LISTA_DE_EVENTOS = 'grid border-t border-av-linha'` — classe do contêiner das linhas.
  - `CartaoCampeonato` com a mesma assinatura de hoje.

- [ ] **Step 1: Testes** em `campeonatos.test.tsx`:
  - com `capa_url: 'https://cdn.test/a.jpg'`: o link tem `img` `alt="Arte de divulgação de <nome>"` com esse `src` e nenhum escudo;
  - com `capa_url: null`: o escudo aparece dentro da moldura e não há `img` de arte;
  - nos dois casos, a moldura tem as classes `aspect-[4/3]` e `sm:w-60`;
  - o `strong` do nome tem `break-words` e não tem `truncate`;
  - a ordem dentro do link é moldura → modalidade/ano → nome → selo da fase (ou `'Encerrado'`).
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run components/campeonatos/campeonatos.test.tsx` → FAIL.
- [ ] **Step 3: Implementar**
  - `CartaoCampeonato`: `Link` `group flex flex-col gap-4 border-b border-av-linha py-5 sm:flex-row sm:items-center sm:gap-8`, foco visível; `MolduraDaArte` (borda vira `border-av-vermelho` com `group-hover`/`group-focus-visible`; transição só com `motion-safe:`); bloco de textos `grid justify-items-start gap-2 text-left`: modalidade · categoria · ano (`font-rotulo text-sm font-bold uppercase tracking-wider text-av-cinza`), nome (`font-display text-2xl sm:text-3xl font-extrabold uppercase leading-tight break-words`), selo como hoje.
  - `ListaDeEventos` e `modalidades/[slug]`: trocar o `div` com `gridTemplateColumns` por `<div className={LISTA_DE_EVENTOS}>`.
- [ ] **Step 4: Rodar** — `npx vitest run components/campeonatos lib/campeonatos` → PASS.
- [ ] **Step 5: Commit** — `git add -- lib/campeonatos/busca.ts components/campeonatos/CartaoCampeonato.tsx components/campeonatos/ListaDeEventos.tsx "app/modalidades/[slug]/page.tsx" components/campeonatos/campeonatos.test.tsx && git commit -m "feat(campeonatos): lista em linhas com a arte de divulgação"`

### Task 5: Conferência final, roteiro dos ajudantes e documentação

**Files:**
- Modify: `CLAUDE.md` (seção Championships, uma linha: `campeonatos.capa_url` (0032) é a arte de divulgação, enviada pela aba Dados via `POST/DELETE /api/campeonatos/[id]/capa` com a mesma permissão do escudo; aparece na lista em linhas (`CartaoCampeonato`/`MolduraDaArte`), com o escudo no lugar quando falta; a página do evento não a usa)
- Roteiro de testes (artifact `D1t6zAgsiq8nr6KmSVH4Rr`, aba Tarefas, "Novidades", antes de "Limpeza no fim"), linha "Esperando": *Painel > Campeonatos > abrir um evento > Dados: enviar uma arte deitada, conferir na lista de Campeonatos (ou Torneios) no celular e no computador, trocar e tirar (volta o escudo). Repetir como moderador do evento.*

- [ ] **Step 1:** `npm run typecheck` → sem erros; `npm run lint` → sem erros novos.
- [ ] **Step 2:** `npx vitest run components/campeonatos lib/campeonatos lib/historico "app/api/campeonatos"` → PASS.
- [ ] **Step 3:** `npm run dev:teste`; como coordenador e depois como moderador do evento (contas do `db:teste:popular`): enviar uma arte 1200 x 900 e uma de outro formato, conferir `/campeonatos`, `/torneios` e uma `/modalidades/<slug>` em 390px e 1280px (sem sobra para o lado, molduras iguais com e sem arte), trocar e tirar; conferir a entrada no histórico do proprietário.
- [ ] **Step 4:** `node .claude/skills/hallmark/scripts/sloplint.mjs components/campeonatos/CartaoCampeonato.tsx components/campeonatos/painel/AbaDadosCampeonato.tsx` → sem `FAIL`; tratar `REFLEX`.
- [ ] **Step 5:** Atualizar o roteiro de testes (`read_artifact` → `edit_version`) e o `CLAUDE.md`; commit do `CLAUDE.md` por caminho.
- [ ] **Step 6:** Avisar o proprietário: migração 0032 testada no TESTES; produção e publicação só com autorização.

**Ordem de execução:** Task 1 → Task 2 → Task 4 → Task 3 → Task 5.
