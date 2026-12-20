/**
 * Enche o banco de TESTES com dados inventados, para testar o site inteiro:
 *   npm run db:teste:popular      (recria o banco de TESTES e cria tudo)
 *   npm run dev:teste             (abre o site no computador usando esse banco)
 *
 * Nunca roda contra a produção: `carregarEnvTeste()` recusa.
 * Os nomes são inventados e os CPFs são gerados aqui; a chave Pix é falsa de propósito.
 */
import { randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { portasCampeonato } from '../../lib/campeonatos/portas';
import { regulamentoPadrao } from '../../lib/campeonatos/regulamento';
import { gerar, mexerNaRecompra, recalcular, registrarRecompra, sortear } from '../../lib/campeonatos/servico';
import { precisaDeSorteio } from '../../lib/campeonatos/sorteio';
import type { FormaDisputa, OpcoesMataMata, TipoEvento, TipoPlacar } from '../../lib/campeonatos/tipos';
import { resetarBancoTeste } from './resetar-banco-teste';
import { carregarEnvTeste } from './teste-env';

const DOMINIO = '@conta-teste.arenavale.test';
const DIA = 86_400_000;

/** Sorteio sempre igual: rodar de novo dá os mesmos jogos. */
function sorteio(semente: number) {
  let s = semente;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const acaso = sorteio(2026);
const inteiro = (max: number) => Math.floor(acaso() * max);

/** CPF com dígitos certos a partir de um número (só para passar na conferência). */
export function cpfDeTeste(n: number): string {
  const d = String(900_000_000 + n).slice(0, 9).split('').map(Number);
  for (const total of [10, 11]) {
    const soma = d.reduce((t, x, i) => t + x * (total - i), 0);
    d.push(((soma * 10) % 11) % 10);
  }
  return d.join('');
}

/** Horário de Brasília sem fuso, como a coluna `jogos.data` guarda. */
function quando(dias: number, hora: string): string {
  return `${new Date(Date.now() + dias * DIA - 3 * 3_600_000).toISOString().slice(0, 10)}T${hora}:00`;
}

const NOMES = ['Beto', 'Caio', 'Davi', 'Enzo', 'Fábio', 'Gui', 'Hugo', 'Igor', 'Jonas', 'Kauã', 'Léo', 'Murilo', 'Nando', 'Otto', 'Pedro', 'Rafa', 'Samuel', 'Tiago', 'Vitor', 'Yuri'];
const SOBRENOMES = ['Teste Alves', 'Teste Braga', 'Teste Cruz', 'Teste Dias', 'Teste Farias', 'Teste Gomes', 'Teste Lima', 'Teste Moura', 'Teste Nunes', 'Teste Prado'];
const POSICOES = ['Goleiro', 'Fixo', 'Ala', 'Ala', 'Pivô', 'Ala', 'Fixo', 'Pivô'];

async function popular(sb: SupabaseClient, senha: string) {
  async function inserir<T = { id: string }>(tabela: string, linha: Record<string, unknown>): Promise<T> {
    const { data, error } = await sb.from(tabela).insert(linha).select('*').single();
    if (error) throw new Error(`${tabela}: ${error.message}`);
    return data as T;
  }
  async function varios(tabela: string, linhas: Record<string, unknown>[]) {
    const { error } = await sb.from(tabela).insert(linhas);
    if (error) throw new Error(`${tabela}: ${error.message}`);
  }
  async function mudar(tabela: string, id: string, linha: Record<string, unknown>) {
    const { error } = await sb.from(tabela).update(linha).eq('id', id);
    if (error) throw new Error(`${tabela}: ${error.message}`);
  }
  async function conta(apelido: string, nome: string, role?: string): Promise<string> {
    const { data, error } = await sb.auth.admin.createUser({ email: `${apelido}${DOMINIO}`, password: senha, email_confirm: true, user_metadata: { full_name: nome } });
    if (error || !data.user) throw new Error(`conta ${apelido}: ${error?.message}`);
    if (role) await mudar('profiles', data.user.id, { role });
    return data.user.id;
  }

  // ── contas, uma por tipo de acesso ──
  const coordenacao = await conta('coordenacao', 'Coordenação Teste', 'coordenador');
  const moderador = await conta('moderador', 'Moderador Teste', 'moderador');
  const capitaoA = await conta('capitao1', 'Capitão Um Teste', 'capitao');
  const capitaoB = await conta('capitao2', 'Capitão Dois Teste', 'capitao');
  const capitaoNovo = await conta('capitao3', 'Capitão Novo Teste', 'capitao');
  const delegado = await conta('delegado', 'Delegado Teste', 'delegado');
  const torcedor = await conta('torcedor', 'Torcedor Teste');

  // ── times e atletas ──
  let numeroAtleta = 0;
  type Atleta = { id: string; nome: string };
  type Time = { id: string; nome: string; atletas: Atleta[] };
  async function time(nome: string, sigla: string, cor: string, cidade: string, quantos = 8): Promise<Time> {
    const t = await inserir('times', { nome, sigla, escudo_cor: cor, cidade });
    const atletas: Atleta[] = [];
    for (let i = 0; i < quantos; i += 1) {
      numeroAtleta += 1;
      const nomeAtleta = `${NOMES[numeroAtleta % NOMES.length]} ${SOBRENOMES[Math.floor(numeroAtleta / NOMES.length) % SOBRENOMES.length]}`;
      const { data, error } = await sb
        .from('jogadores')
        .insert({ nome: nomeAtleta, cpf: cpfDeTeste(numeroAtleta), posicao: POSICOES[i % POSICOES.length], numero_camisa: i + 1, time_id: t.id })
        .select('id')
        .single();
      if (error) throw new Error(`jogadores: ${error.message}`);
      atletas.push({ id: (data as { id: string }).id, nome: nomeAtleta });
    }
    return { id: t.id, nome, atletas };
  }
  const times: Time[] = [];
  for (const [nome, sigla, cor, cidade] of [
    ['Leões do Teste', 'LEO', '#d97706', 'Blumenau'],
    ['Tigres do Teste', 'TIG', '#e11d48', 'Gaspar'],
    ['Águias do Teste', 'AGU', '#2563eb', 'Indaial'],
    ['Lobos do Teste', 'LOB', '#475569', 'Timbó'],
    ['Falcões do Teste', 'FAL', '#059669', 'Pomerode'],
    ['Panteras do Teste', 'PAN', '#7c3aed', 'Brusque'],
    ['Touros do Teste', 'TOU', '#b91c1c', 'Itajaí'],
    ['Corujas do Teste', 'COR', '#0891b2', 'Navegantes'],
  ] as const) {
    times.push(await time(nome, sigla, cor, cidade));
  }
  // Nunca jogou: serve para testar "Apagar" na aba Equipes.
  await inserir('times', { nome: 'Time Para Apagar', sigla: 'APG', cidade: 'Blumenau' });

  // ── campeonatos ──
  /** `semJogos`: fica esperando o sorteio (para testar a aba Sorteio). */
  async function campeonato(nome: string, modalidade: string, placar: TipoPlacar, participantes: Time[], forma: FormaDisputa, visivel = true, semJogos = false, tipo: TipoEvento = 'campeonato') {
    const regulamento = regulamentoPadrao(placar, forma);
    regulamento.secoes.artilharia = placar === 'gols';
    // Todos com o pacote Organização; o torneio do moderador fica sem ele mais abaixo (para testar os dois jeitos).
    const c = await inserir('campeonatos', { nome, ano: new Date().getFullYear(), modalidade, categoria: 'Livre', visivel, regulamento, status: 'em_andamento', tipo, organizacao: true });
    const inscricoes = new Map<string, string>();
    for (const t of participantes) {
      const i = await inserir('inscricoes', { campeonato_id: c.id, time_id: t.id, status: 'aprovada', categoria: 'Livre' });
      inscricoes.set(t.id, i.id);
      await varios('inscricao_atletas', t.atletas.map((a, n) => ({ inscricao_id: i.id, campeonato_id: c.id, jogador_id: a.id, numero_camisa: n + 1, posicao: POSICOES[n % POSICOES.length] })));
    }
    if (semJogos) return { id: c.id, inscricoes };
    // Grupos ou chave sorteados saem do sorteador, como no painel.
    const r = precisaDeSorteio(forma)
      ? await sortear(c.id, portasCampeonato(sb), { cabecas: [], aleatorio: acaso, refazer: false, agora: new Date() })
      : await gerar(c.id, portasCampeonato(sb), { forma, formaMudou: false, aleatorio: acaso, simular: false });
    if ('erro' in r) throw new Error(`${nome}: ${r.erro}`);
    return { id: c.id, inscricoes };
  }
  type Jogo = { id: string; ordem: number; rodada: number | null; time_casa_id: string | null; time_visitante_id: string | null };
  async function jogosDe(campeonatoId: string): Promise<Jogo[]> {
    const { data, error } = await sb.from('jogos').select('id, ordem, rodada, time_casa_id, time_visitante_id').eq('campeonato_id', campeonatoId).order('ordem');
    if (error) throw new Error(`jogos: ${error.message}`);
    return (data ?? []) as Jogo[];
  }
  /** Resultado com autor em cada gol e um cartão de vez em quando. */
  async function jogar(j: Jogo, dias: number, casa: number, fora: number) {
    await mudar('jogos', j.id, { data: quando(dias, '19:30'), local: 'Ginásio de Teste', status: 'finalizado', placar_casa: casa, placar_visitante: fora });
    for (const [timeId, gols] of [
      [j.time_casa_id, casa],
      [j.time_visitante_id, fora],
    ] as const) {
      const elenco = times.find((t) => t.id === timeId)?.atletas ?? [];
      const eventos: Record<string, unknown>[] = Array.from({ length: gols }, () => ({ tipo: 'gol', jogador_id: elenco[2 + inteiro(5)].id }));
      if (acaso() > 0.5) eventos.push({ tipo: 'cartao_amarelo', jogador_id: elenco[1 + inteiro(6)].id });
      if (acaso() > 0.9) eventos.push({ tipo: 'cartao_vermelho', jogador_id: elenco[1 + inteiro(6)].id });
      if (eventos.length) await varios('eventos_jogo', eventos.map((e) => ({ ...e, jogo_id: j.id, time_id: timeId, minuto: 1 + inteiro(39) })));
    }
  }
  async function sumula(j: Jogo, linha: Record<string, unknown>) {
    const { data: hash, error } = await sb.rpc('hash_da_sumula', { p_jogo: j.id, p_arbitro: 'Árbitro Teste', p_observacoes: null });
    if (error) throw new Error(`hash_da_sumula: ${error.message}`);
    await inserir('sumulas', { jogo_id: j.id, hash_conteudo: hash as string, arbitro_nome: 'Árbitro Teste', ...linha });
  }

  const futsal = await campeonato('Copa Teste de Futsal', 'futsal', 'gols', times.slice(0, 6), { tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null });
  const daCopa = await jogosDe(futsal.id);
  const primeiras = daCopa.filter((j) => (j.rodada ?? 0) <= 3);
  for (const [i, j] of primeiras.entries()) await jogar(j, -28 + (j.rodada ?? 1) * 7, inteiro(5), inteiro(4) + (i % 2));
  for (const j of daCopa.filter((x) => (x.rodada ?? 0) > 3)) await mudar('jogos', j.id, { data: quando(((j.rodada ?? 4) - 3) * 4, '20:00'), local: 'Ginásio de Teste' });

  const agora = new Date().toISOString();
  const assinado = { assinada_casa_em: agora, assinada_visitante_em: agora, 'capitão_casa_nome': 'Capitão Um Teste', 'capitão_visitante_nome': 'Capitão Dois Teste' };
  await sumula(primeiras[0], { status: 'validada', validada_em: agora, validada_por: coordenacao, ...assinado });
  await sumula(primeiras[1], { status: 'pendente_assinatura' });
  await sumula(primeiras[2], { status: 'contestada', motivo_contestacao: 'O segundo gol foi de outro atleta.' });

  // Próximo jogo da Copa: do delegado, com transmissão.
  const proximo = daCopa.find((j) => (j.rodada ?? 0) === 4);
  if (proximo) {
    await mudar('jogos', proximo.id, { delegado_id: delegado });
    await inserir('transmissoes', { jogo_id: proximo.id, plataforma: 'youtube', url: 'https://www.youtube.com/@TVArenaVale' });
  }

  const mata: OpcoesMataMata = {
    ida_volta: false, final_ida_volta: false, terceiro_lugar: false, chave: 'sorteio', sets_melhor_de: 3,
    desempate: { prorrogacao: false, gol_fora: false, final: 'penaltis' },
  };
  const society = await campeonato('Taça Teste de Society', 'futebol7', 'gols', times.slice(0, 8), { tipo: 'mata_mata', mata });
  for (const j of (await jogosDe(society.id)).filter((x) => x.time_casa_id && x.time_visitante_id).slice(0, 2)) await jogar(j, -5, 2 + inteiro(2), inteiro(2));
  await recalcular(society.id, portasCampeonato(sb));

  // Torneio em dupla eliminação com recompra: 1ª rodada das duas chaves jogada, duas recompras (uma paga).
  const torneio = await campeonato('Torneio de Verão Teste', 'futebol7', 'gols', times.slice(0, 8), {
    tipo: 'dupla_eliminacao', desempate: mata.desempate, sets_melhor_de: 3, recompra: { valor: 30, ate_rodada: 2 },
  }, true, false, 'torneio');
  const portasTorneio = portasCampeonato(sb);
  const daFaseDoTorneio = async (fase: string) => {
    const { data, error } = await sb.from('jogos').select('id, ordem, rodada, time_casa_id, time_visitante_id').eq('campeonato_id', torneio.id).eq('fase', fase).order('ordem');
    if (error) throw new Error(`jogos do torneio: ${error.message}`);
    return (data ?? []) as Jogo[];
  };
  for (const j of await daFaseDoTorneio('Principal: Rodada 1')) await jogar(j, -3, 2 + inteiro(2), inteiro(2));
  await recalcular(torneio.id, portasTorneio);
  const l1 = await daFaseDoTorneio('Perdedores: Rodada 1');
  for (const j of l1) await jogar(j, -1, 2 + inteiro(2), inteiro(2));
  await recalcular(torneio.id, portasTorneio);
  const recompras: string[] = [];
  for (const j of l1) {
    const r = await registrarRecompra(torneio.id, j.time_visitante_id as string, portasTorneio);
    if ('erro' in r) throw new Error(`recompra: ${r.erro}`);
    recompras.push(r.id);
  }
  const paga = await mexerNaRecompra(torneio.id, recompras[0], 'pagar', portasTorneio);
  if ('erro' in paga) throw new Error(`recompra paga: ${paga.erro}`);

  // Ainda escondido: serve para testar "Liberar no site".
  await campeonato('Liga Teste de Vôlei', 'volei', 'sets', times.slice(4, 8), { tipo: 'pontos_corridos', ida_volta: false, final_entre: null, mata: null }, false);

  // Liberado e sem jogos, esperando o sorteio dos grupos: serve para testar o sorteio ao vivo.
  const sorteio = await campeonato('Copa Teste do Sorteio', 'futsal', 'gols', times.slice(0, 8), {
    tipo: 'grupos_mata_mata', grupos: 2, passam_por_grupo: 2, melhores_extras: 0, montagem: 'sorteio', ida_volta_grupos: false, mata,
  }, true, true);

  // ── equipe ligada aos campeonatos ──
  await inserir('campeonato_moderadores', { profile_id: moderador, campeonato_id: futsal.id });
  await inserir('campeonato_moderadores', { profile_id: moderador, campeonato_id: sorteio.id });
  await inserir('campeonato_moderadores', { profile_id: moderador, campeonato_id: torneio.id });
  {
    const { error } = await sb.from('campeonatos').update({ organizacao: false }).eq('id', torneio.id);
    if (error) throw new Error(`pacote do torneio: ${error.message}`);
  }
  const [timeA, timeB] = [primeiras[1].time_casa_id, primeiras[1].time_visitante_id];
  await inserir('time_capitaes', { profile_id: capitaoA, campeonato_id: futsal.id, time_id: timeA });
  await inserir('time_capitaes', { profile_id: capitaoB, campeonato_id: futsal.id, time_id: timeB });
  await inserir('time_capitaes', { profile_id: capitaoNovo, campeonato_id: society.id, time_id: null });

  // ── inscrições esperando resposta ──
  const pedido = (equipe: string, n: number) => ({
    equipe_nome: equipe, cidade: 'Blumenau', modalidade: 'Futsal', categoria: 'Livre', responsavel_nome: `Responsável ${n} Teste`, responsavel_cpf: cpfDeTeste(900 + n),
    responsavel_telefone: `4790000000${n}`, responsavel_email: null, autorizacao_responsavel: true, status: 'pendente',
    atletas: Array.from({ length: 5 }, (_, i) => ({ nome: `${NOMES[(n * 5 + i) % NOMES.length]} Inscrito Teste ${n}${i}`, camisa: String(i + 1), posicao: POSICOES[i], documento: cpfDeTeste(950 + n * 10 + i) })),
  });
  await varios('solicitacoes_inscricao', [pedido('Equipe Aprovar Teste', 1), pedido('Equipe Recusar Teste', 2)]);
  const esperando = await inserir('times', { nome: 'Time Esperando Teste', sigla: 'ESP', cidade: 'Gaspar' });
  await inserir('inscricoes', { campeonato_id: society.id, time_id: esperando.id, status: 'pendente', categoria: 'Livre' });

  // ── notícias, curtidas e comentários ──
  const noticias: string[] = [];
  for (const [i, n] of [
    ['Copa Teste de Futsal chega à quarta rodada', 'arena', 'futsal', true],
    ['Leões do Teste vencem e assumem a ponta', 'arena', 'futsal', false],
    ['Taça Teste de Society define os semifinalistas', 'arena', 'futebol7', false],
    ['Notícia de teste do esporte mundial', 'mundo', null, false],
    ['Segunda notícia de teste do esporte mundial', 'mundo', null, false],
    ['Rascunho de teste: ninguém vê no site', 'arena', null, false],
  ].entries()) {
    const [titulo, aba, modalidade, destaque] = n;
    const rascunho = String(titulo).startsWith('Rascunho');
    const x = await inserir('noticias', {
      titulo, aba, modalidade, destaque, categoria: 'geral', tipo_midia: 'foto', imagem_url: '/og-banner.jpg', status: rascunho ? 'rascunho' : 'publicado',
      descricao: 'Texto inventado para testar a página de notícia.\n\nNada do que está escrito aqui aconteceu de verdade.', ativo: true, publicado_em: rascunho ? null : new Date(Date.now() - i * DIA).toISOString(),
    });
    if (!rascunho) noticias.push(x.id);
  }
  await varios('noticia_curtidas', noticias.slice(0, 3).flatMap((id, i) => [torcedor, capitaoA, moderador].slice(0, 3 - i).map((p) => ({ noticia_id: id, profile_id: p }))));
  await varios('noticia_comentarios', [
    { noticia_id: noticias[0], profile_id: torcedor, autor_nome: 'Torcedor Teste', texto: 'Comentário de teste já liberado.', status: 'aprovado' },
    { noticia_id: noticias[0], profile_id: torcedor, autor_nome: 'Torcedor Teste', texto: 'Comentário de teste esperando a coordenação.', status: 'pendente' },
  ]);

  // ── patrocinadores, destaques, agenda avulsa e pagamentos ──
  await varios('patrocinadores', [
    { nome: 'Padaria Teste', cota: 'Ouro', valor_mensal: 500, logo_initials: 'PADT', logo_cor: '#f59e0b', categoria: 'Alimentação', ativo: true },
    { nome: 'Oficina Teste', cota: 'Bronze', valor_mensal: 150, logo_initials: 'OFIC', logo_cor: '#3b82f6', categoria: 'Automotivo', ativo: true },
    { nome: 'Mercado Escondido Teste', cota: 'Apoio', valor_mensal: 80, logo_initials: 'MERC', logo_cor: '#10b981', categoria: 'Mercado', ativo: false },
  ]);
  await varios('atletas_destaque', times.slice(0, 3).map((t, i) => ({ atleta_nome: t.atletas[4].nome, time_nome: t.nome, campeonato_nome: 'Copa Teste de Futsal', modalidade: 'Futsal', foto_url: '/og-banner.jpg', ativo: true, ordem: i + 1 })));
  await inserir('agenda_jogos', { modalidade: 'futsal', equipe_casa: 'Visitantes do Teste', equipe_fora: 'Convidados do Teste', data_hora: new Date(Date.now() + 6 * DIA).toISOString(), local: 'Quadra de Teste', status: 'Agendado' });
  // Chave aleatória só de zeros: nenhum banco aceita, então ninguém paga por engano.
  await sb.from('pagamento_config').upsert({ id: 'main', pix_chave: '00000000-0000-0000-0000-000000000000', pix_nome: 'TESTE NAO PAGAR', pix_cidade: 'BLUMENAU' });
  await varios('cobrancas', [
    { descricao: 'Taxa de inscrição (teste)', pagador_nome: 'Leões do Teste', valor: 150, status: 'aberta' },
    { descricao: 'Taxa de inscrição (teste)', pagador_nome: 'Tigres do Teste', valor: 150, status: 'informada', informada_em: agora },
    { descricao: 'Cota Ouro (teste)', pagador_nome: 'Padaria Teste', valor: 500, status: 'paga', paga_em: agora },
  ]);
}

async function apagarContasAntigas(sb: SupabaseClient) {
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) if (u.email?.endsWith(DOMINIO)) await sb.auth.admin.deleteUser(u.id);
}

if (process.argv[1]?.endsWith('popular-teste.ts')) {
  (async () => {
    const env = carregarEnvTeste();
    const sb = createClient(env.url, env.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const senha = process.env.TEST_SENHA_CONTAS || `Teste-${randomBytes(6).toString('hex')}`;
    await apagarContasAntigas(sb);
    await resetarBancoTeste();
    // Com o Histórico (0028) gravado, a conta pode não sair antes de o banco ser limpo: tenta de novo.
    await apagarContasAntigas(sb);
    // A API leva alguns segundos para enxergar as tabelas recém-criadas.
    for (let i = 0; i < 30; i += 1) {
      const { error } = await sb.from('cobrancas').select('id').limit(1);
      if (!error) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    await popular(sb, senha);
    console.log(`Banco de TESTES pronto. Contas (a senha é a mesma para todas): ${senha}`);
    for (const c of ['coordenacao', 'moderador', 'capitao1', 'capitao2', 'capitao3', 'delegado', 'torcedor']) console.log(`  ${c}${DOMINIO}`);
  })().catch((e) => {
    console.error((e as Error).message);
    process.exit(1);
  });
}
