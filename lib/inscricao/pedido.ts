import { cpfValido, soDigitos } from '@/lib/atletas/cpf';

/** Pedido de inscrição feito na página /inscricao (vira uma linha de `solicitacoes_inscricao`). */
export type AtletaDoPedido = { nome: string; camisa: string; posicao: string; documento: string };
export type PedidoInscricao = {
  equipe: string;
  modalidade: string;
  categoria: string;
  cidade: string;
  responsavel: string;
  documento: string;
  telefone: string;
  email: string;
  campeonatoId: string | null;
  termo: boolean;
  atletas: AtletaDoPedido[];
};

export const MODALIDADES_INSCRICAO = ['Futsal', 'Society', 'Basquete', 'Vôlei'] as const;
export const MAX_ATLETAS = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Limpa o que veio do navegador: textos aparados, sem campos estranhos e só atletas com nome. */
export function lerPedido(v: unknown): PedidoInscricao {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const campeonato = txt(o.campeonatoId, 36);
  return {
    equipe: txt(o.equipe, 60),
    modalidade: txt(o.modalidade, 30),
    categoria: txt(o.categoria, 40),
    cidade: txt(o.cidade, 60),
    responsavel: txt(o.responsavel, 80),
    documento: txt(o.documento, 20),
    telefone: soDigitos(txt(o.telefone, 30)),
    email: txt(o.email, 120).toLowerCase(),
    campeonatoId: UUID.test(campeonato) ? campeonato : null,
    termo: o.termo === true,
    atletas: (Array.isArray(o.atletas) ? o.atletas : [])
      .slice(0, MAX_ATLETAS)
      .map((a: Record<string, unknown> | null) => ({ nome: txt(a?.nome, 80), camisa: txt(a?.camisa, 3), posicao: txt(a?.posicao, 30), documento: txt(a?.documento, 20) }))
      .filter((a) => a.nome),
  };
}

/** Lista do que falta para enviar (vazia quando está tudo certo). */
export function faltasDoPedido(p: PedidoInscricao): string[] {
  const f: string[] = [];
  if (p.equipe.length < 2) f.push('Informe o nome da equipe.');
  if (!(MODALIDADES_INSCRICAO as readonly string[]).includes(p.modalidade)) f.push('Escolha a modalidade.');
  if (!p.categoria) f.push('Informe a categoria.');
  if (!p.cidade) f.push('Informe a cidade.');
  if (p.responsavel.length < 3) f.push('Informe o nome do responsável.');
  if (!cpfValido(p.documento)) f.push('O CPF do responsável não é válido. Confira os números.');
  if (p.telefone.length < 10 || p.telefone.length > 13) f.push('Informe o WhatsApp do responsável com DDD.');
  if (p.email && !/^\S+@\S+\.\S+$/.test(p.email)) f.push('O e-mail não é válido.');
  if (!p.atletas.length) f.push('Informe pelo menos um atleta.');
  p.atletas.forEach((a) => {
    if (a.documento && soDigitos(a.documento).length === 11 && !cpfValido(a.documento)) f.push(`O CPF de ${a.nome} não é válido.`);
  });
  if (!p.termo) f.push('É preciso aceitar o termo de responsabilidade e imagem.');
  return f;
}

/** Aviso para o WhatsApp da Arena: sem CPF, porque os dados já estão no painel. */
export function avisoWhatsApp(p: PedidoInscricao): string {
  return `Olá! Enviei pelo site a inscrição da equipe ${p.equipe} (${p.modalidade}, ${p.categoria}), com ${p.atletas.length} atleta(s). Responsável: ${p.responsavel}.`;
}
