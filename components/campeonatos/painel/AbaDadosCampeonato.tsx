'use client';

import { useState, type ChangeEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useModalidades } from '@/lib/midia/useModalidades';
import { EscudoCampeonato } from '@/components/campeonatos/EscudoCampeonato';
import { MolduraDaArte } from '@/components/campeonatos/CartaoCampeonato';
import { reduzirImagem } from '@/lib/ui/imagem';
import { EnquadrarImagem } from './EnquadrarImagem';
import { enviarCapa, enviarEscudo, tirarCapa } from './api';
import { CAMPO, ROTULO } from './estilos';

type Campeonato = { id: string; nome: string; ano: number; categoria: string | null; modalidade: string | null; status: string; logo_url: string | null; capa_url: string | null };

const LIMITE_ARTE = 5 * 1024 * 1024;

const SITUACOES: [string, string][] = [
  ['em_andamento', 'Em andamento'],
  ['fase_grupos', 'Fase de grupos'],
  ['mata_mata', 'Mata-mata'],
  ['finalizado', 'Encerrado'],
  ['cancelado', 'Cancelado'],
];

/** Aba Dados e escudo do campeonato. */
export function AbaDadosCampeonato({ campeonato, onMudou }: { campeonato: Campeonato; onMudou: () => void }) {
  const modalidades = useModalidades();
  const [f, setF] = useState({ nome: campeonato.nome, ano: campeonato.ano, categoria: campeonato.categoria ?? '', modalidade: campeonato.modalidade ?? '', status: campeonato.status });
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [logo, setLogo] = useState(campeonato.logo_url);
  const [capa, setCapa] = useState(campeonato.capa_url);
  const [enviandoCapa, setEnviandoCapa] = useState(false);
  const [msg, setMsg] = useState('');

  async function salvar() {
    setMsg('');
    if (!f.nome.trim()) return setMsg('Informe o nome do campeonato.');
    const { error } = await createClient()
      .from('campeonatos')
      .update({ nome: f.nome.trim(), ano: f.ano, categoria: f.categoria.trim() || null, modalidade: f.modalidade || null, status: f.status })
      .eq('id', campeonato.id);
    setMsg(error ? `Não consegui salvar: ${error.message}` : 'Dados salvos.');
    if (!error) onMudou();
  }

  async function usarEscudo(png: Blob) {
    const r = await enviarEscudo('campeonatos', campeonato.id, png);
    setArquivo(null);
    if (!r.ok) return setMsg(r.erro);
    setLogo(r.url);
    setMsg('Escudo atualizado.');
    onMudou();
  }

  async function escolherCapa(e: ChangeEvent<HTMLInputElement>) {
    const campo = e.currentTarget;
    const arq = campo.files?.[0];
    if (!arq) return;
    setMsg('');
    if (!arq.type.startsWith('image/') || arq.size > LIMITE_ARTE) {
      campo.value = '';
      return setMsg('A arte precisa ser uma imagem de até 5 MB.');
    }
    setEnviandoCapa(true);
    try {
      const r = await enviarCapa(campeonato.id, await reduzirImagem(arq, 1200));
      if (!r.ok) return setMsg(r.erro);
      setCapa(r.url);
      setMsg('Arte atualizada.');
      onMudou();
    } catch {
      setMsg('Não consegui preparar a imagem. Tente outra.');
    } finally {
      setEnviandoCapa(false);
      campo.value = '';
    }
  }

  async function removerCapa() {
    setMsg('');
    const r = await tirarCapa(campeonato.id);
    if (!r.ok) return setMsg(r.erro);
    setCapa(null);
    setMsg('Arte retirada.');
    onMudou();
  }

  return (
    <div className="grid gap-4">
      <label className={ROTULO}>
        Nome do campeonato
        <input className={CAMPO} value={f.nome} maxLength={80} onChange={(e) => setF({ ...f, nome: e.target.value })} />
      </label>
      <div className="grid gap-4 sm:grid-cols-4">
        <label className={ROTULO}>
          Ano
          <input type="number" className={CAMPO} value={f.ano} onChange={(e) => setF({ ...f, ano: Number(e.target.value) || f.ano })} />
        </label>
        <label className={ROTULO}>
          Categoria
          <input className={CAMPO} value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} />
        </label>
        <label className={ROTULO}>
          Modalidade
          <select className={CAMPO} value={f.modalidade} onChange={(e) => setF({ ...f, modalidade: e.target.value })}>
            <option value="">-</option>
            {modalidades.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        <label className={ROTULO}>
          Situação
          <select className={CAMPO} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {SITUACOES.map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="button" className="btn-forte w-fit" onClick={salvar}>
        Salvar dados
      </button>

      <div className="grid gap-3 border-t border-av-linha pt-4">
        <div className="flex items-center gap-4">
          <EscudoCampeonato campeonato={{ nome: f.nome, logo_url: logo }} tamanho={96} />
          <label className={ROTULO}>
            Trocar o escudo do campeonato
            <input type="file" accept="image/png,image/jpeg,image/webp" className="input-arquivo" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        {arquivo && <EnquadrarImagem key={`${arquivo.name}-${arquivo.size}-${arquivo.lastModified}`} arquivo={arquivo} onPronto={usarEscudo} textoBotao="Usar este escudo" />}
      </div>

      <div className="grid gap-3 border-t border-av-linha pt-4">
        <h3 className="font-rotulo text-sm font-bold uppercase tracking-wider text-av-branco">Arte de divulgação</h3>
        <p className="text-sm text-av-cinza">Aparece ao lado do nome na lista de campeonatos e torneios. Tamanho ideal: 1200 x 900.</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <MolduraDaArte campeonato={{ nome: f.nome, logo_url: logo, capa_url: capa }} />
          <div className="grid gap-3">
            <label className={ROTULO}>
              {capa ? 'Trocar a arte de divulgação' : 'Enviar a arte de divulgação'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="input-arquivo rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-av-vermelho disabled:cursor-wait disabled:opacity-60" disabled={enviandoCapa} onChange={escolherCapa} />
            </label>
            {enviandoCapa && <p className="text-sm text-av-cinza">Enviando a arte…</p>}
            {capa && !enviandoCapa && (
              <button type="button" className="btn-leve w-fit focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-av-vermelho active:scale-[0.98]" onClick={removerCapa}>
                Tirar a arte
              </button>
            )}
          </div>
        </div>
      </div>
      {msg && (
        <p role="status" className="text-sm text-av-amarelo">
          {msg}
        </p>
      )}
    </div>
  );
}
