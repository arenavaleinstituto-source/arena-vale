import { describe, expect, it } from 'vitest';
import { impedeApagarJogo } from './apagar-jogo';

const j = (x: object) => ({ id: 'a', ordem: 1, status: 'agendado', vaga_casa: null, vaga_visitante: null, jogo_volta_de: null, ...x });

describe('impedeApagarJogo', () => {
  it('jogo solto pode ser apagado', () => expect(impedeApagarJogo(j({}), [j({}), j({ id: 'b', ordem: 2 })])).toBeNull());
  it('jogo que decide vaga não pode', () => expect(impedeApagarJogo(j({}), [j({}), j({ id: 'b', ordem: 5, vaga_casa: { tipo: 'vencedor', jogo: 1 } })])).toMatch(/Jogo 5 espera/));
  it('jogo de ida não sai antes da volta', () => expect(impedeApagarJogo(j({}), [j({ id: 'b', ordem: 2, jogo_volta_de: 'a' })])).toMatch(/jogo de ida/));
  it('jogo ao vivo não pode', () => expect(impedeApagarJogo(j({ status: 'ao_vivo' }), [])).toMatch(/ao vivo/));
});
