'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  FileDown,
  FolderDown,
  MessageCircle,
  Music,
  Play,
  Plus,
  Minus,
  Sparkles,
  X,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

interface VideoItem {
  id: string;
  title: string;
  subtitle: string;
  duration: string;
}

const FEATURED_VIDEO: VideoItem = {
  id: 'xf2Cv6BsCkw',
  title: 'Edwin Agudelo · Actuación en Directo (Zona Preferente)',
  subtitle: 'Directo Oficial · Bodas, Galas y Canción Personalizada',
  duration: '04:08',
};

const SECONDARY_VIDEOS: VideoItem[] = [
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
];

interface FormatOption {
  id: string;
  title: string;
  musiciansLabel: string;
  baseCents: number;
  standardCents?: number;
  duration: string;
  description: string;
  pieces: string[];
}

const FORMAT_OPTIONS: FormatOption[] = [
  {
    id: 'solista',
    title: 'Solista Premium',
    musiciansLabel: 'Voz de Edwin Agudelo + Equipo Bose',
    baseCents: 35000,
    standardCents: 55000,
    duration: '60 min',
    description:
      'Tarifa 350,00 € con cupón / 550,00 € estándar. Desplazamiento incluido hasta 100 km desde base.',
    pieces: [
      'Boleros y balada lírica de salón',
      'Sonorización profesional calibrada incluida',
      'Fianza 50 % en contratación directa',
    ],
  },
  {
    id: 'mariachi-5',
    title: '5 Músicos + Voz Edwin Agudelo',
    musiciansLabel: 'Formación Clásica (5)',
    baseCents: 75000,
    duration: '60 – 90 min',
    description:
      'Desplazamiento incluido hasta 100 km desde base. Ideal para cóctel, entrada nupcial o serenata.',
    pieces: [
      'Trompetas, violines, vihuela, guitarrón y voz',
      'Repertorio tradicional mexicano y gala',
      'Ampliable músico a músico',
    ],
  },
  {
    id: 'mariachi-9',
    title: '9 Músicos · Gala Imperial',
    musiciansLabel: 'Gran Formación (9)',
    baseCents: 115000,
    duration: '90 min',
    description:
      'Sección de cuerdas y metales ampliada para grandes fincas, salones y eventos corporativos.',
    pieces: [
      'Doble sección de violines y trompetas',
      'Puesta en escena coreografiada',
      'Desplazamiento incluido hasta 100 km desde base',
    ],
  },
  {
    id: 'mariachi-13',
    title: '13 Músicos · Orquesta Mariachi',
    musiciansLabel: 'Formato Auditorio (13)',
    baseCents: 155000,
    duration: '90 – 120 min',
    description:
      'Máxima presencia escénica para auditorios, ayuntamientos y celebraciones institucionales.',
    pieces: [
      'Sección sinfónica completa de mariachi',
      'Dirección musical y repertorio a medida',
      'Desplazamiento incluido hasta 100 km desde base',
    ],
  },
];

const APPLE_WHEEL_OCCASIONS = [
  'Boda · Ceremonia & Cóctel',
  'Boda · Sorpresa en Banquete',
  'Serenata & Pedida de Mano',
  'Aniversario & Cumpleaños VIP',
  'Gala Corporativa & Premios',
  'Fiestas Patronales & B2G',
  'Canción Personalizada en Directo',
] as const;

const REAL_REVIEWS = [
  {
    author: 'Laura & Javier · Boda en Madrid',
    text: 'La entrada con mariachi y la voz lírica de Edwin puso en pie a todo el jardín. Puntualidad y sonido impecables.',
  },
  {
    author: 'Dirección de Eventos · Empresa IBEX',
    text: 'Contratamos 9 músicos para nuestra cena anual. Gestión limpia, factura al día y ejecución exacta.',
  },
] as const;

const EPK_DRIVE_URL =
  'https://drive.google.com/drive/u/1/folders/1rPxwYyY-evLP-ayAhTBDaZ7Ws03rgFPJ';
const RIDER_PDF_URL = '/assets/docs/edwin-rider.pdf';
const EXTRA_MUSICIAN_MADRID_CENTS = 8000;
const EXTRA_MUSICIAN_OUTSIDE_CENTS = 12000;

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

interface AudioTrackItem {
  id: string;
  title: string;
  url: string;
}

interface EdwinShowcaseStageProps {
  gallerySlot?: React.ReactNode;
  audioTracks?: AudioTrackItem[];
}

export function EdwinShowcaseStage({
  gallerySlot,
  audioTracks = [],
}: EdwinShowcaseStageProps): React.JSX.Element {
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [extraMusicians, setExtraMusicians] = useState<number>(0);
  const [insideMadrid, setInsideMadrid] = useState<boolean>(true);
  const [selectedOccasion, setSelectedOccasion] = useState<string>(
    APPLE_WHEEL_OCCASIONS[0]
  );

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDate, setSelectedDate] = useState<string>('2027-06-19');
  const isPastDate = selectedDate < todayIso;

  const extraRateCents = insideMadrid
    ? EXTRA_MUSICIAN_MADRID_CENTS
    : EXTRA_MUSICIAN_OUTSIDE_CENTS;
  const extraMusiciansTotalCents = extraMusicians * extraRateCents;

  const whatsappDigits = CENTRALITA_EAR_OS.replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    `Hola, solicito información para contratar a Edwin Agudelo (${selectedOccasion}, fecha ${selectedDate}).`
  )}`;

  return (
    <>
      {/* CAPÍTULO 02: ESCENARIO EN DIRECTO (VÍDEO DESTACADO + 3 VÍDEOS + AUDIO REAL) */}
      <section
        id="escenario"
        aria-label="Vídeos en directo de Edwin Agudelo"
        className="space-y-8"
      >
        <div className="border-b border-white/10 pb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFEEC8]">
              02 · Escenario en Directo
            </p>
            <h2 className="mt-1 font-serif text-3xl text-[#F4F1EA] sm:text-4xl">
              Directo oficial y audio de sala
            </h2>
          </div>
          <p className="text-xs text-[#8E8A80]">
            Reproducción limpia sin cookies publicitarias.
          </p>
        </div>

        {/* Vídeo destacado grande arriba: xf2Cv6BsCkw */}
        <button
          type="button"
          onClick={() => setActiveVideo(FEATURED_VIDEO)}
          className="group relative block w-full overflow-hidden rounded-[2px] border border-[#FFEEC8]/35 bg-[#0A0A0F] text-left"
        >
          <div className="relative aspect-[16/7] w-full overflow-hidden bg-black">
            <img
              src={`https://i.ytimg.com/vi/${FEATURED_VIDEO.id}/hqdefault.jpg`}
              alt={FEATURED_VIDEO.title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080807] via-black/30 to-transparent" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFEEC8] text-[#080807] transition-transform group-hover:scale-110">
                <Play strokeWidth={1.5} className="ml-0.5 h-7 w-7 fill-current" />
              </span>
            </div>
            <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
                  {FEATURED_VIDEO.subtitle}
                </p>
                <h3 className="font-serif text-2xl text-[#F4F1EA]">
                  {FEATURED_VIDEO.title}
                </h3>
              </div>
              <span className="rounded-[2px] bg-black/80 px-2.5 py-1 font-mono text-xs text-[#F4F1EA]">
                {FEATURED_VIDEO.duration}
              </span>
            </div>
          </div>
        </button>

        {/* Fila inferior: hasta 3 vídeos */}
        <div className="grid gap-5 sm:grid-cols-3">
          {SECONDARY_VIDEOS.map((video) => (
            <button
              key={video.id}
              type="button"
              onClick={() => setActiveVideo(video)}
              className="group overflow-hidden rounded-[2px] border border-white/10 bg-[#0A0A0F] text-left transition-colors hover:border-[#FFEEC8]/60"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                <img
                  src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                  alt={video.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/20">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFEEC8] text-[#080807]">
                    <Play strokeWidth={1.5} className="ml-0.5 h-5 w-5 fill-current" />
                  </span>
                </div>
                <span className="absolute bottom-2 right-2 rounded-[2px] bg-black/80 px-2 py-0.5 font-mono text-[10px] text-[#F4F1EA]">
                  {video.duration}
                </span>
              </div>
              <div className="p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#FFEEC8]">
                  {video.subtitle}
                </p>
                <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-[#F4F1EA]">
                  {video.title}
                </h3>
              </div>
            </button>
          ))}
        </div>

        {/* Reproductor de Audio Real (sin pitidos sintéticos) */}
        <div className="rounded-[2px] border border-white/10 bg-[#08080C] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Music strokeWidth={1.5} className="h-5 w-5 text-[#FFEEC8]" />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
                  Archivo Sonoro Oficial
                </p>
                <p className="text-xs text-[#BDBAB3]">
                  {audioTracks.length > 0
                    ? `${audioTracks.length} pistas reales disponibles desde la ficha oficial.`
                    : 'Pistas oficiales próximamente.'}
                </p>
              </div>
            </div>
            {audioTracks.length > 0 ? (
              <div className="flex flex-wrap gap-3">
                {audioTracks.map((track) => (
                  <div key={track.id} className="space-y-1">
                    <span className="block font-mono text-[10px] text-[#F4F1EA]">
                      {track.title}
                    </span>
                    <audio controls preload="none" src={track.url} className="h-8" />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* CAPÍTULO 03: FORMATOS, MÚSICOS EXTRA, RULETA DE OCASIONES Y TARIFAS */}
      <section
        id="formatos"
        aria-label="Formatos, ocasiones y tarifas de Edwin Agudelo"
        className="space-y-8"
      >
        <div className="border-b border-white/10 pb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFEEC8]">
              03 · Formatos, Ocasiones y Tarifas
            </p>
            <h2 className="mt-1 font-serif text-3xl text-[#F4F1EA] sm:text-4xl">
              Solista Premium o Mariachi de 5, 9 y 13 músicos
            </h2>
          </div>
          <p className="text-xs text-[#BDBAB3]">
            Desplazamiento incluido hasta 100 km desde base.
          </p>
        </div>

        {/* Selector interactivo de músicos adicionales (80 € Madrid / 120 € fuera) */}
        <div className="rounded-[2px] border border-white/10 bg-[#08080C] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
              Personaliza el número de músicos adicionales
            </p>
            <p className="text-xs text-[#BDBAB3] tabular-nums">
              {insideMadrid ? '80,00 € / músico extra en Madrid' : '120,00 € / músico extra fuera de Madrid'}
              {extraMusicians > 0
                ? ` · Suplemento actual: +${formatEur(extraMusiciansTotalCents)}`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setInsideMadrid((prev) => !prev)}
              className="rounded-[2px] border border-white/15 px-3 py-1.5 font-mono text-[11px] text-[#F4F1EA] hover:border-[#FFEEC8]"
            >
              {insideMadrid ? 'Zona: Madrid (80 €)' : 'Zona: Fuera de Madrid (120 €)'}
            </button>
            <div className="inline-flex items-center gap-2 rounded-[2px] border border-white/15 bg-[#080807] px-2 py-1">
              <button
                type="button"
                aria-label="Restar músico adicional"
                onClick={() => setExtraMusicians((n) => Math.max(0, n - 1))}
                className="p-1 text-[#BDBAB3] hover:text-[#FFEEC8]"
              >
                <Minus strokeWidth={1.5} className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[2.5rem] text-center font-mono text-xs tabular-nums">
                +{extraMusicians}
              </span>
              <button
                type="button"
                aria-label="Añadir músico adicional"
                onClick={() => setExtraMusicians((n) => Math.min(12, n + 1))}
                className="p-1 text-[#BDBAB3] hover:text-[#FFEEC8]"
              >
                <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Tarjetas de Formatos */}
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {FORMAT_OPTIONS.map((fmt) => {
            const finalCents = fmt.baseCents + extraMusiciansTotalCents;
            const budgetEur = Math.round(finalCents / 100);
            const href = `/presupuesto?artista=edwin-agudelo&formato=${encodeURIComponent(
              fmt.id
            )}&musicosExtra=${extraMusicians}&presupuesto=${budgetEur}`;

            return (
              <article
                key={fmt.id}
                className="flex flex-col justify-between rounded-[2px] border border-white/10 bg-[#08080C] p-5 transition-colors hover:border-[#FFEEC8]/50"
              >
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#FFEEC8]">
                    {fmt.musiciansLabel} · {fmt.duration}
                  </span>
                  <h3 className="mt-2 font-serif text-2xl text-[#F4F1EA]">{fmt.title}</h3>
                  <p className="mt-2 font-mono text-lg font-semibold text-[#FFEEC8] tabular-nums">
                    {formatEur(finalCents)}
                    {fmt.standardCents ? (
                      <span className="ml-2 text-xs text-[#8E8A80]">
                        (estándar {formatEur(fmt.standardCents + extraMusiciansTotalCents)})
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#BDBAB3]">
                    {fmt.description}
                  </p>
                  <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-xs text-[#F4F1EA]/85">
                    {fmt.pieces.map((piece) => (
                      <li key={piece} className="flex items-start gap-1.5">
                        <Sparkles strokeWidth={1.5} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FFEEC8]" />
                        <span>{piece}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={href}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[#FFEEC8] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#f5c83b]"
                >
                  Seleccionar formato
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
                </Link>
              </article>
            );
          })}
        </div>

        {/* Ruleta / Rueda estilo Apple de Ocasiones + Reseñas Reales */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-[2px] border border-white/10 bg-[#08080C] p-5 space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
              Selector de Ocasión (desliza)
            </p>
            <div
              role="listbox"
              aria-label="Ocasiones disponibles"
              className="h-44 overflow-y-auto snap-y snap-mandatory divide-y divide-white/5 rounded-[2px] border border-white/10 bg-[#080807] px-2"
            >
              {APPLE_WHEEL_OCCASIONS.map((occ) => {
                const active = selectedOccasion === occ;
                return (
                  <button
                    key={occ}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => setSelectedOccasion(occ)}
                    className={`snap-center flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition-colors ${
                      active
                        ? 'font-serif text-lg text-[#FFEEC8]'
                        : 'text-[#8E8A80] hover:text-[#F4F1EA]'
                    }`}
                  >
                    <span>{occ}</span>
                    {active ? (
                      <span className="font-mono text-[10px] uppercase">Seleccionada</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4">
            {REAL_REVIEWS.map((rev) => (
              <blockquote
                key={rev.author}
                className="rounded-[2px] border border-white/10 bg-[#08080C] p-5 space-y-2"
              >
                <p className="text-xs leading-relaxed text-[#BDBAB3]">
                  &ldquo;{rev.text}&rdquo;
                </p>
                <footer className="font-mono text-[11px] text-[#FFEEC8]">
                  {rev.author}
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* CAPÍTULO 04: ARCHIVO VISUAL (8-12 FOTOS CURADAS + LIGHTBOX + ENLACE A 24 EN EPK) */}
      {gallerySlot ? (
        <section
          id="archivo"
          aria-label="Galería fotográfica de Edwin Agudelo"
          className="space-y-4"
        >
          {gallerySlot}
        </section>
      ) : null}

      {/* CAPÍTULO 05: CONTRATACIÓN, RIDER PDF, DISPONIBILIDAD Y EPK */}
      <section
        id="contratacion"
        aria-label="Contratación y Kit de Prensa"
        className="rounded-[2px] border border-[#FFEEC8]/30 bg-[#08080C] p-6 sm:p-10 space-y-6"
      >
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-start">
          <div className="space-y-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFEEC8]">
              05 · Contratación &amp; Kit de Prensa
            </p>
            <h2 className="font-serif text-3xl text-[#F4F1EA] sm:text-4xl">
              Lleva a Edwin Agudelo a tu escenario
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#BDBAB3]">
              Verifica disponibilidad en fecha futura, descarga el Rider Técnico oficial en PDF
              o coordina directamente con contratación en el {CENTRALITA_EAR_OS}.
            </p>

            {/* Calendario de disponibilidad conectado a /reservar/solista (bloquea fechas pasadas) */}
            <div className="rounded-[2px] border border-white/10 bg-[#080807] p-4 space-y-3 max-w-md">
              <label className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
                <Calendar strokeWidth={1.5} className="h-3.5 w-3.5" />
                Consultar disponibilidad de fecha
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="date"
                  min={todayIso}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="flex-1 rounded-[2px] border border-white/15 bg-[#08080C] px-3 py-2 text-xs text-[#F4F1EA] [color-scheme:dark] focus:border-[#FFEEC8] focus:outline-none"
                />
                <Link
                  href={
                    isPastDate
                      ? '#'
                      : `/reservar/solista?fecha=${encodeURIComponent(selectedDate)}`
                  }
                  aria-disabled={isPastDate}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 font-mono text-xs font-semibold uppercase ${
                    isPastDate
                      ? 'pointer-events-none bg-white/10 text-[#8E8A80]'
                      : 'bg-[#FFEEC8] text-[#080807] hover:bg-[#f5c83b]'
                  }`}
                >
                  Comprobar
                </Link>
              </div>
              {isPastDate ? (
                <p className="text-[11px] text-rose-400">
                  No se permiten fechas pasadas. Selecciona un día a partir de hoy.
                </p>
              ) : null}
              <p className="text-[11px] text-[#BDBAB3]">
                Islas (Baleares / Canarias): requiere consulta previa de disponibilidad y logística aérea en {CENTRALITA_EAR_OS}.
              </p>
            </div>
          </div>

          {/* 3 CTAs EXACTOS + DESCARGA RIDER TÉCNICO PDF */}
          <div className="flex flex-col gap-3">
            <Link
              href="/presupuesto?artista=edwin-agudelo&aceptacion=90"
              className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3.5 font-mono text-xs font-bold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#f5c83b]"
            >
              Calcular presupuesto y reservar
              <ArrowRight strokeWidth={1.5} className="h-4 w-4" />
            </Link>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8]/40 bg-[#080807] px-5 py-3.5 text-sm font-semibold text-[#F4F1EA] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
            >
              <MessageCircle strokeWidth={1.5} className="h-4 w-4 text-[#FFEEC8]" />
              Hablar con Contratación ({CENTRALITA_EAR_OS})
            </a>
            <a
              href={EPK_DRIVE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-[#F4F1EA]/90 transition-colors hover:border-[#FFEEC8]/50 hover:text-[#FFEEC8]"
            >
              <FolderDown strokeWidth={1.5} className="h-4 w-4 text-[#FFEEC8]" />
              Descargar Kit de Prensa (Drive)
              <ExternalLink strokeWidth={1.5} className="h-3.5 w-3.5 opacity-70" />
            </a>
            <a
              href={RIDER_PDF_URL}
              download="edwin-agudelo-rider-tecnico.pdf"
              className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-white/15 bg-transparent px-5 py-2.5 font-mono text-xs uppercase tracking-wider text-[#FFEEC8] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
            >
              <FileDown strokeWidth={1.5} className="h-4 w-4 text-[#FFEEC8]" />
              Descargar Rider Técnico (PDF)
            </a>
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
            className="relative w-full max-w-4xl overflow-hidden rounded-[2px] border border-[#FFEEC8]/40 bg-[#050507]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="min-w-0 pr-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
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
                className="rounded-[2px] p-1.5 text-[#F4F1EA]/70 transition-colors hover:bg-white/10 hover:text-[#F4F1EA]"
              >
                <X strokeWidth={1.5} className="h-5 w-5" />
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
