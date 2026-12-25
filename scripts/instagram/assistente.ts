/**
 * Assistente do Instagram no computador (spec 2026-12-24-agente-instagram-design.md).
 * Quem conversa com o dono é a habilidade /postar-instagram; este comando só faz o trabalho e responde em JSON.
 *
 *   npm run instagram -- listar  [--banco testes|producao]
 *   npm run instagram -- quadros <id>
 *   npm run instagram -- previa  <id> --destino story|feed|os-dois --modelo 1|2 [--dados arquivo.json]
 *   npm run instagram -- postar  <id> --destino story|feed|os-dois --modelo 1|2 [--dados arquivo.json]
 *   npm run instagram -- pular   <id>
 *   npm run instagram -- semear              (só no banco TESTES: 3 rascunhos de teste)
 *
 * --banco testes é o padrão: monta tudo e mexe só no banco TESTES, sem falar com o Instagram.
 */
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Destino } from '../../lib/instagram/assistente';
import { criarCliente, imagemFeed, imagemStory, pastaDaNoticia, portasAssistente, reelsLocal, type Banco } from './portas';
import { listar, postar, pular, type DadosAjuste, type OpcoesPostar } from './servico';
import { acharFfmpeg, tirarQuadros } from './video';

type Args = { comando: string; id?: string; banco: Banco; destino?: Destino; modelo: 1 | 2; dados?: string };

function lerArgs(argv: string[]): Args {
  const [comando = '', ...resto] = argv;
  const flag = (nome: string) => {
    const i = resto.indexOf(`--${nome}`);
    return i >= 0 ? resto[i + 1] : undefined;
  };
  const banco = flag('banco') ?? 'testes';
  if (banco !== 'testes' && banco !== 'producao') throw new Error('--banco precisa ser testes ou producao.');
  const destino = flag('destino');
  if (destino && !['story', 'feed', 'os-dois'].includes(destino)) throw new Error('--destino precisa ser story, feed ou os-dois.');
  const modelo = flag('modelo') ?? '1';
  if (modelo !== '1' && modelo !== '2') throw new Error('--modelo precisa ser 1 ou 2.');
  const id = resto.find((r, i) => !r.startsWith('--') && !resto[i - 1]?.startsWith('--'));
  return { comando, id, banco, destino: destino as Destino | undefined, modelo: modelo === '2' ? 2 : 1, dados: flag('dados') };
}

async function opcoes(a: Args): Promise<OpcoesPostar> {
  if (!a.destino) throw new Error('Falta --destino (story, feed ou os-dois).');
  let ajuste: DadosAjuste | undefined;
  let hashtags: string[] = [];
  if (a.dados) {
    const json = JSON.parse(await readFile(a.dados, 'utf8')) as DadosAjuste & { hashtags?: string[] };
    hashtags = json.hashtags ?? [];
    if (json.parte1) ajuste = { parte1: json.parte1, parte2: json.parte2 ?? '', apoio: json.apoio ?? '', paragrafos: json.paragrafos ?? [], fonte: json.fonte ?? null, fotoArquivo: json.fotoArquivo };
  }
  return { destino: a.destino, modelo: a.modelo, ajuste, hashtags, ensaio: a.banco === 'testes' };
}

const exigirId = (a: Args) => {
  if (!a.id) throw new Error('Falta o número da notícia.');
  return a.id;
};

async function semear(banco: Banco) {
  if (banco !== 'testes') throw new Error('semear só roda no banco TESTES.');
  const admin = criarCliente('testes');
  const pasta = await pastaDaNoticia('semear');
  const subir = async (nome: string, bytes: Buffer, tipo: string) => {
    const caminho = `teste/${Date.now()}-${nome}`;
    const { error } = await admin.storage.from('noticias').upload(caminho, bytes, { contentType: tipo, upsert: true });
    if (error) throw new Error(error.message);
    return admin.storage.from('noticias').getPublicUrl(caminho).data.publicUrl;
  };
  const foto = await subir('foto.jpg', await sharp(path.join(process.cwd(), 'public', 'fundo-arena.jpg')).resize(1080).jpeg().toBuffer(), 'image/jpeg');
  const video = path.join(pasta, 'teste.mp4');
  execFileSync(acharFfmpeg().ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30:duration=6', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6', '-shortest', '-pix_fmt', 'yuv420p', video]);
  const videoUrl = await subir('video.mp4', await readFile(video), 'video/mp4');
  const base = { status: 'rascunho', origem: 'telegram', aba: 'mundo' };
  const { data, error } = await admin
    .from('noticias')
    .insert([
      { ...base, titulo: 'TESTE Convocado para a seleção de Society', descricao: 'O atacante foi chamado para os amistosos de janeiro.', tipo_midia: 'foto', imagem_url: foto },
      { ...base, titulo: 'TESTE Golaço na final da Copa de Verão', descricao: 'Lance decidiu o título no último minuto.', tipo_midia: 'video', imagem_url: foto, video_url: videoUrl },
      { ...base, titulo: 'TESTE Tabela da próxima rodada sai amanhã', descricao: 'Só texto, sem foto.', tipo_midia: 'foto', imagem_url: null },
    ])
    .select('id, titulo');
  if (error) throw new Error(error.message);
  return data;
}

async function executar(a: Args): Promise<unknown> {
  if (a.comando === 'semear') return semear(a.banco);
  const admin = criarCliente(a.banco);
  const p = portasAssistente(admin, a.banco);
  switch (a.comando) {
    case 'listar':
      return { banco: a.banco, ...(await listar(p)) };
    case 'pular':
      await pular(exigirId(a), p);
      return { ok: true };
    case 'postar':
      return postar(exigirId(a), await opcoes(a), p);
    case 'quadros': {
      const r = await p.noticia(exigirId(a));
      if (!r?.video_url) throw new Error('Esta notícia não tem vídeo.');
      const pasta = await pastaDaNoticia(r.id);
      const resposta = await fetch(r.video_url);
      if (!resposta.ok) throw new Error('Não consegui baixar o vídeo.');
      const arquivo = path.join(pasta, 'video-original.mp4');
      await writeFile(arquivo, new Uint8Array(await resposta.arrayBuffer()));
      return { quadros: await tirarQuadros(arquivo, 5, pasta) };
    }
    case 'previa': {
      const r = await p.noticia(exigirId(a));
      if (!r) throw new Error('Notícia não encontrada.');
      const o = await opcoes(a);
      const pasta = await pastaDaNoticia(r.id);
      const saida: Record<string, string> = {};
      if (o.destino !== 'feed' && !r.video_url) saida.story = await imagemStory(r, o, pasta);
      if (o.destino !== 'story') {
        if (r.video_url) Object.assign(saida, await reelsLocal(r, o, pasta));
        else saida.feed = await imagemFeed(r, o, pasta);
      }
      return saida;
    }
    default:
      throw new Error(`Comando desconhecido: "${a.comando}". Use listar, quadros, previa, postar, pular ou semear.`);
  }
}

(async () => {
  try {
    console.log(JSON.stringify(await executar(lerArgs(process.argv.slice(2)))));
  } catch (e) {
    console.log(JSON.stringify({ erro: e instanceof Error ? e.message : String(e) }));
    process.exitCode = 1;
  }
})();

