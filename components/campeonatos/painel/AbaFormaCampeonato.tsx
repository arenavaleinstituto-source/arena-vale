'use client';

import { useState } from 'react';
import type { FormaDisputa, Regulamento } from '@/lib/campeonatos/tipos';
import { EditorFormaDisputa } from './EditorFormaDisputa';
import { MontagemManual, montagemParaGerar } from './MontagemManual';
import { gerarJogos } from './api';
import { createClient } from '@/lib/supabase/client';
import { validarRegulamento } from '@/lib/campeonatos/regulamento';
import { precisaDeSorteio } from '@/lib/campeonatos/sorteio';

type Props = {
  campeonatoId: string;
  regulamento: Regulamento;
  times: { id: string; nome: string }[];
  temJogos: boolean;
  /** Há resultado: o tipo da forma de disputa fica travado (as fases futuras ainda podem mudar). */
  travada: boolean;
  onMudou: () => void;
  /** Forma com sorteio e ainda sem jogos: depois de salvar, o organizador vai para a aba Sorteio. */
  onIrParaSorteio: () => void;
};

/** Aba Forma de disputa: muda as opções e recria os jogos que ainda não foram disputados. */
export function AbaFormaCampeonato({ campeonatoId, regulamento, times, temJogos, travada, onMudou, onIrParaSorteio }: Props) {
  const [forma, setForma] = useState<FormaDisputa>(regulamento.forma);
  const [grupos, setGrupos] = useState<Record<string, string[]>>({});
  const [sementes, setSementes] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; textos: string[] } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Grupos ou chave sorteados ainda sem jogos: quem fecha as chaves é o sorteador, não este botão.
  const vaiSortear = precisaDeSorteio(forma) && !temJogos;

  async function salvarParaSortear() {
    setMsg(null);
    const novo = { ...regulamento, formato_antigo: false, forma };
    const erro = validarRegulamento(novo);
    if (erro) return setMsg({ tipo: 'erro', textos: [erro] });
    setOcupado(true);
    const { error } = await createClient().from('campeonatos').update({ regulamento: novo }).eq('id', campeonatoId);
    setOcupado(false);
    if (error) return setMsg({ tipo: 'erro', textos: [`Não consegui salvar: ${error.message}`] });
    onMudou();
    onIrParaSorteio();
  }

  async function salvar() {
    if (vaiSortear) return salvarParaSortear();
    setMsg(null);
    const pergunta = temJogos ? 'Recriar os jogos que ainda não foram disputados?' : 'Gerar os jogos agora?';
    if (!window.confirm(pergunta)) return;
    setOcupado(true);
    const r = await gerarJogos(campeonatoId, { forma, ...montagemParaGerar(forma, times, grupos, sementes), formaMudou: forma.tipo !== regulamento.forma.tipo, simular: false });
    setOcupado(false);
    if (!r.ok) return setMsg({ tipo: 'erro', textos: [r.erro] });
    setMsg({ tipo: 'ok', textos: ['Jogos atualizados.', ...r.avisos] });
    onMudou();
  }

  return (
    <div className="grid gap-4">
      <EditorFormaDisputa valor={forma} tipoPlacar={regulamento.tipo_placar} travada={travada} temCampanha quantosTimes={times.length} sugerir={!temJogos} onChange={setForma} />
      {!precisaDeSorteio(forma) && <MontagemManual forma={forma} times={times} grupos={grupos} sementes={sementes} onGrupos={setGrupos} onSementes={setSementes} />}
      {vaiSortear && <p className="text-sm text-av-cinza">Com grupos ou chave sorteados, os jogos saem do sorteio: salve e faça o sorteio na aba Sorteio.</p>}
      <button type="button" className="btn-forte w-fit" disabled={ocupado} onClick={salvar}>
        {vaiSortear ? 'Salvar e ir para o sorteio' : 'Salvar forma de disputa'}
      </button>
      {msg && (
        <div role={msg.tipo === 'erro' ? 'alert' : 'status'} className={`grid gap-1 text-sm ${msg.tipo === 'erro' ? 'text-av-vermelho-claro' : 'text-av-amarelo'}`}>
          {msg.textos.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
      )}
    </div>
  );
}
