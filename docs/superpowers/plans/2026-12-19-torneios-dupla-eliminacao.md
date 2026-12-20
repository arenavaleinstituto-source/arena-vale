# Torneios (dupla eliminação com recompra) — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separar CAMPEONATOS e TORNEIOS; torneio = dupla eliminação (chave principal, chave dos perdedores, repescagem com recompra paga por Pix, final com jogo extra), tudo montado e atualizado pelo site.

**Architecture:** Torneio é uma linha de `campeonatos` com `tipo = 'torneio'` e forma `dupla_eliminacao`. O motor puro novo (`lib/campeonatos/dupla.ts`, `recompra.ts`) gera os jogos com as vagas que já existem (`vencedor`/`perdedor`) mais a vaga nova `recompra`; `servico.ts` fala com o banco só por `portas.ts`. Telas reaproveitam o gerenciador, a chave e a página do campeonato.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind (`av-*`), Supabase (RLS + RPC), Vitest + jsdom.

**Spec:** [docs/superpowers/specs/2026-12-19-torneios-dupla-eliminacao-design.md](../specs/2026-12-19-torneios-dupla-eliminacao-design.md)

## Global Constraints

- Código e textos em português; títulos em CAIXA ALTA; escrever "Society", nunca "Futebol 7".
- Campos com 52px (`.input`, `CAMPO`/`ROTULO` de `components/campeonatos/painel/estilos.ts`); ler `DESIGN.md` e usar a skill `layout-arena-vale` antes de qualquer tela.
- Toda tela nova ou alterada conferida em 390px e 1280px, sem sobra para o lado.
- Arquivos novos seguem o ESLint estrito (`react-hooks/set-state-in-effect`: carregar dados com IIFE async + `let vivo = true`, como `components/painel/AbaAoVivo.tsx`).
- `lib/` sem JSX nem hooks; componente `'use client'` não importa nada que puxe `@/lib/supabase/server`.
- Migração idempotente (`if not exists`, `create or replace`, `drop ... if exists`).
- Dados falsos só no TESTES. `npm run test:db` apaga o TESTES → depois rodar `npm run db:teste:popular`. CPFs de teste nunca repetidos.
- Vitest: rodar a partir de `C:\` com letra maiúscula (memória "vitest-letra-do-disco"); rodar por pasta (`npx vitest run lib/campeonatos`), não a suíte inteira.
- **Não fazer commit nem push sem o dono pedir**: a branch `redesign` já tem muito trabalho não commitado de outras frentes. Cada tarefa termina num ponto de conferência (testes verdes), não num commit.
- Nada em produção (banco ou código) sem autorização do dono; 0026 e 0027 ainda faltam em produção e vão antes da 0029.
- Escrita com service role em nome de alguém: `createAdminClient(user.id)`.
- Nomes de fase (texto exato, usados em todo o código):
  `Principal: Rodada N`, `Principal: Final`, `Perdedores: Rodada N`, `Perdedores: Final`, `Repescagem`, `Final`, `Final: jogo extra`.

## Review Focus

1. **Correção de resultado depois que o perdedor já jogou na chave dos perdedores** — o site não troca time de jogo já disputado; mostra o aviso que já existe ("mudaria o classificado de um jogo já disputado"). Teste na Tarefa 4.
2. **Final corrigida depois de criado o jogo extra** — se o mandante passa a vencer e o extra ainda não começou, o extra volta a `cancelado`; se o extra já começou, só aviso. Se o visitante passa a vencer, o extra volta a `agendado`. Teste na Tarefa 4.
3. **Número de times que não fecha a chave (5, 6, 7, 9…)** — nenhum jogo com folga é gravado, nenhum "null x null", e o total de jogos reais (sem repescagem e sem extra) é sempre 2N−2. Teste na Tarefa 3.
4. **Recompra de um time que deixou de estar eliminado** (resultado corrigido antes do fechamento) — ao fechar, a recompra é cancelada com aviso e não entra no sorteio. Teste na Tarefa 5.
5. **Dois cliques / dois coordenadores registrando a mesma recompra** — o índice único do banco segura; a rota responde "Este time já tem recompra." em vez de erro 500. Teste na Tarefa 1 (banco) e Tarefa 6 (rota).

---

### Tarefa 1: Migração 0029 e testes do banco

**Files:**
- Create: `supabase/migrations/0029_torneios.sql`
- Create: `tests/db/torneios.test.ts`
- Modify: `lib/historico/texto.ts` (frases da tabela `recompras`)
- Modify: `scripts/db/copia-seguranca.ts` só se necessário (recompras não guarda segredo: não entra em `FORA_DA_COPIA`)

**Interfaces:**
- Produces: coluna `campeonatos.tipo` (`'campeonato' | 'torneio'`); tabela `recompras(id uuid, campeonato_id uuid, time_id uuid, cobranca_id uuid null, status text 'ativa'|'cancelada', criada_por uuid, created_at timestamptz)`; `criar_campeonato(p_nome text, p_ano int, p_modalidade text default null, p_categoria text default null, p_tipo text default 'campeonato') returns uuid`.

- [ ] **Step 1: Escrever `tests/db/torneios.test.ts`** seguindo o modelo de `tests/db/completar.test.ts` (mesmos fixtures de `tests/db/fixtures.ts`/`cenario.ts`). Casos:
  - `tipo aceita só campeonato e torneio` — update com `tipo: 'liga'` falha.
  - `torneio não aceita forma de campeonato` — campeonato com `tipo: 'torneio'` e `regulamento.forma.tipo = 'mata_mata'` falha; com `'dupla_eliminacao'` passa; `regulamento` nulo passa.
  - `criar_campeonato cria torneio` — coordenador chama com `p_tipo: 'torneio'` e a linha volta com `tipo = 'torneio'`; `p_tipo: 'x'` falha.
  - `só a coordenação lê e escreve recompras` — coordenador insere e lê; moderador do próprio torneio, capitão e anônimo não leem (0 linhas) e não inserem (erro).
  - `uma recompra ativa por time` — segunda `status='ativa'` para o mesmo (campeonato, time) falha; depois de cancelar a primeira, uma nova passa.
  - `recompra aparece no histórico` — insert de recompra pelo coordenador gera linha em `historico` (ler como proprietário).
- [ ] **Step 2: Rodar e ver falhar:** `npm run test:db -- tests/db/torneios.test.ts` → FAIL (coluna `tipo` não existe).
- [ ] **Step 3: Escrever `0029_torneios.sql`:**
  - `alter table campeonatos add column if not exists tipo text not null default 'campeonato'`; `drop constraint if exists campeonatos_tipo_check` + `add constraint ... check (tipo in ('campeonato','torneio'))`; constraint `campeonatos_tipo_forma_check`: `check (regulamento is null or regulamento->'forma' is null or ((tipo = 'torneio') = (regulamento->'forma'->>'tipo' = 'dupla_eliminacao')))`.
  - `drop function if exists criar_campeonato(text,int,text,text)` e recriar com `p_tipo text default 'campeonato'` (valida o valor, grava `tipo`); refazer `revoke`/`grant` como na 0023.
  - `create table if not exists recompras (...)` com FKs (`campeonatos` on delete cascade, `times` on delete cascade, `cobrancas` on delete set null, `profiles` on delete set null, `criada_por default auth.uid()`), `check (status in ('ativa','cancelada'))`, `create unique index if not exists recompras_uma_ativa on recompras (campeonato_id, time_id) where status = 'ativa'`, RLS ligada, política `recompras_staff for all using (is_staff()) with check (is_staff())`.
  - `create or replace function anotar_historico()` copiada da 0028 com `'tipo'` acrescentado à lista de `campeonatos` e o caso `when 'recompras' then array['status', 'cobranca_id']`; trigger `drop trigger if exists ... ; create trigger ... after insert or update or delete on recompras` igual aos outros da 0028.
- [ ] **Step 4: Frases** em `lib/historico/texto.ts` para `recompras` (insert: "registrou a recompra de <time>", update de status para cancelada: "cancelou a recompra de <time>"), seguindo o formato das frases existentes; teste em `lib/historico/texto.test.ts` se o arquivo tiver testes por tabela.
- [ ] **Step 5: Rodar:** `npm run test:db` → todos PASS (o TESTES é recriado com a 0029). Depois `npm run db:teste:popular`.

---

### Tarefa 2: Tipos, leitura e validação da forma `dupla_eliminacao`

**Files:**
- Modify: `lib/campeonatos/tipos.ts`, `lib/campeonatos/regulamento.ts`, `lib/campeonatos/vagas.ts` (só `rotuloDaVaga`), `components/campeonatos/formatar.ts` (`nomeDaForma`)
- Test: `lib/campeonatos/regulamento.test.ts`, `lib/campeonatos/vagas.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type TipoEvento = 'campeonato' | 'torneio';
  export type OpcoesRecompra = { valor: number; ate_rodada: number };
  // FormaDisputa ganha:
  | { tipo: 'dupla_eliminacao'; desempate: DesempateMataMata; sets_melhor_de: 3 | 5; recompra: OpcoesRecompra | null }
  // Vaga ganha:
  | { tipo: 'recompra'; indice: number }
  ```
  `regulamentoPadrao(tipo, forma?)` aceita a forma nova; `nomeDaForma` → `'Dupla eliminação'`; `rotuloDaVaga({tipo:'recompra', indice:2})` → `'Recompra nº 2'`.

- [ ] **Step 1: Testes que falham:**
  - `lerRegulamento lê dupla eliminação com recompra` — `{ forma: { tipo:'dupla_eliminacao', desempate:{prorrogacao:false,gol_fora:false,final:'penaltis'}, sets_melhor_de:3, recompra:{valor:50, ate_rodada:2} } }` volta igual.
  - `lerRegulamento aceita recompra null`.
  - `forma dupla inválida cai no padrão` — `recompra:{valor:'x'}` → forma padrão (como as outras formas inválidas).
  - `validarRegulamento recusa recompra sem valor` — `valor: 0` → mensagem `'Informe o valor da recompra.'`; `ate_rodada: 0` → `'Escolha até que rodada vale a recompra.'`.
  - `rotuloDaVaga da recompra` → `'Recompra nº 2'`.
- [ ] **Step 2: Rodar:** `npx vitest run lib/campeonatos/regulamento.test.ts lib/campeonatos/vagas.test.ts` → FAIL.
- [ ] **Step 3: Implementar** o ramo `dupla_eliminacao` em `lerForma` (reaproveitar a leitura de `desempate` de `lerMata`, extraindo `lerDesempate(v): DesempateMataMata | null`), a validação, o rótulo e o nome. `alvo()` em `resolverVagas` ganha `case 'recompra': return { time: null }` por enquanto (Tarefa 4 completa). Corrigir todo `switch` sobre `FormaDisputa['tipo']`/`Vaga['tipo']` que o `npm run typecheck` apontar (ex.: `texto.ts`, `sugestoes.ts`, `EditorFormaDisputa.tsx`) com o mínimo para compilar; o conteúdo vem nas tarefas seguintes.
- [ ] **Step 4: Rodar** os testes acima → PASS; `npm run typecheck` → sem erros.

---

### Tarefa 3: Gerador da dupla eliminação

**Files:**
- Create: `lib/campeonatos/dupla.ts`, `lib/campeonatos/dupla.test.ts`
- Modify: `lib/campeonatos/gerar.ts` (ramo da forma nova), `lib/campeonatos/sorteio.ts` (`precisaDeSorteio`, `montarRevelacao`), `lib/campeonatos/servico.ts` (`gerar`/`sortear` reconhecem a forma)

**Interfaces:**
- Consumes: tipos da Tarefa 2; `semeadura(n)` de `gerar.ts` (exportar).
- Produces (em `dupla.ts`):
  ```ts
  export const FASE = { repescagem: 'Repescagem', final: 'Final', extra: 'Final: jogo extra' } as const;
  export function fasePrincipal(rodada: number, total: number): string;   // 'Principal: Rodada N' | 'Principal: Final'
  export function fasePerdedores(rodada: number, total: number): string;  // 'Perdedores: Rodada N' | 'Perdedores: Final'
  export type LadoDaFase = 'principal' | 'perdedores' | 'repescagem' | 'final';
  export function ladoDaFase(fase: string | null): LadoDaFase | null;
  export function rodadaDosPerdedores(fase: string | null): number | null; // 'Perdedores: Final' → total
  export function rodadasDosPerdedores(nTimes: number): number;           // 2(k−1)
  export function rodadaPadraoDaRecompra(nTimes: number): number;         // k−1
  export function gerarDupla(sementes: string[], forma: Extract<FormaDisputa, { tipo: 'dupla_eliminacao' }>): { jogos: JogoGerado[] } | { erro: string };
  ```
  `gerarJogos(forma, times, { sementes })` com forma dupla chama `gerarDupla(sementes ?? embaralhar(times))`.

- [ ] **Step 1: Testes que falham** (`dupla.test.ts`, times `'t1'..'tN'` em ordem de sorteio):
  - `4 times: 6 jogos e final com extra` — fases na ordem `Principal: Rodada 1` ×2, `Perdedores: Rodada 1`, `Principal: Final`, `Perdedores: Final`, `Final`, `Final: jogo extra`; extra tem `vaga_casa {vencedor: ordem da Final}` e `vaga_visitante {perdedor: ordem da Final}`.
  - `total de jogos reais é 2N−2` — para N de 4 a 20, contando jogos fora `Repescagem` e `Final: jogo extra`.
  - `nenhum jogo com folga` — para N de 4 a 20, todo jogo tem cada lado com `casa`/`visitante` preenchido ou uma vaga; nenhum jogo tem os dois lados vazios sem vaga; nenhuma vaga aponta para uma `ordem` inexistente.
  - `dependências vêm antes` — toda vaga `vencedor`/`perdedor` aponta para jogo de `ordem` menor.
  - `cada time cai uma vez na chave dos perdedores` — para N = 8 e 16, cada jogo da principal (exceto a `Principal: Final`, cujo perdedor vai para a `Perdedores: Final`) tem o perdedor usado exatamente uma vez em vagas da chave dos perdedores.
  - `sem reencontro imediato` — para N = 8 e 16, nenhum jogo `Perdedores: Rodada 2j` junta o perdedor de um jogo da principal com o vencedor de um jogo dos perdedores alimentado pelo mesmo confronto anterior (simular: ninguém enfrenta na rodada par quem acabou de eliminá-lo na principal).
  - `repescagem depois da rodada da recompra` — N=8, `recompra {valor:50, ate_rodada:2}`: 2 jogos `Repescagem`, logo após os de `Perdedores: Rodada 2`, com `vaga_visitante {tipo:'recompra', indice:1|2}`; os jogos de `Perdedores: Rodada 3` usam `vencedor` dos jogos de repescagem.
  - `sem recompra não há repescagem`.
  - `recusa menos de 4 e mais de 64 times` → `'O torneio precisa de 4 a 64 times.'`.
  - `recusa recompra na final dos perdedores` — `ate_rodada >= rodadasDosPerdedores(n)` → `'A recompra precisa valer até antes da final dos perdedores.'`.
  - `5 times: folgas não viram jogo` — `Principal: Rodada 1` tem 1 jogo (`t4` × `t5`), e `t1`, `t2`, `t3` (que tiveram folga) aparecem como `casa`/`visitante` direto nos jogos da `Principal: Rodada 2`.
- [ ] **Step 2: Rodar:** `npx vitest run lib/campeonatos/dupla.test.ts` → FAIL.
- [ ] **Step 3: Implementar `gerarDupla`.** Algoritmo (as escolhas que os testes não fixam):
  - P = menor potência de 2 ≥ N; posições de `semeadura(P)`; semente i (1-based) = `sementes[i−1]`, e i > N = folga.
  - Uma "entrada" é `{time}` | `{vaga}` | `FOLGA`. `confronto(fase, a, b)`: se as duas são FOLGA → devolve `{ vencedor: FOLGA, perdedor: FOLGA }`; se uma é FOLGA → `{ vencedor: outra, perdedor: FOLGA }` sem gravar jogo; senão grava jogo e devolve `{ vencedor: {vaga vencedor}, perdedor: {vaga perdedor} }`.
  - Ordem de gravação (para dependências e "Jogo N" em ordem de jogo): P1, L1, depois para r = 2..k: P_r, L_{2(r−1)}, e L_{2r−1} se r < k; a repescagem logo após L_{ate_rodada}; depois `Final` e `Final: jogo extra`.
  - L1: perdedores de P1 dois a dois, na ordem. L_{2j}: vencedores de L_{2j−1} × perdedores de P_{j+1} **em ordem invertida** (com j par, inverter as metades em vez de inverter a lista inteira, se for o necessário para passar o teste de reencontro em 16).
  - Repescagem: para cada vencedor de L_{ate_rodada} que não é FOLGA, um jogo `vencedor × {vaga recompra, indice}` (índices 1.. na ordem dos jogos); o vencedor do jogo de repescagem substitui aquele vencedor.
  - Final: campeão da principal é sempre `casa`.
  - Ligar: `gerarJogos` (ramo novo, `sementes` conferidas com `mesmoConjunto`), `precisaDeSorteio` → `true` para a forma nova, `montarRevelacao` usa o mesmo caminho do mata-mata com a fase `Principal: Rodada 1` (times com folga ficam `jogo: null`, que o `SorteioAoVivo` já mostra como "Passa direto"); em `servico.gerar`, para a forma nova `sementes = o.sementes ?? lerSorteio(d.sorteios)?.ordem`; em `servico.sortear`, `temChaveNosJogos` = `d.jogos.length > 0` para a forma nova.
- [ ] **Step 4: Rodar:** `npx vitest run lib/campeonatos` → todos PASS (os antigos também).

---

### Tarefa 4: Andamento — vaga de recompra, "passou direto" e jogo extra

**Files:**
- Modify: `lib/campeonatos/vagas.ts`, `lib/campeonatos/dupla.ts`, `lib/campeonatos/servico.ts` (`recalcular`), `lib/campeonatos/portas.ts`
- Test: `lib/campeonatos/vagas.test.ts`, `lib/campeonatos/dupla.test.ts`, `lib/campeonatos/servico.test.ts`

**Interfaces:**
- Consumes: `gerarDupla`, `FASE`, `ladoDaFase` (Tarefa 3).
- Produces:
  ```ts
  // dupla.ts
  export const CHAVE_RECOMPRA = 'recompra';        // ordem_sorteio.chaves['recompra'] = time_id por vaga, '' = vaga vazia
  export const CHAVE_RECOMPRA_EM = 'recompra:em';
  export function recompraFechada(s: Sorteios): boolean;
  export function ajustesDaDupla(jogos: JogoCalc[], r: Regulamento): { cancelar: string[]; reabrir: string[]; avisos: string[] };
  export function podioDaDupla(jogos: JogoCalc[], r: Regulamento): { campeao: string; vice: string; terceiro: string | null } | null;
  // portas.ts
  DadosCampeonato ganha: tipo: TipoEvento; nome: string; nomesDosTimes: Record<string, string>;
  PortasCampeonato ganha: mudarStatus(ids: string[], status: 'agendado' | 'cancelado'): Promise<void>;
  ```
- [ ] **Step 1: Testes que falham:**
  - `vaga de recompra resolve pelo sorteio gravado` — `sorteios.recompra = ['tX', '']`: repescagem 1 recebe `tX` de visitante; repescagem 2 fica `null`.
  - `repescagem cancelada com um time passa o time` — forma dupla, jogo `Repescagem` `status:'cancelado'`, só `casa` → o jogo seguinte recebe esse time.
  - `cancelado com um time não muda campeonato comum` — a mesma situação em `mata_mata` continua resolvendo `null`.
  - `ajustesDaDupla cancela o extra quando o mandante vence a Final`; `reabre o extra quando o visitante vence`; `reabre quando a Final volta a não ter resultado`; `só avisa se o extra já começou` (status `ao_vivo`/`finalizado`).
  - `podioDaDupla` — mandante vence a Final → campeão = mandante, vice = visitante, terceiro = perdedor da `Perdedores: Final`; visitante vence a Final e o extra → campeão = vencedor do extra; antes disso → `null`.
  - (Review Focus 1) `corrigir a Principal: Rodada 1 depois de jogado o Perdedores: Rodada 1 só gera aviso` — `resolverVagas` devolve o aviso e não troca o time do jogo finalizado.
  - (servico) `recalcular aplica os ajustes da dupla` — com portas falsas, `mudarStatus` é chamado com o id do extra e `'cancelado'`.
- [ ] **Step 2: Rodar:** `npx vitest run lib/campeonatos` → FAIL nos novos.
- [ ] **Step 3: Implementar:** em `resolverVagas`, `case 'recompra'` lê `sorteios[CHAVE_RECOMPRA]?.[indice−1] || null`; em `alvoConfronto`, só quando `r.forma.tipo === 'dupla_eliminacao'`, jogo único `cancelado` com exatamente um time → `{ vencedor: esse time, perdedor: null }`. `ajustesDaDupla` decide pelo `decidirConfronto` da `Final`. `recalcular`: depois de `aplicarVagas`, se a forma é dupla, chama `ajustesDaDupla` sobre os jogos já atualizados e `p.mudarStatus` para cada lista não vazia; devolve os avisos juntos. `portasCampeonato.carregar` lê `tipo,nome` e os nomes dos times aprovados.
- [ ] **Step 4: Rodar:** `npx vitest run lib/campeonatos` → PASS.

---

### Tarefa 5: Regras e serviço da recompra

**Files:**
- Create: `lib/campeonatos/recompra.ts`, `lib/campeonatos/recompra.test.ts`
- Modify: `lib/campeonatos/servico.ts`, `lib/campeonatos/portas.ts`, `lib/campeonatos/servico.test.ts`

**Interfaces:**
- Consumes: `rodadaDosPerdedores`, `CHAVE_RECOMPRA`, `recompraFechada` (Tarefas 3–4); `decidirConfronto` de `vagas.ts`.
- Produces:
  ```ts
  // recompra.ts (puro)
  export type Elegivel = { time: string; jogoId: string; rodada: number; eliminadoPor: string };
  export function elegiveisParaRecompra(jogos: JogoCalc[], r: Regulamento, jaFizeram: Set<string>): Elegivel[];
  export function vagasDeRecompra(jogos: JogoCalc[]): { indice: number; jogoId: string; adversario: string | null }[];
  export function rodadaDaRecompraTerminou(jogos: JogoCalc[], r: Regulamento): boolean;
  export function sortearRecompra(pagas: string[], vagas: { indice: number; adversario: string | null }[], eliminadoPor: Map<string, string>, aleatorio: () => number): string[]; // tamanho = vagas.length; '' = vazia
  // portas.ts
  export type RecompraGravada = { id: string; time_id: string; status: 'ativa' | 'cancelada'; cobranca_id: string | null; cobranca_status: string | null };
  PortasCampeonato ganha:
    listarRecompras(campeonatoId: string): Promise<RecompraGravada[]>;
    criarRecompra(x: { campeonatoId: string; timeId: string; valor: number; descricao: string; pagadorNome: string }): Promise<{ id: string; cobrancaId: string } | { duplicada: true }>;
    cancelarRecompra(recompraId: string, cancelarCobranca: boolean): Promise<void>;
    marcarCobrancaPaga(cobrancaId: string): Promise<void>;
  // servico.ts
  export type SituacaoRecompras = { temRecompra: boolean; fechada: boolean; podeFechar: boolean; vagas: number; ocupadas: number; valor: number;
    elegiveis: (Elegivel & { nome: string })[]; recompras: { id: string; time: string; nome: string; paga: boolean; cobrancaId: string | null }[]; sorteadas: string[] };
  export function situacaoDasRecompras(id: string, p: PortasCampeonato): Promise<SituacaoRecompras | { erro: string }>;
  export function registrarRecompra(id: string, timeId: string, p: PortasCampeonato): Promise<{ id: string; cobrancaId: string } | { erro: string }>;
  export function mexerNaRecompra(id: string, recompraId: string, acao: 'pagar' | 'cancelar', p: PortasCampeonato): Promise<{ ok: true } | { erro: string }>;
  export function fecharRecompras(id: string, p: PortasCampeonato, o: { aleatorio: () => number; agora: Date }): Promise<{ sorteadas: string[]; canceladas: string[]; avisos: string[] } | { erro: string }>;
  ```
- [ ] **Step 1: Testes que falham** (`recompra.test.ts` monta jogos com `gerarDupla` de 8 times, `ate_rodada: 2`, e lança resultados):
  - `eliminado na Perdedores: Rodada 1 pode fazer recompra`, com `eliminadoPor` = vencedor do jogo.
  - `eliminado depois da rodada da recompra não pode`; `quem perdeu só na principal não aparece`; `quem já fez recompra não aparece`.
  - `vagasDeRecompra` → 2 vagas, com `adversario` = time da casa da repescagem quando já definido.
  - `rodadaDaRecompraTerminou` falso com um jogo da `Perdedores: Rodada 2` em aberto; verdadeiro quando todos têm vencedor.
  - `sortearRecompra evita enfrentar quem eliminou` — 2 pagas, 2 vagas, uma das pagas foi eliminada pelo adversário da vaga 1 → ela vai para a vaga 2 (para qualquer `aleatorio`).
  - `sortearRecompra com menos pagas deixa vaga vazia` → `['tA', '']` ou `['', 'tA']`.
  - (servico, portas falsas) `registrar recusa time que não pode` → `'Este time não pode fazer recompra agora.'`; `registrar recusa quando as vagas acabaram` → `'As vagas de recompra acabaram.'`; `registrar depois de fechado` → `'As recompras deste torneio já foram fechadas.'`; `registrar duplicada` (portas devolvem `{duplicada:true}`) → `'Este time já tem recompra.'`; `registrar cria cobrança com descrição 'Recompra: <torneio>: <time>' e o valor da forma`.
  - `cancelar recompra paga é recusado` → `'Esta recompra já foi paga e não pode ser cancelada aqui.'`.
  - `fechar antes da rodada terminar` → `'Termine os jogos da rodada da recompra antes de fechar.'`.
  - `fechar cancela as não pagas, sorteia as pagas, grava 'recompra' e 'recompra:em', cancela repescagem vazia e recalcula` — `gravarSorteios` recebe a chave; `mudarStatus(['id da repescagem vazia'], 'cancelado')`.
  - (Review Focus 4) `fechar cancela recompra de time que deixou de estar eliminado` — com aviso `'A recompra de <time> foi cancelada: o time não está mais eliminado.'`.
  - `fechar duas vezes` → `'As recompras deste torneio já foram fechadas.'`.
- [ ] **Step 2: Rodar:** `npx vitest run lib/campeonatos` → FAIL nos novos.
- [ ] **Step 3: Implementar.** Paga = `cobranca_status === 'paga'`. `criarRecompra` insere a cobrança (`descricao`, `pagador_nome` = nome do time, `valor`) e depois a recompra; erro `23505` vira `{ duplicada: true }` (e apaga a cobrança recém-criada). `cancelarRecompra(..., true)` põe a cobrança em `'cancelada'`. Ordem em `fecharRecompras`: validar → cancelar não pagas e inválidas → `sortearRecompra` → `gravarSorteios(anotar CHAVE_RECOMPRA e CHAVE_RECOMPRA_EM)` → `recalcular` → `mudarStatus` das repescagens que ficaram sem visitante → `recalcular` de novo (para o "passou direto" seguir adiante).
- [ ] **Step 4: Rodar:** `npx vitest run lib/campeonatos` → PASS.

---

### Tarefa 6: Rotas da recompra e regra torneio ⇔ forma no `gerar`

**Files:**
- Create: `app/api/campeonatos/[id]/recompras/route.ts` (GET, POST), `app/api/campeonatos/[id]/recompras/[recompraId]/route.ts` (POST), `app/api/campeonatos/[id]/recompras/fechar/route.ts` (POST), `app/api/campeonatos/[id]/recompras/rotas.test.ts`
- Modify: `lib/campeonatos/servico.ts` (`gerar` recusa forma que não combina com `d.tipo`: `'Torneio usa a dupla eliminação.'` / `'A dupla eliminação é só para torneios.'`), `components/campeonatos/painel/api.ts`

**Interfaces:**
- Consumes: funções do serviço da Tarefa 5.
- Produces (em `api.ts`): `lerRecompras(id): Promise<SituacaoRecompras | null>`, `registrarRecompraApi(id, timeId)`, `mexerNaRecompraApi(id, recompraId, acao)`, `fecharRecomprasApi(id)` — todas devolvem `{ ok: true, ... } | { ok: false; erro: string }` como `sortearChaves`.

- [ ] **Step 1: Testes que falham** (modelo de rota testada: procurar um `route.test.ts` existente em `app/api` e seguir o mesmo jeito de simular `createClient`/`createAdminClient`):
  - sem sessão → 401 `'Entre de novo no painel.'`; `is_staff` falso (moderador) → 403 `'Só a coordenação da ARENA VALE cuida das recompras.'`; id inválido → 400.
  - POST registrar com serviço devolvendo `{erro:'Este time já tem recompra.'}` → 400 com essa mensagem (Review Focus 5).
  - `gerar` de torneio com `mata_mata` → erro `'Torneio usa a dupla eliminação.'` (em `servico.test.ts`).
- [ ] **Step 2: Rodar:** `npx vitest run app/api/campeonatos lib/campeonatos/servico.test.ts` → FAIL.
- [ ] **Step 3: Implementar** as rotas no padrão de `app/api/campeonatos/[id]/sorteio/route.ts` (UUID_RE, `getUser`, `rpc('is_staff')`, `portasCampeonato(createAdminClient(user.id))`, `aleatorioSeguro` no fechar, try/catch com `console.error('[torneios] ...')` e 500 `'Não consegui concluir. Tente de novo.'`), e os helpers em `api.ts`.
- [ ] **Step 4: Rodar** os testes → PASS; `npm run typecheck` e `npm run lint` → limpos.

---

### Tarefa 7: Texto do regulamento

**Files:**
- Modify: `lib/campeonatos/texto.ts`; Test: `lib/campeonatos/texto.test.ts`

- [ ] **Step 1: Testes que falham:** `regulamentoEmTexto` com forma dupla tem uma seção `'Forma de disputa'` contendo `'só sai depois de perder duas vezes'`, `'chave dos perdedores'`, `'jogo extra'`; com recompra `{valor: 50, ate_rodada: 2}` contém `'R$ 50,00'` e `'Rodada 2 da chave dos perdedores'` e `'uma recompra por time'`; sem recompra não fala de recompra.
- [ ] **Step 2: Rodar:** `npx vitest run lib/campeonatos/texto.test.ts` → FAIL.
- [ ] **Step 3: Implementar** os parágrafos no estilo dos existentes (frases curtas, português simples); o desempate reaproveita o parágrafo do mata-mata.
- [ ] **Step 4: Rodar** → PASS.

---

### Tarefa 8: Painel — abas CAMPEONATOS e TORNEIOS, criação e recompras

**Files:**
- Modify: `components/painel/abas.ts` (+ `abas.test.ts`), `components/coord-shell.tsx`, `components/coord-campeonatos.tsx`, `components/campeonatos/painel/MeusCampeonatos.tsx`, `components/campeonatos/painel/NovoCampeonato.tsx`, `components/campeonatos/painel/EditorFormaDisputa.tsx`, `components/campeonatos/painel/GerenciarCampeonato.tsx`, `app/(coord)/moderador/page.tsx`
- Create: `components/campeonatos/painel/EditorDupla.tsx`, `components/campeonatos/painel/AbaRecompras.tsx`, `components/campeonatos/painel/torneios.test.tsx`

**Interfaces:**
- Consumes: `TipoEvento`, `rodadasDosPerdedores`, `rodadaPadraoDaRecompra` (Tarefas 2–3), helpers de `api.ts` (Tarefa 6).
- Produces: `CoordCampeonatos({ tipo }: { tipo: TipoEvento })`; `MeusCampeonatos` ganha `tipo?: TipoEvento` (com tipo: lista e botão só desse tipo; sem tipo — moderador — mostra os dois botões "+ Novo campeonato" / "+ Novo torneio" e o selo "Torneio" nos torneios); `CampeonatoDaLista` ganha `tipo: TipoEvento`; `NovoCampeonato` ganha `tipo: TipoEvento` (passa `p_tipo` ao `criar_campeonato`; forma inicial dupla com `recompra: null`).

- [ ] **Step 1: Testes que falham** (`torneios.test.tsx`, com `components/fake-consultas.ts` e `components/auth/fake-supabase.ts`):
  - `ABAS_COORD tem Torneios logo depois de Campeonatos` (em `abas.test.ts`).
  - `aba Campeonatos não lista torneios e aba Torneios só lista torneios` — a consulta registrada filtra `tipo`.
  - `Novo torneio cria com p_tipo torneio` e o editor mostra só a dupla eliminação.
  - `EditorDupla: ligar recompra pede valor e rodada` — select com as opções `'Até a Rodada 1 dos perdedores'`… até `rodadasDosPerdedores(n) − 1`, padrão `rodadaPadraoDaRecompra(n)`; com 8 times o padrão é `'Até a Rodada 2 dos perdedores'`.
  - `AbaRecompras` (fetch simulado): mostra `'Vagas de recompra: 1 de 2'`; botão `'Recompra'` de um elegível chama `registrarRecompraApi`; recompra aguardando mostra o link `/pagar/<cobrancaId>`, `'Marcar como pago'` e `'Cancelar'`; recompra paga não mostra `'Cancelar'`; `'Fechar recompras e sortear repescagem'` desabilitado com `podeFechar: false`; ao confirmar, a pergunta lista as não pagas que serão canceladas.
  - `GerenciarCampeonato mostra a aba Recompras só para a coordenação em torneio com recompra`.
  - `moderador vê o selo Torneio e os dois botões`.
- [ ] **Step 2: Rodar:** `npx vitest run components/painel components/campeonatos` → FAIL.
- [ ] **Step 3: Implementar.** `coord-shell.tsx`: `{tab === 'campeonatos' && <CoordCampeonatos tipo="campeonato" />}` e `{tab === 'torneios' && <CoordCampeonatos tipo="torneio" />}`. Títulos: "CAMPEONATOS"/"TORNEIOS", "NOVO TORNEIO", "RECOMPRAS". Links "Pré-visualizar" usam `caminhoDoEvento` (Tarefa 9). `EditorFormaDisputa` com valor dupla renderiza só `EditorDupla` (desempate igual ao do mata-mata, `sets_melhor_de` quando o placar é por sets, recompra com campo de valor em reais e o select da rodada). Botões e campos seguem `estilos.ts`.
- [ ] **Step 4: Rodar** → PASS; `npm run typecheck`, `npm run lint` limpos.

---

### Tarefa 9: Site — menu, /torneios e a página do torneio

**Files:**
- Modify: `lib/midia/menu.ts` (+ teste), `lib/campeonatos/busca.ts`, `components/campeonatos/CartaoCampeonato.tsx`, `components/campeonatos/montarPagina.ts`, `components/campeonatos/Chave.tsx`, `app/campeonatos/page.tsx`, `app/campeonatos/[slug]/page.tsx`, `app/sitemap.ts`, `lib/midia/campeonatos.ts` e `app/inscricao/page.tsx` (conferir: mostram os dois tipos)
- Create: `components/campeonatos/PaginaDoEvento.tsx` (server component com o corpo atual de `app/campeonatos/[slug]/page.tsx`), `components/campeonatos/Podio.tsx`, `app/torneios/page.tsx`, `app/torneios/[slug]/page.tsx`
- Test: `components/campeonatos/pagina.test.tsx`, `components/campeonatos/campeonatos.test.tsx`

**Interfaces:**
- Consumes: `ladoDaFase`, `podioDaDupla`, `recompraFechada`, `CHAVE_RECOMPRA`, `FASE` (Tarefas 3–4).
- Produces:
  ```ts
  // busca.ts
  ResumoCampeonato ganha tipo: TipoEvento;
  export function buscarCampeonatosPublicos(tipo?: TipoEvento): Promise<ResumoCampeonato[]>; // sem tipo = todos
  export function caminhoDoEvento(c: { tipo: TipoEvento; slug: string }): string;      // '/torneios/x' | '/campeonatos/x'
  // montarPagina.ts
  type Aba ganha 'principal' | 'perdedores'; ROTULO_ABA.principal = 'Chave principal', .perdedores = 'Chave dos perdedores';
  export function chaveDoCampeonato(p: PaginaCampeonato, lado?: 'principal' | 'perdedores'): FaseChave[];
  // Chave.tsx
  LadoChave ganha selo?: string;  ConfrontoChave ganha nota?: string;
  ```
- [ ] **Step 1: Testes que falham:**
  - `MENU_PRINCIPAL tem Torneios logo depois de Campeonatos`, na barra do topo.
  - `abasDoCampeonato de torneio` → `['principal', 'perdedores', 'jogos', ..., 'sorteio', 'regulamento']` (sem `classificacao` nem `chave`; `sorteio` primeiro enquanto não sorteado, como hoje).
  - `chave principal` traz as fases `Principal:*`, `Final` e o extra só quando não cancelado; `chave dos perdedores` traz `Perdedores:*` e `Repescagem`.
  - `repescagem cancelada aparece com a nota 'Passou direto'` e sem placar.
  - `time que voltou pela recompra tem o selo 'Voltou pela recompra'` (time está em `sorteios.recompra`).
  - `jogosDoCampeonato esconde o jogo extra cancelado`.
  - `Podio` mostra CAMPEÃO, VICE e 3º LUGAR quando `podioDaDupla` devolve algo; nada antes.
  - `CartaoCampeonato de torneio aponta para /torneios/<slug>`.
- [ ] **Step 2: Rodar:** `npx vitest run components/campeonatos lib/midia` → FAIL.
- [ ] **Step 3: Implementar.** `PaginaDoEvento({ slug, aba, base })` recebe `base: '/campeonatos' | '/torneios'`; se o `tipo` do evento não bate com a base, `redirect(caminhoDoEvento(...) + query)`. As duas `page.tsx` de slug ficam finas (params → `PaginaDoEvento`, `generateMetadata` com "Torneio | ARENA VALE" na de torneio). `app/torneios/page.tsx` copia `app/campeonatos/page.tsx` com `buscarCampeonatosPublicos('torneio')` e título "TORNEIOS"; `/campeonatos` passa `'campeonato'`. `Podio` fica no topo da aba Chave principal. Na chave, no celular, cada chave rola de lado dentro do próprio quadro (o comportamento atual de uma fase por vez já cumpre isso; manter).
- [ ] **Step 4: Rodar** → PASS; `npm run typecheck`, `npm run lint` limpos.

---

### Tarefa 10: Dados de teste, documentação e conferência final

**Files:**
- Modify: `scripts/db/popular-teste.ts`, `CLAUDE.md` (seção Architecture: parágrafo "Torneios"; comando de recompras não muda), e o roteiro de testes dos ajudantes (ver Step 4)

- [ ] **Step 1: `popular-teste.ts`** cria "Torneio de Verão Teste" (`tipo: 'torneio'`, visível, modalidade Society = slug `futebol7`), forma dupla com `recompra {valor: 30, ate_rodada: 2}`, com 8 times de teste que já existem (sem atletas novos, então sem CPF novo), sorteio por `sortear(id, portasCampeonato(admin), { cabecas: [], aleatorio: aleatorioComSemente(7), refazer: false, agora: new Date() })`, resultados lançados em `Principal: Rodada 1` e `Perdedores: Rodada 1` + `recalcular`, `registrarRecompra` para os 2 eliminados e `mexerNaRecompra(..., 'pagar')` em um.
- [ ] **Step 2: Rodar:** `npm run test:db` → PASS; `npm run db:teste:popular` → termina imprimindo a senha, sem erro.
- [ ] **Step 3: Verificação completa:** `npm run typecheck`; `npm run lint`; `npx vitest run lib/campeonatos lib/midia lib/historico components/campeonatos components/painel app/api/campeonatos` → tudo PASS.
- [ ] **Step 4: Roteiro de testes dos ajudantes:** não está no repositório. Procurar no OneDrive (`ARENA VALE`) por "roteiro"; se não achar, perguntar ao dono onde fica. Acrescentar como **Esperando**: criar torneio; sortear; lançar resultado e ver o perdedor cair na chave dos perdedores; recompra com Pix, marcar pago, fechar e ver a repescagem; final com jogo extra; página /torneios no celular.
- [ ] **Step 5: Conferência pela tela** com `npm run dev:teste`, em 390px e 1280px, com cada cargo: coordenação (aba Torneios, criar, sortear, recompras, fechar), moderador (cria torneio, não vê Recompras), capitão (vê o torneio do time, paga em `/pagar/[id]`), delegado (lança placar de um jogo do torneio na mesa), público (/torneios, as duas chaves, pódio). Menu do topo com "Torneios" cabendo em 1280px; se não couber, parar e perguntar ao dono.
- [ ] **Step 6: CLAUDE.md:** parágrafo "Torneios (dupla eliminação)" em Architecture → Championships: `tipo`, fases, vaga `recompra`, `ordem_sorteio.chaves['recompra']`, tabela `recompras` (só coordenação), rotas. Contar ao dono o que ficou pronto e pedir autorização antes de qualquer passo em produção (ordem: 0026 → 0027 → 0029 → código).
