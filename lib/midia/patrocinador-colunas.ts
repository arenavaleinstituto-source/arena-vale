/**
 * Colunas de `patrocinadores` que a API deixa ler. `valor_mensal` fica de fora
 * (migração 0034): a coordenação lê pela RPC `valores_dos_patrocinadores`.
 * Por isso nunca usar `select('*')` nem `select()` vazio nessa tabela.
 */
export const COLUNAS_PATROCINADOR =
  'id,nome,cota,logo_url,logo_initials,logo_cor,categoria,descricao,site_url,ativo,vigencia_inicio,vigencia_fim,created_by,created_at,updated_at';
