import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Banner } from './Banner';
import { AoVivo } from './AoVivo';
import { Contagem } from './Contagem';
import { HojeNaArena } from './HojeNaArena';
import { UltimosVideos } from './UltimosVideos';
import { Modalidades } from './Modalidades';
import { ParaMarcas } from './ParaMarcas';
import { AtletasDestaques } from './AtletasDestaques';
import { ProjetoSocialHome } from './ProjetoSocialHome';
import type { ItemAgenda } from '@/lib/midia/agenda';
import { MODALIDADES_SITE } from '@/lib/midia/modalidades';

vi.mock('@/lib/midia/modalidades-busca', () => ({
  buscarModalidades: async () => [...MODALIDADES_SITE, { slug: 'beach-tennis', nome: 'Beach Tennis', frase: 'O palco do beach tennis é aqui.' }],
}));

const JOGO: ItemAgenda = {
  id: 'j1',
  origem: 'agenda',
  modalidade: 'Futsal',
  fase: 'Fase de Grupos',
  casa: 'Água Verde',
  fora: 'Vila Nova',
  dataHora: '2099-11-15T19:00:00.000Z',
  local: 'Ginásio Galegão - Blumenau',
  transmissao: true,
};

describe('Banner', () => {
  it('frase com ESPORTE em vermelho e texto de apresentação, sem marca, pilares nem ícone de rolar', () => {
    const { container } = render(<Banner capaUrl="/fundo-arena.jpg" whatsapp="5547988444404" />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toMatch(/O palco do\s*esporte\s*é aqui\./i);
    const vermelho = h1.querySelector('.text-av-vermelho');
    expect(vermelho?.textContent).toMatch(/esporte/i);
    expect(screen.queryByText('Mídia Esportiva')).toBeNull();
    expect(container.querySelector('.hero-pilares, .rolar-abaixo')).toBeNull();
    expect(container.textContent).toContain('histórias de quem vive o esporte.');
  });

  it('botões de ação: campeonatos, agenda e WhatsApp, sem chamar para o ao vivo', () => {
    render(<Banner capaUrl="/fundo-arena.jpg" whatsapp="5547988444404" />);
    expect(screen.queryByRole('link', { name: /ao vivo/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Ver campeonatos/ })).toHaveAttribute('href', '/campeonatos');
    expect(screen.getByRole('link', { name: 'Agenda de jogos' })).toHaveAttribute('href', '/agenda');
    const zap = screen.getByRole('link', { name: /Fale com a gente/ });
    expect(zap.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5547988444404/);
    expect(zap).toHaveAttribute('target', '_blank');
  });

  it('usa a capa do site_config como fundo e na foto em destaque', () => {
    const { container } = render(<Banner capaUrl="https://x.supabase.co/capa.jpg" whatsapp="5547988444404" />);
    expect((container.querySelector('.hero') as HTMLElement).style.getPropertyValue('--capa-img')).toContain('https://x.supabase.co/capa.jpg');
    expect(container.querySelector('.palco-foto img')?.getAttribute('src')).toBe('https://x.supabase.co/capa.jpg');
  });

  it('cartão do próximo jogo (mesmo sem transmissão) e fileira das últimas notícias', () => {
    const noticias = [
      { id: 'n1', titulo: 'Final do Regional', imagem_url: 'https://x/n1.jpg' },
      { id: 'n2', titulo: 'Rodada da NBA', imagem_url: null, aba: 'mundo' as const },
    ];
    render(<Banner capaUrl="/fundo-arena.jpg" whatsapp="5547988444404" proximo={{ ...JOGO, transmissao: false }} noticias={noticias} />);
    expect(screen.getByRole('link', { name: /Próximo jogo.*Água Verde × Vila Nova/ })).toHaveAttribute('href', '/agenda');
    const links = within(screen.getByRole('navigation', { name: 'Últimas notícias' })).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/noticias/n1', '/noticias/n2']);
    expect(links.map((a) => a.textContent)).toEqual(['Notícias do ValeFinal do Regional', 'Esporte MundialRodada da NBA']);
  });

  it('sem jogo nem notícia, os cartões do banner não aparecem', () => {
    const { container } = render(<Banner capaUrl="/fundo-arena.jpg" whatsapp="5547988444404" proximo={null} noticias={[]} />);
    expect(container.querySelector('.cartao-vidro')).toBeNull();
  });
});

describe('AoVivo', () => {
  it('ao vivo mostra o player do canal', () => {
    render(<AoVivo aoVivo embed="https://www.youtube-nocookie.com/embed/live_stream?channel=UC1" linkAssistir="https://www.youtube.com/@TVArenaVale/live" proxima={null} />);
    const iframe = screen.getByTitle('Transmissão ao vivo ARENA VALE');
    expect(iframe.getAttribute('src')).toContain('live_stream?channel=');
  });

  it('fora do ar e sem próxima: "Próxima transmissão a definir"', () => {
    render(<AoVivo aoVivo={false} embed="x" linkAssistir="https://www.youtube.com/@TVArenaVale/live" proxima={null} />);
    expect(screen.getByText('Próxima transmissão a definir')).toBeInTheDocument();
    expect(screen.queryByTitle('Transmissão ao vivo ARENA VALE')).toBeNull();
  });

  it('fora do ar com próxima: mostra o jogo', () => {
    render(<AoVivo aoVivo={false} embed="x" linkAssistir="https://www.youtube.com/@TVArenaVale/live" proxima={JOGO} />);
    expect(screen.getByRole('heading', { name: 'Água Verde × Vila Nova' })).toBeInTheDocument();
  });

  it('botão "▶ Assista ao vivo" abre em nova aba', () => {
    render(<AoVivo aoVivo={false} embed="x" linkAssistir="https://www.youtube.com/@TVArenaVale/live" proxima={null} />);
    const a = screen.getByRole('link', { name: '▶ Assista ao vivo' });
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('href', 'https://www.youtube.com/@TVArenaVale/live');
  });
});

describe('Contagem', () => {
  it('data no passado mostra "Começando agora" (nunca negativa)', () => {
    render(<Contagem alvo="2000-01-01T00:00:00.000Z" />);
    expect(screen.getByText('Começando agora')).toBeInTheDocument();
  });

  it('data futura mostra dias, horas e min', () => {
    render(<Contagem alvo="2099-01-01T00:00:00.000Z" />);
    expect(screen.getByText('dias')).toBeInTheDocument();
    expect(screen.getByText('min')).toBeInTheDocument();
  });

  it('no servidor não usa o relógio (evita diferença ao abrir no navegador)', () => {
    const html = renderToString(<Contagem alvo="2099-01-01T00:00:00.000Z" />);
    expect(html).toContain('--');
    expect(html).not.toMatch(/<b>\d/);
  });
});

describe('HojeNaArena', () => {
  const props = { baseUrl: 'https://www.arenavale.com.br', youtubeHandle: '@TVArenaVale', albuns: {} };
  const outro = (id: string, casa: string): ItemAgenda => ({ ...JOGO, id, casa });

  it('vazia: a faixa some, sem frase de "volte em breve"', () => {
    const { container } = render(<HojeNaArena hoje={[]} proximos={[]} {...props} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(/volte em breve/i)).not.toBeInTheDocument();
  });

  it('jogo de hoje com selo Hoje e próximos dias', () => {
    render(<HojeNaArena hoje={[JOGO]} proximos={[outro('j2', 'Real'), outro('j3', 'Sede')]} {...props} />);
    expect(screen.getByRole('heading', { name: 'Hoje na Arena' })).toBeInTheDocument();
    expect(screen.getAllByText('Hoje')).toHaveLength(1);
    expect(screen.getByText('Próximos dias')).toBeInTheDocument();
    expect(screen.getAllByText('Transmissão')).toHaveLength(3);
    expect(screen.getAllByText('Ginásio Galegão - Blumenau')).toHaveLength(3);
  });

  it('sem jogo hoje: avisa e mostra os próximos', () => {
    render(<HojeNaArena hoje={[]} proximos={[outro('j2', 'Real')]} {...props} />);
    expect(screen.getByText('Hoje não tem jogo na Arena, veja os próximos')).toBeInTheDocument();
    expect(screen.getByText(/Real/)).toBeInTheDocument();
  });
});

describe('UltimosVideos', () => {
  it('sem vídeos: link "Veja no canal"', () => {
    render(<UltimosVideos videos={[]} externos={[]} channelUrl="https://www.youtube.com/@TVArenaVale" />);
    expect(screen.getByRole('link', { name: 'Veja no canal' })).toHaveAttribute('href', 'https://www.youtube.com/@TVArenaVale');
  });

  it('junta YouTube e Instagram por data e mostra até 8', () => {
    const yt = Array.from({ length: 7 }, (_, i) => ({
      id: `id${i}xxxxxxx`.slice(0, 11),
      titulo: `YT ${i}`,
      publicadoEm: `2026-10-0${i + 1}T10:00:00Z`,
      capa: '/c.jpg',
      link: `https://www.youtube.com/watch?v=${i}`,
    }));
    const ig = [{ id: 'g1', titulo: 'Reel novo', link: 'https://www.instagram.com/reel/a/', capa_url: '/r.jpg', plataforma: 'instagram', publicado_em: '2026-11-01T10:00:00Z' }];
    render(<UltimosVideos videos={yt} externos={ig} channelUrl="https://www.youtube.com/@TVArenaVale" />);
    const titulos = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titulos).toHaveLength(8);
    expect(titulos[0]).toBe('Reel novo');
  });
});

describe('Modalidades', () => {
  it('um cartão por modalidade cadastrada, inclusive as novas', async () => {
    const { container } = render(await Modalidades());
    const hrefs = Array.from(container.querySelectorAll('.mods a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/modalidades/futsal', '/modalidades/society', '/modalidades/basquete', '/modalidades/volei', '/modalidades/beach-tennis']);
    expect(screen.getByText('O palco do beach tennis é aqui.')).toBeInTheDocument();
  });
});

describe('ParaMarcas', () => {
  it('só texto e o botão, sem as etiquetas', () => {
    const { container } = render(<ParaMarcas whatsapp="5547988444404" />);
    expect(container.textContent).toContain('Coloque sua marca no');
    expect(screen.getByRole('link', { name: 'Falar com a ARENA VALE' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5547988444404/);
    expect(container.textContent).not.toContain('Naming da transmissão');
  });
});

describe('AtletasDestaques', () => {
  it('cartazes dos atletas com link para a galeria', () => {
    render(
      <AtletasDestaques
        destaques={[{ id: 'a1', nome: 'Gabriel', equipe: 'Brusque', campeonato: 'Copa Vale', modalidade: 'FUTSAL', imagem_url: null, jogos: null, gols_ou_pontos: null, assistencias: null, ordem: 1, ativo: true, created_at: '2026-11-01' }]}
      />,
    );
    expect(screen.getByRole('img', { name: 'Gabriel' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute('href', '/atletasdestaques');
  });
});

describe('ProjetoSocialHome', () => {
  it('3 botões vermelhos de apoio', () => {
    render(<ProjetoSocialHome whatsapp="5547988444404" />);
    const botoes = ['Apoiar o projeto social', 'Conhecer cotas de patrocínio', 'Inscrever criança / atleta'].map((n) => screen.getByRole('link', { name: n }));
    botoes.forEach((b) => expect(b.className).toContain('forte'));
    expect(botoes[2]).toHaveAttribute('href', '/inscricao');
  });
});

describe('SeuCampeonato', () => {
  it('oferece o site para campeonatos de terceiros, com WhatsApp e exemplo', async () => {
    const { SeuCampeonato } = await import('./SeuCampeonato');
    const { container } = render(<SeuCampeonato whatsapp="5547988444404" />);
    expect(container.textContent).toContain('Seu campeonato');
    expect(container.textContent).toContain('Tabela de classificação automática');
    const zap = screen.getByRole('link', { name: 'Quero meu campeonato no site' }).getAttribute('href')!;
    expect(zap).toMatch(/^https:\/\/wa\.me\/5547988444404\?text=/);
    expect(decodeURIComponent(zap)).toContain('campeonato');
    expect(screen.getByRole('link', { name: 'Ver como fica' }).getAttribute('href')).toBe('/campeonatos');
  });
});

describe('BannerTorneio', () => {
  it('banner estático que leva ao WhatsApp, com versão de celular', async () => {
    const { BannerTorneio } = await import('./BannerTorneio');
    const { container } = render(<BannerTorneio whatsapp="5547988444404" />);
    const link = container.querySelector('a.banner-torneio')!.getAttribute('href')!;
    expect(link).toMatch(/^https:\/\/wa\.me\/5547988444404\?text=/);
    expect(decodeURIComponent(link)).toContain('divulgar o meu torneio');
    expect(screen.getByRole('img').getAttribute('alt')).toContain('Divulgue seu torneio na ARENA VALE');
    expect(container.querySelector('source')?.getAttribute('srcset')).toBe('/banners/divulgue-torneio-celular.jpg');
  });
});
