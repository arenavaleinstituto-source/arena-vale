import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ContaTorcedor } from '@/components/conta/ContaTorcedor';

export const metadata: Metadata = { title: 'Minha conta | ARENA VALE', robots: { index: false, follow: false } };

/** Conta do torcedor: criar, entrar, sair e excluir. Serve para curtir e comentar notícias. */
export default function ContaPage() {
  return (
    <main className="pagina-loja">
      <nav className="migalhas" aria-label="Você está em">
        <Link href="/">Início</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">Minha conta</span>
      </nav>
      <div className="!max-w-xl">
        <Suspense fallback={<div className="quadro min-h-80" />}>
          <ContaTorcedor />
        </Suspense>
      </div>
    </main>
  );
}
