/** Caminho do arquivo no bucket a partir da URL pública ("…/object/public/<bucket>/<caminho>"). */
export function caminhoNoBucket(bucket: string, url: string | null | undefined): string | null {
  const marca = `/storage/v1/object/public/${bucket}/`;
  const i = url?.indexOf(marca) ?? -1;
  if (!url || i === -1) return null;
  return decodeURIComponent(url.slice(i + marca.length).split('?')[0]);
}
