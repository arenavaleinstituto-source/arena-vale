# Arte de divulgação do campeonato e do torneio na lista (design curto)

Aprovado pelo proprietário em 25/12/2026, depois de ver as prévias (`.playwright-mcp/lista-computador.png` e `lista-celular.png`, com a moldura depois reduzida a pedido dele). Substitui a primeira versão (arte em pé na página do evento), descartada pelo proprietário.

## Intenção

Cada campeonato e torneio pode ter uma arte deitada com a cara do evento (referência do proprietário: linha de notícia com a arte "Catarinense Feminino 2026" à esquerda e o título à direita). A lista pública passa a ser de linhas nesse formato.

## Objetivos

- Painel, aba **Dados** do evento, abaixo do escudo: "ENVIAR A ARTE DE DIVULGAÇÃO", com prévia na mesma moldura da lista, "TROCAR A ARTE" e "TIRAR A ARTE". Opcional. Imagem até 5 MB. Texto de ajuda: tamanho ideal 1200 x 900.
- Listas `/campeonatos`, `/torneios` e a seção de campeonatos de `/modalidades/[slug]` (todas usam `CartaoCampeonato`): uma linha por evento, separadas por linha fina. Moldura 4:3 com cantos arredondados; a arte preenche a moldura (`object-cover`, centro). À direita: modalidade · categoria · ano, o nome e o selo da fase (ou "ENCERRADO").
  - Computador (a partir de `sm`): moldura de **240 px** de largura à esquerda, textos à direita, alinhados à esquerda.
  - Celular (390px): moldura na largura da tela, em cima; textos embaixo.
  - Sem arte: a moldura mostra o escudo (`EscudoCampeonato`, 112 px) centralizado sobre `bg-av-grafite-2`.
  - Passar o mouse/foco: borda da moldura em vermelho.
- Quem pode trocar: os mesmos do escudo (`pode_editar_campeonato`: coordenação e moderador do evento).

## Fora do escopo

- A página do evento não muda.
- Nada na tela inicial; nenhum vídeo.

## Abordagens

1. **Rota no servidor, igual ao escudo (escolhida).** `POST/DELETE /api/campeonatos/[id]/capa` confere login + `pode_editar_campeonato`, grava no bucket `campeonatos` (pasta `capas/`, nome com `Date.now()` contra cache) com `createAdminClient(user.id)` e salva/limpa `campeonatos.capa_url`. Reaproveita `lerArquivoDoFormulario`, a permissão e o histórico.
2. Envio direto do navegador ao Storage. Exigiria política nova de escrita no bucket para moderadores; descartada.
3. Reaproveitar `logo_url`. Misturaria escudo e arte; descartada.

## Decisões de construção (do Claude)

- Migração `0032_capa_evento.sql`, idempotente: coluna `capa_url text`; `capa_url` entra na lista de colunas auditadas de `anotar_historico()`. TESTES primeiro; produção só com autorização.
- O navegador reduz a imagem (`reduzirImagem`, 1200 px, JPEG) antes de enviar; o servidor não recorta.
- Botões em CAIXA ALTA, `.input-arquivo`, cores `av-*`; `alt` da arte: "Arte de divulgação de <nome>".
- Testes: rota (permissão, tamanho, tipo, apagar), aba Dados (enviar, trocar, tirar, erro) e cartão (com e sem arte). Entrada nova no roteiro de testes dos ajudantes como "Esperando".
