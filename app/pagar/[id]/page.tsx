import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { createAdminClient } from '@/lib/supabase/server';
import { emReais, pixCopiaECola } from '@/lib/pagamentos/pix';
import { PagarPix } from '@/components/pagamentos/PagarPix';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Pagamento | ARENA VALE', robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Cobranca = { id: string; descricao: string; pagador_nome: string; valor: number; status: 'aberta' | 'informada' | 'paga' | 'cancelada' };
type Config = { pix_chave: string | null; pix_nome: string | null; pix_cidade: string | null };

const SITUACAO = { aberta: 'Esperando pagamento', informada: 'Pagamento informado', paga: 'Pago', cancelada: 'Cancelada' } as const;

/** Página da cobrança: só abre com o link (código longo) que a coordenação manda. O dinheiro cai direto na chave Pix da Arena. */
export default async function PagarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const admin = createAdminClient();
  const [{ data: linha }, { data: cfg }] = await Promise.all([
    admin.from('cobrancas').select('id, descricao, pagador_nome, valor, status').eq('id', id).maybeSingle(),
    admin.from('pagamento_config').select('pix_chave, pix_nome, pix_cidade').eq('id', 'main').maybeSingle(),
  ]);
  const c = linha as Cobranca | null;
  if (!c) notFound();
  const config = cfg as Config | null;
  const valor = Number(c.valor);
  const falta = c.status === 'aberta' || c.status === 'informada';

  const codigo =
    falta && config?.pix_chave
      ? pixCopiaECola({ chave: config.pix_chave, nome: config.pix_nome ?? '', cidade: config.pix_cidade ?? '', valor, identificador: `AV${c.id.replace(/-/g, '').slice(0, 20)}` })
      : null;
  const qr = codigo ? `data:image/svg+xml;utf8,${encodeURIComponent(await QRCode.toString(codigo, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }))}` : null;

  return (
    <main className="pagina-loja">
      <section className="quadro !max-w-xl">
        <div className="pilulas">
          <span className={`pilula ${c.status === 'paga' ? '!border-emerald-500/40 !bg-emerald-500/10 !text-emerald-300' : ''}`}>{SITUACAO[c.status]}</span>
        </div>
        <h1>{c.descricao}</h1>
        <div className="valor">
          <strong className="tabular-nums">{emReais(valor)}</strong>
          <span>Cobrança para {c.pagador_nome}</span>
        </div>
        {c.status === 'paga' && <p>Pagamento confirmado pela coordenação. Obrigado!</p>}
        {c.status === 'cancelada' && <p>Esta cobrança foi cancelada. Não faça o pagamento. Em caso de dúvida, fale com a coordenação.</p>}
        {falta && !codigo && <p>O pagamento por Pix ainda não está liberado. Fale com a coordenação.</p>}
        {codigo && qr && <PagarPix id={c.id} codigo={codigo} qr={qr} recebedor={config?.pix_nome ?? 'Arena Vale'} informada={c.status === 'informada'} />}
      </section>
    </main>
  );
}
