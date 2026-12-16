/**
 * Ícones de traço das modalidades na arte animada (grade 24×24, traço redondo).
 * Handebol, vôlei, natação, futsal, society e vôlei de praia: Tabler Icons
 * (github.com/tabler/tabler-icons, licença MIT). Futebol, basquete, boxe, judô e tênis: desenhos
 * próprios no mesmo estilo. Só cores da logo: o traço padrão é prata; `acento` usa vermelho ou um
 * prata mais escuro (detalhes ao fundo). Gerado por divulgacao/fonte-modalidades/gerar-icones.py.
 */
export type Acento = 'vermelho' | 'prata';

export interface Traco {
  d: string;
  acento?: Acento;
  transform?: string;
  /** Espessura própria (compensa a escala do `transform`). */
  largura?: number;
  /** Preenche com o fundo do hexágono, para esconder o que fica atrás (ex.: bola na frente da rede). */
  fundo?: boolean;
  /** Preenche com a própria cor do traço (ex.: pentágono da bola). */
  cheio?: boolean;
}

export const ICONES = {
  futebol: [
    { d: 'M6 9.6V19.4M18 9.6V19.4M9 9.6V19.4M12 9.6V19.4M15 9.6V19.4M6 12.8H18M6 16H18', acento: 'prata', largura: 0.9 },
    { d: 'M2.5 6.2L6 9.6H18L21.5 6.2', acento: 'prata', largura: 1.2 },
    { d: 'M2.5 19.6V6.2H21.5V19.6' },
    { d: 'M11.6 16.2a4.6 4.6 0 1 0 9.2 0a4.6 4.6 0 1 0 -9.2 0', acento: 'vermelho', largura: 1.15, fundo: true },
    { d: 'M16.20 14.65L17.67 15.72L17.11 17.45L15.29 17.45L14.73 15.72Z', acento: 'vermelho', largura: 0.7, cheio: true },
    { d: 'M16.20 14.50V11.60M17.82 15.67L20.57 14.77M14.58 15.67L11.83 14.77M17.20 17.58L18.91 19.93M15.20 17.58L13.49 19.93', acento: 'vermelho', largura: 0.6 },
  ],
  basquete: [
    { d: 'M5 2.8H19A1.2 1.2 0 0 1 20.2 4V10.4A1.2 1.2 0 0 1 19 11.6H5A1.2 1.2 0 0 1 3.8 10.4V4A1.2 1.2 0 0 1 5 2.8Z' },
    { d: 'M9.2 9.8V6.2H14.8V9.8', acento: 'prata', largura: 1.2 },
    { d: 'M8.2 12.2L9.2 14.6H14.8L15.8 12.2M9.8 12.2L10.8 14.6M14.2 12.2L13.2 14.6', acento: 'prata', largura: 1.0 },
    { d: 'M7.6 11.9H16.4', acento: 'vermelho', largura: 2.3 },
    { d: 'M8.1 18.9a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0 -7.8 0', acento: 'vermelho', largura: 1.15, fundo: true },
    { d: 'M8.10 18.90H15.90M12.00 15.00V22.80M9.50 15.90A4.6 4.6 0 0 1 9.50 21.90M14.50 15.90A4.6 4.6 0 0 0 14.50 21.90', acento: 'vermelho', largura: 0.6 },
  ],
  handebol: [
    { d: 'M13 21l3.5 -2l-4.5 -4l2 -4.5' },
    { d: 'M5 7l4 3l5 .5l4 2.5l2.5 3' },
    { d: 'M4 20l5 -1l1.5 -2' },
    { d: 'M13.007 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0' },
    { d: 'M6.007 3.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0', acento: 'vermelho' },
  ],
  volei: [
    { d: 'M11.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0' },
    { d: 'M19.007 9.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0', acento: 'vermelho' },
    { d: 'M2 16l5 1l.5 -2.5' },
    { d: 'M11.5 21l2.5 -5.5l-5.5 -3.5l3.5 -4l3 4l4 2' },
  ],
  natacao: [
    { d: 'M14 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', acento: 'vermelho' },
    { d: 'M6 11l4 -2l3.5 3l-1.5 2' },
    { d: 'M3 16.75a2.4 2.4 0 0 0 1 .25a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 1 -.25', acento: 'prata' },
  ],
  futsal: [
    { d: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0' },
    { d: 'M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55l4.76 -3.45', acento: 'vermelho' },
    { d: 'M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45' },
  ],
  society: [
    { d: 'M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0', acento: 'vermelho' },
    { d: 'M3 9h3v6h-3l0 -6' },
    { d: 'M18 9h3v6h-3l0 -6' },
    { d: 'M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10' },
    { d: 'M12 5l0 14' },
  ],
  voleiPraia: [
    { d: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', transform: 'translate(0.6 4.4) scale(.82)', largura: 2.134 },
    { d: 'M12 12a8 8 0 0 0 8 4', transform: 'translate(0.6 4.4) scale(.82)', largura: 2.134 },
    { d: 'M7.5 13.5a12 12 0 0 0 8.5 6.5', transform: 'translate(0.6 4.4) scale(.82)', largura: 2.134 },
    { d: 'M12 12a8 8 0 0 0 -7.464 4.928', transform: 'translate(0.6 4.4) scale(.82)', largura: 2.134 },
    { d: 'M12.951 7.353a12 12 0 0 0 -9.88 4.111', transform: 'translate(0.6 4.4) scale(.82)', largura: 2.134 },
    { d: 'M12 12a8 8 0 0 0 -.536 -8.928', transform: 'translate(0.6 4.4) scale(.82)', largura: 2.134 },
    { d: 'M15.549 15.147a12 12 0 0 0 1.38 -10.611', transform: 'translate(0.6 4.4) scale(.82)', largura: 2.134 },
    { d: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0', acento: 'vermelho', transform: 'translate(13.4 -1.2) scale(.48)', largura: 3.646 },
    { d: 'M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7', acento: 'vermelho', transform: 'translate(13.4 -1.2) scale(.48)', largura: 3.646 },
  ],
  boxe: [
    { d: 'M8.5 15.5C6 15.5 5 13.6 5 11.5V8.2C5 5.3 7.4 3 10.3 3H13.2C16.4 3 19 5.6 19 8.8V11.6C19 13.8 17.3 15.5 15.1 15.5Z' },
    { d: 'M5.2 9.6C6.4 8.4 9.6 8.6 10.3 10.6C10.9 12.3 9.1 13.3 7.2 12.6' },
    { d: 'M11.2 5.6C13.2 5.1 15.6 5.5 17 7', largura: 1.2 },
    { d: 'M8.5 15.5V19.6A1.4 1.4 0 0 0 9.9 21H14.1A1.4 1.4 0 0 0 15.5 19.6V15.5' },
    { d: 'M8.5 18.2H15.5', acento: 'vermelho' },
  ],
  judo: [
    { d: 'M8.6 3.4L4.2 6.4L2.6 10.9L5.6 12L6.6 9.6V20.6H17.4V9.6L18.4 12L21.4 10.9L19.8 6.4L15.4 3.4' },
    { d: 'M8.6 3.4L14.2 12.2' },
    { d: 'M15.4 3.4L12.4 8.2' },
    { d: 'M6.6 13.4H17.4M6.6 15.4H17.4', acento: 'vermelho' },
    { d: 'M11.2 15.4L9.8 19.2M12.8 15.4L14.2 19.2', acento: 'vermelho' },
  ],
  tenis: [
    { d: 'M4.20 9.2a5.0 6.4 0 1 0 10.0 0a5.0 6.4 0 1 0 -10.0 0', transform: 'rotate(-45 9.2 9.2)' },
    { d: 'M4.42 8.09L10.31 13.98M5.59 5.59L12.81 12.81M8.09 4.42L13.98 10.31M4.87 9.28L9.28 4.87M6.58 11.82L11.82 6.58M9.12 13.53L13.53 9.12', largura: 1.0 },
    { d: 'M13.73 13.73L20.2 20.2' },
    { d: 'M17.4 17.4L20.2 20.2', largura: 2.8 },
    { d: 'M17.3 5.2a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0', acento: 'vermelho' },
  ],
} satisfies Record<string, readonly Traco[]>;

export type Icone = keyof typeof ICONES;
