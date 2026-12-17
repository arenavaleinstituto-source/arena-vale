import { beforeEach, describe, expect, it } from 'vitest';
import { portasSupabase } from '../../lib/auth/convites';
import { portasBot } from '../../lib/telegram/portas';
import { portasWA } from '../../lib/whatsapp/portas';
import { admin, clienteComo, criarUsuario, limparCoordenadores } from './fixtures';

async function perfilDe(id: string) {
  const { data } = await admin().from('profiles').select('role, bloqueado').eq('id', id).single();
  return data;
}

describe('ativar/desativar acesso (0026)', () => {
  beforeEach(async () => { await limparCoordenadores(); });

  it('dono desativa coordenador: perde o acesso na sessão aberta e volta ao reativar, com o mesmo cargo', async () => {
    const dono = await clienteComo(await criarUsuario('coordenador', { dono: true }));
    const coord = await criarUsuario('coordenador');
    const sessao = await clienteComo(coord);
    expect((await sessao.rpc('is_staff')).data).toBe(true);

    expect((await dono.rpc('definir_acesso', { perfil: coord.id, ativo: false })).error).toBeNull();
    expect((await sessao.rpc('is_staff')).data).toBe(false);
    expect((await sessao.rpc('cargo_atual')).data).toBeNull();
    expect((await sessao.from('campeonatos').insert({ nome: 'Não pode', ano: 2026 })).error).not.toBeNull();
    expect(await perfilDe(coord.id)).toEqual({ role: 'coordenador', bloqueado: true });

    expect((await dono.rpc('definir_acesso', { perfil: coord.id, ativo: true })).error).toBeNull();
    expect((await sessao.rpc('is_staff')).data).toBe(true);
  });

  it('coordenador comum não desativa outro coordenador nem o dono, com a mesma mensagem', async () => {
    const dono = await criarUsuario('coordenador', { dono: true });
    const outro = await criarUsuario('coordenador');
    const c = await clienteComo(await criarUsuario('coordenador'));
    const a = await c.rpc('definir_acesso', { perfil: dono.id, ativo: false });
    const b = await c.rpc('definir_acesso', { perfil: outro.id, ativo: false });
    expect(a.error?.message).toMatch(/coordenação principal/);
    expect(b.error?.message).toBe(a.error?.message);
  });

  it('o acesso do dono nunca é desativado, nem por ele', async () => {
    const dono = await criarUsuario('coordenador', { dono: true });
    const { error } = await (await clienteComo(dono)).rpc('definir_acesso', { perfil: dono.id, ativo: false });
    expect(error?.message).toMatch(/não pode ser desativado/);
  });

  it.each(['moderador', 'capitao'] as const)('coordenador desativa e reativa %s', async (cargo) => {
    const c = await clienteComo(await criarUsuario('coordenador'));
    const alvo = await criarUsuario(cargo);
    const sessao = await clienteComo(alvo);
    expect((await c.rpc('definir_acesso', { perfil: alvo.id, ativo: false })).error).toBeNull();
    expect((await sessao.rpc('cargo_atual')).data).toBeNull();
    expect((await c.rpc('definir_acesso', { perfil: alvo.id, ativo: true })).error).toBeNull();
    expect((await sessao.rpc('cargo_atual')).data).toBe(cargo);
  });

  it('desativado não se reativa: nem pela função, nem direto na tabela', async () => {
    const alvo = await criarUsuario('moderador');
    const sessao = await clienteComo(alvo);
    await admin().from('profiles').update({ bloqueado: true }).eq('id', alvo.id);
    expect((await sessao.rpc('definir_acesso', { perfil: alvo.id, ativo: true })).error).not.toBeNull();
    expect((await sessao.from('profiles').update({ bloqueado: false }).eq('id', alvo.id)).error).not.toBeNull();
    expect((await perfilDe(alvo.id))?.bloqueado).toBe(true);
  });

  it('quem sai da equipe deixa de constar como desativado', async () => {
    const c = await clienteComo(await criarUsuario('coordenador'));
    const alvo = await criarUsuario('moderador');
    await c.rpc('definir_acesso', { perfil: alvo.id, ativo: false });
    expect((await c.rpc('definir_cargo', { perfil: alvo.id, cargo: 'autenticado' })).error).toBeNull();
    expect(await perfilDe(alvo.id)).toEqual({ role: 'autenticado', bloqueado: false });
  });

  it('bots e convites enxergam o desativado', async () => {
    const coord = await criarUsuario('coordenador');
    const tg = 700000 + Math.floor(Math.random() * 99999);
    const fone = `55479${tg}00`;
    const { error } = await admin().from('profiles').update({ telegram_user_id: tg, whatsapp_phone: fone, bloqueado: true }).eq('id', coord.id);
    expect(error).toBeNull();
    expect((await portasBot(admin()).perfilPorTelegram(tg))?.role).toBe('autenticado');
    expect((await portasWA(admin()).perfilPorTelefone(fone))?.role).toBe('autenticado');
    expect(await portasSupabase(admin()).buscarPerfilPorEmail(coord.email)).toEqual({ id: coord.id, role: 'coordenador', bloqueado: true });
  });
});
