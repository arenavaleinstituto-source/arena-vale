import { describe, expect, it } from 'vitest';
import { nomeDoStory, ondeFicamOsStories, storiesGuardados } from './agenda-esportiva';

describe('Stories guardados da agenda', () => {
  it('acha os Stories da imagem, na ordem, sem misturar com os de outra mensagem', () => {
    const { pasta, base } = ondeFicamOsStories('telegram/5-7.jpg');
    expect([pasta, base]).toEqual(['telegram', '5-7']);
    expect(nomeDoStory('telegram/5-7', 0, 2)).toBe('telegram/5-7-story-1de2.jpg');
    const nomes = ['5-7-story-2de2.jpg', '15-7-story-1de1.jpg', '5-7-story-1de2.jpg', '5-7.jpg'];
    expect(storiesGuardados(nomes, base)).toEqual(['5-7-story-1de2.jpg', '5-7-story-2de2.jpg']);
  });

  it('faltando um, não devolve nenhum', () => {
    expect(storiesGuardados(['5-7-story-1de2.jpg'], '5-7')).toEqual([]);
    expect(storiesGuardados(['5-7.jpg'], '5-7')).toEqual([]);
  });
});
