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
  // Quase sempre um só; a agenda esportiva tem um por parte.
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const feitos: File[] = [];
        for (let pagina = 1, total = 1; pagina <= total; pagina++) {
          const r = await fetch(`/api/instagram/story/imagem?id=${encodeURIComponent(id)}${pagina > 1 ? `&pagina=${pagina}` : ''}`);
          if (r.status === 422) {
            const { erro } = (await r.json()) as { erro?: string };
            if (vivo) setAviso(erro ?? 'Esta notícia não tem Story.');
            return;
          }
          if (!r.ok) throw new Error(String(r.status));
          total = Number(r.headers?.get('x-paginas')) || 1;
          feitos.push(new File([await r.blob()], total > 1 ? `story-arena-vale-${pagina}.jpg` : 'story-arena-vale.jpg', { type: 'image/jpeg' }));
        }
        if (vivo) setArquivos(feitos);
      } catch {
        if (vivo) setAviso('Não deu para preparar a imagem do Story. Feche e abra a notícia de novo.');
      }
    })();
    return () => {
      vivo = false;
    };
  }, [id]);

  function tocar(arquivo: File | undefined) {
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
      {Array.from({ length: Math.max(1, arquivos.length) }, (_, i) => (
        <button key={i} type="button" disabled={!arquivos[i]} onClick={() => tocar(arquivos[i])} className="btn-forte disabled:opacity-50">
          {arquivos.length > 1 ? `STORY ${i + 1} COM LINK` : 'STORY COM LINK'}
        </button>
      ))}
      <small className="text-xs text-av-cinza">
        {aviso || (arquivos.length ? 'Abre o Instagram com a imagem pronta e deixa o link da notícia copiado.' : 'Preparando a imagem do Story...')}
      </small>
    </div>
  );
}
