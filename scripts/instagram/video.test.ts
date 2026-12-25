import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { acharFfmpeg, duracaoDoVideo, montarReels, tirarQuadros } from './video';

let ff: ReturnType<typeof acharFfmpeg> | null = null;
try {
  ff = acharFfmpeg();
} catch {
  ff = null;
}
const pasta = mkdtempSync(path.join(os.tmpdir(), 'av-video-teste-'));

function videoDeTeste(nome: string, comSom: boolean): string {
  const saida = path.join(pasta, nome);
  const som = comSom ? ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=2'] : [];
  execFileSync(ff!.ffmpeg, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30:duration=2', ...som, '-shortest', '-pix_fmt', 'yuv420p', saida], { stdio: 'ignore' });
  return saida;
}

async function capaDeTeste(): Promise<string> {
  const saida = path.join(pasta, 'capa.jpg');
  await sharp({ create: { width: 1080, height: 1920, channels: 3, background: '#ED0C1C' } }).jpeg().toFile(saida);
  return saida;
}

function faixas(arquivo: string): { largura: number; altura: number; temSom: boolean } {
  const json = JSON.parse(execFileSync(ff!.ffprobe, ['-v', 'error', '-show_streams', '-of', 'json', arquivo], { encoding: 'utf8' })) as {
    streams: { codec_type: string; width?: number; height?: number }[];
  };
  const v = json.streams.find((s) => s.codec_type === 'video')!;
  return { largura: v.width!, altura: v.height!, temSom: json.streams.some((s) => s.codec_type === 'audio') };
}

describe.skipIf(!ff)('vídeo do Reels', () => {
  it('montarReels junta 1 s de capa antes do vídeo, em pé e com som', async () => {
    const saida = path.join(pasta, 'reels.mp4');
    const r = await montarReels(await capaDeTeste(), videoDeTeste('com-som.mp4', true), saida);
    expect(r.duracao).toBeGreaterThan(2.9);
    expect(r.duracao).toBeLessThan(3.2);
    expect(await duracaoDoVideo(saida)).toBeCloseTo(r.duracao, 1);
    expect(faixas(saida)).toEqual({ largura: 1080, altura: 1920, temSom: true });
    expect(r.bytes).toBeLessThan(20 * 1024 * 1024);
  }, 120000);

  it('vídeo sem som também funciona (ganha silêncio)', async () => {
    const saida = path.join(pasta, 'reels-mudo.mp4');
    const r = await montarReels(await capaDeTeste(), videoDeTeste('sem-som.mp4', false), saida);
    expect(r.duracao).toBeGreaterThan(2.9);
    expect(faixas(saida).temSom).toBe(true);
  }, 120000);

  it('tira os quadros pedidos', async () => {
    const quadros = await tirarQuadros(videoDeTeste('quadros.mp4', true), 3, pasta);
    expect(quadros).toHaveLength(3);
    for (const q of quadros) expect(existsSync(q)).toBe(true);
  }, 120000);
});
