'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Play,
  Pause,
  Disc3,
  Download,
  Youtube,
  Music2,
  Clock,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { usePersistentAudio, type PersistentAudioTrack } from '@/context/PersistentAudioContext';
import { useCart } from '@/components/checkout/CartContext';
import { EDWIN_GALERIA_SEO } from '@/lib/artists/edwin-galeria';
import {
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
} from '@/lib/constants/ear-os-ssot';

const EDWIN_AUDIO_TRACKS: readonly PersistentAudioTrack[] = [
  {
    id: 'edwin-podcast-cumpleanos',
    title: 'Presentación Oficial & Serenata de Gala',
    artist: 'Edwin Agudelo',
    genre: 'Voz Tenor & Mariachi',
    src: '/media/edwin/podcast-cumpleanos-edwin.m4a',
    coverSrc: '/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp',
    bookingHref: '/reservar/solista',
    priceEur: TARIFA_BASE_SOLISTA_EUR,
  },
];

const EDWIN_LIVE_VIDEOS = [
  {
    id: 'tx3Jc5A-0Lk',
    title: 'Amantes y Amigos (Videoclip Oficial)',
    venue: 'Producción Cinematográfica · Pablo Quispe',
    duration: '01:59',
    tag: '165K+ Vistas',
  },
  {
    id: '7yybH70StV0',
    title: 'Mi Propia Realidad (Directo)',
    venue: 'Teatro La Latina, Madrid',
    duration: '03:45',
    tag: '1.000+ Asistentes',
  },
] as const;

const REPERTOIRE_GROUPS = [
  {
    group: 'Solista Tenor de Gala',
    duration: '45 – 60 min',
    priceEur: TARIFA_BASE_SOLISTA_EUR,
    items: ['Serenatas privadas y pedidas de mano', 'Cóctel de bienvenida con sonido Bose F1', 'Bolero clásico, ranchera lírica y balada'],
  },
  {
    group: 'Agrupación Mariachi (4 – 5 Músicos)',
    duration: '60 min',
    priceEur: 750,
    items: ['Ceremonias, bodas de plata/oro y banquetes', '2 trompetas, violín, vihuela, guitarrón y voz', 'Repertorio tradicional mexicano y fusión'],
  },
  {
    group: 'Gran Concierto & Ayuntamientos',
    duration: '90 min',
    priceEur: 1800,
    items: ['Teatros, plazas mayores y galas corporativas', 'Rider técnico completo con ingeniería acústica', 'Bloqueo de fecha con 100 € deducibles'],
  },
] as const;

export function EdwinShowcaseStage(): React.JSX.Element {
  const router = useRouter();
  const { currentTrack, isPlaying, playTrack } = usePersistentAudio();
  const { addItem } = useCart();
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  const handleBookFormat = (groupTitle: string, priceEur: number) => {
    addItem({
      id: `edwin-${groupTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: `Edwin Agudelo · ${groupTitle}`,
      category: 'artista',
      providerId: 'edwin-agudelo',
      providerName: 'Edwin Agudelo',
      unitPriceEur: priceEur,
      quantity: 1,
      badge: 'VERIFICADO',
    });
    router.push('/presupuesto');
  };

  return (
    <div className="space-y-12">
      {/* 1. VOLTS: Reproductor Persistente & Formatos */}
      <section aria-label="Audición oficial y formatos" className="rounded-3xl border border-[#ecb613]/25 bg-[#050507] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#ecb613]">Escucha en directo sin cortes</p>
            <h3 className="mt-1 font-serif text-2xl text-[#F4F1EA]">Audición Oficial · Edwin Agudelo</h3>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 text-xs font-medium text-[#ecb613]">
            <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reproductor persistente al navegar</span>
          </span>
        </div>

        <div className="mt-5 grid gap-4">
          {EDWIN_AUDIO_TRACKS.map((track) => {
            const isCurrent = currentTrack?.id === track.id;
            const playingThis = isCurrent && isPlaying;
            return (
              <div
                key={track.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-black/40 p-4"
              >
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => playTrack(track)}
                    aria-label={playingThis ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ecb613] text-black transition hover:bg-[#f6c83b]"
                  >
                    {playingThis ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}
                  </button>
                  <div>
                    <p className="font-semibold text-[#F4F1EA]">{track.title}</p>
                    <p className="text-xs text-[#8E8A80]">{track.artist} · {track.genre}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleBookFormat('Solista Tenor de Gala', TARIFA_BASE_SOLISTA_EUR)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#ecb613]/40 bg-[#ecb613]/10 px-4 py-2 text-xs font-semibold text-[#ecb613] hover:bg-[#ecb613]/20"
                >
                  <span>Reservar formato ({TARIFA_BASE_SOLISTA_EUR} €)</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. REYNA: Video Carousel en directo */}
      <section aria-label="Vídeos en directo" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#ecb613]">Escenario & Cinematografía</p>
            <h3 className="mt-1 font-serif text-2xl text-[#F4F1EA]">Actuaciones y Videoclips</h3>
          </div>
        </div>
        <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory">
          {EDWIN_LIVE_VIDEOS.map((vid) => {
            const isOpen = activeVideoId === vid.id;
            return (
              <div
                key={vid.id}
                className="w-full min-w-[290px] sm:min-w-[420px] snap-center overflow-hidden rounded-2xl border border-white/10 bg-[#050507]"
              >
                <div className="relative aspect-video w-full bg-black">
                  {isOpen ? (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${vid.id}?autoplay=1`}
                      title={vid.title}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveVideoId(vid.id)}
                      className="group relative flex h-full w-full items-center justify-center"
                      aria-label={`Reproducir vídeo ${vid.title}`}
                    >
                      <img
                        src={`https://i.ytimg.com/vi/${vid.id}/hqdefault.jpg`}
                        alt={vid.title}
                        loading="lazy"
                        className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100"
                      />
                      <span className="absolute flex h-14 w-14 items-center justify-center rounded-full bg-[#ecb613] text-black shadow-lg">
                        <Youtube className="h-6 w-6" aria-hidden="true" />
                      </span>
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold text-sm text-[#F4F1EA]">{vid.title}</p>
                    <p className="text-xs text-[#8E8A80]">{vid.venue}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] tabular-nums text-[#ecb613]">
                    {vid.duration} · {vid.tag}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Repertorio en 3 grupos con duraciones + reserva 1 clic */}
      <section aria-label="Repertorio y formatos con duración" className="space-y-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#ecb613]">Repertorio & Contratación Directa</p>
          <h3 className="mt-1 font-serif text-2xl text-[#F4F1EA]">Tres Formatos Listos para Reservar</h3>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {REPERTOIRE_GROUPS.map((grp) => (
            <div
              key={grp.group}
              className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#050507] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#ecb613]">
                  <span className="inline-flex items-center gap-1">
                    <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Formato oficial
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-white/70">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {grp.duration}
                  </span>
                </div>
                <h4 className="mt-2 font-serif text-xl text-[#F4F1EA]">{grp.group}</h4>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#ecb613]">
                  {grp.priceEur.toLocaleString('es-ES')} €
                </p>
                <ul className="mt-4 space-y-2 text-xs text-zinc-300">
                  {grp.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ecb613]" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => handleBookFormat(grp.group, grp.priceEur)}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-4 py-2.5 text-xs font-bold text-black hover:bg-[#f6c83b]"
              >
                <span>Bloquear fecha ({DEPOSITO_STRIPE_EUR} € fianza)</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Kit de Prensa (EPK) con descarga directa de fotos aprobadas */}
      <section aria-label="Kit de prensa descargable" className="rounded-2xl border border-white/10 bg-[#050507] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#ecb613]">Prensa, Festivales & Ayuntamientos</p>
            <h3 className="mt-1 font-serif text-xl text-[#F4F1EA]">Kit de Prensa & Fotos Oficiales Aprobadas</h3>
            <p className="mt-1 text-xs text-[#8E8A80]">Descarga directa en alta resolución para cartelería y programas culturales.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {EDWIN_GALERIA_SEO.slice(0, 3).map((foto, i) => (
              <a
                key={foto.src}
                href={foto.src}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#ecb613]/50 hover:text-[#ecb613]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Foto Prensa 0{i + 1}</span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
