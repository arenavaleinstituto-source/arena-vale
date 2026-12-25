# Assistente do Instagram: notícias dos robôs no Story e no feed

**Data:** 2026-12-24 · **Situação:** desenho aprovado pelo dono em 24/12/2026 ("pode instalar o programa", depois de ver o plano)
**Contexto:** os robôs do Telegram e do WhatsApp já transformam mensagens em rascunhos de notícia (`noticias.status = 'rascunho'`). Hoje a coordenação revisa cada um no painel, publica no site e, se quiser, posta o Story pelo botão do painel (imagem com o título escrito, `lib/imagem/story.ts`). O dono quer um assistente que faça esse caminho com ele: leia a notícia, ofereça ajustes, poste no Instagram e guarde o registro.

## Intenção

- Postar as notícias dos robôs no @arenavaleoficial com menos trabalho manual e com a cara da Arena Vale (modelo 2).
- Levar quem vê o post para o site: a notícia completa fica em `arenavale.com.br/noticias/<id>`.
- O dono decide tudo: o assistente prepara, o dono aprova, e só então ele publica.

## Metas

1. Uma conversa no Claude Code, no computador, que percorre os rascunhos novos dos robôs, um por um.
2. Três escolhas por notícia: **POSTAR COMO ESTÁ**, **POSTAR COM AJUSTES**, **PULAR**.
3. Três destinos por notícia: **STORY**, **FEED**, **OS DOIS**.
4. Limite de **40 postagens por dia**, Story e feed somados.
5. Registro de tudo o que foi postado, pulado ou deu erro.

## Fora do escopo (por enquanto)

- Versão pelo celular, sozinha, sem o computador: precisa da API paga da Anthropic. Fica para quando o dono pedir.
- Postagem automática sem aprovação.
- Marcação de perfis, carrossel, agendamento para mais tarde.
- Editar o vídeo em si (cortes, legendas, texto correndo por cima). O vídeo vai como veio; só ganha a capa no começo.

## O que não pode acontecer (anti-metas)

- Postar qualquer coisa sem o "sim" do dono naquela notícia.
- Inventar nome, placar, data, cidade ou fala. O texto reescrito só usa o que está na mensagem do robô ou na matéria da fonte.
- Copiar a matéria do jornal: o texto é reescrito com as palavras da Arena Vale e sempre cita a fonte.
- Mexer no banco do site (produção) durante os ensaios: o modo ensaio usa só o banco TESTES e não posta no Instagram.
- Passar de 40 postagens no dia.

## Decisões do dono

- Roda no computador, dentro do Claude Code, no plano atual: sem custo novo.
- Montado como **agente + habilidade + script**, no molde de github.com/asv-digital/bonus-aula-claude-code.
- **POSTAR COMO ESTÁ** é o caminho de hoje, sem o assistente mexer no texto.
- **POSTAR COM AJUSTES**: título em duas partes (primeira em branco, segunda em vermelho), uma linha de apoio, texto reescrito no jeito Arena Vale citando a fonte, imagem no **modelo 2**.
- No COM AJUSTES o assistente **pode buscar a matéria completa na internet** (site do jornal de origem) e escrever **3 a 5 parágrafos**, citando a fonte. Sempre com aprovação antes de postar.
- Feed em 1080x1350, com legenda. Vídeo no feed vira **Reels**.
- Pé da imagem: **"NOTÍCIA COMPLETA EM ARENAVALE.COM.BR"** quando a notícia tem texto completo; **"ARENAVALE.COM.BR"** quando o texto é curto. Essa linha tem 21px.
- Logo do modelo 2 um pouco menor (feito na versão v3 da prévia).
- Testar primeiro no banco TESTES, em modo ensaio.
- **Vídeo no feed (Reels) sempre ganha capa** montada pelo assistente e colocada no vídeo (pedido de 24/12/2026).
- **Hashtags:** o assistente pesquisa conforme o assunto de cada notícia (pedido de 24/12/2026).

## Caminhos pensados

| Caminho | Como seria | Por que sim ou não |
|---|---|---|
| **A. Agente + habilidade + script no Claude Code (escolhido)** | O dono digita um comando; o Claude conversa, escreve os textos e chama um script que monta a imagem e posta | Sem custo novo, o Claude escreve e busca na internet, reaproveita o código do Story. Precisa do computador ligado |
| B. Botões novos no painel do site com IA | Tudo pelo painel, de qualquer lugar | Precisa da API paga da Anthropic para escrever os textos. Adiado |
| C. Robô que posta sozinho | Sem conversa | Contra a regra de aprovar antes. Descartado |

## Como funciona para o dono

1. No Claude Code, dentro da pasta do site, o dono digita **`/postar-instagram`** (ou `/postar-instagram ensaio`).
2. O assistente mostra quantas notícias novas há e quantas postagens ainda cabem no dia ("7 notícias novas · 33 postagens livres hoje").
3. Para cada notícia, mostra o título, o texto, a fonte e a foto ou o vídeo, e pergunta: **COMO ESTÁ**, **COM AJUSTES** ou **PULAR**, e o destino **STORY**, **FEED** ou **OS DOIS**.
4. Em COM AJUSTES, o assistente busca a matéria na fonte, escreve o título em duas partes, a linha de apoio e de 3 a 5 parágrafos, e gera a imagem de prévia. O dono vê a imagem e o texto e responde **POSTAR**, **MUDAR** (diz o quê) ou **PULAR**.
5. Com o POSTAR, o assistente publica a notícia no site e posta no Instagram. Ao fim, mostra o resumo: o que foi postado, o que foi pulado e o que deu erro.

Exemplo de uma rodada:

```
NOTÍCIA 1 DE 7 · Telegram · Esporte Mundial
Título: Atacante do Vale é convocado para a seleção de Society
Texto: (2 linhas)  ·  Fonte: ge.globo  ·  Foto: sim
COMO ESTÁ / COM AJUSTES / PULAR?   STORY / FEED / OS DOIS?
```

## O que acontece em cada escolha

| | Imagem do Story | Post do feed | Site |
|---|---|---|---|
| **COMO ESTÁ** | A de hoje (`montarStory`, título escrito na foto) | Foto da notícia recortada em 1080x1350, sem texto por cima; legenda = título + texto + "Leia em arenavale.com.br" | Publica a notícia como veio |
| **COM AJUSTES** | Modelo 2, 1080x1920 | Modelo 2, 1080x1350; legenda = título + parágrafos + fonte + pé | Salva o título e o texto novos e publica |
| **PULAR** | nada | nada | Fica como rascunho; o assistente não mostra de novo |
| **Vídeo** | Vai o vídeo, como hoje (até 60 s) | Reels com **capa montada** (ver abaixo) e a legenda | Igual às linhas acima |

Uma notícia sem foto nem vídeo só pode ir para o site; o assistente avisa e oferece PULAR.

## Modelo 2 (aprovado nas prévias)

Base: `scratchpad/modelo2/capa.html` (Story) e `feed.html` (feed), versões v3 e v2 vistas pelo dono.

- Fundo preto azulado `#080A12`, faixas vermelhas inclinadas, cantos de moldura (2 prata, 2 vermelhos).
- Selo vermelho com a editoria: **NOTÍCIAS DO VALE** ou **ESPORTE MUNDIAL**.
- Título parte 1: branco, letra grossa e estreita (Anton), grande. Parte 2: vermelho `#ED0C1C` (Cinzel 900).
- Foto da notícia no meio, apagando nas bordas.
- Linha de apoio branca em CAIXA ALTA espaçada, filete vermelho com losango.
- Pé: linha de 21px prata ("NOTÍCIA COMPLETA EM ARENAVALE.COM.BR" ou "ARENAVALE.COM.BR"), logo AV prata menor e o slogan "O PALCO DO ESPORTE É AQUI." todo em prata.
- Tudo entre y=260 e y=1660 no Story, para não sumir atrás do nome do perfil e da caixa de resposta.
- Sem emoji, sem seta. Escrever "Society", nunca "Futebol 7".

## Capa dos vídeos do feed (Reels)

- Segue sempre o padrão oficial `C:\Edições do Claude\Referências\roteiro-capas.md` (habilidade `capas-arena-vale`), lido antes de cada capa, com o checklist do fim conferido. Na prática é o modelo 2 em 1080x1920, no molde "cartaz cinematográfico" do roteiro.
- Título e logo entre y=260 e y=1660, para não sumir no grid nem no recorte do feed.
- Foto da capa: um quadro do próprio vídeo (o assistente escolhe um momento com rosto ou lance; o dono pode pedir outro momento ou mandar uma foto). O quadro é tirado pelo Edge do computador, sem programa novo.
- Título da capa: no COM AJUSTES, o título em duas partes; no COMO ESTÁ, o título original, sem mudar palavras, dividido em duas linhas (início em branco, fim em vermelho).
- A capa vai como **capa oficial do Reels** (`cover_url`): é o que aparece no feed antes de tocar e no grid do perfil.
- A capa também é **colada no começo do vídeo**: o Reels abre com 1 segundo da capa parada e segue com o vídeo original (pedido do dono, 24/12/2026: "pode instalar o programa"). A montagem é feita no computador com o FFmpeg (grátis, já instalado pelo winget em `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_…\bin\ffmpeg.exe`; o script procura no PATH, depois em `FFMPEG_PATH`, depois nessa pasta).
- O vídeo final sai em MP4 (H.264 + AAC), 1080x1920. Vídeo que não está em pé é encaixado no meio, com ele mesmo desfocado e escuro no fundo (o mesmo jeito do Story de foto). O som do vídeo começa depois do segundo da capa.
- O vídeo montado sobe para o armazenamento do site para ter um endereço público (o Instagram exige) e fica guardado também em `C:\Edições do Claude\Vídeos já editados`, com o nome da notícia.
- Uma cópia da capa fica em `C:\Edições do Claude\Vídeos já editados`, com o nome da notícia e `-capa` no fim, como manda o roteiro.
- Story de vídeo não leva capa (o Story não tem capa no Instagram).

## Hashtags (feed e Reels)

- O assistente pesquisa na internet as hashtags usadas para o assunto daquela notícia (esporte, time, competição, cidade, atleta) e escolhe de 5 a 10.
- Sempre inclui `#arenavale`. Nada de hashtag genérica sem relação com o assunto nem de marca de concorrente.
- Ficam no fim da legenda e aparecem para o dono aprovar junto com o texto; ele pode tirar ou trocar.
- Story não leva hashtag (não tem legenda pela API).

## Regras do texto (COM AJUSTES)

- Título: parte 1 com 1 a 2 palavras fortes; parte 2 com até 4 palavras. Os dois em CAIXA ALTA na imagem; no site, o título fica em uma linha só, com as duas partes juntas.
- Linha de apoio: até 6 palavras (quem, onde, qual esporte).
- Texto: de 3 a 5 parágrafos curtos quando há matéria completa; quando não há, o que a mensagem traz, sem encher. A última linha é "Fonte: <nome do jornal>".
- Só fatos que estão na mensagem ou na matéria da fonte. Na dúvida, fica de fora.
- Legenda do feed: até 2.200 caracteres e no máximo 30 hashtags (limites do Instagram).

## Partes técnicas

**Habilidade** `.claude/skills/postar-instagram/SKILL.md`: o passo a passo da conversa, as regras do texto, o limite do dia e quando chamar o script. É o que roda no `/postar-instagram`.

**Agente** `.claude/agents/redator-arena-vale.md`: escreve o texto do COM AJUSTES (busca a matéria, reescreve, cita a fonte). A habilidade chama o agente para cada notícia com ajustes, para a conversa principal não ficar pesada.

**Script** `scripts/instagram/assistente.ts`, rodado com `npx tsx`. Comandos:

| Comando | O que faz |
|---|---|
| `listar` | Rascunhos dos robôs ainda sem decisão e quantas postagens restam hoje (JSON) |
| `previa <id> --modelo 2 --dados <arquivo.json>` | Gera a imagem (Story e/ou feed) ou a capa do Reels num arquivo local para o dono ver |
| `quadros <id>` | Tira alguns quadros do vídeo para escolher a foto da capa |
| `postar <id> --destino story\|feed\|os-dois --modelo 1\|2 [--dados …]` | Publica no site, sobe a imagem, posta no Instagram e registra |
| `pular <id>` | Registra a decisão de pular |

Opção `--banco testes|producao` em todos (padrão: `testes`). Em `testes`, `postar` não fala com o Instagram: só gera as imagens, muda o banco TESTES e registra como "ensaio".

**Código do site reaproveitado:**
- `lib/instagram/story.ts` (`publicarStory`) e `lib/instagram/portas.ts` para o Story.
- `lib/imagem/story.ts` (`montarStory`) para o COMO ESTÁ.
- Novo `lib/instagram/feed.ts`, no mesmo padrão de portas do `story.ts`: cria o container de imagem (`image_url` + `caption`) ou de Reels (`media_type=REELS`, `video_url` + `cover_url` + `caption`), espera o FINISHED e publica.
- Novo `lib/imagem/modelo2.ts` com o molde HTML do modelo 2; o script abre esse molde no Edge do computador, sem janela, e salva o JPEG. As fontes (Anton, Cinzel, Montserrat, todas grátis) ficam guardadas em `public/fontes/`, para não depender da internet na hora de gerar.

**Registro (banco):** tabela nova `instagram_postagens`, migração `0031`:
`id`, `noticia_id`, `destino` (story/feed/reels), `modelo` (1/2), `decisao` (postado/pulado/ensaio/erro), `instagram_id`, `erro`, `feito_em`. Só a coordenação lê (RLS `is_staff`). O limite do dia conta as linhas "postado" das últimas 24 horas mais os Stories postados pelo botão do painel (`noticias.story_em`). A migração segue a regra: TESTES primeiro, depois produção, e só então o código é publicado.

**Banco de produção:** o script usa a chave de serviço do `.env.local`, que já fica no computador. Cada POSTAR em produção é a autorização do dono para aquela notícia.

## Testes

- Testes automáticos do `feed.ts` (com portas falsas, como `story.test.ts`, incluindo o Reels com capa), da montagem das hashtags (máximo 30, sempre `#arenavale`, sem repetir), das regras do limite do dia, da escolha do pé ("NOTÍCIA COMPLETA EM…" ou só o endereço) e do corte da legenda em 2.200 caracteres.
- Ensaio completo no banco TESTES: 3 rascunhos falsos (um com foto, um com vídeo, um só com texto), passando pelas três escolhas e pelos três destinos.
- Primeiro uso real: uma notícia só, em STORY, com o dono olhando.
- Entra no roteiro de testes dos ajudantes como "Esperando" até ser publicado.

## O que fica com quem constrói

- A divisão exata das funções do script e dos arquivos de teste.
- Como o Edge é aberto sem janela (o mesmo jeito das conferências de tela já usado no projeto).
- A ordem das notícias na conversa (mais antigas primeiro).

## Escolhas minhas para o dono conferir

1. COMO ESTÁ no feed vai com a foto sem texto por cima e a legenda com o texto original.
2. Story de vídeo vai sem capa e sem texto por cima; no COM AJUSTES muda só o texto do site.
3. PULAR deixa a notícia como rascunho no painel; ela só sai da lista do assistente.
4. O registro fica no banco (tabela nova), não num arquivo do computador, para não se perder e poder aparecer no painel depois.
5. A capa fica 1 segundo parada no começo do Reels.
6. De 5 a 10 hashtags por post, sempre com `#arenavale`.
