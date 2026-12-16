import Link from 'next/link';
import type { ItemAgenda } from '@/lib/midia/agenda';

/** O mínimo de uma notícia que a abertura precisa. */
type NoticiaBanner = { id: string; titulo: string; imagem_url: string | null; aba?: 'arena' | 'mundo' };

type Props = {
  capaUrl: string;
  whatsapp: string;
  /** Próximo jogo da agenda, com ou sem transmissão; sem jogo marcado, o cartão não aparece. */
  proximo?: ItemAgenda | null;
  /** As mais novas, logo abaixo do cartão; sem nenhuma, a fileira não aparece. */
  noticias?: NoticiaBanner[];
};

/** "Qua 19/11 · 19:00" no horário de Brasília. */
function quando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
    .format(d)
    .replace('.', '')
    .replace(',', '');
  const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(d);
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} · ${hora}`;
}

/**
 * Abertura da página inicial: cartão com a foto de capa em destaque, a frase da marca e os botões centralizados,
 * mais o próximo jogo da agenda. Abaixo do cartão, as notícias mais novas (fileira no computador, lista no celular).
 */
export function Banner({ capaUrl, whatsapp, proximo = null, noticias = [] }: Props) {
  const zap = `https://wa.me/${whatsapp}?text=${encodeURIComponent('Olá! Vim pelo site da ARENA VALE.')}`;
  return (
    <section className="inicio" id="inicio">
      <div className="quadro capa">
        <div className="quadro-img">
          {/* eslint-disable-next-line @next/next/no-img-element -- capa do site_config (Supabase) */}
          <img src={capaUrl} alt="" fetchPriority="high" />
        </div>
        <div className="capa-txt">
          <h1>
            O palco do <em className="text-av-vermelho">esporte</em> é aqui.
          </h1>
          <p>Campeonatos, coberturas, informação, análises e histórias de quem vive o esporte.</p>
          <div className="botoes">
            <Link href="/campeonatos" className="av-btn forte">
              Ver campeonatos
            </Link>
            <Link href="/agenda" className="av-btn leve">
              Agenda de jogos
            </Link>
            <a href={zap} className="av-btn leve" target="_blank" rel="noopener noreferrer">
              Fale com a gente
            </a>
          </div>
          {proximo && (
            <Link href="/agenda" className="opcao">
              <span className="opcao-txt">
                <small>Próximo jogo</small>
                <b>
                  {proximo.casa} × {proximo.fora}
                </b>
                <small>{[proximo.modalidade, quando(proximo.dataHora)].filter(Boolean).join(' · ')}</small>
              </span>
            </Link>
          )}
        </div>
      </div>

      {noticias.length > 0 && (
        <nav className="noticias-novas" aria-label="Últimas notícias">
          {noticias.map((n) => (
            <Link key={n.id} href={`/noticias/${n.id}`} className="noticia-linha">
              {n.imagem_url && (
                // eslint-disable-next-line @next/next/no-img-element -- capa da notícia (Supabase)
                <img src={n.imagem_url} alt="" loading="lazy" />
              )}
              <span>
                <small>{n.aba === 'mundo' ? 'Esporte Mundial' : 'Notícias do Vale'}</small>
                <b>{n.titulo}</b>
              </span>
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}
