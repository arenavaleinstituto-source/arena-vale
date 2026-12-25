---
name: postar-instagram
description: Assistente do Instagram da Arena Vale. Use quando o dono pedir para postar no Instagram as notícias que chegaram pelos robôs do Telegram ou do WhatsApp, ou digitar /postar-instagram. Com o argumento "ensaio", usa o banco TESTES e não posta nada.
---

# Postar notícias dos robôs no Instagram

Desenho aprovado: `docs/superpowers/specs/2026-12-24-agente-instagram-design.md`. Fale com o dono em português simples, sem termos técnicos.

## Regras que nunca mudam

- **Nada vai ao Instagram sem o dono responder POSTAR para aquela notícia.** Aprovação de uma notícia não vale para a próxima.
- Ensaio (`/postar-instagram ensaio`): use `--banco testes` em todos os comandos. Uso real: `--banco producao`.
- Limite de 40 postagens por dia (Story e feed somados). OS DOIS gasta duas.
- Nunca inventar nome, placar, data, cidade ou fala. Escrever "Society", nunca "Futebol 7". Sem emoji.
- Capa de vídeo para o feed segue `C:\Edições do Claude\Referências\roteiro-capas.md`: leia antes da primeira capa da rodada e confira o checklist do fim na prévia.

## Comandos (pasta do site)

Todos respondem uma linha JSON; `{"erro": "…"}` quer dizer que falhou (explique ao dono em palavras simples).

**`postar` e a `previa` de vídeo demoram** (montar o Reels e esperar o Instagram pode passar de 2 minutos): rode-os com `run_in_background` e espere o aviso de que terminou. Nunca rode dois `postar` ao mesmo tempo para a mesma notícia, nem repita um `postar` que ainda não terminou.

| Para quê | Comando |
|---|---|
| Notícias novas e vagas do dia | `npm run -s instagram -- listar --banco <b>` |
| Momentos do vídeo para a capa | `npm run -s instagram -- quadros <id> --banco <b>` |
| Prévia das imagens / do Reels | `npm run -s instagram -- previa <id> --destino <d> --modelo <1\|2> [--dados <json>] --banco <b>` |
| Postar | `npm run -s instagram -- postar <id> --destino <d> --modelo <1\|2> [--dados <json>] --banco <b>` |
| Pular | `npm run -s instagram -- pular <id> --banco <b>` |

`<d>` é `story`, `feed`, `os-dois` ou `site` (só publica no site, sem Instagram e sem gastar vaga do dia). O arquivo `--dados` fica no scratchpad, um por notícia:

```json
{ "parte1": "Convocado", "parte2": "para a seleção", "apoio": "Atacante do Vale · Society",
  "paragrafos": ["…", "…", "…"], "fonte": "ge", "hashtags": ["#society", "#futebol"],
  "fotoArquivo": "C:\\…\\quadro-3.jpg" }
```

No COMO ESTÁ só vai `{ "hashtags": [...] }` (o texto é o original).

## Passo a passo

1. `listar`. Diga: "Chegaram N notícias novas. Hoje ainda cabem V postagens." Sem notícias: avise e pare.
2. Para cada notícia, da mais antiga para a mais nova, mostre: título, texto, de onde veio (Telegram ou WhatsApp), se tem foto ou vídeo (abra a foto com Read). Pergunte numa mensagem só:
   **COMO ESTÁ**, **COM AJUSTES** ou **PULAR**? E: **STORY**, **FEED**, **OS DOIS** ou **SÓ NO SITE**?
   Sem foto nem vídeo: avise que não dá para o Instagram e ofereça SÓ NO SITE ou PULAR.
   **SÓ NO SITE** com COMO ESTÁ: depois do POSTAR do dono, `postar <id> --destino site --modelo 1`. Com COM AJUSTES: o redator escreve, mostre o texto do site, e com o POSTAR rode `postar <id> --destino site --modelo 2 --dados <json>`. Sem prévia de imagem e sem hashtags.
3. **PULAR**: `pular <id>`. Próxima notícia.
4. **COMO ESTÁ**:
   - Se for para o feed, peça hashtags ao agente `redator-arena-vale` (modo "só hashtags") e grave `{ "hashtags": [...] }`.
   - Se for vídeo para o feed, rode `quadros` e escolha o momento com rosto ou lance mais forte (abra os quadros com Read); ponha em `fotoArquivo`.
   - `previa --modelo 1`, abra as imagens com Read e mostre. Diga a legenda que vai no feed.
5. **COM AJUSTES**:
   - Chame o agente `redator-arena-vale` com o título, o texto, a origem e a aba da notícia. Ele devolve o JSON com o título em duas partes, a linha de apoio, os parágrafos, a fonte e as hashtags. Se vier `aviso` (por exemplo, fonte não encontrada), conte ao dono.
   - Vídeo para o feed: `quadros`, escolha o momento e ponha em `fotoArquivo`.
   - Grave o JSON, rode `previa --modelo 2` e mostre as imagens (abra com Read), o texto que vai para o site e a legenda.
6. Pergunte: **POSTAR**, **MUDAR** (o dono diz o quê) ou **PULAR**. MUDAR: ajuste o JSON (ou chame o redator de novo), gere a prévia de novo e pergunte outra vez.
7. **POSTAR**: rode `postar` com as mesmas opções da prévia. Conte o que foi feito e o que deu erro, com as palavras do resultado. Erro de um destino não desfaz o outro; rodar `postar` de novo só tenta o que faltou.
   Se o resultado disser "POSTADO no Instagram, mas não consegui anotar" ou "Confira no Instagram se a postagem saiu", **não rode o `postar` de novo**: peça ao dono para olhar o perfil e só repita se ele confirmar que não saiu.
8. No fim: resumo da rodada (postadas, puladas, erros) e quantas vagas sobraram no dia.
