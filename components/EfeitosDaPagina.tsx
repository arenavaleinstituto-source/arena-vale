'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ehRotaDaEquipe } from '@/lib/midia/menu';

/** Blocos que entram com fade + slide-up ao aparecer na tela. */
const SELETOR_REVELAR = [
  'main .faixa .cab',
  'main .faixa .dentro > :not(.cab)',
  'main .topo-pagina .dentro > *',
].join(', ');

function movimentoReduzido(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Efeitos leves do site, num só lugar (nenhum é obrigatório para ler a página):
 * blocos das seções aparecem com fade/slide-up quando entram na tela.
 * Sem IntersectionObserver ou com "reduzir movimento", nada é escondido.
 */
export function EfeitosDaPagina() {
  const pathname = usePathname();

  // Revelar ao rolar. A classe `anima` só entra pelo JavaScript: sem ele, tudo aparece normalmente.
  useEffect(() => {
    if (ehRotaDaEquipe(pathname ?? '/') || typeof IntersectionObserver === 'undefined' || movimentoReduzido()) return;
    const raiz = document.documentElement;
    raiz.classList.add('anima');

    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) {
            e.target.classList.add('visivel');
            obs.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.01 },
    );

    // Cada execução observa de novo tudo o que ainda não apareceu (no StrictMode o efeito roda
    // duas vezes; pular os já marcados deixava blocos invisíveis para sempre).
    const vistos = new WeakSet<Element>();
    const marcar = () => {
      document.querySelectorAll<HTMLElement>(SELETOR_REVELAR).forEach((el) => {
        if (vistos.has(el) || el.classList.contains('visivel')) return;
        vistos.add(el);
        el.classList.add('revela');
        // Já está acima da tela (ex.: chegou por um link #âncora): aparece sem esperar.
        if (el.getBoundingClientRect().bottom < 0) el.classList.add('visivel');
        else obs.observe(el);
      });
    };
    marcar();
    // Blocos que chegam depois (streaming, carregamento no cliente) também entram.
    const mut = new MutationObserver(marcar);
    const main = document.querySelector('main');
    if (main) mut.observe(main, { childList: true, subtree: true });

    return () => {
      obs.disconnect();
      mut.disconnect();
    };
  }, [pathname]);

  return null;
}
