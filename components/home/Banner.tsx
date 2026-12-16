import Link from 'next/link';
import type { CSSProperties } from 'react';
import type { ItemAgenda } from '@/lib/midia/agenda';

/** O mínimo de uma notícia que a fileira do banner precisa. */
type NoticiaBanner = { id: string; titulo: string; imagem_url: string | null; aba?: 'arena' | 'mundo' };

type Props = {
  capaUrl: string;
  whatsapp: string;
  /** Próximo jogo da agenda, com ou sem transmissão; sem jogo marcado, o cartão não aparece. */
  proximo?: ItemAgenda | null;
  /** As mais novas, em fileira no pé do banner; sem nenhuma, a fileira não aparece. */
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
 * Banner da página inicial: texto e botões centralizados na metade esquerda; à direita, um "palco" em camadas —
 * a foto de capa num quadro em perspectiva, a logo e o cartão do próximo jogo flutuando à frente.
 * No pé, uma fileira de cartões de vidro com as notícias mais novas. As camadas se movem com a rolagem e o mouse
 * (ver EfeitosDaPagina); sem JavaScript ou com movimento reduzido, tudo fica parado.
 */
export function Banner({ capaUrl, whatsapp, proximo = null, noticias = [] }: Props) {
  const estilo = { '--capa-img': `url("${capaUrl.replace(/"/g, '%22')}")` } as CSSProperties;
  const zap = `https://wa.me/${whatsapp}?text=${encodeURIComponent('Olá! Vim pelo site da ARENA VALE.')}`;
  return (
    <section className="hero hero-premium" id="inicio" style={estilo}>
      <div className="hero-fundo" aria-hidden="true">
        <span className="luz luz-1" />
        <span className="luz luz-2" />
        <span className="chao" />
      </div>
      <div className="cantos" aria-hidden="true" />

      <div className="dentro hero-grade">
        <div className="hero-texto">
          <h1>
            O palco do <em className="text-av-vermelho">esporte</em> é aqui.
          </h1>
          <p>Campeonatos, coberturas, informação, análises e histórias de quem vive o esporte.</p>
          <div className="botoes hero-botoes">
            <Link href="/campeonatos" className="av-btn forte">
              Ver campeonatos
            </Link>
            <Link href="/agenda" className="av-btn vidro">
              Agenda de jogos
            </Link>
            <a href={zap} className="av-btn leve" target="_blank" rel="noopener noreferrer">
              Fale com a gente
            </a>
          </div>
        </div>

        <div className="palco" data-palco>
          <div className="palco-foto camada" style={{ '--prof': 1 } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element -- capa do site_config (Supabase) */}
            <img src={capaUrl} alt="" fetchPriority="high" />
            <span className="brilho" aria-hidden="true" />
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element -- logo oficial, sem alteração */}
          <img src="/logo-3d.png" alt="" className="palco-logo camada" style={{ '--prof': 2.4 } as CSSProperties} aria-hidden="true" />

          {proximo && (
            <Link href="/agenda" className="cartao-vidro palco-proxima camada" style={{ '--prof': 1.8 } as CSSProperties}>
              <span className="rotulo-vidro">Próximo jogo</span>
              <strong>
                {proximo.casa} × {proximo.fora}
              </strong>
              <small>{[proximo.modalidade, quando(proximo.dataHora)].filter(Boolean).join(' · ')}</small>
            </Link>
          )}
        </div>
      </div>

      {noticias.length > 0 && (
        <nav className="hero-noticias" aria-label="Últimas notícias">
          {noticias.map((n) => (
            <Link key={n.id} href={`/noticias/${n.id}`} className="cartao-vidro hero-noticia">
              {n.imagem_url && (
                // eslint-disable-next-line @next/next/no-img-element -- capa da notícia (Supabase)
                <img src={n.imagem_url} alt="" loading="lazy" />
              )}
              <span>
                <span className="rotulo-vidro">{n.aba === 'mundo' ? 'Esporte Mundial' : 'Notícias do Vale'}</span>
                <b>{n.titulo}</b>
              </span>
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}
