import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { COLUNAS_PATROCINADOR } from '../../lib/midia/patrocinador-colunas';
import { admin, clienteComo, criarUsuario, limparCoordenadores, visitante } from './fixtures';
import { montarCenario } from './cenario';

let id: string;
let coord: SupabaseClient;
let fora: [string, SupabaseClient][];
const enviados: string[] = [];
const png = new Uint8Array([137, 80, 78, 71]);

describe('valor dos patrocinadores e pasta privada (0034)', () => {
  beforeAll(async () => {
    await limparCoordenadores();
    const c = await montarCenario();
    coord = await clienteComo(await criarUsuario('coordenador'));
    fora = [
      ['visitante', visitante()],
      ['torcedor', await clienteComo(await criarUsuario('autenticado'))],
      ['moderador', await clienteComo(c.moderador)],
      ['capitão', await clienteComo(c.capitao)],
    ];
    const { data, error } = await admin().from('patrocinadores').insert({ nome: 'Valor Secreto', cota: 'Ouro', valor_mensal: 321 }).select().single();
    expect(error).toBeNull();
    id = data!.id;
  });
  afterAll(async () => {
    if (enviados.length) await admin().storage.from('atletas-privado').remove(enviados);
  });

  it('quem não é da coordenação lê o patrocinador, mas não o valor', async () => {
    for (const [quem, sb] of fora) {
      const ok = await sb.from('patrocinadores').select(COLUNAS_PATROCINADOR).eq('id', id);
      expect(ok.data, quem).toHaveLength(1);
      expect((await sb.from('patrocinadores').select('valor_mensal').eq('id', id)).error?.code, quem).toBe('42501');
      expect((await sb.from('patrocinadores').select('*').eq('id', id)).error?.code, quem).toBe('42501');
      expect((await sb.from('patrocinadores').select('id').gt('valor_mensal', 1)).error?.code, quem).toBe('42501');
      expect((await sb.rpc('valores_dos_patrocinadores')).error, quem).not.toBeNull();
      expect((await sb.rpc('get_receita_mensal')).error, quem).not.toBeNull();
    }
  });

  it('a coordenação lê o valor, cria, edita e exclui', async () => {
    const lidos = await coord.rpc('valores_dos_patrocinadores');
    expect(lidos.error).toBeNull();
    expect(Number((lidos.data as { id: string; valor_mensal: number }[]).find((v) => v.id === id)?.valor_mensal)).toBe(321);
    const novo = await coord.from('patrocinadores').insert({ nome: 'Novo', cota: 'Bronze', valor_mensal: 50 }).select('id').single();
    expect(novo.error).toBeNull();
    const edita = await coord.from('patrocinadores').update({ valor_mensal: 75 }).eq('id', novo.data!.id).select(COLUNAS_PATROCINADOR).single();
    expect(edita.error).toBeNull();
    const { data } = await admin().from('patrocinadores').select('valor_mensal').eq('id', novo.data!.id).single();
    expect(Number(data!.valor_mensal)).toBe(75);
    expect((await coord.from('patrocinadores').delete().eq('id', novo.data!.id)).error).toBeNull();
  });

  it('só a coordenação envia para a pasta privada de atletas', async () => {
    for (const [quem, sb] of fora) {
      const caminho = `teste/${Date.now()}-${Math.random()}.png`;
      const { error } = await sb.storage.from('atletas-privado').upload(caminho, png, { contentType: 'image/png' });
      if (!error) enviados.push(caminho);
      expect(error, quem).not.toBeNull();
    }
    const caminho = `teste/${Date.now()}-coord.png`;
    const { error } = await coord.storage.from('atletas-privado').upload(caminho, png, { contentType: 'image/png' });
    expect(error).toBeNull();
    enviados.push(caminho);
  });
});
