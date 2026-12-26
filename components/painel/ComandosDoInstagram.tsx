'use client';

import { useState } from 'react';

const COMANDOS = [
  { texto: '/postar-instagram', para: 'Escolher as notícias e postar no Story, no feed ou no Facebook.' },
  { texto: '/postar-instagram ensaio', para: 'Treinar. Não posta nada.' },
];

/** Lembrete dos comandos do assistente do Instagram, que são digitados no Claude Code e não rodam no site. */
export function ComandosDoInstagram() {
  const [copiado, setCopiado] = useState('');
  const [erro, setErro] = useState(false);

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setErro(false);
      setCopiado(texto);
    } catch {
      setCopiado('');
      setErro(true);
    }
  }

  return (
    <section aria-label="Comandos do Instagram no computador" className="grid w-full max-w-md gap-3 rounded-2xl border border-av-linha px-4 py-3">
      <div className="grid gap-0.5">
        <h3 className="font-rotulo text-sm uppercase tracking-wider text-av-branco">Comandos no computador</h3>
        <p className="text-xs text-av-cinza">Copie e cole no Claude Code, aberto na pasta do site. Use antes de publicar: lá só aparecem os rascunhos que chegaram pelos robôs.</p>
      </div>
      <ul className="grid gap-3">
        {COMANDOS.map((c) => (
          <li key={c.texto} className="flex items-center gap-3">
            <div className="grid min-w-0 flex-1 gap-0.5">
              <code className="break-words text-sm text-av-branco">{c.texto}</code>
              <span className="text-xs text-av-cinza">{c.para}</span>
            </div>
            <button type="button" aria-label={`Copiar ${c.texto}`} onClick={() => void copiar(c.texto)} className="btn-leve min-w-[92px] shrink-0 justify-center">
              {copiado === c.texto ? 'Copiado' : 'Copiar'}
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className={erro ? 'text-xs text-av-vermelho-claro' : 'sr-only'}>
        {erro ? 'Não consegui copiar. Selecione o comando e copie.' : copiado ? 'Comando copiado.' : ''}
      </p>
    </section>
  );
}
