'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Props = {
  pessoaId: string;
  nome: string;
  ativo: boolean;
  /** Chamado ao terminar: `erro` vem preenchido se o banco recusou. */
  aoMudar: (r: { erro: string | null; texto: string }) => void | Promise<void>;
  className?: string;
};

/**
 * Selo "Ativo/Desativado" e o botão que liga e desliga o acesso da pessoa.
 * O cargo e os vínculos ficam guardados; quem pode mudar é decidido no banco (`definir_acesso`).
 */
export function AcessoDaPessoa({ pessoaId, nome, ativo, aoMudar, className = 'btn-leve' }: Props) {
  const [ocupado, setOcupado] = useState(false);

  async function alternar() {
    setOcupado(true);
    let erro: string | null = null;
    try {
      const r = await createClient().rpc('definir_acesso', { perfil: pessoaId, ativo: !ativo });
      erro = r.error?.message ?? null;
    } catch {
      erro = 'Não foi possível concluir. Verifique sua conexão e tente de novo.';
    }
    try {
      await aoMudar({ erro, texto: ativo ? `O acesso de ${nome} foi desativado.` : `O acesso de ${nome} foi ativado.` });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <span
        className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-wider ${ativo ? 'bg-emerald-500/10 text-emerald-300' : 'bg-[#e50914]/10 text-[#ff6b73]'}`}
      >
        {ativo ? 'Ativo' : 'Desativado'}
      </span>
      <button type="button" onClick={alternar} disabled={ocupado} aria-label={`${ativo ? 'Desativar' : 'Ativar'} ${nome}`} className={`${className} disabled:opacity-50`}>
        {ativo ? 'Desativar' : 'Ativar'}
      </button>
    </>
  );
}
