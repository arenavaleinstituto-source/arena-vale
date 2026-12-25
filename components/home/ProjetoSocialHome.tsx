import Link from 'next/link';
import type { ReactNode } from 'react';
import { BookOpen, HeartHandshake } from 'lucide-react';

/** Instituição da própria ARENA VALE para os projetos sociais (não é patrocinadora). */
export const INSTITUICAO_SOCIAL = {
  sigla: 'ACADESF',
  nome: 'Associação Catarinense de Desenvolvimento do Futebol',
  texto: 'É a instituição da ARENA VALE para os projetos sociais.',
};

/** Os 20 anos são fato; o resto é meta e precisa dizer que é meta até haver resultado comprovado. */
export const IMPACTO_SOCIAL = [
  { valor: '+20 anos', rotulo: 'De história da ACADESF' },
  { valor: '1.200', rotulo: 'Meta: jovens beneficiados' },
  { valor: '15', rotulo: 'Meta: comunidades atendidas' },
  { valor: '100%', rotulo: 'Meta: gratuito para os atletas' },
];

/** Objetivos, não resultados: nada disto aconteceu ainda (25/12/2026). */
export const INICIATIVAS_SOCIAIS = [
  { icone: HeartHandshake, titulo: 'Inclusão através do esporte', texto: 'Queremos abrir treinos e campeonatos gratuitos para jovens em situação de vulnerabilidade.' },
  { icone: BookOpen, titulo: 'Educação e cidadania', texto: 'Queremos unir a prática esportiva ao acompanhamento escolar e a valores como disciplina e respeito.' },
];

type Props = { whatsapp: string; resultados?: ReactNode; titulo?: 'h1' | 'h2'; id?: string; children?: ReactNode; /** Página própria: mostra o subtítulo das iniciativas. */ completo?: boolean };

/** Bloco do Projeto Social (home e página /projetosocial). `children` entra antes do apoio. */
export function ProjetoSocialHome({ whatsapp, resultados, titulo = 'h2', id = 'projetosocial', children, completo = false }: Props) {
  const Titulo = titulo;
  const Subtitulo = titulo === 'h1' ? 'h2' : 'h3';
  const apoiar = `https://wa.me/${whatsapp}?text=${encodeURIComponent('Olá! Quero apoiar o Projeto Social da ARENA VALE.')}`;
  return (
    <section className="faixa social" id={id}>
      <div className="dentro">
        <div className="intro">
          <Titulo>Projeto Social ARENA VALE</Titulo>
          <p>O esporte como ferramenta de transformação social, apoio à formação de jovens talentos e integração comunitária no Vale.</p>
        </div>
        <div className="instituicao">
          <Subtitulo>{INSTITUICAO_SOCIAL.sigla}</Subtitulo>
          <b>{INSTITUICAO_SOCIAL.nome}</b>
          <p>{INSTITUICAO_SOCIAL.texto}</p>
        </div>
        <div className="impacto">
          {IMPACTO_SOCIAL.map((i) => (
            <div key={i.rotulo}>
              <b>{i.valor}</b>
              <span>{i.rotulo}</span>
            </div>
          ))}
        </div>
        {completo && (
          <div className="cab">
            <div>
              <h2>Nossos objetivos</h2>
              <p>O que queremos levar para a comunidade.</p>
            </div>
          </div>
        )}
        <div className="iniciativas">
          {INICIATIVAS_SOCIAIS.map((i) => (
            <div className="ini" key={i.titulo}>
              <span className="ic" aria-hidden="true">
                <i.icone aria-hidden="true" strokeWidth={1.75} />
              </span>
              <h3>{i.titulo}</h3>
              <p>{i.texto}</p>
            </div>
          ))}
        </div>
        {resultados}
        {children}
        <div className="apoio">
          <h3>Quer apoiar o nosso projeto social?</h3>
          <p>Junte-se a nós como parceiro ou patrocinador e ajude a expandir o acesso ao esporte para mais crianças e atletas da região.</p>
          <div className="botoes">
            <a href={apoiar} className="av-btn forte" target="_blank" rel="noopener noreferrer">
              Apoiar o projeto social
            </a>
            <Link href="/patrocinio" className="av-btn forte">
              Conhecer cotas de patrocínio
            </Link>
            <Link href="/inscricao" className="av-btn forte">
              Inscrever criança / atleta
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
