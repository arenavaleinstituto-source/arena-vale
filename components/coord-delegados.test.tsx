import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fakeConsultas } from './fake-consultas';

let sb = fakeConsultas();
vi.mock('@/lib/supabase/client', () => ({ createClient: () => sb }));

import { CoordDelegados } from './coord-delegados';

describe('CoordDelegados', () => {
  it('ativa quem está desativado e remove pelo definir_cargo', async () => {
    sb = fakeConsultas({ profiles: [{ id: 'd1', full_name: 'Duda', email: 'd@e.com', bloqueado: true }] });
    render(<CoordDelegados />);
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Ativar Duda' }));
    expect(sb.rpc).toHaveBeenLastCalledWith('definir_acesso', { perfil: 'd1', ativo: true });
    await u.click(screen.getByRole('button', { name: 'Remover delegado Duda' }));
    await waitFor(() => expect(sb.rpc).toHaveBeenLastCalledWith('definir_cargo', { perfil: 'd1', cargo: 'autenticado' }));
  });
});
