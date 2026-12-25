# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Regras da casa

**Regra principal (pedido do proprietário, 17/12/2026): tudo que for feito mais de uma vez vira regra e é escrito aqui.** Ao repetir um pedido, uma correção ou um passo, acrescente uma linha nesta lista na mesma hora, sem perguntar. Se já houver uma linha sobre o assunto, atualize-a em vez de criar outra.

Visual:
- Tudo alinhado: mesmo espaçamento, mesma altura de campos (52px) e mesmos botões em todas as telas; cabeçalho de página com escudo, título e textos no centro.
- Toda tela nova ou alterada é conferida no celular (390px) e no computador (1280px), sem sobra para o lado.
- Títulos, menus, botões, selos e etiquetas em CAIXA ALTA, com o espaçamento entre letras de sempre (pedido do proprietário, 21/12/2026, depois de ver tudo em letra normal e não gostar). "ESPORTE" fica em vermelho no título da tela inicial; nos outros títulos, uma cor só. Sem emoji como ícone e sem seta grudada no texto do link.
- Escrever só "Society", nunca "Futebol 7" (no banco o código segue `futebol7`).
- Mudança de visual segue o Hallmark (`.claude/skills/hallmark`): conferir com `sloplint` antes de dizer que está pronto.
- Peça de tela pronta (janela, abas, menu, tabela, calendário, aviso etc.): usar o Astryx (https://github.com/meta/astryx, pacote `@astryxdesign/core` + `@astryxdesign/cli`, pedido do proprietário em 21/12/2026) em vez de montar do zero, sempre vestido com as cores `av-*` e as regras acima pelo `className`. Antes de usar uma peça, ler a ficha dela (`npx @astryxdesign/cli component --list` e `docs`). A primeira instalação no projeto mexe nas dependências: avisar o proprietário antes.
- Desenho animado de linha (ilustração que reage ao mouse, para explicar uma ideia, enfeitar uma seção vazia ou um estado sem dados): usar o Hairline (https://github.com/lucasmarkes/hairline, pacote `@lucasmarkes/hairline`, em React `import { Terrain } from "@lucasmarkes/hairline/react"`; pedido do proprietário em 21/12/2026) em vez de desenhar SVG do zero. Cores pelas variáveis `--hairline-plate`, `--hairline-hi`, `--hairline-edge`, `--hairline-mid`, `--hairline-lo` e `--hairline-stroke`, apontando para as cores `av-*`; sempre com `label` (texto para leitor de tela) e parado quando a pessoa pede menos movimento. Para um desenho que não existe entre os 33 prontos, as habilidades `hairline-create` e `hairline-adopt` (`npx skills add lucasmarkes/hairline`). A primeira instalação mexe nas dependências: avisar o proprietário antes.
- Ideia ou modelo de peça que o Astryx não tem (seção, cartão, efeito, logotipo de marca): buscar no 21st (https://github.com/21st-dev/magic-mcp, antigo Magic MCP; pedido do proprietário em 21/12/2026). Ligado e testado em 21/12/2026 (conta gratuita). Ferramentas: `find` (buscar, de graça; com o `id` traz o código, só 2 por dia no plano gratuito), `show` (mostra as opções ao proprietário para ele escolher), `check` (confere a tela pronta) e `more` (`get_usage` mostra o saldo). `create` (gerar peça com IA) não está disponível no plano gratuito. O que vier é ponto de partida: reescrever em português, com as cores `av-*`, os componentes do projeto e as regras acima, e passar no `sloplint`; nada é colado como veio. Só mandar ao 21st a descrição da peça, nunca código, textos, nomes ou dados do site.
- Tela que já existe e ficou com cara de "feita por robô" (degradê roxo, brilho, emoji, texto gritado, espaços desiguais): passar o Unslop (https://github.com/heydamir/unslop, habilidade `/unslop <pedido>`; pedido do proprietário em 21/12/2026). Ele examina primeiro e propõe um rumo antes de mexer: mostrar o rumo ao proprietário e seguir só com o que combina com o DESIGN.md, as cores `av-*` e as regras acima; o resultado ainda passa no `sloplint` do Hallmark. Nunca gerar imagem paga por ele (fal, Replicate etc.) nem fazer o "vídeo da história" sem pedido. Instalar como plugin (`claude plugin install unslop --marketplace heydamir/unslop`, com `--scope local` para valer só aqui; depois `/reload-plugins`): mexe na configuração do Claude, então avisar o proprietário antes.
- Vídeo feito por programa (vinheta, chamada de campeonato, placar animado, resumo com legenda, para divulgação ou Story): usar o Remotion (habilidades `remotion-*`, instaladas para todos os projetos em 21/12/2026 com `npx skills add remotion-dev/skills -g -a claude-code -y`; começar pela `remotion-best-practices`, que indica as outras). O projeto de vídeo fica fora do site, na pasta `C:\Edições do Claude`, nunca dentro do `arena-vale`. Cores `av-*`, textos em CAIXA ALTA e as regras acima. Grátis para até 3 pessoas na empresa; nunca comprar licença nem abrir conta sem pedido do proprietário.
- Vídeo a partir do material do proprietário (legendas e cortes num vídeo gravado por ele, refazer um vídeo de referência, sequência de fotos, vídeo a partir de uma página do site): usar o HyperFrames, da HeyGen (https://github.com/heygen-com/hyperframes; pedido do proprietário em 21/12/2026). Para vinheta, placar e chamada feitos do zero segue valendo o Remotion (linha acima); um vídeo usa um dos dois, nunca os dois. Instalado como plugin em 21/12/2026 (`claude plugin marketplace add heygen-com/hyperframes` + `claude plugin install hyperframes@hyperframes`, valendo para todos os projetos; depois `/reload-plugins`). Habilidades `hyperframes`, `hyperframes-cli`, `media-use`, `reverse-any-video`, `style-sampling`, `slideshow` e outras: o vídeo é montado como página e gravado em MP4 no próprio computador, de graça (`npx hyperframes`). Também em `C:\Edições do Claude`, com as cores e as regras acima. Nunca usar o HyperFrames Studio online, os créditos ou o plano Pro (pagos), nem mandar vídeo ou foto do proprietário para a HeyGen, sem pedido dele.
- Estudar como um vídeo de referência foi feito (cortes, legenda, voz, música, efeitos, plano para refazer): habilidade `rea-video` (https://github.com/JuneYaooo/rea-video, original com 20 mil estrelas; as cópias de outros autores no skills.sh não). Instalada como plugin em 21/12/2026, a pedido do proprietário (`claude plugin marketplace add JuneYaooo/rea-video` + `claude plugin install rea-video@rea-video`, para todos os projetos; depois `/reload-plugins`). Só analisa, não monta vídeo: a montagem segue no HyperFrames ou no Remotion. Usar só o modo grátis, no próprio computador; nunca ligar o modelo pago de imagem (Gemini/Doubao), o capsule-cinema, o ChatCut ou o MiniMax sem pedido. O programa dela é instalado na primeira vez que for usado (pede Python de 3.10 a 3.14; o computador tem o 3.15) e baixa arquivos de separar voz e música: avisar o proprietário antes.
- Capa de vídeo para o Instagram (reels, Story, post do @arenavaleoficial), de qualquer vídeo: seguir sempre o padrão oficial `C:\Edições do Claude\Referências\roteiro-capas.md` (pedido do proprietário em 21/12/2026): 1080 x 1920, título, rosto e logo entre y=260 e y=1660 para não sumir no grid, preto + vermelho #ED0C1C + branco, logo AV sempre na mesma posição, slogan "O PALCO DO ESPORTE É AQUI." (ESPORTE em vermelho), sem emoji nem seta, e o checklist do fim conferido antes de entregar. A capa é salva em `C:\Edições do Claude\Vídeos já editados`, com o nome do vídeo e `-capa` no fim (ajuste vira `-capa-v2`).
- Transmissões sem destaque por enquanto.
- Vídeo montado no computador (juntar capa e vídeo, tirar quadros de um vídeo): FFmpeg 9.1, instalado pelo winget em 24/12/2026 a pedido do proprietário. Fica fora do PATH, em `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_…\bin`; o assistente do Instagram acha sozinho (`scripts/instagram/video.ts`).

Testes e dados:
- Dados falsos só no banco TESTES, nunca no site público.
- `npm run test:db` apaga o banco TESTES: depois dele, rodar `npm run db:teste:popular`.
- Antes de dizer que algo está pronto: tipos, ESLint, testes das pastas alteradas e uso pela tela com cada cargo envolvido.
- Dois testes do banco não podem usar o mesmo CPF: ele é único entre todos os atletas.
- Função nova ou mudada também entra no roteiro de testes dos ajudantes, como "Esperando" até ser publicada. O roteiro é a planilha publicada "Roteiro de testes do site Arena Vale" (https://claude.ai/artifact/D1t6zAgsiq8nr6KmSVH4Rr), aba Tarefas, parte "Novidades", antes da "Limpeza no fim".

Publicação:
- Postar notícias dos robôs no Instagram: `/postar-instagram` (habilidade em `.claude/skills/postar-instagram`, redator em `.claude/agents/redator-arena-vale.md`, comando `npm run instagram`). `/postar-instagram ensaio` usa o banco TESTES e não posta. Nada vai ao Instagram sem o POSTAR do proprietário naquela notícia; limite de 40 por dia.
- Publicar, enviar ao GitHub ou mexer no banco do site só com autorização do proprietário.
- Migração nova roda primeiro no TESTES, depois em produção, e só então o código é publicado.

Conversa:
- Responder ao proprietário em português simples, sem termos técnicos.
- Link de ferramenta com pedido de "salvar e usar quando precisar": ler a página dela, escrever uma linha na parte certa desta lista (para que serve, quando usar, como instalar, cuidados) e só instalar ou ligar quando uma tarefa precisar, avisando o proprietário antes.

## Commands

```bash
npm run dev          # dev server
npm run build        # production build
npm run typecheck    # tsc --noEmit (full type check; build won't catch everything)
npm run lint         # ESLint
npm run test         # unit + component tests (Vitest + jsdom)
npm run test:db      # recreates the TESTES Supabase project and tests RLS per role (credentials in .env.test.local; refuses to run against the production DB)
npm run db:seed      # seed the DB (requires .env.local)
npm run db:teste:resetar  # wipe + recreate test DB schema
npm run db:teste:popular  # wipe the TESTES project and fill it with fake data + one account per role (prints the password)
npm run dev:teste     # dev server pointed at the TESTES project (never production)
npm run db:copia      # read-only backup of the PRODUCTION DB (tables as JSON, accounts, bucket files) to OneDrive\Cópias de segurança Arena Vale; keeps 12 dated copies
MIGRACOES_POR_ULTIMO=0027 npm run test:db  # apply these migrations last, to mimic production when one went in out of numeric order
```

A Windows scheduled task, "Arena Vale - copia de seguranca", runs `npm run db:copia` every Sunday at 20:00 (or as soon as the computer is on). Its last output is in `ultima-execucao.log` inside the backup folder. The backup skips integration keys, temporary codes and `historico` (locked even for the service role by 0028). A new table that holds a secret must be added to `FORA_DA_COPIA` in [scripts/db/copia-seguranca.ts](scripts/db/copia-seguranca.ts).

Run a single test file:
```bash
npx vitest run lib/midia/youtube.test.ts
```

On Windows the full `npm run test` can end with `spawn UNKNOWN (errno -4094)` worker errors even when every test passes; run the affected folders instead (`npx vitest run components/home lib/midia`).

ESLint: files listed in `LEGADO` ([eslint.config.mjs](eslint.config.mjs)) get several React-hooks rules downgraded to warnings; **new files get them as errors** (notably `react-hooks/set-state-in-effect` — load data in an effect with an async IIFE + `let vivo = true` cleanup flag, as in `components/painel/AbaAoVivo.tsx`).

## Architecture

**Next.js 16 App Router**, React 19, TypeScript, Tailwind CSS, Supabase, deployed on Vercel (push to `main` = production at arenavale.com.br; other branches get preview URLs).

**Next.js 16 has breaking changes vs. training data** (see [AGENTS.md](AGENTS.md)): read the relevant guide in `node_modules/next/dist/docs/` before writing Next-specific code. `next dev` re-adds that block to AGENTS.md — commit it rather than reverting it.

### Naming convention
All code and UI copy is in **Portuguese**. Component names, variables, and DB column names follow Portuguese vocabulary (`Faixa`, `Fileira`, `Cartaz`, `Cargo`, `noticia`, `jogo`, etc.).

### Layer separation: lib/ vs components/

`lib/` contains **pure business logic** — no JSX, no React hooks. All external dependencies (Supabase, fetch, timers) are injected via a `portas.ts` file per domain, which is the "adapter" that connects the pure core to the real world. This makes unit-testing the core straightforward without mocking modules.

```
lib/
  auth/       — cargo system, invite links, route guards
  atletas/    — athlete records, roster (elenco), CPF validation
  campeonatos/ — championships engine: regulamento, rodízio, chave, classificação, vagas, trava, escudo SVG (servico.ts + portas.ts)
  content/    — static site copy and vocabulary
  midia/      — config, news, championships, agenda, YouTube
  telegram/   — bot message processing, gallery, linking
  whatsapp/   — WhatsApp Business bot (mirrors telegram/: extrair → processar → portas)
  instagram/  — Story publishing via Graph API
  imagem/     — image stamping (marca), story compositing, gallery processing
  supabase/   — client/server clients + typed queries
  ui/          — tokens, useTripleTap, image helpers
```

`components/` holds **React components**, grouped by feature. Test doubles for Supabase live in `components/auth/fake-supabase.ts` and `components/fake-consultas.ts` (a thenable query chain that records writes in `escritas`; add a method name to its list if a component uses a filter it doesn't know yet, e.g. `gte`).

**Server-only modules:** several `lib/` files (most of `lib/midia/*-busca.ts`, `lib/midia/agenda.ts`, `lib/midia/config.ts`, …) import `@/lib/supabase/server`, which pulls in `next/headers`. A `'use client'` component must not import them — move the pure helper to a client-safe file (e.g. `lib/midia/config-padrao.ts` holds the types and `mapearConfig` for client use) or duplicate the tiny helper.

### User roles (Cargo)

Five roles in `profiles.role`: `proprietario`, `coordenador`, `moderador`, `capitao`, `delegado`.  
`proprietario` is treated as `coordenador` everywhere except `/proprietario` routes (see [lib/auth/rotas.ts](lib/auth/rotas.ts)).  
Route protection lives in a middleware-like pattern at the page level using `decidirRota()`. Access can be switched off without losing the role (`profiles.bloqueado`, migration `0026`, RPC `definir_acesso`): `cargo_atual()` returns null and `is_staff()` false while off, so check permissions through them (or `lerCargo`/`cargoDaSessao`), never by reading `profiles.role` directly.

Every staff sign-in and every change to championships, games, teams, súmulas and roles is recorded by DB triggers in `historico` (migration `0028`; append-only, readable only by the owner at `/proprietario/historico`; phrases in `lib/historico/texto.ts`). Server routes that write with the service role on behalf of someone must call `createAdminClient(user.id)`, otherwise the entry shows up as "Automático do site". A new audited table or column must be added to the whitelist in `anotar_historico()`.

### App Router groups

```
app/
  (auth)/       — login, criar-senha
  (coord)/      — coordenador, capitao, moderador, delegado, proprietario panels
  (public)/     — sumula
  api/
    cron/videos — Vercel cron, runs daily at 06:00 UTC (vercel.json)
    telegram/   — webhook for the Telegram bot
    whatsapp/   — webhook for the WhatsApp Business bot (GET = Meta verification, POST = HMAC-verified events)
    instagram/story — posts Story to Instagram Graph API
    campeonatos/[id]/ — gerar (create/simulate games; optional `semente` makes preview = real draw), recalcular (fill vagas), escudo
    times/[id]/escudo — team crest upload (only the team's capitão)
    galeria/, convites/, inscricoes/, lembrete/, patrocinadores/
```

### Site closed to the public (21/12 to 24/12/2026; open since)

**Open since 24/12/2026**: Vercel production has `SITE_ABERTO=1`. To close it again, remove the variable (or set `0`) and redeploy, only at the owner's request. How the switch works:

`proxy.ts` + `lib/site/fechado.ts`: in production (`VERCEL_ENV=production`) the site is **closed until Vercel has `SITE_ABERTO=1`** (then redeploy). Closed = every public page, `sitemap.xml` and the public-data GET APIs (`/api/galeria/*`, `/api/lembrete`, `…/sorteio`) answer the standalone "EM BREVE" page (no layout, `noindex`), and `robots.txt` disallows everything. Always open: `/login`, `/criar-senha`, `/auth/*`, `/acesso-negado`, `/pagar/*`, the staff areas, the other `/api/*` routes (bots, cron, panel) and static files. The full site shows to logged-in staff (cargo from the DB) and to anyone who opened the secret link `/previa?chave=<SITE_CHAVE_PREVIA>` (cookie `av_previa` with a hash, 180 days; `/previa?sair=1` removes it). Preview deployments and `npm run dev` stay open. A new public route needs nothing; a new route that must stay open while closed goes in `SEMPRE_ABERTAS`.

### Coordination panel and home page

- `/coordenador` renders `components/coord-shell.tsx`; tabs are declared in `components/painel/abas.ts` and the open tab lives in the URL (`?aba=noticias`, `?aba=jogos`, …). Old `/painel/*` and `/coordenador/<x>` routes just redirect to a tab.
- Editable site settings (WhatsApp, Instagram, YouTube channel/handle, banner cover, manual "ao vivo") are the single row `site_config` id `'main'`, read via `lerConfigSite()`; edited in the Configurações / Ao Vivo tabs.
- `app/page.tsx` (`revalidate = 60`) fetches every home section in one `Promise.all`, each wrapped in `seguro(promise, vazio)` so one failing source never breaks the page. Panel edits therefore show up on the site within ~1 min.
- Banner news row (foot of the home hero) = the 4 newest published news, Vale and mundo mixed; the most recent one with `noticias.destaque = true` (labelled **"Publicar na tela inicial"** in the editor) always comes first — `noticiasDaTelaInicial()` in `lib/midia/noticias.ts`.
- Staff-only API routes check `supabase.auth.getUser()` then `supabase.rpc('is_staff')` before using `createAdminClient()` (see `app/api/cortes`, `app/api/atletas/por-cpf`).

### Agenda and broadcasts

`lib/midia/agenda.ts` merges two sources: championship `jogos` (status `agendado`, both teams set) and `agenda_jogos` (stand-alone broadcast schedule with free-text team names; managed in the panel's "Agenda e jogos" tab → Transmissões avulsas). A game counts as a broadcast if it has a `transmissoes` row **or** comes from/matches an `agenda_jogos` entry (same teams, ±1 h); "Próxima transmissão" is the first such item. Broadcasts are deliberately **low-key for now** (no crew): `/ao-vivo` ("Transmissões") is linked only from the footer, the ☰ menu (mobile) and `/links`, the home player renders only while a live is on, and the banner card shows the next game, broadcast or not. `transmissoes.jogo_id` is unique, so PostgREST embeds it as an **object or null, not an array** — use `temTransmissao()`. `jogos.data` is a timestamp **without time zone, read as Brasília time** (`comFusoBrasilia`); `agenda_jogos.data_hora` is `timestamptz`.

### Athletes and CPF

Registered athletes are `jogadores` (name, photo, team). `jogadores.cpf` is **not readable through the API** (migration `0012`); only `cpf_mascarado` is public. Staff look-ups by CPF go through a server route with the service role (`/api/atletas/por-cpf`, which never returns the CPF). Home "Atletas destaque" cards are a separate table, `atletas_destaque` (photos in the `atletas-destaque` bucket), managed by `components/coord-destaques.tsx`.

### Championships (Campeonatos)

Pure engine in `lib/campeonatos/`; `servico.ts` (`gerar`, `recalcular`) talks to the DB only through `portas.ts`. Games can start with undefined teams: `jogos.vaga_casa/vaga_visitante` describe the slot ("1º do Grupo A", "Vencedor do Jogo 7") and `recalcular` fills `time_casa_id/time_visitante_id` once groups/games finish; screens show "A definir" while null. A draw (sorteio) is only requested when a table is fully played. Migration `0023` adds: `campeonatos.slug/regulamento/visivel` (new championships are born hidden until the coordenação releases them), per-championship rosters in `inscricao_atletas` (one athlete per championship, by CPF — first team wins, RPCs `inscrever_atleta`/`copiar_elenco`), max 3 moderators per championship, moderators limited to their own championships, captain-only crest changes, and `correcoes_jogo` (súmula corrections, visible to staff only). Public pages: `/campeonatos` and `/campeonatos/[slug]`.

**Pacote Organização (migration `0030`)**: `campeonatos.organizacao` (new events are born `false`; rows that existed before 0030 got `true`) is a paid add-on for whoever rents the space. On, the event's moderators use Forma de disputa, Sorteio and game generation; off, only the coordenação does (the public page is the same either way). Only staff flip it (`proteger_campeonato`). Checks: `pode_organizar_campeonato(c)` (staff, or moderator + package) in `POST …/gerar`, `POST …/sorteio` and the `jogos` insert policy; screens use `podeOrganizar()` / `SEM_PACOTE` from `lib/campeonatos/pacote.ts` (manager hides the tabs; `NovoCampeonato organiza={false}` becomes 3 steps: Dados, Times, Regulamento). Recording results and `recalcular` stay open to the moderator without the package.

**Arte de divulgação (migration `0032`)**: `campeonatos.capa_url` is an optional landscape art, uploaded in the event's Dados tab through `POST/DELETE /api/campeonatos/[id]/capa` (same permission as the crest, `pode_editar_campeonato`; bucket `campeonatos/capas/`, file name with `Date.now()`). It shows only in the public event lists (`/campeonatos`, `/torneios`, `/modalidades/[slug]`): each event is a row (`CartaoCampeonato`) with a 4:3 frame (`MolduraDaArte`, 240px wide on desktop, full width on mobile) holding the art, or the crest when there is none. The event page does not use it.

**Live draw (sorteador)**: formats with drawn groups (`montagem` sorteio / sorteio_cabecas) or a drawn knockout (`chave: 'sorteio'`) are closed by the Sorteio tab, never by `gerar` (it refuses them without groups/seeds, simular included). `sortear()` in `servico.ts` (route `POST /api/campeonatos/[id]/sorteio`) draws, generates the games and stores the order in `ordem_sorteio.chaves` (time in `chaves:em`) — no extra column. The first draw counts: only the coordenação may send `refazer`, and never once a result is in. Public page: the Sorteio tab polls `GET` every 8 s and plays the teams falling one by one (`SorteioAoVivo`). Ready-made formats for N teams come from `sugestoesDeForma()` (`lib/campeonatos/sugestoes.ts`).

**Torneios (dupla eliminação, migration `0029`)**: a torneio is a `campeonatos` row with `tipo = 'torneio'` (default `'campeonato'`); a DB check ties `tipo = 'torneio'` to forma `dupla_eliminacao` and back. Panel tabs Campeonatos/Torneios and the public `/campeonatos` and `/torneios` filter by `tipo`; links go through `caminhoDoEvento()` (`lib/campeonatos/caminho.ts`, client-safe), and a slug opened under the wrong base redirects. Engine: `lib/campeonatos/dupla.ts` (generation, 4–64 teams, byes resolved at generation) and `dupla-andamento.ts` (cancels/reopens the extra final, podium). Phase names are fixed: `Principal: Rodada N`/`Principal: Final`, `Perdedores: Rodada N`/`Perdedores: Final`, `Repescagem`, `Final`, `Final: jogo extra` (cancelled when the main-bracket champion wins the Final). Recompra: eliminated teams up to `recompra.ate_rodada` of the losers' bracket pay (Pix `cobrancas`) to return; slots = Repescagem games. Table `recompras` (status `ativa`/`cancelada`, one active per team) is **coordenação only** (RLS `is_staff`, routes `GET/POST /api/campeonatos/[id]/recompras`, `POST …/[recompraId]` `{acao: pagar|cancelar}`, `POST …/fechar`); moderators may create torneios but never see the Recompras tab. Closing cancels unpaid ones, draws paid teams into `ordem_sorteio.chaves['recompra']` (`'recompra:em'`, `''` = empty slot; avoids the team that eliminated them) and cancels empty Repescagem games ("Passou direto"). Vaga `{tipo:'recompra', indice}` reads that list. Logic in `lib/campeonatos/recompra.ts` and `servico.ts` (`registrarRecompra`, `mexerNaRecompra`, `fecharRecompras`, `situacaoDasRecompras`).

### Goals, súmula, registrations, fans and payments (migration `0027`)

All of these depend on `0027_completar_site.sql`; without it in the database, the captain page, comments, payments and súmula signatures fail.

- **Goals and cards**: `eventos_jogo`, registered in `components/jogo/GolsECartoes.tsx` (coordenação, and the game's delegado at the table). `lib/campeonatos/artilharia.ts` builds the scorers/cards tables of the championship page. Registering a goal does not change the score.
- **Súmula**: rascunho → `liberar_sumula` → `assinar_sumula` (each captain) / `contestar_sumula` → `validar_sumula`. Changing the score, a goal or a card reopens it and drops the signatures (triggers). Signing and validating only work through the RPCs.
- **Registrations**: `/inscricao` posts to `/api/inscricoes` (table `solicitacoes_inscricao`); the Inscrições tab approves (`aprovar_solicitacao` creates the team and roster) or refuses with a reason. Refusal reasons of captains' teams live in `inscricao_recusas` because `inscricoes` is publicly readable.
- **Fans** (`/conta`): a login with no team role. Likes and comments go through RPCs; a comment only shows after approval in the Comentários tab.
- **Pix**: charges in `cobrancas`, key in `pagamento_config` (staff only). `/pagar/[id]` shows the QR code; nothing is confirmed automatically, the coordenação checks the bank and marks it paid.
- Deleting a game goes through `lib/campeonatos/apagar-jogo.ts`, a team through the RPC `apagar_time` (only teams without games).

### News bots (Telegram / WhatsApp)

Both bots turn incoming messages into **drafts** (`noticias.status = 'rascunho'`, `origem = 'telegram' | 'whatsapp'`) — nothing is auto-published; the coordenador reviews in the painel's Notícias tab. Only `coordenador` profiles may create drafts. A user links their account by generating an 8-char code in the painel (RPC `gerar_codigo_telegram` / `gerar_codigo_whatsapp`, valid 10 min) and sending `/vincular <code>` to the bot; 5 wrong codes block for 1 h. Dedup is by a unique message-ref column (`telegram_message_ref` / `whatsapp_message_ref`). Telegram drafts go to aba `mundo` (or `arena` in "parceiro" mode); WhatsApp drafts always go to aba `arena` (Notícias do Vale). Webhooks always return 200 after signature checks so the platform doesn't retry.

### Database migrations

`supabase/migrations/NNNN_*.sql`, numbered sequentially. They are applied **manually** in the Supabase SQL Editor to both the production project (ARENA VALE) and the TESTES project, so every migration must be idempotent (`if not exists`, `drop constraint if exists`, `create or replace`). Permissions live in RLS + `security definer` RPCs; pages only repeat the check.

### Ports pattern

Each domain with side effects has two files:

| File | Purpose |
|------|---------|
| `lib/X/processar.ts` (or `story.ts`, `galeria.ts`) | Pure logic, receives a `Portas` interface |
| `lib/X/portas.ts` | Builds the concrete `Portas` object using real Supabase + fetch |

The API route instantiates `portasBot(adminClient)` / `portasStory(adminClient)` and passes it to the pure core. Tests pass a `fakePortas` object instead.

### Supabase clients

- `lib/supabase/server.ts` — `createClient()` (uses cookies, server-only), `createPublicClient()` (anon, no auth)
- `lib/supabase/client.ts` — browser client for client components
- `createAdminClient()` in `lib/supabase/server.ts` — service-role client, used only in API routes / webhooks

### Styling

Tailwind with custom design tokens on the `av-*` prefix (`av-preto`, `av-vermelho`, `av-amarelo`, etc., defined in [tailwind.config.ts](tailwind.config.ts)). Class merging via `cn()` from [cn.ts](cn.ts) (clsx + tailwind-merge). Three global CSS files, imported in this order by `app/layout.tsx`: `app/globals.css` (base), `app/midia.css` (media/card components) and `app/premium.css` (the premium redesign: layered hero, glass cards, footer, scroll effects driven by `components/EfeitosDaPagina.tsx`; overrides `midia.css`). When removing a UI element, also remove its rules from all three files and from the `prefers-reduced-motion` block in `premium.css`.

Horizontal overflow: `overflow-x: clip` on both `html` and `body` (Hallmark). A menu or modal that locks scrolling sets `document.documentElement.style.overflow`, **never `document.body`** (with `html` on clip, `overflow: hidden` on the body makes the body its own scroller and the sticky header scrolls away).

Form fields share one height (52px): use `.input` or `CAMPO`/`ROTULO` (`components/campeonatos/painel/estilos.ts`), and `.input-arquivo` for file inputs.

The full design system — palette, typography, components, animations, and do/don'ts — is documented in [DESIGN.md](DESIGN.md). Load it before creating or editing any UI.

### Key integrations

| Integration | Env vars | Notes |
|------------|----------|-------|
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Service role is server-only |
| Site URL | `NEXT_PUBLIC_BASE_URL` | Used for links the bots send back, sitemap, robots |
| Vercel cron | `CRON_SECRET` | Protects `/api/cron/videos` (deletes expired videos, renews Instagram token) |
| Telegram bot | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Webhook at `/api/telegram`; `scripts/telegram/configurar.mjs` registers it |
| Instagram Graph API | `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_USER_ID` | Production uses a never-expiring system-user token (`EAA…`, graph.facebook.com, "login unificado"); an Instagram-login token (`IG…`, graph.instagram.com) would auto-renew every 7 days. Stored in `instagram_conta`. `me/accounts` is empty for the current token, so `INSTAGRAM_USER_ID` must stay set |
| YouTube | `YOUTUBE_API_KEY` | Optional — falls back to public RSS if absent |
| Resend | (DNS only) | SPF includes `resend.com`; no SDK used in app code |
| WhatsApp Business | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | Webhook at `/api/whatsapp`; `scripts/whatsapp/configurar.mjs` verifica o número. Webhook registrado manualmente no Meta for Developers. |
