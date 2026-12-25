# Capa de divulgação do evento — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A coordenação e o moderador do evento enviam a arte de divulgação (capa) no painel, e a página pública do campeonato/torneio mostra a arte inteira, entre o topo e as abas.

**Architecture:** Nova coluna `campeonatos.capa_url` (migração 0032, auditada no histórico). Envio pelo servidor, igual ao escudo: `POST/DELETE /api/campeonatos/[id]/capa` confere `pode_editar_campeonato`, grava no bucket `campeonatos` (pasta `capas/`) com `createAdminClient(user.id)`. A aba Dados ganha o bloco da capa; `PaginaDoEvento` mostra um componente cliente `CapaDoEvento` com tela cheia em `<dialog>`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Supabase (Postgres + Storage), Tailwind `av-*`, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-capa-divulgacao-evento-design.md`

## Global Constraints

- Toda a interface e o código em português; botões, títulos e selos em CAIXA ALTA (classes já existentes: `btn-forte`, `btn-leve`, `font-rotulo uppercase tracking-wider`).
- Campo de arquivo com `.input-arquivo`; rótulos com `ROTULO` de `components/campeonatos/painel/estilos.ts`.
- Sem emoji como ícone e sem seta grudada em texto; o botão de fechar usa o ícone `X` de `lucide-react` com `aria-label="Fechar"`.
- A arte nunca é cortada: `object-contain`.
- Imagem até 5 MB (`LIMITE_ESCUDO` de `lib/imagem/receber-escudo.ts`), só `image/*`.
- Trancar rolagem em `document.documentElement.style.overflow`, nunca no `body`.
- Migração idempotente; roda no TESTES antes de produção, e produção só com autorização do proprietário. Nada é publicado nem enviado ao GitHub sem autorização.
- Arquivos novos: `react-hooks/*` como erro (ESLint). Testes rodam a partir de `C:\` maiúsculo.

## Review Focus

1. Arte muito alta (Story 1080×1920) no computador: não pode empurrar as abas para fora da tela — altura máxima `70vh` na página, sem corte. Teste: a `<img>` da capa tem as classes `object-contain` e `max-h-[70vh]` (Task 4).
2. Moderador de outro evento tentando enviar ou tirar a capa por fora da tela: 403 nos dois métodos. Teste no Task 2 (`POST` e `DELETE` com `pode=false`).
3. Trocar a capa e a página continuar mostrando a antiga por causa do cache do navegador: o nome do arquivo leva `Date.now()`. Teste: duas gravações seguidas geram caminhos diferentes (Task 2).
4. Tirar a capa: a página volta exatamente ao que era, sem espaço vazio. Teste: com `capa_url: null` não existe `figure` da capa (Task 4).
5. Falha no envio (sem conexão, arquivo grande): a capa anterior continua na prévia e aparece a mensagem de erro, sem travar o botão. Teste no Task 3.

---

### Task 1: Migração 0032 (coluna + histórico)

**Files:**
- Create: `supabase/migrations/0032_capa_evento.sql`
- Modify: `lib/historico/texto.ts` (frase e `SEM_VALOR`)
- Test: `lib/historico/texto.test.ts`

**Interfaces:**
- Produces: coluna `public.campeonatos.capa_url text null`; histórico registra `capa_url` em mudanças de `campeonatos`.

- [ ] **Step 1: Teste da frase do histórico** — em `texto.test.ts`, no estilo dos casos de `logo_url` já existentes: mudança só de `capa_url` com valor → `"Trocou a capa de divulgação do campeonato <alvo>"`; de valor para `null` → `"Tirou a capa de divulgação do campeonato <alvo>"`; e o valor (endereço) não aparece no detalhe.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run lib/historico` → FAIL nas duas frases.
- [ ] **Step 3: Implementar** — em `texto.ts`, acrescentar `'capa_url'` a `SEM_VALOR` e, logo após a linha de `logo_url` no `case 'campeonatos'`: `if (so('capa_url')) return m.capa_url.depois ? \`Trocou a capa de divulgação do campeonato ${alvo}\` : \`Tirou a capa de divulgação do campeonato ${alvo}\`;`
- [ ] **Step 4: Escrever a migração** — `alter table public.campeonatos add column if not exists capa_url text;` e então `create or replace function public.anotar_historico()` copiada **inteira e sem outra mudança** da versão mais recente (`0030_pacote_organizacao.sql`, linha 51 em diante), acrescentando `'capa_url'` ao fim do array de `when 'campeonatos' then array[...]`; repetir o `revoke all on function public.anotar_historico() from public, anon, authenticated, service_role;` e terminar com `notify pgrst, 'reload schema';`. Nenhuma política nova (a escrita é pela rota com service role; leitura já é pública pelo RLS de `campeonatos`).
- [ ] **Step 5: Rodar** — `npx vitest run lib/historico` → PASS. Depois `npm run test:db` (aplica todas as migrações no TESTES) → PASS, e em seguida `npm run db:teste:popular`.
- [ ] **Step 6: Commit** — `git add -- supabase/migrations/0032_capa_evento.sql lib/historico/texto.ts lib/historico/texto.test.ts && git commit -m "feat(campeonatos): coluna capa_url e histórico da capa de divulgação"`

### Task 2: Rota `POST/DELETE /api/campeonatos/[id]/capa`

**Files:**
- Create: `lib/imagem/receber-capa.ts`
- Create: `app/api/campeonatos/[id]/capa/route.ts`
- Test: `app/api/campeonatos/[id]/capa/route.test.ts`

**Interfaces:**
- Consumes: `lerArquivoDoFormulario`, `LIMITE_ESCUDO` (`lib/imagem/receber-escudo.ts`); `UUID_RE` (`lib/midia/galeria`); RPC `pode_editar_campeonato({ c: id })`.
- Produces:
  - `guardarCapa(admin: SupabaseClient, id: string, arquivo: Blob): Promise<string>` — grava os bytes como vieram em `capas/${id}-${Date.now()}.jpg` no bucket `campeonatos`, `contentType: arquivo.type || 'image/jpeg'`, `upsert: true`; devolve a URL pública. Sem redimensionar no servidor (o navegador já reduz).
  - `POST` (multipart `arquivo`) → `{ ok: true, url }` e `campeonatos.capa_url = url`.
  - `DELETE` → `{ ok: true }` e `campeonatos.capa_url = null` (o arquivo antigo fica no bucket, como acontece com o escudo).
  - Erros `{ ok: false, erro }`: 400 `'Campeonato inválido.'` (id não-UUID), 401 `'Entre de novo no painel.'`, 403 `'Sem permissão.'`, 400 do `lerArquivoDoFormulario`, 500 `'Não consegui guardar a capa.'` / `'Não consegui tirar a capa.'`.

- [ ] **Step 1: Testes** — copiar o esqueleto de mocks de `app/api/times/[id]/escudo/route.test.ts` (sem o mock de `prepararEscudo`). Casos: `POST` sem login → 401; `POST` com `pode=false` → 403 e nenhum upload; id `'abc'` → 400; arquivo de `5*1024*1024+1` bytes → 400 `'A imagem passa de 5 MB.'`; tipo `text/plain` → 400; `POST` válido → 200, um upload com caminho que casa `/^capas\/<ID>-\d+\.jpg$/`, `updates` = `[{ capa_url: 'https://cdn.test/capas/...' }]`; dois `POST` válidos seguidos (com `vi.spyOn(Date, 'now')` devolvendo 1 e depois 2) → caminhos diferentes; `DELETE` com `pode=false` → 403; `DELETE` válido → 200 e `updates` = `[{ capa_url: null }]`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run "app/api/campeonatos/[id]/capa"` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar** `guardarCapa` e a rota, no formato de `app/api/campeonatos/[id]/escudo/route.ts` (`dynamic = 'force-dynamic'`, `maxDuration = 60`, função `erro(status, mensagem)`); a checagem de login + permissão fica numa função local usada pelos dois métodos.
- [ ] **Step 4: Rodar** — mesmo comando → PASS.
- [ ] **Step 5: Commit** — `git add -- lib/imagem/receber-capa.ts "app/api/campeonatos/[id]/capa" && git commit -m "feat(campeonatos): rota para enviar e tirar a capa de divulgação"`

### Task 3: Bloco da capa na aba Dados do painel

**Files:**
- Modify: `components/campeonatos/painel/api.ts` (duas funções)
- Modify: `components/campeonatos/painel/AbaDadosCampeonato.tsx`
- Modify: `components/campeonatos/painel/GerenciarCampeonato.tsx` (tipo na linha ~34 e `select` da linha ~66 ganham `capa_url`)
- Test: `components/campeonatos/painel/abas.test.tsx` (bloco `describe('AbaDadosCampeonato')`)

**Interfaces:**
- Consumes: rota do Task 2; `reduzirImagem(arquivo: File, max = 1200): Promise<Blob>` de `lib/ui/imagem.ts`.
- Produces:
  - `enviarCapa(id: string, imagem: Blob): Promise<{ ok: true; url: string } | { ok: false; erro: string }>` — `FormData` com `arquivo` (`'capa.jpg'`), `POST /api/campeonatos/${id}/capa`; falha de rede → `'Não consegui enviar a capa. Verifique a conexão.'`.
  - `tirarCapa(id: string): Promise<{ ok: true } | { ok: false; erro: string }>` — `DELETE`; falha de rede → `'Não consegui tirar a capa. Verifique a conexão.'`.
  - Prop `campeonato` de `AbaDadosCampeonato` ganha `capa_url: string | null`.

- [ ] **Step 1: Testes** (mockando `./api` com `vi.mock` e `@/lib/ui/imagem` com `reduzirImagem: async (f) => f`):
  - sem capa: aparece o campo com rótulo `'Enviar a capa de divulgação'` e não há botão `'Tirar a capa'`;
  - escolher um arquivo PNG → `enviarCapa` chamado com `(campeonato.id, <blob>)`, a prévia `img` com `alt="Capa de divulgação de <nome>"` passa a ter a URL devolvida, aparece `'Capa atualizada.'` e `onMudou` é chamado;
  - com `capa_url` preenchida: rótulo vira `'Trocar a capa de divulgação'`; clicar `'Tirar a capa'` → `tirarCapa(id)`, a prévia some, `'Capa retirada.'`;
  - `enviarCapa` devolvendo `{ ok: false, erro: 'A imagem passa de 5 MB.' }` → mensagem exibida, prévia antiga continua, campo de arquivo segue habilitado;
  - arquivo de outro tipo (`text/plain`) ou acima de 5 MB → mensagem `'A capa precisa ser uma imagem de até 5 MB.'` e `enviarCapa` não é chamado.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run components/campeonatos/painel/abas.test.tsx` → FAIL.
- [ ] **Step 3: Implementar** — novo bloco `grid gap-3 border-t border-av-linha pt-4` logo abaixo do bloco do escudo: título `h3` `'Capa de divulgação'` (`font-rotulo uppercase tracking-wider`), frase curta `'A arte aparece inteira na página do evento, entre o título e as abas.'` em `text-av-cinza`, prévia (`max-h-64 w-auto rounded-xl object-contain`) quando houver, `<label className={ROTULO}>` com `input type="file" accept="image/png,image/jpeg,image/webp" className="input-arquivo"`, e `btn-leve` `'Tirar a capa'` quando houver capa. Enquanto envia, o input fica `disabled` e o texto `'Enviando a capa...'` aparece; no fim, sempre reabilita e limpa o valor do input. Reduz com `reduzirImagem(arquivo, 1600)` antes de `enviarCapa`. Reaproveita o `msg` existente. Ajustar `GerenciarCampeonato` para passar `capa_url`.
- [ ] **Step 4: Rodar** — `npx vitest run components/campeonatos/painel` → PASS.
- [ ] **Step 5: Commit** — `git add -- components/campeonatos/painel/api.ts components/campeonatos/painel/AbaDadosCampeonato.tsx components/campeonatos/painel/GerenciarCampeonato.tsx components/campeonatos/painel/abas.test.tsx && git commit -m "feat(painel): enviar, trocar e tirar a capa de divulgação do evento"`

### Task 4: Capa na página pública do evento

**Files:**
- Modify: `lib/campeonatos/busca.ts` (`COLUNAS_PAGINA` ganha `capa_url`; `PaginaCampeonato['campeonato']` ganha `capa_url: string | null`, lido como `(c.capa_url as string | null) ?? null`)
- Create: `components/campeonatos/CapaDoEvento.tsx`
- Modify: `components/campeonatos/PaginaDoEvento.tsx`
- Test: `components/campeonatos/capa.test.tsx` e `components/campeonatos/pagina.test.tsx`

**Interfaces:**
- Consumes: `capa_url` do Task 1.
- Produces: `CapaDoEvento({ url, nome }: { url: string; nome: string })`, componente `'use client'`.

- [ ] **Step 1: Testes**
  - `capa.test.tsx`: renderiza um botão com `aria-label="Ver a capa de divulgação em tela cheia"` contendo `img` com `alt="Arte de divulgação de Copa X"`, classes `object-contain` e `max-h-[70vh]`; clicar abre o `dialog` (no jsdom, definir `HTMLDialogElement.prototype.showModal/close` como mocks que mudam `open`) com a imagem grande e o botão `'Fechar'`; clicar `'Fechar'` fecha e devolve o foco ao botão da capa; `document.documentElement.style.overflow` é `'hidden'` aberto e volta ao valor anterior fechado.
  - `pagina.test.tsx`: com `extra = { capa_url: 'https://cdn.test/capa.jpg' }` a página tem a `img` `alt="Arte de divulgação de <nome>"` antes da `nav` de seções (`compareDocumentPosition`); com `capa_url: null` não há nenhuma `img` com esse `alt`. Acrescentar `capa_url: null` ao objeto-base da função `pagina()`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run components/campeonatos/capa.test.tsx components/campeonatos/pagina.test.tsx` → FAIL.
- [ ] **Step 3: Implementar**
  - `CapaDoEvento`: `<figure className="mx-auto w-full max-w-[640px] px-4 pb-6">` com um `button` sem estilo que contém a `img` (`mx-auto block w-auto max-w-full max-h-[70vh] object-contain rounded-[22px] border border-av-linha`, `loading="eager"`; a moldura acompanha a largura da arte, sem faixa preta dos lados; prévia aprovada em `.playwright-mcp/capa-*.png`); `dialog` nativo (`showModal()` ao abrir; `close` pelo botão `X`, por Esc — evento `close` nativo — e por clique no fundo, ou seja, `e.target === dialog`), imagem `max-h-[92vh] max-w-[96vw] object-contain`, fundo `backdrop:bg-black/90`. Trancar a rolagem pelo `documentElement` enquanto aberto, com efeito de limpeza. Animação de abertura só com `motion-safe:`.
  - `PaginaDoEvento`: `{c.capa_url && <CapaDoEvento url={c.capa_url} nome={c.nome} />}` logo após o `</section>` de `topo-pagina` e antes da `nav`.
- [ ] **Step 4: Rodar** — `npx vitest run components/campeonatos lib/campeonatos` → PASS.
- [ ] **Step 5: Commit** — `git add -- lib/campeonatos/busca.ts components/campeonatos/CapaDoEvento.tsx components/campeonatos/PaginaDoEvento.tsx components/campeonatos/capa.test.tsx components/campeonatos/pagina.test.tsx && git commit -m "feat(campeonatos): capa de divulgação na página do evento"`

### Task 5: Conferência final, roteiro dos ajudantes e documentação

**Files:**
- Modify: `CLAUDE.md` (seção Championships: uma linha — `campeonatos.capa_url` (0032), enviada pela aba Dados via `POST/DELETE /api/campeonatos/[id]/capa`, mesma permissão do escudo, mostrada inteira em `PaginaDoEvento`; o cartão da lista continua com o escudo)
- Roteiro de testes (planilha publicada, artifact `D1t6zAgsiq8nr6KmSVH4Rr`, aba Tarefas, parte "Novidades", antes de "Limpeza no fim"): uma linha "Esperando": *Painel > Campeonatos > abrir um evento > Dados: enviar uma capa, conferir na página do evento (celular e computador), tocar para ver em tela cheia, trocar e tirar. Repetir como moderador do evento.*

- [ ] **Step 1:** `npm run typecheck` → sem erros; `npm run lint` → sem erros novos.
- [ ] **Step 2:** `npx vitest run components/campeonatos lib/campeonatos lib/historico "app/api/campeonatos"` → PASS.
- [ ] **Step 3:** `npm run dev:teste`; entrar como coordenador e depois como moderador do evento (contas do `db:teste:popular`); enviar uma arte em pé (1080×1920) e uma deitada; conferir a página em 390px e 1280px (sem sobra para o lado, abas visíveis sem rolar muito no computador), tela cheia, trocar e tirar; conferir a entrada no histórico do proprietário.
- [ ] **Step 4:** `node .claude/skills/hallmark/scripts/sloplint.mjs components/campeonatos/CapaDoEvento.tsx components/campeonatos/painel/AbaDadosCampeonato.tsx` → sem `FAIL`; tratar `REFLEX`.
- [ ] **Step 5:** Atualizar o roteiro de testes (`read_artifact` → `edit_version`) e o `CLAUDE.md`; commit do `CLAUDE.md` por caminho.
- [ ] **Step 6:** Avisar o proprietário: a migração 0032 já foi testada no TESTES; rodar em produção e publicar só quando ele autorizar.
