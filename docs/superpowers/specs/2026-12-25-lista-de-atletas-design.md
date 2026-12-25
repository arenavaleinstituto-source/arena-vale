# Lista de atletas do capitão (25/12/2026)

**Para quê:** o capitão cadastra o time inteiro de uma vez, em vez de um atleta por vez. Combinado com o proprietário em 25/12/2026.

**Como fica:** no elenco de cada campeonato, duas abas: UM ATLETA (como era) e ENVIAR LISTA. O capitão envia Excel (.xlsx), Word (.docx), PDF ou texto (.csv, .txt), ou cola a lista. O site mostra o que leu, ele corrige ou tira, confirma, e cada atleta entra por `inscrever_atleta`.

**Regras**
- O arquivo é lido no aparelho e nunca é enviado nem guardado.
- Nada é gravado antes da confirmação. Quem o banco recusar fica na lista com o motivo.
- Até 40 atletas por lista (`MAX_ATLETAS`). Camisa e posição são opcionais.
- CPF já cadastrado mantém o nome que está no site (regra do `inscrever_atleta`).
- Sem CPF completo na tela para quem está pronto; nenhum CPF em mensagem de erro ou log.

**Caminhos vistos**
- Ler no aparelho e usar a função que já existe (escolhido): sem mudança no banco, CPF não passa por mais nenhum lugar.
- Ler no servidor: aceitaria mais formatos, mas o arquivo com CPFs passaria pelo servidor.
- Ler foto com serviço de fora: mandaria CPFs a terceiros. Descartado.

**Fora:** foto de papel, PDF escaneado, .xls e .doc antigos (a tela explica o que fazer).

**Peças:** `lib/atletas/lista.ts` (linhas viram atletas; puro), `lib/atletas/ler-arquivo.ts` (arquivo vira linhas; fflate e unpdf), `components/capitao/EnviarLista.tsx`.
