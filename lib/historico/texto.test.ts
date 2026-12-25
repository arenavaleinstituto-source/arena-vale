import { describe, expect, it } from 'vitest';
import { detalhes, frase, intervalo, quemFez, type LinhaHistorico } from './texto';

const linha = (p: Partial<LinhaHistorico>): LinhaHistorico => ({
  id: 1, quando: '2026-12-17T17:32:00Z', pessoa_id: 'p1', pessoa_nome: 'Beto', pessoa_email: 'beto@x.com', pessoa_cargo: 'moderador',
  origem: 'site', tipo: 'jogos', acao: 'mudou', campeonato_id: 'c', campeonato_nome: 'Copa Vale', alvo: 'Jogo 7: Azul x Verde', mudancas: {}, ...p,
});
const de = (antes: unknown, depois: unknown) => ({ antes, depois });

describe('quemFez', () => {
  it('usa o nome, depois o e-mail', () => {
    expect(quemFez(linha({}))).toBe('Beto');
    expect(quemFez(linha({ pessoa_nome: ' ' }))).toBe('beto@x.com');
  });
  it('sem pessoa diz de onde veio', () => {
    expect(quemFez(linha({ pessoa_id: null, origem: 'banco' }))).toBe('Direto no banco (Supabase)');
    expect(quemFez(linha({ pessoa_id: null, origem: 'automatico' }))).toBe('Automático do site');
  });
});

describe('frase', () => {
  it.each<[Partial<LinhaHistorico>, string]>([
    [{ tipo: 'entrada', acao: 'entrou' }, 'Entrou no site'],
    [{ tipo: 'entrada', acao: 'entrou_desativado' }, 'Tentou entrar com o acesso desativado'],
    [{ tipo: 'campeonatos', acao: 'criou', alvo: 'Copa' }, 'Criou o campeonato Copa'],
    [{ tipo: 'campeonatos', alvo: 'Copa', mudancas: { visivel: de(false, true) } }, 'Liberou o campeonato Copa no site'],
    [{ tipo: 'campeonatos', alvo: 'Copa', mudancas: { organizacao: de(false, true) } }, 'Liberou o pacote Organização no campeonato Copa'],
    [{ tipo: 'campeonatos', alvo: 'Copa', mudancas: { organizacao: de(true, false) } }, 'Desligou o pacote Organização do campeonato Copa'],
    [{ tipo: 'campeonatos', alvo: 'Copa', mudancas: { regulamento: de({}, {}) } }, 'Mudou o regulamento do campeonato Copa'],
    [{ tipo: 'campeonatos', alvo: 'Copa', mudancas: { nome: de('a', 'b'), visivel: de(false, true) } }, 'Mudou a configuração do campeonato Copa'],
    [{ acao: 'criou', alvo: '40 jogos', mudancas: { quantidade: 40 } as never }, 'Criou 40 jogos'],
    [{ acao: 'apagou', alvo: 'Azul x Verde', mudancas: { quantidade: 1 } as never }, 'Apagou o jogo Azul x Verde'],
    [{ mudancas: { placar: de('2x1', '3x1') } }, 'Mudou o placar do Jogo 7: Azul x Verde'],
    [{ mudancas: { placar: de('2x1', '3x1'), status: de('ao_vivo', 'finalizado') } }, 'Finalizou o Jogo 7: Azul x Verde'],
    [{ tipo: 'eventos_jogo', acao: 'criou', mudancas: { tipo: de(null, 'gol'), jogador_nome: de(null, 'Zé') } }, 'Registrou gol de Zé (Jogo 7: Azul x Verde)'],
    [{ tipo: 'eventos_jogo', acao: 'apagou', mudancas: { tipo: de('cartao_amarelo', null), time_id: de('Azul', null) } }, 'Apagou cartão amarelo de Azul (Jogo 7: Azul x Verde)'],
    [{ tipo: 'sumulas', mudancas: { assinada_casa_em: de(null, '2026') } }, 'Assinou a súmula: Jogo 7: Azul x Verde'],
    [{ tipo: 'inscricoes', alvo: 'Azul', mudancas: { status: de('pendente', 'aprovada') } }, 'Aprovou a inscrição do time Azul'],
    [{ tipo: 'profiles', alvo: 'Caio', mudancas: { role: de('capitao', 'autenticado') } }, 'Tirou o cargo de Caio (era capitão)'],
    [{ tipo: 'profiles', alvo: 'Caio', mudancas: { role: de('autenticado', 'moderador') } }, 'Deu a Caio o cargo de moderador'],
    [{ tipo: 'profiles', alvo: 'Caio', mudancas: { bloqueado: de(false, true) } }, 'Desativou o acesso de Caio'],
    [{ tipo: 'recompras', acao: 'criou', alvo: 'Azul' }, 'Registrou a recompra do time Azul'],
    [{ tipo: 'recompras', alvo: 'Azul', mudancas: { status: de('ativa', 'cancelada') } }, 'Cancelou a recompra do time Azul'],
    [{ tipo: 'recompras', acao: 'apagou', alvo: 'Azul' }, 'Apagou a recompra do time Azul'],
    [{ tipo: 'campeonatos', acao: 'criou', alvo: 'Copa', mudancas: { tipo: de(null, 'torneio') } }, 'Criou o campeonato Copa'],
    [{ tipo: 'campeonatos', alvo: 'Copa', mudancas: { capa_url: de(null, 'https://x/a.jpg') } }, 'Trocou a arte de divulgação do campeonato Copa'],
    [{ tipo: 'campeonatos', alvo: 'Copa', mudancas: { capa_url: de('https://x/a.jpg', null) } }, 'Tirou a arte de divulgação do campeonato Copa'],
  ])('%j → %s', (p, texto) => {
    expect(frase(linha(p))).toBe(texto);
  });
});

describe('detalhes', () => {
  it('mostra data, situação e vazio de um jeito legível', () => {
    expect(detalhes(linha({ mudancas: { data: de('2026-12-20T10:00:00', null), status: de('agendado', 'ao_vivo'), local: de('', 'Ginásio') } }))).toEqual([
      { campo: 'Data e hora', antes: '20/12/2026 10:00', depois: 'vazio' },
      { campo: 'Situação', antes: 'Agendado', depois: 'Ao vivo' },
      { campo: 'Local', antes: 'vazio', depois: 'Ginásio' },
    ]);
  });
  it('do regulamento, só o que mudou', () => {
    const antes = { versao: 1, forma: { tipo: 'mata_mata' }, pontuacao: { tipo: 'gols', vitoria: 3 } };
    const depois = { versao: 1, forma: { tipo: 'pontos_corridos' }, pontuacao: { tipo: 'gols', vitoria: 2 } };
    expect(detalhes(linha({ tipo: 'campeonatos', mudancas: { regulamento: de(antes, depois) } }))).toEqual([
      { campo: 'Forma de disputa › tipo', antes: 'Mata-mata', depois: 'Pontos corridos' },
      { campo: 'Pontuação › vitória', antes: '3', depois: '2' },
    ]);
  });
  it('texto escrito pela pessoa não é trocado por rótulo', () => {
    expect(detalhes(linha({ mudancas: { local: de('casa', 'pendente') } }))[0]).toEqual({ campo: 'Local', antes: 'casa', depois: 'pendente' });
  });
  it('endereço de imagem não aparece', () => {
    expect(detalhes(linha({ tipo: 'times', mudancas: { escudo_url: de('a', 'b') } }))).toEqual([]);
    expect(detalhes(linha({ tipo: 'campeonatos', mudancas: { capa_url: de('a', 'b') } }))).toEqual([]);
  });
});

it('o dia do filtro é o de Brasília', () => {
  expect(intervalo('2026-12-17', '2026-12-17')).toEqual({ inicio: '2026-12-17T00:00:00-03:00', fim: '2026-12-17T23:59:59.999-03:00' });
  expect(intervalo('', '')).toEqual({ inicio: null, fim: null });
});
