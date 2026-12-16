'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { ICONES, IconeRede } from '@/components/IconesRedes';
import { COTAS, linkWhatsApp } from '@/lib/content/patrocinio';

/** Escolha da cota: cartões selecionáveis, benefícios da escolhida e botão que já abre o WhatsApp com o nome dela. */
export function EscolhaDaCota({ whatsapp }: { whatsapp: string }) {
  const [id, setId] = useState(COTAS[0].id);
  const cota = COTAS.find((c) => c.id === id) ?? COTAS[0];
  return (
    <>
      <fieldset className="escolha">
        <legend className="sr-only">Escolha a cota</legend>
        <div className="escolha-cab">
          <strong aria-hidden="true">Escolha a cota</strong>
          <span className="pilula contorno">{COTAS.length} opções</span>
        </div>
        {COTAS.map((c) => (
          <label key={c.id} className="opcao">
            <input type="radio" name="cota" value={c.id} checked={c.id === id} onChange={() => setId(c.id)} />
            <span className="opcao-txt">
              <b>{c.nome}</b>
              <small>{c.resumo}</small>
            </span>
            {c.destaque && <span className="pilula cheia">Destaque</span>}
          </label>
        ))}
      </fieldset>

      <div className="opcao-detalhe" aria-live="polite">
        <p>{cota.texto}</p>
        <ul>
          {cota.beneficios.map((b) => (
            <li key={b}>
              <Check aria-hidden="true" />
              {b}
            </li>
          ))}
        </ul>
      </div>

      <a
        className="av-btn forte"
        href={linkWhatsApp(whatsapp, `Olá, tenho interesse na ${cota.nome} da Arena Vale!`)}
        target="_blank"
        rel="noopener noreferrer"
      >
        <IconeRede d={ICONES.whatsapp} />
        Garantir {cota.nome}
      </a>
    </>
  );
}
