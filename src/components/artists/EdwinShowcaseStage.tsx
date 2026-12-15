'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Play,
  X,
  ArrowRight,
  Clock,
  FolderDown,
  MessageCircle,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

interface VideoItem {
  id: string;
  title: string;
  subtitle: string;
  duration: string;
}

const EDWIN_VIDEOS: VideoItem[] = [
  {
    id: 'tx3Jc5A-0Lk',
    title: 'Andriu Mathyun, Edwin Agudelo - Amantes y amigos',
    subtitle: 'Bachata · Official Video',
    duration: '03:45',
  },
  {
    id: '7yybH70StV0',
    title: 'Canción para Emigrantes por el mundo, Mi propia realidad',
    subtitle: 'Interpretación original en directo',
    duration: '04:12',
  },
  {
    id: '0DSEsWA9JsA',
    title: 'Algún día Mamá',
    subtitle: 'Sesión acústica y voz',
    duration: '03:58',
  },
  {
    id: 'jTU8aBsX2ik',
    title: 'Acompáñame (Edwin Agudelo)',
    subtitle: 'Directo oficial',
    duration: '03:30',
  },
];

interface RepertoireGroup {
  id: string;
  title: string;
  formatLabel: string;
  duration: string;
  description: string;
  pieces: string[];
  bookingHref: string;
}

const REPERTOIRE_GROUPS: RepertoireGroup[] = [
  {
    id: 'ceremonia',
    title: 'Ceremonia & Cóctel de Autor',
    formatLabel: 'Solista · Guitarra & Voz',
    duration: '60 – 90 min',
    description:
      'Selección acústica elegante para entradas nupciales, cóctel en jardín y recepciones privadas.',
    pieces: [
      'Boleros clásicos de salón',
      'Balada acústica internacional',
      'Adaptaciones a petición de los novios',
    ],
    bookingHref: '/presupuesto?artista=edwin-agudelo&formato=solista',
  },
  {
    id: 'gala',
    title: 'Gala Corporativa & Cena',
    formatLabel: 'Dúo / Trío Acústico',
    duration: '90 – 120 min',
    description:
      'Repertorio versátil para entregas de premios, cenas de empresa y eventos institucionales.',
    pieces: [
      'Jazz latino & Bossa nova',
      'Clásicos en español e inglés',
      'Clímax progresivo para sobremesa',
    ],
    bookingHref: '/presupuesto?artista=edwin-agudelo&formato=trio',
  },
  {
    id: 'fiesta',
    title: 'Show Central & Gran Formato',
    formatLabel: 'Banda Completa en Directo',
    duration: '120 min',
    description:
      'Espectáculo de alto impacto con sección rítmica completa para pista, festivales y grandes bodas.',
    pieces: [
      'Bachata, salsa y fusión latina',
      'Éxitos bailables de todas las décadas',
      'Cierre con repertorio de fiesta',
    ],
    bookingHref: '/presupuesto?artista=edwin-agudelo&formato=banda',
  },
];

const EPK_DRIVE_URL =
  'https://drive.google.com/drive/u/1/folders/1rPxwYyY-evLP-ayAhTBDaZ7Ws03rgFPJ';

interface EdwinShowcaseStageProps {
  gallerySlot?: React.ReactNode;
}

export function EdwinShowcaseStage({
  gallerySlot,
}: EdwinShowcaseStageProps): React.JSX.Element {
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const whatsappDigits = CENTRALITA_EAR_OS.replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${whatsappDigits}`;

  return (
    <>
      {/* BLOQUE 2: VÍDEOS EN DIRECTO (4 IDS REALES + MODAL NOCOOKIE) */}
      <section
        id="videos"
        aria-label="Vídeos en directo de Edwin Agudelo"
        className="mx-auto max-w-6xl px-4 py-14 sm:px-6"
      >
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ecb613]">
              02 · Escenario en Directo
            </p>
            <h2 className="mt-1 font-serif text-3xl font-bold text-[#F4F1EA] sm:text-4xl">
              Escenario en vivo
            </h2>
          </div>
          <p className="text-sm text-[#F4F1EA]/65">
            Selecciona cualquier actuación para reproducirla en pantalla limpia.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {EDWIN_VIDEOS.map((video) => (
            <button
              key={video.id}
              type="button"
              onClick={() => setActiveVideo(video)}
              className="group overflow-hidden rounded-2xl border border-[#ecb613]/20 bg-[#0A0A0F] text-left transition-all hover:border-[#ecb613]/60 hover:-translate-y-0.5"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                <img
                  src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                  alt={video.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/35 transition-colors group-hover:bg-black/20">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ecb613] text-[#030305] shadow-lg transition-transform group-hover:scale-110">
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  </span>
                </div>
                <span className="absolute bottom-2 right-2 rounded bg-black/80 px-2 py-0.5 text-[11px] font-medium text-[#F4F1EA]">
                  {video.duration}
                </span>
              </div>
              <div className="p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#ecb613]">
                  {video.subtitle}
                </p>
                <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-[#F4F1EA]">
                  {video.title}
                </h3>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* BLOQUE 3: FORMATOS Y TARIFAS */}
      <section
        id="formatos"
        aria-label="Formatos y tarifas de Edwin Agudelo"
        className="mx-auto max-w-6xl px-4 py-14 sm:px-6"
      >
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ecb613]">
              03 · Formatos y Tarifas
            </p>
            <h2 className="mt-1 font-serif text-3xl font-bold text-[#F4F1EA] sm:text-4xl">
              Tres formatos a medida
            </h2>
          </div>
          <p className="text-sm text-[#F4F1EA]/65">
            Desde 350 € (cupón &lt;100 km) · 550 € tarifa estándar solista.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {REPERTOIRE_GROUPS.map((group) => (
            <article
              key={group.id}
              className="flex flex-col justify-between rounded-3xl border border-[#ecb613]/20 bg-[#0A0A0F]/90 p-6 transition-colors hover:border-[#ecb613]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#ecb613]">
                  <span className="font-semibold uppercase tracking-wider">
                    {group.formatLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#ecb613]/30 px-2.5 py-0.5 text-[11px]">
                    <Clock className="h-3 w-3" />
                    {group.duration}
                  </span>
                </div>
                <h3 className="mt-3 font-serif text-2xl font-bold text-[#F4F1EA]">
                  {group.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#F4F1EA]/75">
                  {group.description}
                </p>
                <ul className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm text-[#F4F1EA]/85">
                  {group.pieces.map((piece) => (
                    <li key={piece} className="flex items-start gap-2">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#ecb613]" />
                      <span>{piece}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={group.bookingHref}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-4 py-3 text-sm font-bold text-[#030305] transition-colors hover:bg-[#f5c83b]"
              >
                Solicitar este formato
                <ArrowRight className="h-4 w-4" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* BLOQUE 4: GALERÍA CURVA CONTENIDA */}
      {gallerySlot ? (
        <section
          id="galeria"
          aria-label="Galería fotográfica de Edwin Agudelo"
          className="mx-auto max-w-6xl px-4 py-10 sm:px-6"
        >
          {gallerySlot}
        </section>
      ) : null}

      {/* BLOQUE 5: CONTRATACIÓN Y KIT DE PRENSA (EPK) */}
      <section
        id="contratacion-epk"
        aria-label="Contratación y Kit de Prensa"
        className="mx-auto max-w-6xl px-4 py-14 sm:px-6"
      >
        <div className="rounded-3xl border border-[#ecb613]/30 bg-gradient-to-br from-[#0D0D14] via-[#07070B] to-[#030305] p-8 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ecb613]">
                05 · Contratación &amp; Kit de Prensa
              </p>
              <h2 className="mt-2 font-serif text-3xl font-bold text-[#F4F1EA] sm:text-4xl">
                Lleva a Edwin Agudelo a tu escenario
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#F4F1EA]/75">
                Calcula tu presupuesto personalizado al instante, habla directamente con nuestro
                equipo de contratación o accede al Kit de Prensa oficial con material aprobado para
                medios y promotores.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <Link
                href="/presupuesto?artista=edwin-agudelo"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-5 py-3.5 text-sm font-bold text-[#030305] transition-colors hover:bg-[#f5c83b]"
              >
                Calcular presupuesto y reservar
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#ecb613]/40 bg-[#0A0A0F] px-5 py-3.5 text-sm font-semibold text-[#F4F1EA] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
              >
                <MessageCircle className="h-4 w-4 text-[#ecb613]" />
                WhatsApp Contratación ({CENTRALITA_EAR_OS})
              </a>
              <a
                href={EPK_DRIVE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-[#F4F1EA]/90 transition-colors hover:border-[#ecb613]/50 hover:text-[#ecb613]"
              >
                <FolderDown className="h-4 w-4 text-[#ecb613]" />
                Descargar Kit de Prensa (EPK Oficial)
                <ExternalLink className="h-3.5 w-3.5 opacity-70" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* MODAL LIMPIO YOUTUBE NOCOOKIE */}
      {activeVideo ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeVideo.title}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-[#ecb613]/40 bg-[#050507] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="min-w-0 pr-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#ecb613]">
                  {activeVideo.subtitle}
                </p>
                <h3 className="truncate text-sm font-semibold text-[#F4F1EA]">
                  {activeVideo.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar vídeo"
                onClick={() => setActiveVideo(null)}
                className="rounded-lg p-1.5 text-[#F4F1EA]/70 transition-colors hover:bg-white/10 hover:text-[#F4F1EA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.id}?autoplay=1&rel=0`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
