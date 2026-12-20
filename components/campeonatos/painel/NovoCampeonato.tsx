'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useModalidades } from '@/lib/midia/useModalidades';
import { regulamentoPadrao, tipoPlacarDaModalidade, validarRegulamento } from '@/lib/campeonatos/regulamento';
import type { FormaDisputa, JogoGerado, Regulamento, TipoEvento } from '@/lib/campeonatos/tipos';
import { MIN_TIMES } from '@/lib/campeonatos/dupla';
import { MATA_PADRAO } from '@/lib/campeonatos/sugestoes';
import { EditorFormaDisputa } from './EditorFormaDisputa';
import { EditorRegulamento } from './EditorRegulamento';
import { EnquadrarImagem } from './EnquadrarImagem';
import { ListaJogosGerados } from './ListaJogosGerados';
import { MontagemManual, montagemParaGerar } from './MontagemManual';
import { TimesDoCampeonato, type TimeInscrito } from './TimesDoCampeonato';
import { enviarEscudo, gerarJogos } from './api';
import { CAMPO, ROTULO } from './estilos';
import { GestaoModalidades } from '@/components/painel/GestaoModalidades';
import { precisaDeSorteio } from '@/lib/campeonatos/sorteio';
import { AbaSorteioCampeonato } from './AbaSorteioCampeonato';
import { SEM_PACOTE } from '@/lib/campeonatos/pacote';

const PASSOS = ['Dados e escudo', 'Times', 'Forma de disputa', 'Regulamento', 'Revisar e gerar'];
const FORMA_INICIAL: Record<TipoEvento, FormaDisputa> = {
  campeonato: { tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null },
  torneio: { tipo: 'dupla_eliminacao', desempate: MATA_PADRAO.desempate, sets_melhor_de: MATA_PADRAO.sets_melhor_de, recompra: null },
};

/** Assistente de criação em 5 passos. O campeonato é criado no fim do passo 1 e nasce escondido. */
/** `gerirModalidades`: a coordenação cria ou esconde modalidades ali mesmo, na etapa 1. `tipo`: torneio já nasce com a dupla eliminação. */
/** `organiza`: sem o pacote Organização (moderador; o evento nasce sem ele), pula a forma de disputa e a geração: fica em 3 passos. */
export function NovoCampeonato({ onCriado, gerirModalidades = false, tipo = 'campeonato', organiza = true }: { onCriado: (id: string) => void; gerirModalidades?: boolean; tipo?: TipoEvento; organiza?: boolean }) {
  const palavra = tipo === 'torneio' ? 'torneio' : 'campeonato';
  const minimo = tipo === 'torneio' ? MIN_TIMES : 2;
  const sb = createClient();
  const modalidades = useModalidades();
  const [passo, setPasso] = useState(1);
  // Números dos passos que valem (sem o pacote: 1, 2 e 4).
  const passos = organiza ? [1, 2, 3, 4, 5] : [1, 2, 4];
  const ultimo = passos[passos.length - 1];
  const vizinho = (p: number, lado: 1 | -1) => passos[Math.min(passos.length - 1, Math.max(0, passos.indexOf(p) + lado))];
  const [vendoModalidades, setVendoModalidades] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [dados, setDados] = useState({ nome: '', ano: new Date().getFullYear(), modalidade: '', categoria: '' });
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [escudo, setEscudo] = useState<Blob | null>(null);
  const [times, setTimes] = useState<TimeInscrito[]>([]);
  const [forma, setForma] = useState<FormaDisputa>(FORMA_INICIAL[tipo]);
  const [grupos, setGrupos] = useState<Record<string, string[]>>({});
  const [sementes, setSementes] = useState<string[]>([]);
  const [regulamento, setRegulamento] = useState<Regulamento | null>(null);
  const [previa, setPrevia] = useState<JogoGerado[] | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // Grupos ou chave sorteados: no passo 5 os jogos saem do sorteador, não da prévia.
  const [sorteado, setSorteado] = useState(false);
  const comSorteio = precisaDeSorteio(forma);

  // Uma semente por assistente: a prévia revisada e a geração para valer fazem o mesmo sorteio.
  const [semente] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const montagem = () => ({ ...montagemParaGerar(forma, times, grupos, sementes), semente });

  async function simular(campId: string) {
    setPrevia(null);
    const r = await gerarJogos(campId, { forma, ...montagem(), simular: true });
    if (!r.ok) return setMsg(r.erro);
    setPrevia(r.jogos);
    setAvisos(r.avisos);
  }

  async function continuar() {
    setMsg('');
    setOcupado(true);
    try {
      if (passo === 1) {
        if (!dados.nome.trim()) return setMsg(`Informe o nome do ${palavra}.`);
        let campId = id;
        if (!campId) {
          const { data, error } = await sb.rpc('criar_campeonato', {
            p_nome: dados.nome.trim(),
            p_ano: dados.ano,
            p_modalidade: dados.modalidade || null,
            p_categoria: dados.categoria.trim() || null,
            p_tipo: tipo,
          });
          if (error || !data) return setMsg(error?.message ?? `Não consegui criar o ${palavra}.`);
          campId = String(data);
          setId(campId);
        } else {
          const { error } = await sb.from('campeonatos').update({ nome: dados.nome.trim(), ano: dados.ano, modalidade: dados.modalidade || null, categoria: dados.categoria.trim() || null }).eq('id', campId);
          if (error) return setMsg(`Não consegui salvar: ${error.message}`);
        }
        if (escudo) {
          const r = await enviarEscudo('campeonatos', campId, escudo);
          if (!r.ok) setMsg(`${palavra === 'torneio' ? 'Torneio criado' : 'Campeonato criado'}, mas o escudo não foi: ${r.erro}`);
        }
      }
      if (passo === 2 && times.length < minimo) return setMsg(`Inscreva pelo menos ${minimo} times.`);
      if (passo === 3 || (passo === 2 && !organiza)) {
        setRegulamento((r) => ({ ...(r ?? regulamentoPadrao(tipoPlacarDaModalidade(dados.modalidade || null), forma)), forma }));
      }
      if (passo === 4 && regulamento && id) {
        const erro = validarRegulamento(regulamento);
        if (erro) return setMsg(erro);
        const { error } = await sb.from('campeonatos').update({ regulamento }).eq('id', id);
        if (error) return setMsg(`Não consegui salvar o regulamento: ${error.message}`);
        if (!organiza) return onCriado(id);
        setPasso(5);
        if (!comSorteio) await simular(id);
        return;
      }
      setPasso((p) => vizinho(p, 1));
    } finally {
      setOcupado(false);
    }
  }

  async function gerarParaValer() {
    if (!id) return;
    setMsg('');
    setOcupado(true);
    const r = await gerarJogos(id, { forma, ...montagem(), simular: false });
    setOcupado(false);
    if (!r.ok) return setMsg(r.erro);
    onCriado(id);
  }

  const nomes = Object.fromEntries(times.map((t) => [t.id, t.nome]));

  return (
    <div className="grid gap-5">
      <ol className="flex flex-wrap gap-2" aria-label="Passos">
        {passos.map((n, i) => (
          <li key={n} aria-current={passo === n ? 'step' : undefined} className={`rounded-full px-3 py-1 font-rotulo text-xs font-bold uppercase tracking-wider ${passo === n ? 'bg-av-vermelho text-white' : passo > n ? 'border border-av-vermelho/50 text-av-branco' : 'border border-av-linha text-av-cinza'}`}>
            {i + 1}. {PASSOS[n - 1]}
          </li>
        ))}
      </ol>

      {passo === 1 && (
        <div className="grid gap-4">
          <label className={ROTULO}>
            Nome do {palavra}
            <input className={CAMPO} value={dados.nome} maxLength={80} onChange={(e) => setDados({ ...dados, nome: e.target.value })} />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={ROTULO}>
              Modalidade
              <select className={CAMPO} value={dados.modalidade} onChange={(e) => setDados({ ...dados, modalidade: e.target.value })}>
                <option value="">Escolha</option>
                {modalidades.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className={ROTULO}>
              Ano
              <input type="number" className={CAMPO} value={dados.ano} onChange={(e) => setDados({ ...dados, ano: Number(e.target.value) || dados.ano })} />
            </label>
            <label className={ROTULO}>
              Categoria (opcional)
              <input className={CAMPO} value={dados.categoria} placeholder="Ex.: Sub-17" onChange={(e) => setDados({ ...dados, categoria: e.target.value })} />
            </label>
          </div>
          {gerirModalidades && (
            <div className="grid gap-3">
              <button type="button" className="btn-leve w-fit" onClick={() => setVendoModalidades((v) => !v)}>
                {vendoModalidades ? 'Fechar modalidades' : 'Gerenciar modalidades'}
              </button>
              {vendoModalidades && <GestaoModalidades />}
            </div>
          )}
          <label className={ROTULO}>
            Escudo do {palavra} (opcional)
            <input type="file" accept="image/png,image/jpeg,image/webp" className="input-arquivo" onChange={(e) => (setArquivo(e.target.files?.[0] ?? null), setEscudo(null))} />
          </label>
          {arquivo && !escudo && <EnquadrarImagem key={`${arquivo.name}-${arquivo.size}-${arquivo.lastModified}`} arquivo={arquivo} onPronto={setEscudo} />}
          {escudo && <p className="text-sm text-av-branco">Escudo pronto ✓</p>}
        </div>
      )}

      {passo === 2 && id && <TimesDoCampeonato campeonatoId={id} inscritos={times} onMudou={setTimes} />}

      {passo === 3 && (
        <div className="grid gap-4">
          <EditorFormaDisputa valor={forma} tipoPlacar={tipoPlacarDaModalidade(dados.modalidade || null)} travada={false} temCampanha quantosTimes={times.length} onChange={setForma} />
          {!comSorteio && <MontagemManual forma={forma} times={times} grupos={grupos} sementes={sementes} onGrupos={setGrupos} onSementes={setSementes} />}
        </div>
      )}

      {passo === 4 && regulamento && <EditorRegulamento valor={regulamento} onChange={setRegulamento} />}
      {passo === 4 && !organiza && <p className="text-sm text-av-cinza">{SEM_PACOTE} Ao concluir, a ARENA VALE monta os jogos do seu {palavra}.</p>}

      {passo === 5 && comSorteio && id && regulamento && (
        <AbaSorteioCampeonato
          campeonato={{ id, visivel: false, regulamento, ordem_sorteio: {} }}
          times={times}
          temJogos={false}
          travada={false}
          ehCoordenacao={false}
          onMudou={() => setSorteado(true)}
          onIrParaForma={() => setPasso(3)}
        />
      )}

      {passo === 5 && !comSorteio && (
        <div className="grid gap-3">
          <p className="text-sm text-av-cinza">Confira os jogos antes de gerar. Datas, horários e locais ficam “a definir” e você preenche depois.</p>
          {previa ? <ListaJogosGerados jogos={previa} nomes={nomes} /> : !msg && <p className="text-av-cinza">Montando os jogos…</p>}
          {avisos.map((a) => (
            <p key={a} className="text-sm text-av-amarelo">
              {a}
            </p>
          ))}
        </div>
      )}

      {msg && (
        <p role="alert" className="text-sm text-av-vermelho-claro">
          {msg}
        </p>
      )}

      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="btn-leve" disabled={passo === 1 || ocupado || sorteado} onClick={() => (setMsg(''), setPasso((p) => vizinho(p, -1)))}>
          Voltar
        </button>
        {passo < ultimo ? (
          <button type="button" className="btn-forte" disabled={ocupado} onClick={continuar}>
            Continuar
          </button>
        ) : !organiza ? (
          <button type="button" className="btn-forte" disabled={ocupado} onClick={continuar}>
            Concluir
          </button>
        ) : comSorteio ? (
          <button type="button" className={sorteado ? 'btn-forte' : 'btn-leve'} disabled={ocupado} onClick={() => id && onCriado(id)}>
            {sorteado ? 'Concluir' : 'Sortear depois'}
          </button>
        ) : (
          <button type="button" className="btn-forte" disabled={ocupado || !previa} onClick={gerarParaValer}>
            Gerar os jogos
          </button>
        )}
      </div>
    </div>
  );
}
