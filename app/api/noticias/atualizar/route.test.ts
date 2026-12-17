// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();
let staff = true;
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: async () => ({ data: staff, error: null }) }) }));

import { POST } from './route';

describe('POST /api/noticias/atualizar', () => {
  beforeEach(() => {
    revalidatePath.mockClear();
    staff = true;
  });

  it('coordenação atualiza a tela inicial e as notícias', async () => {
    expect((await POST()).status).toBe(200);
    expect(revalidatePath).toHaveBeenCalledWith('/');
    expect(revalidatePath).toHaveBeenCalledWith('/noticias');
  });

  it('quem não é da coordenação não atualiza nada', async () => {
    staff = false;
    expect((await POST()).status).toBe(403);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
