# Torneios: dupla eliminação com chave dos perdedores e recompra

**Data:** 2026-12-19 · **Situação:** desenho aprovado pelo dono ("isso aí")
**Contexto:** hoje o site tem uma área só, "Campeonatos" (grupos, pontos corridos e mata-mata; spec de 2026-11-17). O dono quer separar **CAMPEONATOS** e **TORNEIOS**. Torneio é um formato novo: o time só sai depois de perder duas vezes, cai na chave dos perdedores na primeira derrota e pode pagar uma recompra para voltar. O site organiza tudo sozinho.

## 1. Por que, e o que é sucesso

**Por quê:** a Arena faz torneios de um dia ou de um fim de semana. O time paga a inscrição e quer garantir mais de um jogo. A recompra dá mais jogo ao time e gera receita. Hoje isso seria feito no papel.

**Sucesso:**
- a coordenação cria o torneio, cadastra os times, faz o sorteio e o site monta **as duas chaves e a final**;
- a cada resultado, o vencedor segue, o perdedor da chave principal **cai sozinho no lugar certo** da chave dos perdedores e quem perde de novo sai;
- a recompra é registrada com Pix, confirmada pela coordenação, e o time volta para a chave dos perdedores sem ninguém refazer a tabela;
- o público acompanha tudo em /torneios.

**Fracasso, mesmo funcionando (anti-objetivos):**
- um time eliminado continuar aparecendo em jogos futuros, ou um time com uma derrota sumir;
- recompra entrar sem pagamento confirmado, ou o mesmo time fazer duas recompras;
- placar inventado (W.O. falso) para quem "passou direto";
- os campeonatos que já existem mudarem de lugar, de cara ou de regra;
- "null x null" ou jogo fantasma na home, na agenda ou na página do torneio.

## 2. O que o dono decidiu

- Duas abas no painel, **CAMPEONATOS** e **TORNEIOS**. No menu do site entra **"Torneios"**, ao lado de "Campeonatos".
- Torneio = **dupla eliminação**: CHAVE PRINCIPAL (quem não perdeu) e CHAVE DOS PERDEDORES (quem perdeu uma vez). Na segunda derrota o time sai.
- Ao criar, a coordenação escolhe os times, o **valor da recompra** e **até que rodada ela vale**. O site sorteia a chave principal.
- **Uma recompra por time.** Por padrão vale **até a metade da chave dos perdedores**.
- O time que paga volta para a chave dos perdedores numa rodada de **"Repescagem"** reservada pelo site.
- Depois da segunda derrota, aparece para a coordenação o botão **"Recompra"**, com o Pix do valor. Ao marcar como pago, o time entra. **Se ninguém pagar até a rodada fechar, o adversário passa direto.**
- **Final:** campeão da chave principal × campeão da chave dos perdedores. Se o time que veio dos perdedores vencer, os dois estão com uma derrota e jogam **mais uma partida**.
- Tudo é testado no banco TESTES; nada vai para o site sem a autorização do dono.

## 3. Caminhos considerados

1. **Torneio como um tipo de campeonato (escolhido).** Mesma tabela `campeonatos`, os mesmos `jogos`, times, elencos, súmula, delegado, gols e cartões. Uma coluna nova diz se é campeonato ou torneio, e a forma de disputa ganha o tipo `dupla_eliminacao`. A chave dos perdedores usa as vagas "Perdedor do Jogo N", que já existem. Reaproveita quase tudo e o delegado e o capitão não precisam aprender nada novo.
2. **Tabelas próprias para torneios.** Mais isolado, mas duplica times, jogos, súmulas, agenda e permissões, e a mesa do delegado teria que lidar com dois tipos de jogo. Descartado.
3. **Torneio sem recompra no motor, recompra "na mão" pela coordenação.** Mais simples, mas contraria o pedido ("o site organiza toda essa situação"). Descartado.

## 4. Desenho

### 4.1 Campeonato × torneio

- Migração `0029_torneios.sql` adiciona `campeonatos.tipo text not null default 'campeonato' check (tipo in ('campeonato','torneio'))` (o nome `categoria` já existe: é a categoria do campeonato, como "Livre"). Todos os existentes ficam `campeonato`. `criar_campeonato` ganha o parâmetro `p_tipo`.
- Torneio ⇔ forma `dupla_eliminacao`, garantido por uma regra no banco (vale quando o regulamento já tem forma) e repetido no `gerar`. O servidor recusa salvar uma forma que não combine com a categoria. O editor de forma do torneio só mostra a dupla eliminação; o do campeonato não mostra.
- /campeonatos e a aba Campeonatos mostram só `tipo = 'campeonato'`; /torneios e a aba Torneios, só torneios. A home e as páginas de modalidade mostram os dois, e cada cartão aponta para o endereço certo. Agenda, súmula, mesa do delegado e capitão continuam tratando os jogos do torneio como jogos normais.

### 4.2 Forma de disputa

```ts
{ tipo: 'dupla_eliminacao';
  desempate: DesempateMataMata;      // igual ao mata-mata (pênaltis etc.); todo jogo precisa de vencedor
  sets_melhor_de: 3 | 5;
  recompra: { valor: number; ate_rodada: number } | null }   // null = torneio sem recompra
```

- Jogo único em todas as fases (sem ida e volta).
- `ate_rodada` = rodada da chave dos perdedores até onde a recompra vale; padrão = metade (k−1, ver 4.3). O formulário mostra as opções por nome ("até a Rodada 2 dos perdedores").
- Mínimo 4 times, máximo 64.
- O texto do regulamento (`texto.ts`) ganha parágrafos para dupla eliminação, repescagem, recompra e final com jogo extra.

### 4.3 Geração das chaves (motor puro em `lib/campeonatos/`)

P = menor potência de 2 ≥ N; k = log2 P.

- **Folgas:** as posições sementes N+1..P são folgas (time fantasma que perde tudo), colocadas na ordem padrão de chave, de modo que folga enfrenta os primeiros sorteados e nunca outra folga na 1ª rodada. O gerador resolve as folgas **na hora de gerar**: confronto com uma folga não vira jogo, e a entrada do outro lado segue direto. Duas folgas resultam em folga. Nenhum jogo com folga é gravado.
- **Chave principal:** rodadas P1..Pk, como o mata-mata atual (vagas `semente` e `vencedor`). Nomes: "Principal: Rodada 1"… e "Principal: Final" na última.
- **Chave dos perdedores:** 2(k−1) rodadas.
  - Rodada 1: perdedores da P1, dois a dois.
  - Rodada par 2j: vencedores da rodada 2j−1 × perdedores da P(j+1).
  - Rodada ímpar 2j+1: vencedores da rodada 2j, dois a dois.
  - Os perdedores que caem da chave principal entram em ordem invertida, para evitar reencontro cedo. A ordem exata é uma decisão de quem construir; os testes devem provar que não há reencontro imediato nos tamanhos 8 e 16.
  - Nomes: "Perdedores: Rodada 1"… e "Perdedores: Final".
- **Repescagem** (só com recompra): logo depois da rodada `ate_rodada` dos perdedores. Para cada vencedor daquela rodada (que não seja folga) existe um jogo "Repescagem": vencedor × vaga nova `{ tipo: 'recompra'; indice: n }` ("Recompra nº n"). O vencedor da repescagem toma o lugar daquele vencedor na rodada seguinte. A forma da chave não muda, então o número de vagas de recompra = número de jogos de repescagem.
- **Final:** campeão da principal (sempre mandante) × campeão dos perdedores. "Final: jogo extra" é gerado já com as vagas vencedor/perdedor da Final.
- **3º lugar** = perdedor da final dos perdedores (não há jogo extra).

### 4.4 Resultado de cada jogo (`recalcular` / `resolverVagas`)

- Vaga `recompra`: resolve pelo sorteio gravado em `ordem_sorteio.chaves['recompra']`, a lista de time_ids na ordem das vagas, como já acontece com as sementes.
- **Passou direto:** a repescagem sem time de recompra depois do fechamento fica com status `cancelado` e só um time. A vaga "Vencedor" de um jogo cancelado com um só time resolve para esse time. Na tela aparece "passou direto", sem placar.
- **Final: jogo extra:** se o mandante da Final (campeão da principal) vencer, o jogo extra fica `cancelado` e some da página. Se o visitante vencer, o jogo extra recebe os dois times e o vencedor dele é o campeão.
- Desempate de cada jogo: o mesmo `decidirConfronto` do mata-mata, com o `desempate` da forma.

### 4.5 Recompra

- Tabela nova `recompras` (na 0029): `id`, `campeonato_id`, `time_id`, `cobranca_id` (→ `cobrancas`), `status` ('ativa' | 'cancelada'; se está paga sai da cobrança, para não guardar a mesma coisa em dois lugares), `criada_por`, `created_at`, com único (`campeonato_id`, `time_id`) entre as não canceladas. RLS: só a coordenação (`is_staff()`) lê e escreve. A tabela entra na lista do `anotar_historico()`.
- **Quem pode:** um time eliminado (segunda derrota) numa rodada dos perdedores ≤ `ate_rodada` que ainda não fez recompra. Quem já voltou pela recompra e perde de novo sai de vez. As regras ficam no motor puro, com testes.
- **Só a coordenação** vê, registra, cancela e fecha recompras (envolve dinheiro). O moderador não vê a aba Recompras; o público e o moderador veem o selo "voltou pela recompra" depois do fechamento.
- Recompra já paga não pode ser cancelada pela tela do torneio (o dinheiro já entrou; a devolução é combinada fora do site).
- **Fluxo na tela do torneio (painel):**
  1. A lista "Eliminados" mostra cada time que pode fazer recompra, com o botão **Recompra**.
  2. O clique cria a cobrança Pix (descrição "Recompra: <torneio>: <time>", valor da forma) e a recompra 'aguardando', e mostra o link `/pagar/[id]` para mandar ao capitão.
  3. Quando a cobrança vira 'paga' (pela aba Pagamentos ou pelo botão "Marcar como pago" ali mesmo), a recompra conta como paga.
  4. O contador "Vagas de recompra: X de Y" bloqueia novas recompras quando as não canceladas chegam a Y. Para liberar vaga, cancela-se uma aguardando.
  5. **Fechar recompras e sortear a repescagem:** só depois de terminados todos os jogos da rodada `ate_rodada`. Uma confirmação lista as recompras ainda não pagas, que serão canceladas. O site sorteia as pagas nas vagas (evitando, se der, o time enfrentar quem acabou de eliminá-lo), grava em `ordem_sorteio.chaves['recompra']`, cancela as repescagens vazias ("passou direto") e recalcula. Fechar é definitivo, como o primeiro sorteio.
- Rotas: `GET /api/campeonatos/[id]/recompras` (situação), `POST …/recompras` (registrar), `POST …/recompras/[recompraId]` com `acao: 'pagar' | 'cancelar'`, `POST …/recompras/fechar`. Cada uma confere a sessão e `is_staff`; a lógica fica em `servico.ts`, com o banco atrás de `portas.ts`, e a escrita usa `createAdminClient(user.id)`.

### 4.6 Painel

- `ABAS_COORD` ganha `{ id: 'torneios', rotulo: 'Torneios' }`, logo depois de Campeonatos. "Campeonatos" passa a listar só a categoria campeonato.
- A aba Torneios reaproveita a lista e o gerenciador do campeonato (Dados, Times, Regulamento, Sorteio, Jogos) com a categoria fixa em torneio. O "Novo torneio" pede nome, modalidade, times, se tem recompra, o valor e até que rodada vale.
- A tela do torneio ganha o bloco **RECOMPRAS** (4.5).
- No painel do moderador, os torneios dele aparecem marcados como "Torneio".
- **Decisão de quem desenhou (a conferir com o dono):** o moderador pode criar e organizar torneios como já faz com campeonatos, mas a recompra continua só com a coordenação, por envolver dinheiro.

### 4.7 Site

- Menu: "Torneios" (`/torneios`) depois de "Campeonatos", na barra do topo. Se não couber em 1280px, quem construir avisa o dono antes de mudar.
- `/torneios`: lista igual a `/campeonatos`, só com torneios visíveis. `/torneios/[slug]`: escudo, título e textos no centro, e as abas **CHAVE PRINCIPAL**, **CHAVE DOS PERDEDORES**, **JOGOS**, **REGULAMENTO** e **SORTEIO**.
- As chaves mostram "A definir" nas vagas abertas, o selo "voltou pela recompra" no time que voltou, "passou direto" na repescagem vazia, e o pódio (campeão, vice, 3º) quando o torneio termina.
- `/campeonatos/[slug]` de um torneio redireciona para `/torneios/[slug]`, e vice-versa.
- Celular (390px): cada chave rola de lado dentro do próprio quadro, e a página nunca sobra para o lado.

### 4.8 Dados de teste

- `db:teste:popular` cria um torneio de 8 times com parte dos jogos lançados, uma recompra paga e uma aguardando. Os CPFs não se repetem com os outros testes.
- Os testes do banco (`tests/db`) cobrem: só a coordenação lê e escreve `recompras`; o moderador não cria recompra; a coluna `tipo` aceita só os dois valores e não aceita torneio com forma de campeonato.

## 5. O que fica para quem construir

- A ordem exata dos perdedores que caem (desde que não haja reencontro imediato em 8 e 16 times).
- Nomes internos de componentes e a divisão dos arquivos do motor (sugestão: `lib/campeonatos/dupla.ts` para gerar e `lib/campeonatos/recompra.ts` para as regras).
- Como a chave dupla é desenhada na tela, seguindo o DESIGN.md e a skill layout-arena-vale.

## 6. Ordem de publicação (regras da casa)

1. Migração 0029 no TESTES → testes do banco → `db:teste:popular`.
2. Conferência pela tela com coordenação, moderador, capitão e delegado, no celular e no computador.
3. Com a autorização do dono: 0029 em produção (0026 e 0027 ainda faltam lá, e precisam ir antes), depois o código.
4. A função nova entra no roteiro de testes dos ajudantes como "Esperando" até ser publicada.
