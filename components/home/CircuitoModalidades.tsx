'use client';

import Link from 'next/link';
import { useEffect, useRef, type CSSProperties } from 'react';
import { atalhoDaModalidade, type Modalidade } from '@/lib/midia/modalidades';
import { ARTE_MODALIDADES, POSICOES_SELOS, gerarCircuito, trechoDaTrilha, type Circuito, type NomeLayout, type Trilha } from '@/lib/ui/circuito';
import { ICONES, type Acento, type Traco } from '@/lib/ui/icones-modalidades';

/** Mesma largura usada no CSS (.circuito) para trocar para o layout alto. */
const CONSULTA_ALTO = '(max-width: 760px)';

/** Só as cores da logo: vermelho, prata e preto. */
const VERMELHO = '#e50914';
const VERMELHO_CLARO = '#ff3b44';
const PRATA = '#d9dbe0';

/** Cor de cada traço de ícone: o padrão é o degradê branco → ciano; `acento` usa uma cor da marca. */
const COR_ACENTO: Record<Acento, string> = { vermelho: '#ff2a34', prata: '#8f949e' };
/** Fundo do miolo do hexágono, para os traços que escondem o que está atrás. */
const FUNDO_SELO = '#1a1a1f';


/** Pontos do hexágono (ponta para cima) no quadro 184×204 da bandeirinha. */
function hexagono(r: number): string {
  return [-90, -30, 30, 90, 150, 210]
    .map((a) => {
      const t = (a * Math.PI) / 180;
      return `${(92 + r * Math.cos(t)).toFixed(1)},${(102 + r * Math.sin(t)).toFixed(1)}`;
    })
    .join(' ');
}

// ---------- desenho do fundo (parado; refeito só quando muda o tamanho) ----------

function brilhoRadial(g: CanvasRenderingContext2D, c: Circuito, x: number, y: number, r: number, cor: string) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, cor);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, c.layout.w, c.layout.h);
}

function riscar(g: CanvasRenderingContext2D, t: Trilha, cor: string, larg: number, brilho: number, alpha: number) {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = cor;
  g.lineWidth = larg;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.shadowColor = cor;
  g.shadowBlur = brilho;
  g.beginPath();
  g.moveTo(t.pts[0][0], t.pts[0][1]);
  for (let i = 1; i < t.pts.length; i++) g.lineTo(t.pts[i][0], t.pts[i][1]);
  g.stroke();
  // terminal (pad) na ponta
  const [ex, ey] = t.pts[t.pts.length - 1];
  g.fillStyle = '#070708';
  g.lineWidth = larg * 0.9;
  g.beginPath();
  g.arc(ex, ey, larg * 2.2, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
}

function desenharFundo(g: CanvasRenderingContext2D, c: Circuito) {
  const { w, h, cx, marcaY } = c.layout;
  g.fillStyle = '#070708';
  g.fillRect(0, 0, w, h);
  const maior = Math.max(w, h);
  brilhoRadial(g, c, cx, marcaY, maior * 0.47, 'rgba(229,9,20,.20)');
  brilhoRadial(g, c, cx, marcaY, maior * 0.22, 'rgba(255,255,255,.07)');
  brilhoRadial(g, c, 0, 0, maior * 0.3, 'rgba(229,9,20,.42)');
  brilhoRadial(g, c, w, h, maior * 0.3, 'rgba(229,9,20,.30)');
  brilhoRadial(g, c, w, 0, maior * 0.2, 'rgba(255,255,255,.06)');

  for (const ch of c.chips) {
    g.fillStyle = 'rgba(255,255,255,.025)';
    g.strokeStyle = 'rgba(255,255,255,.08)';
    g.lineWidth = 1;
    g.fillRect(ch.x, ch.y, ch.w, ch.h);
    g.strokeRect(ch.x + 0.5, ch.y + 0.5, ch.w, ch.h);
    g.fillStyle = 'rgba(255,255,255,.09)';
    for (let k = 4; k < ch.w - 4; k += 8) {
      g.fillRect(ch.x + k, ch.y - 5, 3, 5);
      g.fillRect(ch.x + k, ch.y + ch.h, 3, 5);
    }
  }

  c.fundo.forEach((t, i) => riscar(g, t, '#4a4c54', 1.4, 3, 0.35 + ((i * 37) % 20) / 100));
  for (const t of c.radiais) riscar(g, t, t.forte ? PRATA : '#b20710', t.forte ? 2.2 : 1.7, t.forte ? 10 : 8, t.forte ? 0.7 : 0.75);
  c.conectores.forEach((t, i) => {
    const meio = i % 3 === 1;
    riscar(g, t, meio ? VERMELHO_CLARO : VERMELHO, meio ? 3 : 2, 16, meio ? 1 : 0.85);
  });

  for (const f of c.faiscas) {
    g.save();
    g.fillStyle = f.vermelha ? VERMELHO_CLARO : '#f4f4f5';
    g.shadowColor = g.fillStyle;
    g.shadowBlur = 10;
    g.globalAlpha = f.alpha;
    g.beginPath();
    g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // Fundo escuro e suave atrás da logo (sem anel)
  const halo = c.layout.logo * 0.66;
  brilhoRadial(g, c, cx, marcaY, halo, 'rgba(7,7,8,.93)');
  brilhoRadial(g, c, cx, marcaY, halo * 0.9, 'rgba(7,7,8,.6)');

  const vg = g.createRadialGradient(cx, marcaY, maior * 0.31, cx, marcaY, maior * 0.6);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
}

// ---------- energia correndo nas trilhas ----------

interface Pulso {
  trilha: Trilha;
  s: number;
  velocidade: number;
  cauda: number;
  cor: string;
  forca: number;
  chegou: boolean;
}

function desenharPulso(g: CanvasRenderingContext2D, p: Pulso) {
  const seg = trechoDaTrilha(p.trilha.pts, p.s - p.cauda, p.s);
  if (seg.length < 2) return;
  const [tx, ty] = seg[0];
  const [hx, hy] = seg[seg.length - 1];
  const gr = g.createLinearGradient(tx, ty, hx, hy);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, p.cor);
  g.strokeStyle = gr;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(tx, ty);
  for (let i = 1; i < seg.length; i++) g.lineTo(seg[i][0], seg[i][1]);
  g.globalAlpha = 0.28 * p.forca;
  g.lineWidth = 9;
  g.stroke();
  g.globalAlpha = p.forca;
  g.lineWidth = 2.6;
  g.stroke();
  if (p.s <= p.trilha.len) {
    g.fillStyle = '#ffffff';
    g.globalAlpha = 0.25 * p.forca;
    g.beginPath();
    g.arc(hx, hy, 11, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = p.forca;
    g.beginPath();
    g.arc(hx, hy, 3.4, 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * Arte do Arena Vale com as modalidades em volta da logo, num circuito em que
 * pulsos de energia correm pelas trilhas azuis até cada bandeirinha.
 * O fundo é desenhado uma vez; só os pulsos são redesenhados a cada quadro,
 * e só enquanto a arte está na tela. Com "reduzir movimento", fica parada.
 * Os selos das `modalidades` cadastradas são atalhos para a página de cada uma.
 */
export function CircuitoModalidades({ modalidades = [] }: { modalidades?: readonly Modalidade[] }) {
  const raizRef = useRef<HTMLDivElement>(null);
  const fundoRef = useRef<HTMLCanvasElement>(null);
  const energiaRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const raiz = raizRef.current, cFundo = fundoRef.current, cEnergia = energiaRef.current;
    if (!raiz || !cFundo || !cEnergia) return;
    const gFundo = cFundo.getContext('2d');
    const gEnergia = cEnergia.getContext('2d');
    if (!gFundo || !gEnergia) return;

    const temMedia = typeof window.matchMedia === 'function';
    const consultaAlto = temMedia ? window.matchMedia(CONSULTA_ALTO) : null;
    const reduzido = temMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cache: Partial<Record<NomeLayout, Circuito>> = {};
    const selosEl = Array.from(raiz.querySelectorAll<HTMLElement>('.circuito-selo'));

    let circuito: Circuito | null = null;
    let escala = 1;
    let pulsos: Pulso[] = [];
    let proximoNoSelo: number[] = [];
    let ultimoFlash: number[] = [];
    let quadro = 0;
    let anterior = 0;
    let visivel = false;

    function montar() {
      const nome: NomeLayout = consultaAlto?.matches ? 'alto' : 'largo';
      circuito = cache[nome] ??= gerarCircuito(nome);
      const largura = raiz!.clientWidth, altura = raiz!.clientHeight;
      if (!largura || !altura) return;
      // até 3× para ficar nítido em telas 4K/retina; o fundo é desenhado uma vez só
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      for (const cv of [cFundo!, cEnergia!]) {
        cv.width = Math.round(largura * dpr);
        cv.height = Math.round(altura * dpr);
      }
      escala = (largura / circuito.layout.w) * dpr;
      gFundo!.setTransform(escala, 0, 0, escala, 0, 0);
      desenharFundo(gFundo!, circuito);
      pulsos = [];
      const agora = performance.now();
      proximoNoSelo = circuito.selos.map(() => agora + Math.random() * 2400);
      ultimoFlash = circuito.selos.map(() => 0);
    }

    function novoPulso(trilha: Trilha, rapido: boolean, forca: number): Pulso {
      const vermelho = Math.random() < 0.3;
      return {
        trilha,
        s: 0,
        velocidade: rapido ? 520 + Math.random() * 380 : 220 + Math.random() * 260,
        cauda: 70 + Math.random() * 90,
        cor: vermelho ? VERMELHO_CLARO : Math.random() < 0.5 ? '#ffffff' : PRATA,
        forca,
        chegou: false,
      };
    }

    function acenderSelo(i: number, agora: number) {
      if (agora - ultimoFlash[i] < 450) return;
      ultimoFlash[i] = agora;
      selosEl[i]?.querySelector('.circuito-hex')?.animate?.(
        [{ filter: 'brightness(1.7) drop-shadow(0 0 12px rgba(229,9,20,.95))' }, { filter: 'brightness(1) drop-shadow(0 0 0 rgba(229,9,20,0))' }],
        { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)' },
      );
    }

    function passo(agora: number) {
      quadro = 0;
      if (!circuito || !visivel) return;
      const dt = Math.min(0.05, (agora - (anterior || agora)) / 1000);
      anterior = agora;
      const c = circuito;

      // repõe pulsos nas trilhas que saem do centro e na malha de fundo
      const nRadiais = pulsos.filter((p) => p.trilha.selo === undefined && p.forca > 0.6).length;
      const nFundo = pulsos.filter((p) => p.forca <= 0.6).length;
      if (nRadiais < 26 && Math.random() < 0.5) pulsos.push(novoPulso(c.radiais[Math.floor(Math.random() * c.radiais.length)], true, 0.95));
      if (nFundo < 12 && Math.random() < 0.2) pulsos.push(novoPulso(c.fundo[Math.floor(Math.random() * c.fundo.length)], false, 0.45));
      // e manda energia para cada bandeirinha de tempos em tempos
      c.selos.forEach((_, i) => {
        if (agora < proximoNoSelo[i]) return;
        proximoNoSelo[i] = agora + 1600 + Math.random() * 2200;
        const linha = c.conectores[i * 3 + Math.floor(Math.random() * 3)];
        pulsos.push({ ...novoPulso(linha, true, 1), cor: '#ffffff' });
      });

      const g = gEnergia!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cEnergia!.width, cEnergia!.height);
      g.setTransform(escala, 0, 0, escala, 0, 0);
      g.globalCompositeOperation = 'lighter';
      const vivos: Pulso[] = [];
      for (const p of pulsos) {
        p.s += p.velocidade * dt;
        if (!p.chegou && p.s >= p.trilha.len) {
          p.chegou = true;
          if (p.trilha.selo !== undefined) acenderSelo(p.trilha.selo, agora);
        }
        if (p.s - p.cauda < p.trilha.len) {
          desenharPulso(g, p);
          vivos.push(p);
        }
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      pulsos = vivos;
      quadro = requestAnimationFrame(passo);
    }

    function retomar() {
      if (reduzido || quadro || !visivel || document.hidden) return;
      anterior = 0;
      quadro = requestAnimationFrame(passo);
    }
    function pausar() {
      if (quadro) cancelAnimationFrame(quadro);
      quadro = 0;
    }

    montar();

    let pendente = 0;
    const aoRedimensionar = () => {
      cancelAnimationFrame(pendente);
      pendente = requestAnimationFrame(() => {
        pausar();
        montar();
        retomar();
      });
    };
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(aoRedimensionar) : null;
    ro?.observe(raiz);
    consultaAlto?.addEventListener('change', aoRedimensionar);

    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([e]) => {
          visivel = e.isIntersecting;
          if (visivel) retomar();
          else pausar();
        })
      : null;
    io?.observe(raiz);

    const aoMudarAba = () => (document.hidden ? pausar() : retomar());
    document.addEventListener('visibilitychange', aoMudarAba);

    return () => {
      pausar();
      cancelAnimationFrame(pendente);
      ro?.disconnect();
      io?.disconnect();
      consultaAlto?.removeEventListener('change', aoRedimensionar);
      document.removeEventListener('visibilitychange', aoMudarAba);
    };
  }, []);

  return (
    <div className="circuito" ref={raizRef}>
      <canvas className="circuito-fundo" ref={fundoRef} aria-hidden="true" />
      <canvas className="circuito-energia" ref={energiaRef} aria-hidden="true" />
      <div className="circuito-halo" aria-hidden="true" />

      <svg className="circuito-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="circuito-borda" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".45" stopColor="#a3a7b0" />
            <stop offset="1" stopColor="#e50914" />
          </linearGradient>
          <radialGradient id="circuito-miolo" cx=".5" cy=".35" r=".75">
            <stop offset="0" stopColor="#2a2a31" />
            <stop offset=".6" stopColor="#141417" />
            <stop offset="1" stopColor="#0b0b0c" />
          </radialGradient>
          <filter id="circuito-brilho" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="circuito-traco" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="24">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".5" stopColor="#e4e5e8" />
            <stop offset="1" stopColor="#a3a7b0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="circuito-marca">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo fixa, já em 2× */}
        <img src="/modalidades/logo-arena.png" alt="Arena Vale" width={1154} height={532} />
        <p className="circuito-slogan">
          <i aria-hidden="true" />
          <span>
            O palco do esporte <b>é <em>aqui</em>.</b>
          </span>
          <i aria-hidden="true" />
        </p>
      </div>

      <ul className="circuito-selos" aria-label="Esportes no Arena Vale">
        {ARTE_MODALIDADES.map((m, i) => {
          const atalho = atalhoDaModalidade(m.nome, modalidades);
          const selo = (
            <>
              <svg className="circuito-hex" viewBox="0 0 184 204" aria-hidden="true" focusable="false">
                <polygon points={hexagono(96)} fill="none" stroke="url(#circuito-borda)" strokeWidth="5" strokeLinejoin="round" filter="url(#circuito-brilho)" />
                <polygon points={hexagono(86)} fill="url(#circuito-miolo)" stroke="rgba(255,255,255,.18)" strokeWidth="1.5" strokeLinejoin="round" />
                <polygon points={hexagono(78)} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="1" strokeLinejoin="round" />
                <path d="M48 76 Q92 46 136 76" fill="none" stroke="rgba(255,255,255,.10)" strokeWidth="9" strokeLinecap="round" />
              </svg>
              <svg className="circuito-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {(ICONES[m.icone] as readonly Traco[]).map((tr, k) => (
                  <path
                    key={k}
                    d={tr.d}
                    stroke={tr.acento ? COR_ACENTO[tr.acento] : 'url(#circuito-traco)'}
                    transform={tr.transform}
                    strokeWidth={tr.largura}
                    fill={tr.fundo ? FUNDO_SELO : tr.cheio ? COR_ACENTO[tr.acento ?? 'vermelho'] : undefined}
                  />
                ))}
              </svg>
              <span className="circuito-rotulo">{m.nome}</span>
            </>
          );
          return (
            <li
              key={m.nome}
              className="circuito-selo"
              style={{ '--xl': POSICOES_SELOS.largo[i][0], '--yl': POSICOES_SELOS.largo[i][1], '--xa': POSICOES_SELOS.alto[i][0], '--ya': POSICOES_SELOS.alto[i][1] } as CSSProperties}
            >
              {atalho ? <Link href={atalho} className="circuito-atalho">{selo}</Link> : selo}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
