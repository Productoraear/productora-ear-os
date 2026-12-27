import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  Info,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { loadPublicProviderProfile } from '@/lib/providers/provider-profile-store';
import { DEFAULT_PROVIDER_DEPOSIT_PCT, MAX_PROVIDER_DEPOSIT_PCT, MIN_PROVIDER_DEPOSIT_PCT } from '@/lib/booking/b2b-orchestration';
import { ProviderAddToEventButton } from './ProviderAddToEventButton';
import { getVarenoEditorialConfig } from '@/lib/config/vareno-editorial-config';
import {
  CONTACT_DIRECT_UNLOCK_EUR,
  MAX_FREE_LISTING_IMAGES,
  isFreeDirectoryListing,
  resolvePublicListingName,
} from '@/lib/providers/marketplace-rules';
import {
  evaluateProviderQualityTier,
  findProviderBySlugServer,
  findProviderBySlugStatic,
  sanitizePublicDirectoryProviders,
  searchProvidersServer,
} from '@/lib/providers/directory-search-server';
import {
  ProviderNavigableReviews,
  type ReviewItem,
} from '@/components/providers/ProviderNavigableReviews';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import MariachiCtaLink from '@/components/mariachis/MariachiCtaLink';
import { buildBreadcrumbJsonLd, serializeJsonLd } from '@/lib/seo/jsonld-builder';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export const dynamic = 'force-dynamic';

interface ProviderSlugPageProps {
  params: Promise<{ slug: string }>;
}

function normalizeSlugToken(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function safeDecodeSlug(rawSlug: string): string | null {
  try {
    return decodeURIComponent(rawSlug).trim();
  } catch {
    return null;
  }
}

async function resolveProviderBySlug(
  rawSlug: string,
): Promise<{ provider: ProviderItem; quality: ReturnType<typeof evaluateProviderQualityTier> } | null> {
  const cleanSlug = safeDecodeSlug(rawSlug);
  if (!cleanSlug) return null;
  const normalizedTarget = normalizeSlugToken(cleanSlug);
  if (!normalizedTarget) return null;

  // Fast O(1) exact lookup against the canonical static directory (same source as /sitemaps/proveedores.xml)
  const staticHit = findProviderBySlugStatic(cleanSlug);
  if (staticHit) {
    return staticHit;
  }

  // Direct exact lookup in PostgreSQL (`ProviderFicha`) for ingested GHOST_UNCLAIMED listings
  const dbHit = await findProviderBySlugServer(cleanSlug);
  if (dbHit) {
    return dbHit;
  }

  const byQuery = await searchProvidersServer({
    q: cleanSlug.replace(/-/g, ' '),
    limit: 30,
  });

  const candidates = sanitizePublicDirectoryProviders(byQuery.providers);
  const exact = candidates.find((p) => {
    const pSlug = normalizeSlugToken(p.slug || String(p.id));
    return pSlug === normalizedTarget || String(p.id) === cleanSlug;
  });
  if (exact) return { provider: exact, quality: evaluateProviderQualityTier(exact) };

  // Second pass: direct fallback scan on first page if slug was hyphenated ID
  const fallback = await searchProvidersServer({ limit: 48 });
  const fallbackSanitized = sanitizePublicDirectoryProviders(fallback.providers);
  const fallbackMatch =
    fallbackSanitized.find((p) => {
      const pSlug = normalizeSlugToken(p.slug || String(p.id));
      return pSlug === normalizedTarget || String(p.id) === cleanSlug;
    }) ?? null;
  return fallbackMatch
    ? { provider: fallbackMatch, quality: evaluateProviderQualityTier(fallbackMatch) }
    : null;
}

function resolveSchemaType(category: string): 'MusicGroup' | 'EventVenue' | 'LocalBusiness' {
  const cat = category.toLowerCase();
  if (cat.includes('music') || cat.includes('mariachi') || cat.includes('dj')) {
    return 'MusicGroup';
  }
  if (cat.includes('finca') || cat.includes('espacio') || cat.includes('hotel')) {
    return 'EventVenue';
  }
  return 'LocalBusiness';
}

export async function generateMetadata({
  params,
}: ProviderSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (slug === 'restaurante-ezkertza-berria') {
    return { title: 'Restaurante Ezkertza Berria | Productora EAR' };
  }
  if (slug === 'edwin-agudelo') {
    return { title: 'Edwin Agudelo | Productora EAR' };
  }
  const resolved = await resolveProviderBySlug(slug);
  if (!resolved) {
    notFound();
  }
  const { provider, quality } = resolved;
  const config = getVarenoEditorialConfig();
  const publicName = resolvePublicListingName(provider, config.antiBypassInitialsMode);
  const location = [provider.municipality, provider.province].filter(Boolean).join(', ');
  return {
    title: `${publicName} · ${provider.category} en ${location || 'España'} | Productora EAR`,
    description:
      provider.description?.slice(0, 155) ||
      `${publicName} en ${location || 'España'}. Solicita disponibilidad y presupuesto con Productora EAR.`,
    robots: {
      index: quality.indexable,
      follow: true,
    },
    alternates: {
      canonical: `https://www.productoraear.com/proveedores/${encodeURIComponent(slug)}`,
    },
  };
}

export default async function ProviderDetailEditorialPage({
  params,
}: ProviderSlugPageProps): Promise<React.JSX.Element> {
  const { slug } = await params;

  if (slug === 'restaurante-ezkertza-berria') {
    redirect('/ezkertza-berria');
  }
  if (slug === 'edwin-agudelo') {
    redirect('/artistas/edwin-agudelo');
  }

  const resolved = await resolveProviderBySlug(slug);
  if (!resolved) {
    notFound();
  }
  const { provider, quality } = resolved;
  const isTierB = quality.tier === 'B' || quality.tier === 'C';

  const config = getVarenoEditorialConfig();
  const isFree = isFreeDirectoryListing(provider);
  const publicName = resolvePublicListingName(provider, config.antiBypassInitialsMode);
  const locationLabel =
    [provider.municipality, provider.province].filter(Boolean).join(' · ') || 'España';

  const rawImages = [
    provider.img,
    ...(Array.isArray(provider.gallery) ? provider.gallery : []),
  ].filter((src): src is string => typeof src === 'string' && src.trim().length > 0);
  const uniqueImages = Array.from(new Set(rawImages));
  const galleryImages = uniqueImages;

  const schemaType = resolveSchemaType(provider.category || '');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    name: publicName,
    description:
      provider.description ||
      `${publicName} · ${provider.category} para eventos en ${locationLabel}.`,
    url: `https://www.productoraear.com/proveedores/${encodeURIComponent(slug)}`,
    telephone: CENTRALITA_EAR_OS,
    address: {
      '@type': 'PostalAddress',
      addressLocality: provider.municipality || provider.province || 'España',
      addressRegion: provider.province || 'España',
      addressCountry: 'ES',
    },
    ...(typeof provider.rating === 'number' && typeof provider.reviews === 'number' && provider.reviews > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: provider.rating,
            reviewCount: provider.reviews,
          },
        }
      : {}),
  };

  const whatsappUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
    `Hola Productora EAR, quiero solicitar disponibilidad para "${publicName}" (${provider.category} en ${locationLabel}).`
  )}`;

  const calendarHref = `/calendario/${encodeURIComponent(
    normalizeSlugToken(provider.category || 'servicios')
  )}/${encodeURIComponent(slug)}`;

  let depositPct = DEFAULT_PROVIDER_DEPOSIT_PCT;
  try {
    const publicSections = await loadPublicProviderProfile(slug, provider.category || 'servicios');
    for (const sec of publicSections) {
      for (const f of sec.fields) {
        if (f.key === 'tar.anticipo_pct') {
          const parsedPct = Number(f.value.replace(',', '.').replace('%', '').trim());
          if (
            Number.isFinite(parsedPct) &&
            parsedPct >= MIN_PROVIDER_DEPOSIT_PCT &&
            parsedPct <= MAX_PROVIDER_DEPOSIT_PCT
          ) {
            depositPct = parsedPct;
          }
        }
      }
    }
  } catch {
    depositPct = DEFAULT_PROVIDER_DEPOSIT_PCT;
  }

  const parsedPriceEur =
    typeof provider.basePrice === 'number' && provider.basePrice > 0
      ? provider.basePrice
      : typeof provider.price === 'number' && provider.price > 0
        ? provider.price
        : typeof provider.price === 'string'
          ? Number(provider.price.replace(/[^\d]/g, '')) || 450
          : 450;

  const verifiedReviews: ReviewItem[] = (() => {
    const raw = (provider as { reviews_list?: unknown }).reviews_list;
    if (!Array.isArray(raw)) return [];
    const out: ReviewItem[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const comment = typeof obj.comment === 'string' ? obj.comment.trim() : '';
      if (!comment) continue;
      out.push({
        author: typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : 'Cliente',
        date: typeof obj.date === 'string' ? obj.date : '',
        rating: typeof obj.rating === 'number' && obj.rating >= 1 && obj.rating <= 5 ? Math.round(obj.rating) : 5,
        comment,
        source: typeof obj.source === 'string' ? obj.source : 'Verificada',
        verified: Boolean(obj.verified),
      });
    }
    return out;
  })();

  return (
    <div className="spector-root pt-24 min-h-screen bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/proveedores" />
      <main className="min-h-screen bg-[#050609] pt-10 pb-20 text-[#F2F2F2] selection:bg-[#F94137] selection:text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(
            buildBreadcrumbJsonLd([
              { name: 'Inicio', url: 'https://www.productoraear.com/' },
              { name: 'Proveedores', url: 'https://www.productoraear.com/proveedores' },
              {
                name: publicName,
                url: `https://www.productoraear.com/proveedores/${encodeURIComponent(slug)}`,
              },
            ]),
          ),
        }}
      />

      {/* 01 · EL ESPACIO / PRESENTACIÓN */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {isTierB && (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-[#FFEEC8]/35 bg-[#1A1A17] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                Ficha en revisión de completitud · Solicita atención directa
              </p>
              <p className="mt-1 text-xs text-[#BDBAB3]">
                Esta ficha está disponible con los datos actuales. Si eres el titular, reclama tu perfil para completarla y activar su posicionamiento.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/reclamar-perfil?slug=${encodeURIComponent(slug)}&name=${encodeURIComponent(provider.name)}`}
                className="inline-flex items-center justify-center rounded-[2px] bg-[#FFEEC8] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#080807] hover:bg-[#FFFBF2]"
              >
                Reclamar ficha
              </Link>
              <a
                href={`tel:${CENTRALITA_EAR_OS.replace(/\s+/g, '')}`}
                className="inline-flex items-center justify-center rounded-[2px] border border-[#2B2A26] px-4 py-2 text-xs font-semibold text-[#FFFBF2] hover:border-[#FFEEC8]"
              >
                {CENTRALITA_EAR_OS}
              </a>
            </div>
          </div>
        )}
        <nav className="mb-6 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#8E8A80]">
          <Link href="/" className="hover:text-[#FFEEC8]">
            Inicio
          </Link>
          <span>/</span>
          <Link href="/proveedores" className="hover:text-[#FFEEC8]">
            Proveedores
          </Link>
          <span>/</span>
          <span className="text-[#FFEEC8]">{publicName}</span>
        </nav>

        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0A0A0E]">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="relative min-h-[280px] lg:col-span-6 lg:min-h-[400px]">
              {galleryImages[0] ? (
                  <img
                    src={galleryImages[0]}
                    alt={`${publicName} en ${locationLabel}`}
                    width={800}
                    height={600}
                    className="h-full w-full object-cover"
                  />
              ) : (
                <div className="flex h-full min-h-[280px] items-center justify-center bg-[#101014] text-xs font-mono uppercase tracking-widest text-[#8E8A80]">
                  Imagen en revisión editorial
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#080807]/80 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/40 bg-[#080807]/90 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-[#FFEEC8]">
                <MapPin className="h-3.5 w-3.5 text-[#FFEEC8]" />
                {locationLabel}
              </div>
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
                  01 · {isFree ? 'Ficha de Directorio' : 'Proveedor Verificado'} · {provider.category}
                </p>
                <h1 className="mt-2 font-serif text-3xl text-[#FFFBF2] sm:text-4xl">
                  {publicName}
                </h1>
                {config.antiBypassInitialsMode && isFree && (
                  <p className="mt-1 font-mono text-[11px] text-[#BDBAB3]">
                    Identidad comercial reservada hasta confirmar disponibilidad con Productora EAR.
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#D6D2C7]">
                  {typeof provider.rating === 'number' && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-white/10 bg-white/5 px-2.5 py-1 font-mono">
                      <Star className="h-3.5 w-3.5 text-[#FFEEC8]" />
                      {provider.rating.toFixed(1)}
                      {typeof provider.reviews === 'number' ? ` (${provider.reviews})` : ''}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-white/10 bg-white/5 px-2.5 py-1 font-mono">
                    <BadgeCheck className="h-3.5 w-3.5 text-[#FFEEC8]" />
                    {isFree ? 'Directorio Nacional' : 'Miembro Homologado'}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#D6D2C7]">
                  {provider.description ||
                    `${publicName} ofrece servicios de ${provider.category} con cobertura en ${locationLabel}. Consulta disponibilidad real y coordinación integral a través de Productora EAR.`}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <ProviderAddToEventButton
                  id={String(provider.id)}
                  slug={slug}
                  name={publicName}
                  category={String(provider.category || 'Servicios')}
                  unitPriceEur={parsedPriceEur}
                  depositPct={depositPct}
                  locationLabel={locationLabel}
                  availabilityStatus="PENDING_PROVIDER"
                />
                <MariachiCtaLink
                  href={whatsappUrl}
                  channel="whatsapp"
                  intent="provider_detail_wa"
                  surface="inline"
                  origin={`/proveedores/${slug}`}
                  province={provider.province || undefined}
                  vertical={normalizeSlugToken(provider.category || 'proveedor')}
                  entitySlug={slug}
                  step="provider_detail_hero"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#ffe066]"
                >
                  Solicitar disponibilidad a Productora EAR
                  <ArrowRight className="h-4 w-4" />
                </MariachiCtaLink>
                <Link
                  href={calendarHref}
                  className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-white/20 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFBF2] transition hover:border-[#FFEEC8]/60"
                >
                  <CalendarCheck className="h-4 w-4 text-[#FFEEC8]" />
                  Ver calendario EAR OS
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 02 · RECORRIDO Y VÍDEO */}
      <section className="mx-auto mt-12 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0E] p-6 sm:p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            02 · Recorrido y Experiencia
          </p>
          <h2 className="mt-2 font-serif text-2xl text-[#FFFBF2]">
            {isFree
              ? 'Propuesta editorial y cobertura territorial'
              : 'Recorrido audiovisual y puesta en escena'}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#BDBAB3]">
            {isFree
              ? `Esta ficha pertenece al directorio base (5 capítulos y hasta ${MAX_FREE_LISTING_IMAGES} fotografías). Si eres el titular, puedes reclamar tu perfil para incorporar vídeos en YouTube o Vimeo y ampliar capítulos desde tu portal.`
              : 'Proveedor activo con dossier ampliado, disponibilidad sincronizada y coordinación directa en eventos privados, bodas y producciones corporativas.'}
          </p>
        </div>
      </section>

      {/* 03 · MENÚS, TARIFAS Y AFOROS */}
      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0E] p-6 sm:p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            03 · Tarifas y Capacidad
          </p>
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-[#050507] p-4">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
                Precio orientativo
              </dt>
              <dd className="mt-1 font-serif text-xl text-[#FFFBF2] tabular-nums">
                {provider.price || 'Según formato y fecha'}
              </dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#050507] p-4">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
                Zona aproximada
              </dt>
              <dd className="mt-1 font-serif text-xl text-[#FFFBF2]">{locationLabel}</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#050507] p-4">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
                Señal de reserva
              </dt>
              <dd className="mt-1 font-serif text-xl text-[#FFFBF2] tabular-nums">
                {depositPct} % deducible
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 04 · GALERÍA (MÁX. 12 WEBP EN FICHAS GRATUITAS) */}
      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0E] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
                04 · Galería
              </p>
              <h2 className="mt-1 font-serif text-2xl text-[#FFFBF2]">
                Fotografías verificadas ({galleryImages.length})
              </h2>
            </div>
          </div>

          {galleryImages.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {galleryImages.map((imgUrl, idx) => (
                <div
                  key={`${imgUrl}-${idx}`}
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#050507]"
                >
                  <img
                    src={imgUrl}
                    alt={`${publicName} fotografía ${idx + 1}`}
                    width={600}
                    height={400}
                    className="h-40 w-full object-cover"
                    loading="lazy"
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#8E8A80]">
              Solicita dossier visual actualizado a través de Productora EAR.
            </p>
          )}
        </div>
      </section>

      {/* 05 · VISITA TÉCNICA, RESERVA, PERMISOS Y RECLAMACIÓN */}
      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#FFEEC8]/30 bg-[#0A0A0E] p-6 sm:p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            05 · Visita Técnica y Reserva
          </p>
          <h2 className="mt-2 font-serif text-2xl text-[#FFFBF2]">
            Coordinación protegida y contacto directo
          </h2>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#050507] p-5">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#FFEEC8]">
                <ShieldCheck className="h-4 w-4" />
                Atención Centralizada Productora EAR
              </div>
              <p className="mt-2 text-sm text-[#BDBAB3]">
                Verificamos disponibilidad real para tu fecha en un máximo de 2 horas operativas, sin compromiso previo.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href={`tel:${CENTRALITA_EAR_OS.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-2 rounded-[2px] border border-white/20 px-4 py-2.5 text-xs font-semibold text-[#FFFBF2] hover:border-[#FFEEC8]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#FFEEC8]" />
                  {CENTRALITA_EAR_OS}
                </a>
                {isFree && (
                  <Link
                    href={`/proveedores?unlock=${encodeURIComponent(slug)}`}
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-4 py-2.5 text-xs font-semibold text-[#FFEEC8] hover:bg-[#FFEEC8]/20"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Desbloquear contacto directo ({CONTACT_DIRECT_UNLOCK_EUR},00 €)
                  </Link>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#050507] p-5">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#FFEEC8]">
                <Info className="h-4 w-4 text-[#FFEEC8]" />
                Permisos y titularidad
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#BDBAB3]">
                Aviso informativo: la vigencia de licencias de actividad, aforos y permisos municipales corresponde al espacio u organizador; Productora EAR no asume responsabilidad legal por autorizaciones locales de terceros.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Link
                  href={`/reclamar-perfil?slug=${encodeURIComponent(slug)}&name=${encodeURIComponent(provider.name)}`}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8] underline underline-offset-4 hover:text-[#FFEEC8]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  ¿Eres el titular? Reclamar ficha
                </Link>
              </div>
            </div>
          </div>

          {config.showCompatibleProvinceServices && (
            <div className="mt-6 flex flex-col gap-3 rounded-xl border border-white/10 bg-[#050507] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                  Servicios compatibles en tu provincia
                </p>
                <p className="mt-1 text-sm text-[#FFFBF2]">
                  Combina este espacio o servicio con otros profesionales disponibles en {provider.province || 'tu zona'}.
                </p>
              </div>
              <Link
                href={`/presupuesto?provincia=${encodeURIComponent(provider.province || '')}&province=${encodeURIComponent(provider.province || '')}&vertical=${encodeURIComponent(normalizeSlugToken(provider.category || 'proveedor'))}&proveedor=${encodeURIComponent(slug)}&entitySlug=${encodeURIComponent(slug)}`}
                className="inline-flex items-center justify-center rounded-[2px] bg-white/10 px-4 py-2 text-xs font-semibold text-[#FFFBF2] hover:bg-white/20"
              >
                Abrir configurador en {provider.province || 'España'}
              </Link>
            </div>
          )}

          {verifiedReviews.length > 0 && (
            <div className="mt-8">
              <ProviderNavigableReviews
                providerName={publicName}
                reviews={verifiedReviews}
                rating={typeof provider.rating === 'number' ? provider.rating : 0}
                reviewCount={typeof provider.reviews === 'number' ? provider.reviews : verifiedReviews.length}
              />
            </div>
          )}

          <div className="mt-8">
            <BeliefLadderBand
              vertical="proveedor_ficha"
              locationLabel={provider.province || undefined}
            />
          </div>
        </div>
      </section>
      </main>
      <SpectorFooter sourceRoute={`/proveedores/${slug}`} />
    </div>
  );
}
