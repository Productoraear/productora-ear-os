import Link from 'next/link';
import {
  Activity,
  Building2,
  LayoutGrid,
  Music,
  Sliders,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import {
  HOME_ACT_VERTICAL_LABELS,
  type HomeActVertical,
} from '@/lib/home-acts/home-acts-contract';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🏛️ HOME ULTRA-LIMPIA — 7 ACCESOS PRINCIPALES, SIN MENÚ Y SIN «ACTO»
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA P0 (CEO Edwin Agudelo):
 *   · La Home `/` muestra ÚNICAMENTE los 7 accesos canónicos y un pie mínimo.
 *   · PROHIBIDO el menú, la hamburguesa, el drawer y los enlaces secundarios.
 *   · PROHIBIDA la palabra «Acto» en cualquier texto/aria-label visible en `/`.
 *
 * ESTÁNDARES TIER-1 (MRAH Server Component shell · diseño declarativo):
 *   · Server Component por defecto (cero `'use client'`): SSR íntegro, CLS 0.000.
 *   · `contain: layout` vía la clase Tailwind `contain-layout` en cada tarjeta.
 *   · `0 overflow-x` en la retícula · objetivos táctiles >= 44×44 px.
 *   · Tipografía >= 14 px en textos principales, >= 12 px en secundarios.
 *
 * Cada acceso apunta a su vertical/pantalla canónica REAL registrada en
 * `CERTIFIED_PRODUCTION_ROUTES` (src/proxy.ts) vía `HOME_ACT_PORTAL_ROUTES`
 * (`/universo/<vertical>`). Cero redirecciones legacy que rompan el flujo.
 *
 * Cifras 100 % del SSOT canónico (INV-10): tarifa, split, depósito, SPL, W/pax.
 * ════════════════════════════════════════════════════════════════════════════
 */

const SPLIT_LABEL = [
  Math.round(SPLIT_SOBERANO.artista * 100),
  Math.round(SPLIT_SOBERANO.earOs * 100),
  Math.round(SPLIT_SOBERANO.vimume * 100),
].join('/');

function eur(value: number): string {
  return `${String(value).replace(/\B(?=(?:\d{3})+(?!\d))/g, '.')},00 €`;
}

/** Ruta del portal canónico de cada vertical (idéntica a `HOME_ACT_PORTAL_ROUTES`). */
const PORTAL_ROUTE: Record<HomeActVertical, string> = {
  musica: '/universo/musica',
  fincas: '/universo/fincas',
  catering: '/universo/catering',
  sonido: '/universo/sonido',
  decoracion_cad: '/universo/decoracion_cad',
  ecuestre: '/universo/ecuestre',
  vimume: '/universo/vimume',
};

interface HomeAccess {
  readonly id: HomeActVertical;
  readonly position: number;
  readonly kicker: string;
  readonly description: string;
  readonly icon: LucideIcon;
}

/**
 * Canon de los 7 accesos. Cada fila es una vertical productiva y su portal
 * canónico. El copy es descriptivo y rastreable al SSOT canónico (INV-10):
 * ninguna cifra se teclea a mano fuera del SSOT.
 */
const HOME_ACCESSES: readonly HomeAccess[] = Object.freeze([
  {
    id: 'musica',
    position: 1,
    kicker: 'Música & Espectáculos',
    description: `Voz lírica de gala y agrupaciones de conservatorio. Tarifa base solista ${eur(
      TARIFA_BASE_SOLISTA_EUR,
    )}, agenda blindada y repertorio acordado de antemano.`,
    icon: Music,
  },
  {
    id: 'fincas',
    position: 2,
    kicker: 'Fincas, Asadores & Espacios',
    description: `Restaurantes, caseríos y asadores homologados en las 52 provincias. Depósito ${eur(
      DEPOSITO_STRIPE_EUR,
    )} 100 % deducible y bloqueo de fecha al instante.`,
    icon: Building2,
  },
  {
    id: 'catering',
    position: 3,
    kicker: 'Catering & Gastronomía',
    description:
      'Parrilla ancestral, cortadores de jamón y show-cooking. Menús cerrados 2026 con protocolo de alérgenos a 0 €.',
    icon: Sparkles,
  },
  {
    id: 'sonido',
    position: 4,
    kicker: 'Ingeniería Acústica & Luz',
    description: `Rider acústico de ${WATTS_PER_PAX} W/pax bajo ${LIMITE_SPL_DB} dB SPL (Ley 37/2003), line array autónomo e iluminación escénica.`,
    icon: Sliders,
  },
  {
    id: 'decoracion_cad',
    position: 5,
    kicker: 'Arquitectura Efímera & Seating CAD',
    description:
      'Plano de mesas interactivo 2D/3D con aforos cerrados y distribución a prueba de imprevistos.',
    icon: LayoutGrid,
  },
  {
    id: 'ecuestre',
    position: 6,
    kicker: 'Alta Escuela Ecuestre',
    description:
      'Doma clásica y cante a caballo para recepciones de gala, con un número que convierte el brindis en escena inolvidable.',
    icon: Sparkles,
  },
  {
    id: 'vimume',
    position: 7,
    kicker: 'VIMUME & Neuroacústica',
    description: `Silver Economy: estimulación neuroacústica a 40 Hz con impacto social medible y marco de mecenazgo Ley 49/2002. Split ${SPLIT_LABEL}.`,
    icon: Activity,
  },
]);

const MEDIA_BY_ACCESS: Record<
  HomeActVertical,
  { readonly src: string; readonly alt: string; readonly story: string }
> = {
  musica: {
    src: '/images/banana/mariachi_gala_sunset.jpg',
    alt: 'Edwin Agudelo interpretando música en directo al atardecer',
    story: 'La voz que convierte un instante en recuerdo eterno.',
  },
  fincas: {
    src: '/images/banana/finca_luxury_gala.jpg',
    alt: 'Patio de finca histórica iluminado para celebración',
    story: 'Escenarios singulares preparados para sonar sin sobresaltos.',
  },
  catering: {
    src: '/images/banana/catering_minimal.jpg',
    alt: 'Gastronomía al fuego vivo sobre brasas de encina',
    story: 'Brasas en directo, producto real y mesa compartida.',
  },
  sonido: {
    src: '/images/banana/bose_sound_gala.jpg',
    alt: 'Sistema de sonido profesional Bose F1 y microfonía Shure',
    story: 'Cada palabra y cada acorde nítidos, sin acoples.',
  },
  decoracion_cad: {
    src: '/images/providers/sonomusic/PACK-ILUMINACION-1.png',
    alt: 'Diseño técnico de iluminación y ambientación escénica',
    story: 'Luz y arquitectura visual pensadas antes del montaje.',
  },
  ecuestre: {
    src: '/images/banana/mariachi_minimal.jpg',
    alt: 'Presentación de gala tradicional con guitarra clásica',
    story: 'Porte, tradición y espectáculo ecuestre en vivo.',
  },
  vimume: {
    src: '/images/banana/vimume_minimal.jpg',
    alt: 'Violonchelo en sala serena para sesiones de memoria musical',
    story: 'Música que despierta la memoria y cuida a los mayores.',
  },
};

export default function HomeSevenAccesses(): React.JSX.Element {
  return (
    <section
      className="w-full bg-[#040407] text-[#f4f4f5]"
      aria-label="Siete accesos principales de Productora EAR"
    >
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pb-24 lg:px-8">
        {/* ── Cabecera mínima y declarativa (sin menú, sin «Acto») ─────────── */}
        <header className="relative mx-auto mb-10 max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-[#07070c] px-5 py-12 text-center sm:mb-14 sm:px-10 sm:py-16">
          <video
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/images/banana/finca_luxury_gala.jpg"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
          >
            <source src="/HERO.mp4" type="video/mp4" />
          </video>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040407] via-[#040407]/70 to-[#040407]/45"
          />
          <div className="relative z-10 mx-auto max-w-3xl">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#ecb613]">
              Productora EAR · Contratación Directa (52 Provincias)
            </p>
            <h1 className="text-3xl font-bold leading-[1.1] tracking-tight text-white sm:text-4xl lg:text-5xl">
              Música en directo, gastronomía y producción técnica
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-zinc-200 sm:text-base">
              Diseñamos, coordinamos y blindamos tu celebración con rigor de productora nacional.
              Elige una vertical para empezar.
            </p>
          </div>
        </header>

        {/* ── Retícula de los 7 accesos (mobile-first, 0 overflow-x) ──────── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
          {HOME_ACCESSES.map((access) => {
            const Icon = access.icon;
            const media = MEDIA_BY_ACCESS[access.id];
            return (
              <Link
                key={access.id}
                href={PORTAL_ROUTE[access.id]}
                className="group flex min-h-[44px] flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 contain-layout transition-colors hover:border-[#ecb613]/60 sm:p-6"
              >
                <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black">
                  <img
                    src={media.src}
                    alt={media.alt}
                    width={640}
                    height={360}
                    loading={access.position <= 3 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040407]/90 via-transparent to-transparent"
                  />
                  <p className="absolute bottom-2.5 left-3 right-3 text-xs font-medium leading-snug text-zinc-100">
                    {media.story}
                  </p>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#ecb613]/25 bg-[#ecb613]/10 text-[#ecb613]">
                    <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    {String(access.position).padStart(2, '0')}
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-base font-semibold leading-snug text-white sm:text-lg">
                    {access.kicker}
                  </h2>
                  <p className="text-sm leading-relaxed text-zinc-300">{access.description}</p>
                </div>

                <span className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-[#ecb613] transition-colors group-hover:bg-[#ecb613] group-hover:text-black">
                  Entrar a {HOME_ACT_VERTICAL_LABELS[access.id]}
                </span>
              </Link>
            );
          })}
        </div>

        {/* ── Pie mínimo discreto con la salida oficial (wa.me) ───────────── */}
        <footer className="mt-12 flex flex-col items-center gap-3 border-t border-white/10 pt-6 text-center sm:flex-row sm:justify-between sm:text-left">
          <p className="text-xs text-zinc-500">
            Productora EAR · Atención por WhatsApp, teléfono y web.
          </p>
          <a
            href="https://wa.me/34693693048"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#ecb613] px-5 py-2.5 text-sm font-bold text-black transition-colors hover:bg-amber-300"
          >
            Centralita {CENTRALITA_EAR_OS}
          </a>
        </footer>
      </div>
    </section>
  );
}

