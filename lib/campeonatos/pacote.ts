/**
 * Pacote "Organização": quem compra o espaço pode montar a forma de disputa, sortear e gerar os jogos.
 * Sem o pacote, só a coordenação da ARENA VALE organiza; o site público mostra tudo do mesmo jeito.
 * O banco confere de novo (pode_organizar_campeonato, migração 0030). Arquivo seguro para o navegador.
 */

export const SEM_PACOTE = 'A tabela, a chave e o sorteio fazem parte do pacote Organização. Fale com a ARENA VALE para liberar.';

/** Quem está no painel pode montar a forma de disputa, sortear e gerar os jogos? */
export function podeOrganizar(ehCoordenacao: boolean, organizacao: boolean): boolean {
  return ehCoordenacao || organizacao;
}
