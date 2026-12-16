import Image from 'next/image';
import Link from 'next/link';
import { ICONES, IconeRede } from '@/components/IconesRedes';
import { EscolhaDaCota } from '@/components/patrocinio/EscolhaDaCota';
import { linkWhatsApp } from '@/lib/content/patrocinio';
import { lerConfigSite } from '@/lib/midia/config';

export const revalidate = 60;

/** Patrocínio: primeira página no layout da skill `layout-arena-vale` (cartão com imagem, escolha da cota e ação). */
export default async function PatrocinioPage() {
  const { whatsapp } = await lerConfigSite();
  return (
    <main className="pagina-loja">
      <nav className="migalhas" aria-label="Você está em">
        <Link href="/">Início</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">Patrocínio</span>
      </nav>

      <div className="loja-grade">
        <section className="quadro">
          <div className="quadro-img">
            <Image src="/og-banner.jpg" alt="Arena Vale" fill priority sizes="(max-width: 960px) 100vw, 640px" />
          </div>
          <h1>Patrocine a Arena Vale</h1>
          <div className="pilulas">
            <span className="pilula">O ano inteiro</span>
            <span className="pilula cheia">
              <IconeRede d={ICONES.whatsapp} />
              Atendimento direto
            </span>
          </div>
          <p>
            A Arena Vale conecta sua marca a um público engajado e apaixonado por esporte na região do Vale. Visibilidade em placares
            eletrônicos, redes sociais oficiais e backdrops de campo, em futsal, society, basquete e vôlei.
          </p>
        </section>

        <section className="quadro" aria-label="Cotas de patrocínio">
          <div className="valor">
            <strong>Sob consulta</strong>
            <span>Valores e disponibilidade de cada cota pelo WhatsApp</span>
          </div>
          <EscolhaDaCota whatsapp={whatsapp} />
        </section>
      </div>

      <section className="quadro quadro-linha">
        <div>
          <h2>Como fechar uma cota</h2>
          <p>
            O contato é direto pelo WhatsApp, onde a equipe Arena Vale apresenta valores atualizados e a disponibilidade de cada cota por
            temporada. Exposição em transmissões ao vivo, sob consulta.
          </p>
        </div>
        <a
          className="acao neutra"
          href={linkWhatsApp(whatsapp, 'Olá, quero conversar sobre patrocínio na Arena Vale!')}
          target="_blank"
          rel="noopener noreferrer"
        >
          Tirar dúvidas
        </a>
      </section>
    </main>
  );
}
