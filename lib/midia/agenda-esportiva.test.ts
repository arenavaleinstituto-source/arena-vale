import { describe, expect, it } from 'vitest';
import { ehAgendaEsportiva } from './agenda-esportiva';

describe('ehAgendaEsportiva', () => {
  it.each([
    'A agenda esportiva desta QUINTA-FEIRA (17/12/2026)',
    'AGENDA ESPORTIVA - SEXTA',
    '📺 Agenda  esportiva de hoje',
  ])('reconhece "%s"', (t) => expect(ehAgendaEsportiva(t)).toBe(true));

  it.each(['Golaço do Vasco', 'Agenda cheia para o Cruzeiro', ''])('não confunde "%s"', (t) => expect(ehAgendaEsportiva(t)).toBe(false));
});
