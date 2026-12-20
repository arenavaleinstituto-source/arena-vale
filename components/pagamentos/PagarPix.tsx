'use client';

import { useState } from 'react';

type Props = { id: string; codigo: string; qr: string; recebedor: string; informada: boolean };

/** QR Code, Pix copia e cola e o aviso "Já paguei" (quem confirma é a coordenação). */
export function PagarPix({ id, codigo, qr, recebedor, informada }: Props) {
  const [avisou, setAvisou] = useState(informada);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function copiar() {
    setErro('');
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
    } catch {
      setErro('Não consegui copiar sozinho. Toque no código, selecione tudo e copie.');
    }
  }

  async function jaPaguei() {
    setErro('');
    setEnviando(true);
    const r = await fetch(`/api/pagamentos/${id}`, { method: 'POST' }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { ok?: boolean } | null;
    setEnviando(false);
    if (j?.ok) setAvisou(true);
    else setErro('Não consegui avisar agora. Atualize a página e tente de novo.');
  }

  return (
    <div className="grid gap-5">
      {/* O QR Code precisa de fundo branco para o aplicativo do banco ler. */}
      <div className="mx-auto w-full max-w-64 rounded-2xl bg-white p-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG gerado no servidor */}
        <img src={qr} alt="QR Code do Pix" width={232} height={232} className="block h-auto w-full" />
      </div>
      <p className="text-center !text-sm">
        Abra o aplicativo do seu banco, escolha Pix e leia o QR Code. Confira se quem recebe é <strong className="text-av-branco">{recebedor}</strong>.
      </p>
      <label className="campo-loja">
        Pix copia e cola
        <textarea readOnly rows={4} value={codigo} onFocus={(e) => e.currentTarget.select()} className="input resize-none break-all !text-sm" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" className="acao" onClick={() => void copiar()}>
          {copiado ? 'Código copiado' : 'Copiar código'}
        </button>
        <button type="button" className="acao neutra disabled:opacity-60" disabled={avisou || enviando} onClick={() => void jaPaguei()}>
          {avisou ? 'Aviso enviado' : 'Já paguei'}
        </button>
      </div>
      {avisou && (
        <p role="status" className="!text-sm !text-emerald-300">
          Avisamos a coordenação. A cobrança muda para &quot;Pago&quot; quando ela conferir o dinheiro no banco.
        </p>
      )}
      {erro && (
        <p role="alert" className="!text-sm !text-av-vermelho-claro">
          {erro}
        </p>
      )}
    </div>
  );
}
