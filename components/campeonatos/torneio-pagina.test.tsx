import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PaginaCampeonato } from '@/lib/campeonatos/busca';
import { daFase, lancarFase, mudarJogo, resolver, torneioDeTeste, type Cenario } from '@/lib/campeonatos/dupla-cenario';
import { podioDaDupla } from '@/lib/campeonatos/dupla-andamento';
import { abasDoCampeonato, chaveDoCampeonato, jogosDoCampeonato, ROTULO_ABA } from './montarPagina';
import { Podio } from './Podio';

function paginaDe(c: Cenario): PaginaCampeonato {
  const ids = new Set(c.jogos.flatMap((j) => [j.casa, j.visitante]).filter((t): t is string => Boolean(t)));
  for (let i = 1; i <= 8; i++) ids.add(`t${i}`);
  const times = Object.fromEntries([...ids].map((t) => [t, { nome: `Time ${t.slice(1)}`, sigla: null, escudo_url: null, escudo_cor: null }]));
  return {
    campeonato: {
      id: 'c1', slug: 'verao', nome: 'Torneio de Verão', ano: 2026, categoria: null, modalidade: 'futsal', logo_url: null, capa_url: null,
      status: 'em_andamento', fase_atual: null, encerrado: false, visivel: true, tipo: 'torneio', regulamento: c.r,
    },
    times,
    jogos: c.jogos.map((j) => ({ ...j, data: null, local: null })),
    grupos: {},
    sorteios: c.sorteios,
  };
}

/** Torneio de 8 com recompra até a Rodada 1 dos perdedores, com P1 e L1 jogadas. */
function comRecompra(): Cenario {
  let c = torneioDeTeste(8, { valor: 30, ate_rodada: 1 });
  c = lancarFase(c, 'Principal: Rodada 1');
  c = lancarFase(c, 'Perdedores: Rodada 1');
  return c;
}

describe('página do torneio', () => {
  it('abasDoCampeonato de torneio: chaves no lugar de classificação e chave', () => {
    const p = paginaDe(torneioDeTeste(8));
    const abas = abasDoCampeonato(p);
    expect(abas.slice(0, 3)).toEqual(['principal', 'perdedores', 'jogos']);
    expect(abas.slice(-2)).toEqual(['sorteio', 'regulamento']);
    expect(abas).not.toContain('classificacao');
    expect(abas).not.toContain('chave');
    expect(ROTULO_ABA.principal).toBe('Chave principal');
    expect(ROTULO_ABA.perdedores).toBe('Chave dos perdedores');
  });

  it('antes do sorteio, a aba Sorteio vem primeiro', () => {
    const p = { ...paginaDe(torneioDeTeste(8)), jogos: [] };
    expect(abasDoCampeonato(p)[0]).toBe('sorteio');
  });

  it('chave principal traz as fases Principal, a Final e o extra; a dos perdedores traz Perdedores e Repescagem', () => {
    const p = paginaDe(comRecompra());
    expect(chaveDoCampeonato(p, 'principal').map((f) => f.fase)).toEqual(['Principal: Rodada 1', 'Principal: Rodada 2', 'Principal: Final', 'Final', 'Final: jogo extra']);
    expect(chaveDoCampeonato(p, 'perdedores').map((f) => f.fase)).toEqual([
      'Perdedores: Rodada 1', 'Repescagem', 'Perdedores: Rodada 2', 'Perdedores: Rodada 3', 'Perdedores: Final',
    ]);
  });

  it('jogo extra cancelado some da chave e da lista de jogos', () => {
    let c = torneioDeTeste(4);
    const extra = daFase(c, 'Final: jogo extra')[0];
    c = mudarJogo(c, extra.id, { status: 'cancelado' });
    const p = paginaDe(c);
    expect(chaveDoCampeonato(p, 'principal').map((f) => f.fase)).not.toContain('Final: jogo extra');
    expect(jogosDoCampeonato(p).map((b) => b.titulo)).not.toContain('Final: jogo extra');
  });

  it('repescagem cancelada aparece com a nota "Passou direto" e sem placar', () => {
    let c = comRecompra();
    for (const j of daFase(c, 'Repescagem')) c = mudarJogo(c, j.id, { status: 'cancelado' });
    c = { ...c, sorteios: { ...c.sorteios, recompra: ['', ''] } };
    const p = paginaDe(c);
    const rep = chaveDoCampeonato(p, 'perdedores').find((f) => f.fase === 'Repescagem')!;
    expect(rep.confrontos.length).toBe(2);
    for (const x of rep.confrontos) {
      expect(x.nota).toBe('Passou direto');
      expect(x.placar).toBeNull();
    }
  });

  it('na lista de jogos, a repescagem cancelada mostra "Passou direto" e não um adversário a definir', () => {
    let c = comRecompra();
    for (const j of daFase(c, 'Repescagem')) c = mudarJogo(c, j.id, { status: 'cancelado' });
    c = resolver({ ...c, sorteios: { ...c.sorteios, recompra: ['', ''] } });
    const rep = jogosDoCampeonato(paginaDe(c)).find((b) => b.titulo === 'Repescagem')!;
    for (const j of rep.jogos) {
      expect(j.detalhe).toBe('Passou direto');
      expect(j.rotuloVisitante).toBe('Sem adversário');
      expect(j.placar).toBeNull();
    }
  });

  it('time que voltou pela recompra tem o selo "Voltou pela recompra"', () => {
    let c = comRecompra();
    const perdedorL1 = daFase(c, 'Perdedores: Rodada 1')[0].visitante as string;
    c = resolver({ ...c, sorteios: { ...c.sorteios, recompra: [perdedorL1, ''] } });
    const p = paginaDe(c);
    const rep = chaveDoCampeonato(p, 'perdedores').find((f) => f.fase === 'Repescagem')!;
    const lados = rep.confrontos.flatMap((x) => [x.casa, x.visitante]);
    const voltou = lados.find((l) => l.time?.nome === p.times[perdedorL1].nome);
    expect(voltou?.selo).toBe('Voltou pela recompra');
    // Antes de cair, o mesmo time não tem selo.
    const l1 = chaveDoCampeonato(p, 'perdedores').find((f) => f.fase === 'Perdedores: Rodada 1')!;
    expect(l1.confrontos.flatMap((x) => [x.casa, x.visitante]).every((l) => !l.selo)).toBe(true);
  });
});

describe('Podio', () => {
  it('mostra campeão, vice e 3º lugar quando o torneio termina; nada antes', () => {
    const times = { a: { nome: 'Leões', sigla: null, escudo_url: null, escudo_cor: null }, b: { nome: 'Tigres', sigla: null, escudo_url: null, escudo_cor: null }, c: { nome: 'Águias', sigla: null, escudo_url: null, escudo_cor: null } };
    const { container, rerender } = render(<Podio podio={null} times={times} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<Podio podio={{ campeao: 'a', vice: 'b', terceiro: 'c' }} times={times} />);
    expect(screen.getByText('Campeão')).toBeInTheDocument();
    expect(screen.getByText('Vice')).toBeInTheDocument();
    expect(screen.getByText('3º lugar')).toBeInTheDocument();
    expect(screen.getByText('Leões')).toBeInTheDocument();
  });

  it('podioDaDupla só devolve algo com a Final decidida', () => {
    let c = torneioDeTeste(4);
    expect(podioDaDupla(c.jogos, c.r)).toBeNull();
    for (const f of ['Principal: Rodada 1', 'Perdedores: Rodada 1', 'Principal: Final', 'Perdedores: Final', 'Final']) c = lancarFase(c, f);
    expect(podioDaDupla(c.jogos, c.r)).not.toBeNull();
  });
});
