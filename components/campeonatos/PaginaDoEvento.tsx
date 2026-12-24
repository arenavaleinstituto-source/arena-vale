/** Corpo da página pública de um evento (campeonato ou torneio): usado por /campeonatos/[slug] e /torneios/[slug]. */
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { buscarCampeonatoPorSlug, buscarEventosDoCampeonato, type PaginaCampeonato } from '@/lib/campeonatos/busca';
import { regulamentoEmTexto } from '@/lib/campeonatos/texto';
import { buscarModalidades } from '@/lib/midia/modalidades-busca';
import { EscudoCampeonato } from '@/components/campeonatos/EscudoCampeonato';
import { ClassificacaoEmBarras } from '@/components/campeonatos/ClassificacaoEmBarras';
import { Chave } from '@/components/campeonatos/Chave';
import { Artilharia } from '@/components/campeonatos/Artilharia';
import { ListaJogos } from '@/components/campeonatos/ListaJogos';
import { SorteioDoCampeonato } from '@/components/campeonatos/SorteioDoCampeonato';
import { lerSorteio } from '@/lib/campeonatos/sorteio';
import { caminhoDoEvento } from '@/lib/campeonatos/caminho';
import { podioDaDupla } from '@/lib/campeonatos/dupla-andamento';
import { Podio } from '@/components/campeonatos/Podio';
import { TextoRegulamento } from '@/components/campeonatos/TextoRegulamento';
import { nomeDaForma } from '@/components/campeonatos/formatar';
import { abasDoCampeonato, chaveDoCampeonato, jogosDoCampeonato, ROTULO_ABA, tabelasDoCampeonato, type Aba } from '@/components/campeonatos/montarPagina';

/** Liberado no site → cliente público; escondido → só a equipe do campeonato, pela sessão. */
async function carregar(slug: string): Promise<{ pagina: PaginaCampeonato; previa: boolean } | null> {
  const publica = await buscarCampeonatoPorSlug(slug);
  if (publica) return { pagina: publica, previa: false };
  const daSessao = await buscarCampeonatoPorSlug(slug, await createClient());
  return daSessao ? { pagina: daSessao, previa: true } : null;
}

export type BaseDoEvento = '/campeonatos' | '/torneios';

/** Título da aba do navegador: o nome do evento, ou o tipo quando não achou. */
export async function tituloDoEvento(slug: string, base: BaseDoEvento): Promise<string> {
  const p = await buscarCampeonatoPorSlug(slug);
  return `${p ? p.campeonato.nome : base === '/torneios' ? 'Torneio' : 'Campeonato'} | ARENA VALE`;
}

/** Página pública de um campeonato ou torneio. Aberto pelo endereço do outro tipo, vai para o endereço certo. */
export async function PaginaDoEvento({ slug, aba: pedida, base }: { slug: string; aba?: string; base: BaseDoEvento }) {
  const achado = await carregar(slug);
  if (!achado) notFound();
  const { pagina: p, previa } = achado;
  const c = p.campeonato;
  const certo = caminhoDoEvento(c);
  if (!certo.startsWith(`${base}/`)) redirect(pedida ? `${certo}?aba=${encodeURIComponent(pedida)}` : certo);
  const torneio = c.tipo === 'torneio';
  const modalidades = await buscarModalidades();
  const nomeModalidade = modalidades.find((m) => m.slug === c.modalidade)?.nome ?? c.modalidade ?? '';
  const abas = abasDoCampeonato(p);
  const aba: Aba = abas.includes(pedida as Aba) ? (pedida as Aba) : abas[0];
  const eventos = aba === 'artilharia' ? await buscarEventosDoCampeonato(c.id, previa ? await createClient() : undefined) : [];

  return (
    <main className="w-full overflow-x-clip bg-av-preto text-av-branco">
      {previa && (
        <p role="status" className="bg-av-amarelo px-4 py-2 text-center font-rotulo text-sm font-bold uppercase tracking-wider text-black">
          Pré-visualização: ainda não está no site
        </p>
      )}
      <section className="topo-pagina">
        <div className="dentro">
          <EscudoCampeonato campeonato={c} tamanho={128} />
          <div className="grid justify-items-center gap-2">
            <h1>
              {c.nome}
            </h1>
            <p className="font-rotulo font-bold uppercase tracking-wider text-av-cinza">
              {[nomeModalidade, c.categoria, c.regulamento.formato_antigo ? null : nomeDaForma(c.regulamento.forma)].filter(Boolean).join(' · ')}
            </p>
            {c.fase_atual && !c.encerrado && <p className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-vermelho-claro">Fase atual: {c.fase_atual}</p>}
            {c.encerrado && <p className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-cinza">Encerrado</p>}
          </div>
        </div>
      </section>

      <nav aria-label={torneio ? 'Seções do torneio' : 'Seções do campeonato'} className="sticky top-[var(--altura-topo,64px)] z-10 border-b border-av-linha bg-av-preto/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] gap-1 overflow-x-auto px-4">
          {abas.map((a) => (
            <Link
              key={a}
              href={`${certo}?aba=${a}`}
              aria-current={a === aba ? 'page' : undefined}
              className={`whitespace-nowrap px-4 py-3 font-rotulo text-sm font-bold uppercase tracking-wider ${a === aba ? 'text-av-branco shadow-[inset_0_-2px_0_var(--vermelho)]' : 'text-av-cinza hover:text-av-branco'}`}
            >
              {ROTULO_ABA[a]}
            </Link>
          ))}
        </div>
      </nav>

      <section className="faixa">
        <div className="dentro">
          {aba === 'sorteio' && (
            <SorteioDoCampeonato campeonatoId={c.id} forma={c.regulamento.forma} sorteio={lerSorteio(p.sorteios)} gruposProntos={p.grupos} jaTemJogos={p.jogos.length > 0} times={p.times} />
          )}
          {aba === 'classificacao' && (
            <div className="grid gap-8">
              {tabelasDoCampeonato(p).map((t, i) => (
                <ClassificacaoEmBarras key={t.titulo ?? i} titulo={t.titulo} linhas={t.linhas} times={p.times} tipoPlacar={c.regulamento.tipo_placar} classificam={t.classificam} />
              ))}
            </div>
          )}
          {aba === 'chave' && <Chave fases={chaveDoCampeonato(p)} />}
          {aba === 'principal' && (
            <>
              <Podio podio={podioDaDupla(p.jogos, c.regulamento)} times={p.times} />
              <Chave fases={chaveDoCampeonato(p, 'principal')} vazio="A chave aparece depois do sorteio." />
            </>
          )}
          {aba === 'perdedores' && <Chave fases={chaveDoCampeonato(p, 'perdedores')} vazio="A chave dos perdedores aparece depois do sorteio." />}
          {aba === 'jogos' && <ListaJogos blocos={jogosDoCampeonato(p)} />}
          {aba === 'artilharia' && <Artilharia eventos={eventos} times={p.times} />}
          {aba === 'regulamento' && <TextoRegulamento secoes={regulamentoEmTexto(c.regulamento, nomeModalidade)} />}
        </div>
      </section>
    </main>
  );
}
