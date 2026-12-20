import { describe, expect, it } from 'vitest';
import {
  criteriosDisponiveis,
  lerRegulamento,
  pontuacaoPadrao,
  regulamentoPadrao,
  tipoPlacarDaModalidade,
  validarRegulamento,
} from './regulamento';

const ctx = { formatoAntigo: 'pontos_corridos', modalidade: 'futsal' };

describe('tipoPlacarDaModalidade', () => {
  it('mapeia modalidades para o tipo de placar', () => {
    expect(tipoPlacarDaModalidade('volei-de-praia')).toBe('sets');
    expect(tipoPlacarDaModalidade('volei')).toBe('sets');
    expect(tipoPlacarDaModalidade('basquete')).toBe('cestas');
    expect(tipoPlacarDaModalidade('handebol')).toBe('gols');
    expect(tipoPlacarDaModalidade(null)).toBe('gols');
  });
});

describe('regulamentoPadrao', () => {
  it('usa os padrões de gols', () => {
    const r = regulamentoPadrao('gols');
    expect(r.criterios).toEqual(['vitorias', 'saldo', 'pro', 'confronto_direto', 'sorteio']);
    expect(r.pontuacao).toEqual({ tipo: 'gols', vitoria: 3, empate: 1, derrota: 0 });
    expect(r.wo_placar).toEqual({ vencedor: 3, perdedor: 0 });
    expect(r.forma).toEqual({ tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null });
  });

  it('usa os padrões de cestas e sets', () => {
    expect(regulamentoPadrao('cestas').wo_placar).toEqual({ vencedor: 20, perdedor: 0 });
    const s = regulamentoPadrao('sets');
    expect(s.criterios).toEqual(['vitorias', 'media_sets', 'saldo', 'confronto_direto', 'sorteio']);
    expect(s.wo_placar).toEqual({ vencedor: 2, perdedor: 0 });
    expect(pontuacaoPadrao('sets')).toEqual({
      tipo: 'sets', vitoria_direta: 3, vitoria_decisivo: 2, derrota_decisivo: 1, derrota: 0,
    });
    expect(pontuacaoPadrao('cestas')).toEqual({ tipo: 'cestas', vitoria: 2, derrota: 1 });
  });

  it('W.O. de sets vale 3x0 na melhor de 5', () => {
    const mata = {
      ida_volta: false, final_ida_volta: false, terceiro_lugar: false, chave: 'sorteio' as const,
      desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' as const }, sets_melhor_de: 5 as const,
    };
    const r = regulamentoPadrao('sets', { tipo: 'mata_mata', mata });
    expect(r.wo_placar).toEqual({ vencedor: 3, perdedor: 0 });
  });

  it('tem suspensão e seções padrão', () => {
    const r = regulamentoPadrao('gols');
    expect(r.suspensao).toEqual({ amarelos: 3, jogos_por_vermelho: 1, zera_no_mata_mata: true });
    expect(r.secoes).toEqual({ artilharia: false, goleiro: false, destaques: false, goleiro_minimo_pct: 50 });
    expect(r.versao).toBe(1);
    expect(r.formato_antigo).toBe(false);
  });
});

describe('criteriosDisponiveis', () => {
  it('segue a tabela da spec', () => {
    expect(criteriosDisponiveis('gols')).not.toContain('media_sets');
    expect(criteriosDisponiveis('sets')).toContain('media_sets');
    expect(criteriosDisponiveis('sets')).toContain('media_pontos_sets');
    expect(criteriosDisponiveis('cestas')).not.toContain('media_pontos_sets');
    expect(criteriosDisponiveis('cestas')).toContain('sorteio');
  });
});

describe('lerRegulamento', () => {
  it('null com formato antigo marca formato_antigo', () => {
    expect(lerRegulamento(null, { formatoAntigo: 'mata_mata', modalidade: 'futsal' }).formato_antigo).toBe(true);
    expect(lerRegulamento(null, ctx).formato_antigo).toBe(false);
    expect(lerRegulamento(null, { formatoAntigo: null, modalidade: 'futsal' }).formato_antigo).toBe(false);
  });

  it('critérios inventados voltam ao padrão', () => {
    const r = lerRegulamento({ versao: 1, criterios: ['inventado'] }, ctx);
    expect(r.criterios).toEqual(regulamentoPadrao('gols').criterios);
  });

  it('mescla campo a campo e usa o tipo guardado', () => {
    const r = lerRegulamento({ tipo_placar: 'cestas', regras_adicionais: 'Levar camisa', secoes: 'x' }, ctx);
    expect(r.tipo_placar).toBe('cestas');
    expect(r.pontuacao).toEqual({ tipo: 'cestas', vitoria: 2, derrota: 1 });
    expect(r.regras_adicionais).toBe('Levar camisa');
    expect(r.secoes.goleiro_minimo_pct).toBe(50);
  });

  it('não-objeto devolve o padrão da modalidade', () => {
    expect(lerRegulamento('lixo', { formatoAntigo: null, modalidade: 'basquete' }).tipo_placar).toBe('cestas');
  });
});

describe('validarRegulamento', () => {
  it('valida critérios', () => {
    const base = regulamentoPadrao('gols');
    expect(validarRegulamento(base)).toBeNull();
    expect(validarRegulamento({ ...base, criterios: [] })).toBe('Escolha pelo menos um critério de desempate.');
    expect(validarRegulamento({ ...base, criterios: ['sorteio', 'saldo'] })).toBe('O sorteio precisa ser o último critério.');
    expect(validarRegulamento({ ...base, criterios: ['media_sets'] })).toBeTruthy();
  });

  it('exige ao menos 1 classificado por grupo', () => {
    const base = regulamentoPadrao('gols');
    const mata = regulamentoPadrao('gols', {
      tipo: 'mata_mata',
      mata: { ida_volta: false, final_ida_volta: false, terceiro_lugar: false, chave: 'sorteio',
        desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3 },
    }).forma;
    expect(mata.tipo).toBe('mata_mata');
    if (mata.tipo !== 'mata_mata') return;
    const r = { ...base, forma: { tipo: 'grupos_mata_mata' as const, grupos: 2, passam_por_grupo: 0, melhores_extras: 0,
      montagem: 'sorteio' as const, ida_volta_grupos: false, mata: mata.mata } };
    expect(validarRegulamento(r)).toBe('Cada grupo precisa classificar pelo menos 1 time.');
  });
});

describe('ida e volta por fase no regulamento gravado', () => {
  it('lerRegulamento guarda a lista de fases em ida e volta e descarta lixo', async () => {
    const { lerRegulamento, regulamentoPadrao } = await import('./regulamento');
    const r = regulamentoPadrao('gols', { tipo: 'mata_mata', mata: { ida_volta: false, final_ida_volta: false, terceiro_lugar: false, chave: 'sorteio', desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' }, sets_melhor_de: 3, ida_volta_fases: ['Semifinal', 'Final'] } });
    const lido = lerRegulamento(JSON.parse(JSON.stringify(r)), { formatoAntigo: null, modalidade: 'futsal' });
    expect(lido.forma.tipo === 'mata_mata' && lido.forma.mata.ida_volta_fases).toEqual(['Semifinal', 'Final']);
    const sujo = JSON.parse(JSON.stringify(r));
    sujo.forma.mata.ida_volta_fases = [1, 'Final'];
    const lidoSujo = lerRegulamento(sujo, { formatoAntigo: null, modalidade: 'futsal' });
    expect(lidoSujo.forma.tipo === 'mata_mata' && lidoSujo.forma.mata.ida_volta_fases).toEqual(['Final']);
  });
});

describe('dupla eliminação (torneio)', () => {
  const desempate = { prorrogacao: false, gol_fora: false, final: 'penaltis' as const };
  const dupla = { tipo: 'dupla_eliminacao' as const, desempate, sets_melhor_de: 3 as const, recompra: { valor: 50, ate_rodada: 2 } };
  const ler = (forma: unknown) => lerRegulamento({ forma }, { formatoAntigo: null, modalidade: 'futebol7' });

  it('lerRegulamento lê dupla eliminação com recompra', () => {
    expect(ler(dupla).forma).toEqual(dupla);
  });

  it('torneio sem regulamento (ou com forma de campeonato) lê a dupla eliminação padrão', () => {
    const ctx = { formatoAntigo: null, modalidade: 'futebol7', tipo: 'torneio' as const };
    expect(lerRegulamento(null, ctx).forma.tipo).toBe('dupla_eliminacao');
    expect(lerRegulamento({ forma: { tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null } }, ctx).forma.tipo).toBe('dupla_eliminacao');
    expect(lerRegulamento({ forma: dupla }, ctx).forma).toEqual(dupla);
    expect(lerRegulamento(null, ctx).formato_antigo).toBe(false);
  });

  it('lerRegulamento aceita recompra null', () => {
    expect(ler({ ...dupla, recompra: null }).forma).toEqual({ ...dupla, recompra: null });
  });

  it('forma dupla inválida cai no padrão', () => {
    expect(ler({ ...dupla, recompra: { valor: 'x', ate_rodada: 2 } }).forma.tipo).toBe('pontos_corridos');
    expect(ler({ ...dupla, sets_melhor_de: 4 }).forma.tipo).toBe('pontos_corridos');
  });

  it('validarRegulamento recusa recompra sem valor ou sem rodada', () => {
    const r = regulamentoPadrao('gols', dupla);
    expect(validarRegulamento(r)).toBeNull();
    expect(validarRegulamento(regulamentoPadrao('gols', { ...dupla, recompra: { valor: 0, ate_rodada: 2 } }))).toBe('Informe o valor da recompra.');
    expect(validarRegulamento(regulamentoPadrao('gols', { ...dupla, recompra: { valor: 30, ate_rodada: 0 } }))).toBe('Escolha até que rodada vale a recompra.');
    expect(validarRegulamento(regulamentoPadrao('gols', { ...dupla, recompra: null }))).toBeNull();
  });

  it('W.O. de sets segue o melhor de da dupla', () => {
    expect(regulamentoPadrao('sets', { ...dupla, sets_melhor_de: 5 }).wo_placar).toEqual({ vencedor: 3, perdedor: 0 });
  });
});
