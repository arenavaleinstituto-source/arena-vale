'use client';

import { useEffect, useState } from 'react';

type Props = { id: string; base?: string };

/**
 * STORY COM LINK (pedido do proprietário em 25/12/2026). O Instagram não deixa programa nenhum pôr o adesivo de
 * link no Story, então o painel prepara a imagem (a mesma do botão de Story, com a borda) e, num toque, copia o
 * link da notícia e abre o compartilhar do celular. No Instagram, a pessoa toca no adesivo LINK e cola.
 * A imagem é preparada antes do toque: o celular só abre o compartilhar se ele vier logo depois do toque.
 */
export function StoryComLink({ id, base }: Props) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const r = await fetch(`/api/instagram/story/imagem?id=${encodeURIComponent(id)}`);
        if (!r.ok) throw new Error(String(r.status));
        const blob = await r.blob();
        if (vivo) setArquivo(new File([blob], 'story-arena-vale.jpg', { type: 'image/jpeg' }));
      } catch {
        if (vivo) setAviso('Não deu para preparar a imagem do Story. Feche e abra a notícia de novo.');
      }
    })();
    return () => {
      vivo = false;
    };
  }, [id]);

  function tocar() {
    if (!arquivo) return;
    const link = `${(base ?? window.location.origin).replace(/\/$/, '')}/noticias/${id}`;
    void navigator.clipboard?.writeText(link).catch(() => {});
    if (navigator.canShare?.({ files: [arquivo] })) {
      navigator
        .share({ files: [arquivo] })
        .then(() => setAviso(`Link copiado: ${link}. No Instagram, escolha Story, toque no adesivo LINK e cole.`))
        .catch((e: unknown) => {
          if ((e as { name?: string })?.name !== 'AbortError') setAviso('O celular não abriu o compartilhar. Tente de novo.');
        });
      setAviso(`Link copiado: ${link}. No Instagram, escolha Story, toque no adesivo LINK e cole.`);
      return;
    }
    const url = URL.createObjectURL(arquivo);
    const a = document.createElement('a');
    a.href = url;
    a.download = arquivo.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setAviso(`Imagem baixada e link copiado: ${link}. Para o adesivo de link, abra o painel pelo celular.`);
  }

  return (
    <div className="grid w-full max-w-md gap-2">
      <button type="button" disabled={!arquivo} onClick={tocar} className="btn-forte disabled:opacity-50">
        STORY COM LINK
      </button>
      <small className="text-xs text-av-cinza">
        {aviso || (arquivo ? 'Abre o Instagram com a imagem pronta e deixa o link da notícia copiado.' : 'Preparando a imagem do Story...')}
      </small>
    </div>
  );
}
