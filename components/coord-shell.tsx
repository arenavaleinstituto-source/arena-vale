'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { Profile, Patrocinador } from '@/lib/supabase/types';
import { CoordSumulas } from './coord-sumulas';
import { CoordModeradores } from './coord-moderadores';
import { CoordDelegados } from './coord-delegados';
import { CoordCapitaes } from './coord-capitaes';
import { CoordConfig } from './coord-config';
import { CoordJogos } from './coord-jogos';
import { CoordCampeonatos } from './coord-campeonatos';
import { AbaAoVivo } from './painel/AbaAoVivo';
import { AbaNoticias } from './painel/AbaNoticias';
import { AbaGaleria } from './painel/AbaGaleria';
import { AbaVideos } from './painel/AbaVideos';
import { ABAS_COORD, abaValida, type IdAba } from './painel/abas';
import { CoordDestaques } from './coord-destaques';
import { AbaInscricoes } from './painel/AbaInscricoes';
import { AbaEquipes } from './painel/AbaEquipes';
import { AbaComentarios } from './painel/AbaComentarios';
import { AbaPagamentos } from './painel/AbaPagamentos';
import { AbaPatrocinadores } from './painel/AbaPatrocinadores';

export type StatsPainel = {
  campeonatos: number;
  equipes: number;
  jogos: number;
  videos: number;
  inscricoes_pendentes: number;
};

interface Props {
  user: Profile;
  stats: StatsPainel;
  patrocinadores: Patrocinador[];
  aoVivoDetectado: boolean;
}

/** Painel da coordenação no visual da mídia esportiva (spec Fase 3, seção 12). */
export function CoordShell({ user, stats, patrocinadores, aoVivoDetectado }: Props) {
  const router = useRouter();
  const pathname = usePathname() ?? '/coordenador';
  const params = useSearchParams();
  const [tab, setTab] = useState<IdAba>(() => abaValida(params?.get('aba') ?? null));

  function abrir(id: IdAba) {
    setTab(id);
    router.replace(`${pathname}?aba=${id}`, { scroll: false });
  }

  const handleLogout = async () => {
    await createClient().auth.signOut();
    location.href = '/';
  };

  const iniciais = user.full_name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="grid gap-6">
      {/* Cabeçalho */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-av-linha bg-av-grafite p-5">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="ARENA VALE" className="h-12 w-auto" />
          <div>
            <h1 className="font-display text-2xl font-extrabold uppercase leading-none">Painel da coordenação</h1>
            <p className="mt-1 text-sm text-av-cinza">Bem-vindo, {user.full_name}.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/" className="btn-leve">
            Ver o site
          </Link>
          <div className="flex items-center gap-3 rounded-full border border-av-linha py-1.5 pl-1.5 pr-4">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-av-vermelho font-display text-sm font-black">{iniciais}</span>
            <span className="grid leading-tight">
              <strong className="text-sm">{user.full_name}</strong>
              <small className="text-xs text-av-cinza">Coordenador</small>
            </span>
          </div>
          <button type="button" onClick={handleLogout} className="btn-leve">
            Sair
          </button>
        </div>
      </header>

      {/* Abas */}
      <div role="tablist" aria-label="Seções do painel" className="grid grid-cols-2 gap-2.5 rounded-[22px] border border-av-linha bg-av-grafite p-4 sm:grid-cols-3 lg:grid-cols-6">
        {ABAS_COORD.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={tab === a.id}
            onClick={() => abrir(a.id)}
            className={`w-full truncate rounded-full border px-3 py-2.5 text-center font-rotulo text-sm font-bold uppercase tracking-wider transition ${
              tab === a.id ? 'border-av-vermelho bg-av-vermelho text-white shadow-[0_8px_20px_rgba(229,9,20,.35)]' : 'border-av-linha bg-av-preto text-av-cinza hover:border-av-vermelho hover:text-white'
            }`}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'visao' && (
          <div className="panel grid gap-4">
            <h2 className="titulo-secao !text-left !text-2xl">Números da Arena</h2>
            <p className="text-sm text-av-cinza">Para conhecimento da equipe: não aparece no site.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { rotulo: 'Campeonatos', valor: stats.campeonatos },
                { rotulo: 'Equipes', valor: stats.equipes },
                { rotulo: 'Jogos', valor: stats.jogos },
                { rotulo: 'Vídeos no canal', valor: stats.videos },
              ].map((s) => (
                <div key={s.rotulo} className="border-l-[3px] border-av-vermelho py-1.5 pl-4">
                  <strong className="block font-display text-5xl font-extrabold leading-none">{s.valor}</strong>
                  <span className="font-rotulo text-sm font-bold uppercase tracking-widest text-av-cinza">{s.rotulo}</span>
                </div>
              ))}
            </div>
            {stats.inscricoes_pendentes > 0 && (
              <button type="button" onClick={() => abrir('inscricoes')} className="btn-forte w-fit">
                {stats.inscricoes_pendentes} inscrição(ões) aguardando aprovação
              </button>
            )}
          </div>
        )}

        {tab === 'aovivo' && <AbaAoVivo aoVivoDetectado={aoVivoDetectado} />}
        {tab === 'noticias' && <AbaNoticias />}
        {tab === 'galeria' && <AbaGaleria />}
        {tab === 'videos' && <AbaVideos />}
        {tab === 'jogos' && <CoordJogos />}
        {tab === 'campeonatos' && <CoordCampeonatos tipo="campeonato" />}
        {tab === 'torneios' && <CoordCampeonatos tipo="torneio" />}
        {tab === 'equipes' && <AbaEquipes />}
        {tab === 'inscricoes' && <AbaInscricoes />}
        {tab === 'sumulas' && <CoordSumulas />}
        {tab === 'moderadores' && <CoordModeradores />}
        {tab === 'delegados' && <CoordDelegados />}
        {tab === 'capitaes' && <CoordCapitaes />}
        {tab === 'comentarios' && <AbaComentarios />}
        {tab === 'patrocinadores' && <AbaPatrocinadores iniciais={patrocinadores} userId={user.id} />}
        {tab === 'pagamentos' && <AbaPagamentos />}
        {tab === 'destaques' && <CoordDestaques userId={user.id} />}
        {tab === 'config' && <CoordConfig />}
      </div>
    </div>
  );
}
