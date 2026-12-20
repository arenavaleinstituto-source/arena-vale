import type { Metadata } from 'next';
import Link from 'next/link';
import { FormInscricao } from '@/components/inscricao/FormInscricao';
import { buscarCampeonatosPublicos } from '@/lib/campeonatos/busca';
import { lerConfigSite } from '@/lib/midia/config';

export const revalidate = 60;
export const metadata: Metadata = {
  title: 'Inscrição de equipe | ARENA VALE',
  description: 'Inscreva sua equipe e os atletas nos campeonatos da Arena Vale.',
};

/** Inscrição de equipe: o pedido vai direto para o painel da coordenação. */
export default async function InscricaoPage() {
  const [{ whatsapp }, campeonatos] = await Promise.all([lerConfigSite(), buscarCampeonatosPublicos()]);
  return (
    <main className="pagina-loja">
      <nav className="migalhas" aria-label="Você está em">
        <Link href="/">Início</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">Inscrição</span>
      </nav>
      <section className="quadro">
        <h1>Inscreva sua equipe</h1>
        <p>Preencha os dados da equipe, do responsável e dos atletas. A coordenação confere e responde pelo WhatsApp.</p>
      </section>
      <FormInscricao whatsapp={whatsapp} campeonatos={campeonatos.filter((c) => !c.encerrado).map((c) => ({ id: c.id, nome: `${c.nome} ${c.ano}` }))} />
    </main>
  );
}
