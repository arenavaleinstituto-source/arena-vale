import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { bitrateDoReels } from '../../lib/instagram/assistente';

const executar = promisify(execFile);

/** O Story do Instagram aceita vídeo de até 60 segundos. */
export const LIMITE_STORY_S = 60;
/** Limite do armazenamento "noticias" do site. */
const LIMITE_BYTES = 20 * 1024 * 1024;

type Ffmpeg = { ffmpeg: string; ffprobe: string };
let cache: Ffmpeg | null = null;

function naPasta(pasta: string): Ffmpeg | null {
  const ffmpeg = path.join(pasta, 'ffmpeg.exe');
  const ffprobe = path.join(pasta, 'ffprobe.exe');
  return existsSync(ffmpeg) && existsSync(ffprobe) ? { ffmpeg, ffprobe } : null;
}

/** FFmpeg: no PATH, na pasta FFMPEG_PATH ou onde o winget instalou (pedido do dono em 24/12/2026). */
export function acharFfmpeg(): Ffmpeg {
  if (cache) return cache;
  try {
    const ffmpeg = execFileSync('where', ['ffmpeg'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0].trim();
    const achado = ffmpeg ? naPasta(path.dirname(ffmpeg)) : null;
    if (achado) return (cache = achado);
  } catch {
    // Não está no PATH.
  }
  if (process.env.FFMPEG_PATH) {
    const achado = naPasta(process.env.FFMPEG_PATH);
    if (achado) return (cache = achado);
  }
  const pacotes = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages');
  if (existsSync(pacotes)) {
    for (const pacote of readdirSync(pacotes).filter((p) => p.startsWith('Gyan.FFmpeg'))) {
      for (const versao of readdirSync(path.join(pacotes, pacote))) {
        const achado = naPasta(path.join(pacotes, pacote, versao, 'bin'));
        if (achado) return (cache = achado);
      }
    }
  }
  throw new Error('Não achei o FFmpeg neste computador. Instale com: winget install Gyan.FFmpeg');
}

async function sondar(arquivo: string): Promise<{ duracao: number; temSom: boolean }> {
  const { stdout } = await executar(acharFfmpeg().ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', arquivo]);
  const json = JSON.parse(stdout) as { format?: { duration?: string }; streams?: { codec_type: string }[] };
  const duracao = Number(json.format?.duration);
  if (!Number.isFinite(duracao) || duracao <= 0) throw new Error('Não consegui ler a duração do vídeo.');
  return { duracao, temSom: (json.streams ?? []).some((s) => s.codec_type === 'audio') };
}

export async function duracaoDoVideo(arquivo: string): Promise<number> {
  return (await sondar(arquivo)).duracao;
}

/** Quadros em momentos espaçados (com 5: 10%, 30%, 50%, 70% e 90% do vídeo), para escolher a foto da capa. */
export async function tirarQuadros(arquivo: string, quantos: number, pasta: string): Promise<string[]> {
  const { duracao } = await sondar(arquivo);
  const nome = path.basename(arquivo, path.extname(arquivo));
  const saidas: string[] = [];
  for (let i = 0; i < quantos; i++) {
    const momento = (duracao * (2 * i + 1)) / (2 * quantos);
    const saida = path.join(pasta, `${nome}-quadro-${i + 1}.jpg`);
    await executar(acharFfmpeg().ffmpeg, ['-y', '-v', 'error', '-ss', momento.toFixed(2), '-i', arquivo, '-frames:v', '1', '-q:v', '2', saida]);
    saidas.push(saida);
  }
  return saidas;
}

/**
 * Reels: 1 segundo da capa parada e depois o vídeo, em 1080x1920.
 * Vídeo que não está em pé fica no meio, sobre ele mesmo desfocado e escuro. Vídeo sem som ganha silêncio.
 */
export async function montarReels(capaJpg: string, video: string, saida: string): Promise<{ duracao: number; bytes: number }> {
  const { duracao, temSom } = await sondar(video);
  const kbps = bitrateDoReels(duracao + 1);
  const silencio = (s: number) => ['-f', 'lavfi', '-t', s.toFixed(2), '-i', 'anullsrc=r=44100:cl=stereo'];
  const entradas = ['-loop', '1', '-framerate', '30', '-t', '1', '-i', capaJpg, '-i', video, ...silencio(1), ...(temSom ? [] : silencio(duracao))];
  const somDoVideo = temSom ? '[1:a]' : '[3:a]';
  const filtro = [
    '[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30,format=yuv420p[capa]',
    '[1:v]split[a][b]',
    '[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=30:5,eq=brightness=-0.25[fundo]',
    '[b]scale=1080:1920:force_original_aspect_ratio=decrease[frente]',
    '[fundo][frente]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30,format=yuv420p[filme]',
    '[2:a]aformat=sample_rates=44100:channel_layouts=stereo[som0]',
    `${somDoVideo}aresample=44100,aformat=sample_rates=44100:channel_layouts=stereo[som1]`,
    '[capa][som0][filme][som1]concat=n=2:v=1:a=1[v][s]',
  ].join(';');
  await executar(
    acharFfmpeg().ffmpeg,
    [
      '-y', '-v', 'error', ...entradas,
      '-filter_complex', filtro, '-map', '[v]', '-map', '[s]',
      '-c:v', 'libx264', '-preset', 'medium', '-b:v', `${kbps}k`, '-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`,
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-r', '30', saida,
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  const bytes = statSync(saida).size;
  if (bytes > LIMITE_BYTES) throw new Error('O vídeo montado passou de 20 MB. Use um vídeo mais curto.');
  return { duracao: (await sondar(saida)).duracao, bytes };
}
