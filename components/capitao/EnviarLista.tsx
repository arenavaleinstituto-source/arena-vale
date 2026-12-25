'use client';

import { useId, useRef, useState, type ChangeEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatarCpf, mascararCpf, soDigitos } from '@/lib/atletas/cpf';
import { conferirLista, lerLinhas, linhasDoTexto, type SituacaoLida } from '@/lib/atletas/lista';
import { ErroDaLista, lerArquivo, TIPOS_DE_LISTA } from '@/lib/atletas/ler-arquivo';
import { MAX_ATLETAS } from '@/lib/inscricao/pedido';

type Linha = { chave: number; nome: string; cpf: string; numero: number | null; posicao: string | null; aberta: boolean; recusa: string | null };
type Aviso = { tipo: 'ok' | 'erro'; texto: string };

type Props = {
  inscricaoId: string;
  /** CPFs de quem já está no elenco deste campeonato. */
  cpfsNoElenco: string[];
  /** Chamado depois que atletas entraram, com o CPF pelo id da linha criada. */
  onEntraram: (cpfPorLinha: Record<string, string>) => Promise<void>;
};

const SITUACAO: Record<SituacaoLida, string> = {
  pronto: 'Pronto',
  'sem-nome': 'Falta o nome',
  'cpf-invalido': 'CPF inválido',
  repetido: 'Repetido na lista',
  'ja-no-time': 'Já está no elenco',
};
const ROTULO = 'grid gap-1.5 text-sm text-av-cinza';
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Aba ENVIAR LISTA: lê o arquivo (ou texto colado) no aparelho, mostra para conferir e só então inscreve todos. */
export function EnviarLista({ inscricaoId, cpfsNoElenco, onEntraram }: Props) {
  const id = useId();
  const arquivoRef = useRef<HTMLInputElement>(null);
  const [colado, setColado] = useState('');
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [lendo, setLendo] = useState(false);
  const [enviando, setEnviando] = useState<{ feitos: number; total: number } | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const situacoes = conferirLista(linhas, cpfsNoElenco);
  const prontos = linhas.filter((l, i) => situacoes[i] === 'pronto');
  const faltam = linhas.length - prontos.length;

  function mostrar(celulas: string[][]) {
    const lidos = lerLinhas(celulas);
    if (lidos.length === 0) throw new ErroDaLista('Não achei nenhum atleta. A lista precisa ter o nome e o CPF de cada um.');
    const s = conferirLista(lidos, cpfsNoElenco);
    setLinhas(lidos.map((a, i) => ({ ...a, chave: i, aberta: s[i] === 'sem-nome' || s[i] === 'cpf-invalido', recusa: null })));
  }

  async function ler(pegar: () => string[][] | Promise<string[][]>) {
    setAviso(null);
    setLinhas([]);
    setLendo(true);
    try {
      mostrar(await pegar());
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof ErroDaLista ? e.message : 'Não consegui ler a lista. Tente de novo.' });
    } finally {
      setLendo(false);
    }
  }

  function escolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    if (arquivo) void ler(() => lerArquivo(arquivo));
  }

  function limpar() {
    setLinhas([]);
    setColado('');
    if (arquivoRef.current) arquivoRef.current.value = '';
  }

  const mudar = (chave: number, parte: Partial<Linha>) => setLinhas((l) => l.map((x) => (x.chave === chave ? { ...x, recusa: null, ...parte } : x)));

  async function colocar() {
    setAviso(null);
    const sb = createClient();
    const entraram: Record<string, string> = {};
    const chaves = new Set<number>();
    const recusas = new Map<number, string>();
    for (const [i, a] of prontos.entries()) {
      setEnviando({ feitos: i, total: prontos.length });
      const cpf = soDigitos(a.cpf);
      try {
        const { data, error } = await sb.rpc('inscrever_atleta', { p_inscricao: inscricaoId, p_cpf: cpf, p_nome: a.nome.trim(), p_posicao: a.posicao, p_numero: a.numero, p_foto_url: null });
        if (error) recusas.set(a.chave, error.message);
        else {
          entraram[String(data)] = cpf;
          chaves.add(a.chave);
        }
      } catch {
        recusas.set(a.chave, 'A conexão falhou. Tente de novo.');
      }
    }
    const sobraram = linhas.filter((l) => !chaves.has(l.chave)).map((l) => ({ ...l, recusa: recusas.get(l.chave) ?? l.recusa }));
    try {
      if (chaves.size) await onEntraram(entraram);
    } finally {
      setEnviando(null);
    }
    if (sobraram.length) setLinhas(sobraram);
    else limpar();
    const n = chaves.size;
    const entrou = n ? `${plural(n, 'atleta entrou', 'atletas entraram')} no elenco.` : 'Nenhum atleta entrou.';
    setAviso({ tipo: recusas.size ? 'erro' : 'ok', texto: sobraram.length ? `${entrou} ${plural(sobraram.length, 'ficou', 'ficaram')} na lista abaixo, com o motivo.` : entrou });
  }

  const ocupado = lendo || enviando !== null;
  const passou = prontos.length > MAX_ATLETAS;

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <p className="text-av-cinza">Envie o arquivo com o nome completo e o CPF de cada atleta. Você confere tudo antes de entrar no elenco.</p>
        <a href="/modelo-lista-de-atletas.xlsx" download className="btn-leve w-fit">
          Baixar modelo
        </a>
      </div>
      <label htmlFor={`${id}-arquivo`} className={ROTULO}>
        Arquivo da lista (Excel, Word, PDF ou texto)
        <input id={`${id}-arquivo`} ref={arquivoRef} type="file" accept={TIPOS_DE_LISTA} disabled={ocupado} onChange={escolher} className="input-arquivo" />
      </label>
      <div className="grid gap-3">
        <label htmlFor={`${id}-texto`} className={ROTULO}>
          Ou cole a lista aqui
          <textarea
            id={`${id}-texto`}
            rows={4}
            value={colado}
            disabled={ocupado}
            onChange={(e) => setColado(e.target.value)}
            placeholder={'João da Silva - 000.000.000-00\nAna Souza - 000.000.000-00'}
            className="input resize-y"
          />
        </label>
        <button type="button" disabled={ocupado || !colado.trim()} onClick={() => void ler(() => linhasDoTexto(colado))} className="btn-leve w-fit disabled:opacity-50">
          Ler lista colada
        </button>
      </div>
      <p className="text-xs text-av-cinza">
        A lista é lida no seu aparelho e o arquivo não fica guardado no site. O CPF completo fica protegido: só a coordenação e você têm acesso. CPF já cadastrado mantém o nome que está no site.
      </p>
      {lendo && <p role="status">Lendo a lista...</p>}
      {aviso && (
        <p role={aviso.tipo === 'erro' ? 'alert' : 'status'} className={`text-sm ${aviso.tipo === 'erro' ? 'text-av-vermelho-claro' : 'text-av-branco'}`}>
          {aviso.texto}
        </p>
      )}

      {linhas.length > 0 && (
        <section aria-label="Atletas lidos" className="grid gap-3 border-t border-av-linha pt-5">
          <h3 className="font-display text-xl font-extrabold uppercase">{plural(linhas.length, 'atleta lido', 'atletas lidos')}</h3>
          <p className="text-sm text-av-cinza">
            {plural(prontos.length, 'pronto', 'prontos')}
            {faltam > 0 && ` · ${faltam} para corrigir ou tirar`}
          </p>
          <ul className="grid gap-3">
            {linhas.map((l, i) => {
              const quem = l.nome || `atleta ${i + 1}`;
              const pronto = situacoes[i] === 'pronto' && !l.recusa;
              return (
                <li key={l.chave} className="grid gap-3 rounded-2xl border border-av-linha bg-av-grafite-2 p-3">
                  {l.aberta && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label htmlFor={`${id}-n${l.chave}`} className={ROTULO}>
                        Nome completo
                        <input id={`${id}-n${l.chave}`} value={l.nome} disabled={ocupado} onChange={(e) => mudar(l.chave, { nome: e.target.value })} className="input" />
                      </label>
                      <label htmlFor={`${id}-c${l.chave}`} className={ROTULO}>
                        CPF do atleta
                        <input
                          id={`${id}-c${l.chave}`}
                          inputMode="numeric"
                          value={l.cpf}
                          disabled={ocupado}
                          placeholder="000.000.000-00"
                          onChange={(e) => mudar(l.chave, { cpf: formatarCpf(e.target.value) })}
                          className="input"
                        />
                      </label>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-48">
                      {!l.aberta && (
                        <>
                          <strong className="block break-words">{l.nome || 'Sem nome'}</strong>
                          <small className="block text-av-cinza">
                            CPF {mascararCpf(l.cpf)}
                            {l.numero != null && ` · Camisa ${l.numero}`}
                            {l.posicao && ` · ${l.posicao}`}
                          </small>
                        </>
                      )}
                      <small className={`block font-bold ${l.recusa ? '' : 'font-rotulo uppercase tracking-wider'} ${pronto ? 'text-emerald-300' : 'text-av-vermelho-claro'}`}>
                        {l.recusa ?? (l.cpf.trim() ? SITUACAO[situacoes[i]] : 'Falta o CPF')}
                      </small>
                    </div>
                    <div className="flex gap-2">
                      {!l.aberta && (
                        <button type="button" disabled={ocupado} aria-label={`Corrigir ${quem}`} onClick={() => mudar(l.chave, { aberta: true })} className="btn-leve !px-3 !py-2 !text-xs disabled:opacity-50">
                          Corrigir
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={ocupado}
                        aria-label={`Tirar ${quem} da lista`}
                        onClick={() => setLinhas((x) => x.filter((y) => y.chave !== l.chave))}
                        className="btn-leve !px-3 !py-2 !text-xs disabled:opacity-50"
                      >
                        Tirar
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {passou && (
            <p role="alert" className="text-sm text-av-vermelho-claro">
              São no máximo {MAX_ATLETAS} atletas por lista. Tire {prontos.length - MAX_ATLETAS} para continuar.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado || passou || prontos.length === 0} onClick={() => void colocar()} className="btn-forte disabled:opacity-50">
              {enviando ? `Colocando ${enviando.feitos + 1} de ${enviando.total}...` : `Colocar ${plural(prontos.length, 'atleta', 'atletas')} no time`}
            </button>
            <button type="button" disabled={ocupado} onClick={() => { limpar(); setAviso(null); }} className="btn-leve disabled:opacity-50">
              Descartar lista
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
