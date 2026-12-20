'use client';

import { useRef, useState, type FormEvent } from 'react';
import { formatarCpf } from '@/lib/atletas/cpf';
import { avisoWhatsApp, faltasDoPedido, lerPedido, MAX_ATLETAS, MODALIDADES_INSCRICAO, type AtletaDoPedido, type PedidoInscricao } from '@/lib/inscricao/pedido';

type Props = { whatsapp: string; campeonatos: { id: string; nome: string }[] };

const CNPJ = '40.694.741/0001-34';
const SEM_ATLETA: AtletaDoPedido = { nome: '', camisa: '', posicao: '', documento: '' };
const VAZIO = { equipe: '', modalidade: 'Futsal', categoria: '', cidade: '', responsavel: '', documento: '', telefone: '', email: '', campeonatoId: '' };

/** Formulário público de inscrição: grava no painel e, no fim, oferece avisar pelo WhatsApp. */
export function FormInscricao({ whatsapp, campeonatos }: Props) {
  const [f, setF] = useState(VAZIO);
  const [atletas, setAtletas] = useState<AtletaDoPedido[]>([SEM_ATLETA]);
  const [termo, setTermo] = useState(false);
  const [robo, setRobo] = useState('');
  const [faltas, setFaltas] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<PedidoInscricao | null>(null);
  const avisoRef = useRef<HTMLDivElement>(null);

  const muda = (k: keyof typeof VAZIO, v: string) => setF((x) => ({ ...x, [k]: v }));
  const mudaAtleta = (i: number, k: keyof AtletaDoPedido, v: string) => setAtletas((l) => l.map((a, n) => (n === i ? { ...a, [k]: v } : a)));

  function mostrar(lista: string[]) {
    setFaltas(lista);
    requestAnimationFrame(() => avisoRef.current?.focus());
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const pedido = lerPedido({ ...f, termo, atletas });
    const falta = faltasDoPedido(pedido);
    if (falta.length) return mostrar(falta);
    setFaltas([]);
    setEnviando(true);
    try {
      const r = await fetch('/api/inscricoes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...pedido, site: robo }) });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; faltas?: string[] } | null;
      if (!j?.ok) return mostrar(j?.faltas?.length ? j.faltas : ['Não consegui enviar agora. Tente de novo em alguns minutos.']);
      setEnviado(pedido);
      window.scrollTo({ top: 0 });
    } catch {
      mostrar(['Sem conexão. Confira a internet e tente de novo.']);
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    return (
      <section className="quadro" role="status">
        <div className="pilulas">
          <span className="pilula cheia">Inscrição recebida</span>
        </div>
        <h2>{enviado.equipe} está na fila da coordenação</h2>
        <p>A coordenação vai conferir os dados e responder pelo WhatsApp do responsável. Se quiser, avise que você já enviou.</p>
        <div className="flex flex-wrap gap-3">
          <a className="acao" href={`https://wa.me/${whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(avisoWhatsApp(enviado))}`} target="_blank" rel="noopener noreferrer">
            Avisar pelo WhatsApp
          </a>
          <button
            type="button"
            className="acao neutra"
            onClick={() => {
              setEnviado(null);
              setF(VAZIO);
              setAtletas([SEM_ATLETA]);
              setTermo(false);
            }}
          >
            Inscrever outra equipe
          </button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="grid gap-5 sm:gap-6">
      <fieldset className="quadro">
        <h2>1. A equipe</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="campo-loja">
            Nome da equipe
            <input className="input" value={f.equipe} maxLength={60} autoComplete="organization" onChange={(e) => muda('equipe', e.target.value)} />
          </label>
          <label className="campo-loja">
            Modalidade
            <select className="input" value={f.modalidade} onChange={(e) => muda('modalidade', e.target.value)}>
              {MODALIDADES_INSCRICAO.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label className="campo-loja">
            Categoria
            <input className="input" value={f.categoria} maxLength={40} placeholder="Livre, Veteranos, Sub-17" onChange={(e) => muda('categoria', e.target.value)} />
          </label>
          <label className="campo-loja">
            Cidade
            <input className="input" value={f.cidade} maxLength={60} onChange={(e) => muda('cidade', e.target.value)} />
          </label>
          {campeonatos.length > 0 && (
            <label className="campo-loja sm:col-span-2">
              Campeonato (opcional)
              <select className="input" value={f.campeonatoId} onChange={(e) => muda('campeonatoId', e.target.value)}>
                <option value="">Ainda não sei</option>
                {campeonatos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </fieldset>

      <fieldset className="quadro">
        <h2>2. O responsável</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="campo-loja">
            Nome completo
            <input className="input" value={f.responsavel} maxLength={80} autoComplete="name" onChange={(e) => muda('responsavel', e.target.value)} />
          </label>
          <label className="campo-loja">
            CPF
            <input className="input" value={f.documento} inputMode="numeric" placeholder="000.000.000-00" onChange={(e) => muda('documento', formatarCpf(e.target.value))} />
          </label>
          <label className="campo-loja">
            WhatsApp com DDD
            <input className="input" value={f.telefone} inputMode="tel" autoComplete="tel" maxLength={20} placeholder="47 90000-0000" onChange={(e) => muda('telefone', e.target.value)} />
          </label>
          <label className="campo-loja">
            E-mail (opcional)
            <input className="input" type="email" value={f.email} autoComplete="email" maxLength={120} onChange={(e) => muda('email', e.target.value)} />
          </label>
        </div>
        {/* Só robô preenche: some da tela e do leitor de tela. */}
        <input type="text" name="site" value={robo} onChange={(e) => setRobo(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px" />
      </fieldset>

      <fieldset className="quadro">
        <div className="escolha-cab !mb-0">
          <h2>3. Os atletas</h2>
          <span className="pilula contorno">{atletas.length === 1 ? '1 atleta' : `${atletas.length} atletas`}</span>
        </div>
        <ol className="grid gap-3">
          {atletas.map((a, i) => (
            <li key={i} className="grid grid-cols-2 items-end gap-3 rounded-2xl border border-[#262633] bg-[#0b0b10] p-4 lg:grid-cols-[2fr_6rem_1fr_1.2fr_auto]">
              <label className="campo-loja col-span-2 lg:col-span-1">
                Atleta {i + 1}
                <input className="input" value={a.nome} maxLength={80} placeholder="Nome completo" onChange={(e) => mudaAtleta(i, 'nome', e.target.value)} />
              </label>
              <label className="campo-loja">
                Camisa
                <input className="input" value={a.camisa} inputMode="numeric" maxLength={3} onChange={(e) => mudaAtleta(i, 'camisa', e.target.value.replace(/\D/g, ''))} />
              </label>
              <label className="campo-loja">
                Posição
                <input className="input" value={a.posicao} maxLength={30} onChange={(e) => mudaAtleta(i, 'posicao', e.target.value)} />
              </label>
              <label className="campo-loja">
                CPF ou RG
                <input className="input" value={a.documento} maxLength={20} onChange={(e) => mudaAtleta(i, 'documento', e.target.value)} />
              </label>
              <button
                type="button"
                className="acao neutra !min-h-[52px] !px-4 !text-sm disabled:opacity-40"
                disabled={atletas.length === 1}
                aria-label={`Tirar o atleta ${i + 1}`}
                onClick={() => setAtletas((l) => l.filter((_, n) => n !== i))}
              >
                Tirar
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="acao neutra justify-self-start disabled:opacity-40" disabled={atletas.length >= MAX_ATLETAS} onClick={() => setAtletas((l) => [...l, SEM_ATLETA])}>
          + Adicionar atleta
        </button>
      </fieldset>

      <fieldset className="quadro">
        <h2>4. Termo de responsabilidade e uso de imagem</h2>
        <div tabIndex={0} role="region" aria-label="Texto do termo" className="grid max-h-60 gap-3 overflow-y-auto rounded-2xl border border-[#262633] bg-[#0b0b10] p-4 text-sm leading-relaxed text-[#b9b9c3]">
          <span>
            <strong>1. DECLARAÇÃO DE RESPONSABILIDADE:</strong> Na qualidade de representante, capitão ou dirigente da agremiação acima qualificada, declaro sob as penas da lei que todas as
            informações e dados dos atletas aqui inseridos são verídicos e de minha inteira responsabilidade perante a entidade mantenedora ARENA VALE (inscrita sob o CNPJ {CNPJ}).
          </span>
          <span>
            <strong>2. AUTORIZAÇÃO DE DIREITO DE IMAGEM E VOZ:</strong> Declaro que possuo a expressa e prévia anuência de todos os atletas e membros inscritos (bem como dos respectivos
            responsáveis legais, no caso de atletas menores de idade) para que as suas imagens, nomes, vozes e desempenhos esportivos sejam captados, fotografados, filmados, reproduzidos e
            transmitidos ao vivo ou gravados pela plataforma ARENA VALE e seus canais multimídia (website, YouTube, redes sociais e parceiros institucionais).
          </span>
          <span>
            <strong>3. FINALIDADE E GRATUIDADE:</strong> A cessão e divulgação destas imagens é concedida a título gratuito, em âmbito universal, para fins informativos, esportivos, de
            entretenimento, divulgação institucional dos campeonatos e valorização dos atletas em destaque.
          </span>
          <span>
            <strong>4. ISENÇÃO:</strong> Isento a plataforma Arena Vale (CNPJ {CNPJ}), seus gestores, moderadores, entidades parceiras e patrocinadores de qualquer encargo financeiro ou
            responsabilidade judicial/extrajudicial oriunda do uso legítimo das imagens e dados fornecidos neste formulário.
          </span>
        </div>
        <label className="flex items-start gap-3 text-sm leading-normal">
          <input type="checkbox" checked={termo} onChange={(e) => setTermo(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#e50914]" />
          Li e concordo com os termos acima. Tenho autorização de todos os atletas desta lista para o uso e a divulgação das imagens deles pela Arena Vale (CNPJ {CNPJ}).
        </label>
        {faltas.length > 0 && (
          <div ref={avisoRef} tabIndex={-1} role="alert" className="grid gap-1 rounded-2xl border border-av-vermelho/50 bg-av-vermelho/10 px-4 py-3 text-sm text-av-vermelho-claro outline-none">
            {faltas.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
        )}
        <button type="submit" className="acao disabled:opacity-60" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Enviar inscrição'}
        </button>
      </fieldset>
    </form>
  );
}
