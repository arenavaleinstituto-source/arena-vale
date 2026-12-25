# Capa de divulgação do campeonato e do torneio (design curto)

Aprovado pelo proprietário em 25/12/2026.

## Intenção

Um lugar para colocar a arte oficial de divulgação do evento (a mesma do Instagram, em geral em pé, cheia de texto) para a página pública do campeonato ou torneio ficar com a cara da campanha.

## Objetivos

- Painel, aba **Dados** do evento, abaixo do escudo: "ENVIAR A CAPA DE DIVULGAÇÃO", com prévia, "TROCAR A CAPA" e "TIRAR A CAPA". Opcional. Imagem até 5 MB.
- Página pública (`/campeonatos/[slug]` e `/torneios/[slug]`, `PaginaDoEvento`): a arte inteira, **sem corte** (`object-contain`), logo abaixo do topo com escudo e título e antes das abas. No celular (390px) ocupa a largura; no computador (1280px) fica centralizada com altura limitada para não empurrar a tabela para longe. Toque/clique abre em tela cheia (fecha com Esc, botão e clique fora; foco volta à imagem).
- Sem capa: a página fica exatamente como hoje.
- Quem pode trocar: os mesmos do escudo (`pode_editar_campeonato`: coordenação e moderador do evento).

## Fora do escopo

- Cartão da lista de eventos continua com o escudo (arte em pé não cabe).
- Nada na tela inicial; nenhum vídeo.

## Abordagens

1. **Rota no servidor, igual ao escudo (escolhida).** `POST /api/campeonatos/[id]/capa` confere login + `pode_editar_campeonato`, grava no bucket `campeonatos` (pasta `capas/`, nome com `Date.now()` contra cache) com `createAdminClient(user.id)` e salva `campeonatos.capa_url`; `DELETE` na mesma rota limpa a coluna. Reaproveita `lerArquivoDoFormulario`, a permissão e o histórico já existentes.
2. Envio direto do navegador ao Storage (como a aba Vídeos faz no bucket `noticias`). Exigiria política nova de escrita no bucket para moderadores; descartada.
3. Reaproveitar `logo_url`. Misturaria escudo e capa; descartada.

## Decisões de construção (do Claude)

- Migração `0032_capa_evento.sql`, idempotente: `alter table campeonatos add column if not exists capa_url text`; acrescentar `capa_url` à lista de colunas auditadas em `anotar_historico()` se a lista for por coluna. Roda primeiro no TESTES, depois em produção, só com autorização.
- A imagem é reduzida no navegador antes do envio (`reduzirImagem`, JPEG) e não é recortada.
- Textos em CAIXA ALTA nos botões, campo de arquivo com `.input-arquivo`, cores `av-*`; `alt` da imagem: "Arte de divulgação de <nome>".
- Testes: rota (permissão, tamanho, tipo, apagar), aba Dados (enviar, trocar, tirar) e página (com e sem capa). Entrada nova no roteiro de testes dos ajudantes como "Esperando".
