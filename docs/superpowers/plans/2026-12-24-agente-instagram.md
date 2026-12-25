# Assistente do Instagram: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** comando `/postar-instagram` no Claude Code que percorre os rascunhos dos robôs, prepara (com aprovação do dono) Story, feed e Reels com capa no modelo 2, publica no site e no Instagram e registra tudo.

**Architecture:** regras puras em `lib/instagram/` (testadas com portas falsas, padrão do projeto); um script de linha de comando em `scripts/instagram/` que roda no computador com `tsx`, monta imagens no Edge sem janela e vídeos no FFmpeg, e fala com o banco (TESTES ou produção) e com a API do Instagram; uma habilidade e um agente do Claude Code conduzem a conversa e escrevem os textos.

**Tech Stack:** TypeScript, tsx, Vitest, Supabase JS (service role), Graph API do Instagram v23.0, Microsoft Edge headless (CDP pelo WebSocket nativo do Node), FFmpeg 9.1 (winget), sharp.

**Spec:** `docs/superpowers/specs/2026-12-24-agente-instagram-design.md`

## Global Constraints

- Nada é postado sem o "sim" do dono naquela notícia; o script só posta quando recebe o comando `postar`.
- `--banco testes` é o padrão. Em `testes`, nunca chamar a API do Instagram: registrar a decisão como `ensaio`.
- Limite: 40 postagens por dia, Story e feed somados (inclui Stories postados pelo botão do painel, `noticias.story_em`).
- Nunca inventar nome, placar, data, cidade ou fala.
- Escrever "Society", nunca "Futebol 7". CAIXA ALTA em títulos, selos e pé. Sem emoji, sem seta.
- Cores: preto azulado `#080A12`, vermelho `#ED0C1C`, vermelho escuro `#710912`, prata `#B7B8BC`.
- Pé da imagem: `NOTÍCIA COMPLETA EM ARENAVALE.COM.BR` (texto completo) ou `ARENAVALE.COM.BR` (texto curto), 21px.
- Story e capa: 1080x1920, conteúdo entre y=260 e y=1660. Feed: 1080x1350.
- Legenda: até 2.200 caracteres; hashtags de 5 a 10 (máximo absoluto 30), sempre `#arenavale`.
- Reels: capa como `cover_url` **e** 1 segundo da capa parada no começo do vídeo; MP4 H.264 + AAC, 1080x1920, até 20 MB (limite do bucket `noticias`).
- Arquivos de imagem e vídeo prontos: cópia em `C:\Edições do Claude\Vídeos já editados` (`<slug-da-noticia>-capa.jpg`, `<slug-da-noticia>.mp4`).
- Migração nova roda primeiro no TESTES, depois em produção (com autorização do dono), e só então o código é publicado.
- Vitest roda a partir de `C:\` maiúsculo: `cd /c/ && cd "<repo>" && npx vitest run <pasta>`.
- Arquivos novos: regras de React hooks como erro no ESLint (não se aplica aqui, mas `npm run lint` precisa passar).

## Review Focus

1. **Notícia sem foto nem vídeo:** `postar` com destino de Instagram recusa com mensagem clara e não chama o Instagram; destino só-site continua possível. (Teste na Task 5.)
2. **Limite quase cheio com OS DOIS:** restando 1 vaga, `postar --destino os-dois` recusa antes de publicar qualquer coisa e diz quantas vagas restam. (Teste na Task 5.)
3. **Rodar `postar` de novo para a mesma notícia** (queda no meio, dono repete): o que já foi postado não é repetido; só o destino que falhou é tentado de novo. (Teste na Task 5.)
4. **Falha no meio do OS DOIS** (Story publicou, feed falhou): o site fica publicado, cada destino tem sua linha no registro (`postado` e `erro`), e o resultado diz o que falhou. (Teste na Task 5.)
5. **Título com `&`, `<`, aspas, acento ou longo demais** no modelo 2: o texto é escapado e a letra diminui até caber; nunca sai da zona segura. (Teste na Task 3.)

---

### Task 1: Registro das postagens no banco (migração 0031)

**Files:**
- Create: `supabase/migrations/0031_instagram_postagens.sql`
- Modify: `tests/db/instagram.test.ts`

**Interfaces:**
- Produces: tabela `public.instagram_postagens` com `id uuid pk default gen_random_uuid()`, `noticia_id uuid not null references noticias(id) on delete cascade`, `destino text not null check (destino in ('story','feed','reels'))`, `modelo smallint not null check (modelo in (1,2))`, `decisao text not null check (decisao in ('postado','pulado','ensaio','erro'))`, `instagram_id text`, `erro text`, `feito_em timestamptz not null default now()`. Índice em `(decisao, feito_em desc)`. RLS ligada; `select` só para `is_staff()`; sem política de escrita (só a service role grava). Idempotente (`if not exists`, `drop policy if exists`).

- [ ] **Step 1: Teste do banco que falha** — em `tests/db/instagram.test.ts`, `describe('registro do assistente do Instagram (0031)')`:
  - `it('a coordenação lê o registro; visitante não lê; ninguém grava pelo site')`: admin insere notícia + linha `{destino:'story', modelo:2, decisao:'postado'}`; coordenador lê 1 linha; visitante lê `[]`; coordenador tenta inserir e recebe erro.
  - `it('recusa destino ou decisão fora da lista')`: insert com `destino:'carrossel'` e com `decisao:'talvez'` dão `error.code === '23514'`.
- [ ] **Step 2:** `npm run test:db` → os dois testes novos falham (tabela não existe). Depois rodar `npm run db:teste:popular` (o test:db apaga o TESTES).
- [ ] **Step 3:** escrever a migração.
- [ ] **Step 4:** `npm run test:db` → tudo passa; `npm run db:teste:popular`.
- [ ] **Step 5:** commit `feat(instagram): registro das postagens do assistente (0031)`.

### Task 2: Regras puras do assistente

**Files:**
- Create: `lib/instagram/assistente.ts`, `lib/instagram/assistente.test.ts`

**Interfaces:**
- Produces:
  - `const LIMITE_DIA = 40`
  - `vagasDoDia(postadosUltimas24h: number, storiesDoPainel24h: number): number` → `max(0, 40 - soma)`
  - `type Destino = 'story' | 'feed' | 'os-dois'`; `postagensDoDestino(d: Destino): number` (os-dois = 2)
  - `textoCompleto(descricao: string): boolean` → verdadeiro com 3+ parágrafos (separados por linha em branco) ou 600+ caracteres
  - `peDaImagem(descricao: string): string` → `'NOTÍCIA COMPLETA EM ARENAVALE.COM.BR'` ou `'ARENAVALE.COM.BR'`
  - `dividirTitulo(titulo: string): { parte1: string; parte2: string }` → sem mudar palavras: `parte1` = primeiras 1–2 palavras até ~12 letras, `parte2` = o resto; título de uma palavra vai todo na `parte1`; ambas em CAIXA ALTA pt-BR
  - `limparHashtags(lista: string[]): string[]` → sem `#` duplicado, minúsculas sem acento e sem espaço, sem repetir, `#arenavale` primeiro, máximo 30
  - `montarLegenda(d: { titulo: string; apoio?: string; paragrafos: string[]; fonte?: string | null; hashtags: string[] }): string` → título, linha de apoio, parágrafos, `Fonte: <fonte>` se houver, `Notícia completa em arenavale.com.br`, hashtags; corta parágrafos do fim (nunca no meio da palavra) até caber em 2.200, mantendo fonte, pé e hashtags
  - `bitrateDoReels(duracaoS: number): number` (kbit/s de vídeo) → `min(4000, floor((19 * 8 * 1024) / duracaoS) - 128)`, mínimo 600
  - `slugArquivo(titulo: string): string` → minúsculas, sem acento, hífens, até 60 letras

- [ ] **Step 1: Testes que falham** (um `it` por regra):
  - `vagasDoDia(30, 5) === 5`; `vagasDoDia(45, 0) === 0`
  - `postagensDoDestino('os-dois') === 2`
  - `peDaImagem('a\n\nb\n\nc') === 'NOTÍCIA COMPLETA EM ARENAVALE.COM.BR'`; `peDaImagem('curto') === 'ARENAVALE.COM.BR'`; 600 caracteres sem parágrafo → completa
  - `dividirTitulo('Convocado para a seleção')` → `{ parte1: 'CONVOCADO', parte2: 'PARA A SELEÇÃO' }`; `dividirTitulo('Gol')` → `{ parte1: 'GOL', parte2: '' }`
  - `limparHashtags(['Futebol', '#futebol', 'São Paulo', 'arenavale'])` → `['#arenavale', '#futebol', '#saopaulo']`; 40 entradas → 30
  - `montarLegenda` com 6 parágrafos de 500 letras → `length <= 2200`, termina com as hashtags, contém `Fonte: ge` e `Notícia completa em arenavale.com.br`
  - `bitrateDoReels(61) <= 2700`; `bitrateDoReels(5) === 4000`; resultado × duração + áudio cabe em 20 MB para 10, 30 e 61 s
  - `slugArquivo('Ação & Reação: 2x1!') === 'acao-reacao-2x1'`
- [ ] **Step 2:** `npx vitest run lib/instagram/assistente.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** commit `feat(instagram): regras do assistente (limite, pé, legenda, hashtags)`.

### Task 3: Molde do modelo 2 e foto pelo Edge

**Files:**
- Create: `scripts/instagram/molde/modelo2.ts`, `scripts/instagram/molde/modelo2.test.ts`
- Create: `scripts/instagram/molde/fontes/Anton-Regular.ttf`, `Cinzel-Black.ttf`, `Montserrat-SemiBold.ttf`, `Montserrat-Bold.ttf`, `OFL.txt` (baixados do repositório google/fonts, licença OFL)
- Create: `scripts/instagram/molde/logo-prata.png` (copiar de `C:\Users\mmaur\AppData\Local\Temp\claude\s\614912338830\scratchpad\modelo2\logo-prata.png`; se não existir mais, gerar a partir de `public/logo-transparente.png` com sharp: tons de cinza + clarear, mantendo o triângulo vermelho)
- Create: `scripts/instagram/edge.ts`

**Interfaces:**
- Consumes: `peDaImagem`, `dividirTitulo` (Task 2)
- Produces:
  - `type DadosModelo2 = { aba: 'arena' | 'mundo'; parte1: string; parte2: string; apoio: string; pe: string; fotoArquivo: string }`
  - `htmlModelo2(d: DadosModelo2, formato: 'story' | 'feed'): string` → página completa, fontes e logo por `file:///` absoluto, tudo escapado; layout copiado de `scratchpad/modelo2/capa.html` (story) e `feed.html` (feed). Tamanhos de letra que diminuem: `parte1` 190→150→120→96 px, `parte2` 82→68→56 px, escolhidos por número de letras (190 até 9 letras, 150 até 12, 120 até 16, depois 96; parte2: 82 até 16, 68 até 22, depois 56); texto com `white-space: nowrap` e `max-width` 940 px com `overflow: hidden` + `text-overflow: ellipsis` como última defesa
  - `fotografarHtml(html: string, largura: number, altura: number): Promise<Buffer>` (em `edge.ts`) → JPEG qualidade 90. Grava o HTML num arquivo temporário, abre `msedge.exe` (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`, ou `EDGE_PATH`) com `--headless=new --disable-gpu --remote-debugging-port=<porta livre> --user-data-dir=<temp>`, CDP: `Emulation.setDeviceMetricsOverride` (largura, altura, scale 1), `Page.navigate` para o arquivo, espera `document.fonts.ready` e as imagens carregarem (`Runtime.evaluate` com `awaitPromise`), `Page.captureScreenshot` `{format:'jpeg', quality:90}`; fecha o Edge sempre (`finally`).
  - Seleção do selo: `aba === 'mundo'` → `ESPORTE MUNDIAL`, senão `NOTÍCIAS DO VALE`

- [ ] **Step 1: Testes que falham** (`modelo2.test.ts`, só o HTML, sem abrir o Edge):
  - `escapa texto`: `parte1: 'A&B <C>'` → HTML contém `A&amp;B &lt;C&gt;` e não contém `<C>`
  - `selo pela aba`: `aba:'mundo'` contém `ESPORTE MUNDIAL`; `'arena'` contém `NOTÍCIAS DO VALE`
  - `pé e slogan`: contém o `pe` recebido e `O PALCO DO ESPORTE É AQUI.`
  - `tamanho pelo formato`: story contém `width:1080px;height:1920px`; feed contém `height:1350px`
  - `letra diminui`: parte1 com 20 letras usa `96px`; com 8 letras usa `190px`
  - `sem Futebol 7`: o HTML gerado com `apoio: 'Futebol 7'` troca por `SOCIETY`
- [ ] **Step 2:** `npx vitest run scripts/instagram/molde` → FAIL.
- [ ] **Step 3:** implementar `modelo2.ts` e `edge.ts`; baixar fontes e logo.
- [ ] **Step 4:** testes → PASS. Conferência à mão: um script de uma linha (`npx tsx -e`) gera story e feed com a foto `scratchpad/modelo2/foto-noticia.jpg` e salva em `scratchpad/modelo2/teste-story.jpg` e `teste-feed.jpg`; abrir as imagens e comparar com `capa-v3.png` e `feed-v2.png` (mesmo desenho, texto dentro de y=260–1660 no story).
- [ ] **Step 5:** commit `feat(instagram): molde do modelo 2 e foto da página pelo Edge`.

### Task 4: Vídeo no FFmpeg (quadros, capa no começo do Reels)

**Files:**
- Create: `scripts/instagram/video.ts`, `scripts/instagram/video.test.ts`

**Interfaces:**
- Consumes: `bitrateDoReels` (Task 2)
- Produces:
  - `acharFfmpeg(): { ffmpeg: string; ffprobe: string }` → PATH, depois `FFMPEG_PATH` (pasta), depois a pasta `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_*\*\bin`; erro claro em português se não achar
  - `duracaoDoVideo(arquivo: string): Promise<number>` (segundos, via ffprobe)
  - `tirarQuadros(arquivo: string, quantos: number, pasta: string): Promise<string[]>` → JPEGs em momentos espaçados (10%, 30%, 50%, 70%, 90% para 5)
  - `montarReels(capaJpg: string, video: string, saida: string): Promise<{ duracao: number; bytes: number }>` → 1 s da capa (com áudio silencioso) + vídeo; vídeo fora de 9:16 encaixado em 1080x1920 sobre ele mesmo desfocado e escurecido; `libx264 -preset medium -b:v <bitrateDoReels>k -maxrate <mesmo> -bufsize <2x>`, `aac 128k`, `-movflags +faststart`, 30 fps; vídeo sem áudio recebe silêncio; erro se passar de 20 MB
  - `const LIMITE_STORY_S = 60`

- [ ] **Step 1: Testes que falham** (pular com `it.skipIf(!temFfmpeg)` se o FFmpeg não for achado):
  - `montarReels junta 1 s de capa`: gerar com o próprio FFmpeg um vídeo de teste de 2 s 1280x720 com som (`testsrc` + `sine`) e uma capa 1080x1920 (sharp); resultado com duração entre 2,9 e 3,2 s, 1080x1920 (ffprobe), com faixa de áudio
  - `vídeo sem som também funciona`: `testsrc` sem áudio → resultado tem áudio e ~3 s
  - `tirarQuadros(…, 3)` devolve 3 arquivos que existem
- [ ] **Step 2:** `npx vitest run scripts/instagram/video.test.ts` → FAIL.
- [ ] **Step 3:** implementar com `execFile` (nunca shell), arquivos temporários em `os.tmpdir()`.
- [ ] **Step 4:** testes → PASS.
- [ ] **Step 5:** commit `feat(instagram): capa no começo do Reels e quadros do vídeo`.

### Task 5: Feed e Reels na API + serviço do assistente

**Files:**
- Create: `lib/instagram/feed.ts`, `lib/instagram/feed.test.ts`
- Modify: `lib/instagram/portas.ts` (acrescentar `portasFeed`)
- Create: `scripts/instagram/servico.ts`, `scripts/instagram/servico.test.ts`

**Interfaces:**
- Consumes: `ContaInstagram`, `publicarStory`, `PortasStory` (`lib/instagram/story.ts`); regras da Task 2.
- Produces:
  - `lib/instagram/feed.ts`:
    - `type MidiaFeed = { tipo: 'imagem'; image_url: string } | { tipo: 'reels'; video_url: string; cover_url: string }`
    - `type PortasFeed = { conta(): Promise<ContaInstagram | null>; criarContainer(conta, midia: MidiaFeed, legenda: string): Promise<string>; statusContainer(conta, id): Promise<string>; publicarContainer(conta, id): Promise<string>; esperar(ms): Promise<void>; agora(): number }`
    - `publicarFeed(midia: MidiaFeed, legenda: string, p: PortasFeed, limiteMs: number): Promise<{ status: 'publicado' | 'erro'; instagramId?: string; erro?: string }>` — cria, consulta a cada 3 s até `FINISHED`, publica; `ERROR`/`EXPIRED`/tempo esgotado → erro em português (Reels: tempo limite maior, 5 min)
  - `portasFeed(admin)`: imagem → `POST {user}/media` com `image_url`, `caption`; Reels → `media_type=REELS`, `video_url`, `cover_url`, `caption`, `share_to_feed=true`
  - `scripts/instagram/servico.ts`:
    - `type Rascunho = { id; titulo; descricao; aba; origem; tipo_midia; imagem_url; video_url; fonte; created_at }`
    - `type DadosAjuste = { parte1: string; parte2: string; apoio: string; paragrafos: string[]; fonte: string | null; hashtags: string[]; fotoArquivo?: string }`
    - `type OpcoesPostar = { destino: Destino; modelo: 1 | 2; ajuste?: DadosAjuste; hashtags: string[]; ensaio: boolean }`
    - `type PortasAssistente = { rascunhos(): Promise<Rascunho[]>; contarDia(): Promise<{ postados: number; storiesPainel: number }>; jaPostado(id: string): Promise<{ story: boolean; feed: boolean }>; publicarNoSite(id: string, campos: { titulo?: string; descricao?: string }): Promise<void>; prepararStory(r: Rascunho, o: OpcoesPostar): Promise<string /* url pública ou '' para vídeo */>; prepararFeed(r: Rascunho, o: OpcoesPostar): Promise<MidiaFeed>; postarStory(r: Rascunho, url: string): Promise<{ ok: boolean; instagramId?: string; erro?: string }>; postarFeed(m: MidiaFeed, legenda: string): Promise<{ ok: boolean; instagramId?: string; erro?: string }>; registrar(l: { noticia_id: string; destino: 'story'|'feed'|'reels'; modelo: 1|2; decisao: 'postado'|'pulado'|'ensaio'|'erro'; instagram_id?: string; erro?: string }): Promise<void> }`
    - `listar(p): Promise<{ rascunhos: Rascunho[]; vagas: number }>` → rascunhos de `origem in (telegram, whatsapp)`, `status = 'rascunho'`, sem linha no registro, mais antigos primeiro
    - `postar(id: string, o: OpcoesPostar, p): Promise<{ feitos: string[]; erros: string[] }>`
    - `pular(id: string, p): Promise<void>` → registra `pulado` (destino `story`, modelo 1)

- [ ] **Step 1: Testes que falham** — `feed.test.ts` (portas falsas, como `story.test.ts`): imagem publica após `FINISHED`; Reels manda `cover_url`; `ERROR` vira erro em português; sem conta → erro "O Instagram ainda não foi ligado ao site.". `servico.test.ts`:
  - `listar` tira os que já têm registro e calcula `vagas`
  - **sem foto nem vídeo**: `postar(id, {destino:'story'})` devolve erro "A notícia não tem foto nem vídeo para o Instagram." e não chama `postarStory` nem `publicarNoSite`
  - **limite com OS DOIS**: `contarDia` = 39 → `postar(id, {destino:'os-dois'})` recusa com "Só resta 1 postagem hoje." antes de `publicarNoSite`
  - **repetir postar**: `jaPostado` = `{story:true, feed:false}` com OS DOIS → só `postarFeed` é chamado
  - **falha no meio**: `postarStory` ok, `postarFeed` falha → `publicarNoSite` chamado, registro com `postado` (story) e `erro` (feed), `erros` com a mensagem
  - **ensaio**: `ensaio:true` → nem `postarStory` nem `postarFeed` chamados; registro `ensaio`
  - **COM AJUSTES**: `publicarNoSite` recebe `titulo = parte1 + ' ' + parte2` (forma normal, não CAIXA ALTA) e `descricao` = parágrafos + `Fonte: …`
  - **vídeo no feed** vira `reels`; Story de vídeo passa o vídeo sem capa
- [ ] **Step 2:** `npx vitest run lib/instagram scripts/instagram/servico.test.ts` → FAIL.
- [ ] **Step 3:** implementar `feed.ts`, `portasFeed`, `servico.ts`.
- [ ] **Step 4:** testes → PASS; `npx tsc --noEmit` OK.
- [ ] **Step 5:** commit `feat(instagram): feed, Reels e serviço do assistente`.

### Task 6: Script de linha de comando e portas reais

**Files:**
- Create: `scripts/instagram/portas.ts`, `scripts/instagram/assistente.ts`
- Modify: `package.json` (script `"instagram": "tsx scripts/instagram/assistente.ts"`)

**Interfaces:**
- Consumes: tudo das Tasks 2–5; `carregarEnvTeste` (`scripts/db/teste-env.ts`); `montarStory` (`lib/imagem/story.ts`); `publicarStory` + `portasStory` (`lib/instagram/`).
- Produces: comandos (saída sempre JSON numa linha, erros em português em `{ "erro": "…" }` com código de saída 1):
  - `npm run instagram -- listar [--banco testes|producao]`
  - `npm run instagram -- quadros <id>` → caminhos dos JPEGs em `scratchpad`/`os.tmpdir()`
  - `npm run instagram -- previa <id> --modelo 1|2 --destino … [--dados <arquivo.json>]` → caminhos das imagens geradas (story/feed/capa) para o dono ver
  - `npm run instagram -- postar <id> --destino … --modelo 1|2 [--dados <arquivo.json>] [--banco producao]` → `{ feitos, erros }`
  - `npm run instagram -- pular <id>`
  - `npm run instagram -- semear` → só com `--banco testes`: cria 3 rascunhos falsos (foto, vídeo curto gerado pelo FFmpeg, só texto), origem `telegram`, aba `mundo`, título começando com `TESTE`
  - `--dados` é o JSON de `DadosAjuste` mais `hashtags`
- Portas reais: produção lê `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_USER_ID`); testes usa `carregarEnvTeste()`. Imagens e vídeos montados sobem para o bucket `noticias` em `instagram/<id>-story.jpg`, `-feed.jpg`, `-capa.jpg`, `-reels.mp4` e usam a URL pública com `?v=<agora>`. Cópias locais em `C:\Edições do Claude\Vídeos já editados` (Reels e capa). Modelo 1 no Story = `montarStory`; modelo 1 no feed = foto recortada 1080x1350 (`sharp`, `fit: 'cover'`, `position: 'attention'`).

- [ ] **Step 1:** `npm run instagram -- listar` sem argumentos válidos (`npm run instagram -- voar`) → falha com "Comando desconhecido". (Verificação manual; a lógica já está testada na Task 5.)
- [ ] **Step 2:** implementar `portas.ts` e `assistente.ts`.
- [ ] **Step 3:** `npm run instagram -- semear` e `npm run instagram -- listar` → 3 rascunhos `TESTE`, `vagas: 40`.
- [ ] **Step 4:** `npx tsc --noEmit` e `npx eslint scripts/instagram lib/instagram` → OK.
- [ ] **Step 5:** commit `feat(instagram): comando do assistente no computador`.

### Task 7: Habilidade, agente redator e regras da casa

**Files:**
- Create: `.claude/skills/postar-instagram/SKILL.md`
- Create: `.claude/agents/redator-arena-vale.md`
- Modify: `CLAUDE.md` (Regras da casa, Visual: linha do FFmpeg; Publicação ou Conversa: linha do assistente)

**Interfaces:**
- Consumes: comandos da Task 6.
- Produces:
  - Habilidade `postar-instagram` (`description`: usar quando o dono pedir para postar notícias dos robôs no Instagram, ou digitar `/postar-instagram`; argumento `ensaio` = `--banco testes`). Passos: `listar` → para cada notícia mostrar título, texto, origem, foto/vídeo (abrir a imagem com Read) e perguntar escolha + destino → COMO ESTÁ: `previa --modelo 1`, mostrar, pedir POSTAR/PULAR → COM AJUSTES: chamar o agente `redator-arena-vale` com o rascunho, receber `DadosAjuste` + hashtags, gravar o JSON no scratchpad, `quadros` se for vídeo para o feed (escolher o quadro com rosto ou lance), `previa --modelo 2`, mostrar imagem e legenda → POSTAR/MUDAR/PULAR → `postar` / `pular`. Fim: resumo. Regras: falar em português simples; nunca postar sem "POSTAR" do dono naquela notícia; respeitar vagas; capa de Reels segue `C:\Edições do Claude\Referências\roteiro-capas.md` (ler e conferir o checklist).
  - Agente `redator-arena-vale` (ferramentas: WebSearch, WebFetch, Read): recebe o rascunho; acha a matéria na fonte; devolve só JSON `DadosAjuste` + `hashtags` (5 a 10, pesquisadas pelo assunto, sempre `#arenavale`); regras do texto da spec (parte1 1–2 palavras, parte2 até 4, apoio até 6, 3–5 parágrafos com matéria completa, nada inventado, "Society"); se não achar a fonte, `fonte: null` e diz isso num campo `aviso`.
  - CLAUDE.md, Visual: "Vídeo montado no computador (juntar capa e vídeo, tirar quadros): FFmpeg 9.1, instalado pelo winget em 24/12/2026 a pedido do proprietário; fica fora do PATH, em `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_…\bin`."
  - CLAUDE.md, nova linha: "Postar notícias dos robôs no Instagram: `/postar-instagram` (habilidade em `.claude/skills/postar-instagram`); ensaio com `/postar-instagram ensaio` usa o banco TESTES e não posta. Nada vai ao Instagram sem o POSTAR do dono naquela notícia."

- [ ] **Step 1:** escrever os três arquivos.
- [ ] **Step 2:** conferir que a habilidade aparece (`/postar-instagram` reconhecido após recarregar).
- [ ] **Step 3:** commit `feat(instagram): habilidade e agente do assistente; regras da casa`.

### Task 8: Ensaio completo no TESTES e roteiro de testes

**Files:**
- Modify: planilha "Roteiro de testes do site Arena Vale", aba Tarefas, parte Novidades (linha nova antes da "Limpeza no fim")

- [ ] **Step 1:** `/postar-instagram ensaio`: passar pelos 3 rascunhos `TESTE` — foto COM AJUSTES OS DOIS; vídeo COMO ESTÁ FEED (Reels com capa); só texto → recusa do Instagram e PULAR.
- [ ] **Step 2:** conferir: imagens geradas (story 1080x1920, feed 1080x1350, capa) batem com as prévias aprovadas; o MP4 abre com 1 s de capa e tem até 20 MB; no TESTES as notícias ficaram `publicado`, o registro tem as linhas `ensaio`/`pulado`; nada foi ao Instagram.
- [ ] **Step 3:** `npx vitest run lib/instagram scripts/instagram` e `npx tsc --noEmit` e `npm run lint` → OK.
- [ ] **Step 4:** acrescentar no roteiro a linha "Assistente do Instagram (ensaio)" como **Esperando**, quem testa: Coordenador.
- [ ] **Step 5:** mostrar ao dono as imagens e o vídeo do ensaio.

### Task 9: Produção (só com autorização do dono)

- [ ] **Step 1:** pedir ao dono autorização para rodar a migração 0031 no banco do site. Com o sim, rodar no SQL Editor da produção e conferir que a tabela existe.
- [ ] **Step 2:** primeiro uso real com o dono olhando: uma notícia só, STORY, `--banco producao`; conferir no @arenavaleoficial.
- [ ] **Step 3:** pedir autorização para publicar o código (vai ao `main` pelo caminho de sempre: cópia de trabalho a partir de `origin/main` + cherry-pick dos commits do assistente). O site não muda de aparência; só passa a ter a migração e os arquivos guardados.
- [ ] **Step 4:** roteiro de testes: a linha do assistente passa para "Não testado"; memória `agente-instagram.md` atualizada como construído.
