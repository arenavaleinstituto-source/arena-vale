/** Cotas de patrocínio da página /patrocinio. Os valores são passados no atendimento (não ficam no site). */
export type Cota = {
  id: string;
  nome: string;
  /** Linha curta embaixo do nome, no cartão de escolha. */
  resumo: string;
  texto: string;
  beneficios: string[];
  destaque?: boolean;
};

export const COTAS: readonly Cota[] = [
  {
    id: 'master',
    nome: 'Cota Master',
    resumo: 'Exposição principal em campo e nas redes',
    texto:
      'A cota de maior visibilidade da Arena Vale. Sua marca aparece como patrocinadora oficial da temporada, com presença fixa no placar eletrônico e em todo material de campo (backdrop, faixas).',
    beneficios: [
      'Presença fixa no placar eletrônico durante os jogos',
      'Backdrop de campo em todos os jogos da temporada',
      'Menção nas redes sociais oficiais a cada rodada',
      'Selo de "Patrocinador Master" no site',
    ],
    destaque: true,
  },
  {
    id: 'apoio-regional',
    nome: 'Cota Apoio Regional',
    resumo: 'Presença no site e nas redes',
    texto:
      'Ideal para marcas regionais que querem presença constante durante a temporada, com um investimento mais acessível que a Cota Master.',
    beneficios: ['Menção nas redes sociais oficiais', 'Presença no site, na seção de parceiros'],
  },
  {
    id: 'institucional',
    nome: 'Cota Institucional',
    resumo: 'Parceiros de apoio ao esporte',
    texto:
      'Para entidades, federações e parceiros de apoio ao esporte regional. Reconhecimento como parceiro institucional oficial da Arena Vale.',
    beneficios: [
      'Logo fixa na seção de parceiros do site',
      'Associação ao Projeto Social Arena Vale',
      'Menção em releases e materiais institucionais',
    ],
  },
];

export function linkWhatsApp(numero: string, mensagem: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}
