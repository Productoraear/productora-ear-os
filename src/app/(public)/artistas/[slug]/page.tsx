import React from 'react';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { Metadata } from 'next';
import Link from 'next/link';
import path from 'path';
import fs from 'fs';
import { HIGH_VALUE_VARIANTS, type ShowType } from '@/lib/artists/matrix';
import {
  Sparkles,
  MapPin,
  Calendar,
  ShieldCheck,
  Music,
  Award,
  ArrowRight,
  CheckCircle2,
  Star,
  Users,
  Clock,
  Phone
} from 'lucide-react';
import { CENTRALITA } from '@/lib/phone-constants';
import { resolveEntityAsin } from '@/lib/entities/asin';
import { buildClientWhatsAppHandoffUrl } from '@/lib/whatsapp/client-handoff';
import ArtistBookingSpecSheet from '@/components/artists/ArtistBookingSpecSheet';
import ArtistPanel360 from '@/components/artists/ArtistPanel360';
import { PRODUCTORA_EAR_E78903_PROFILE } from '@/data/artists/productora-ear-e78903-full';
import { buildDynamicArtistSchema } from '@/lib/seo/schemaOrgGenerator';
import { inferVerticalFromPathOrQuery } from '@/lib/taxonomy/universal-taxonomy-router';
import { PRICING_CATALOG } from '@/lib/constants/pricing-catalog';
import { SceneRule } from '@/components/home/SceneDirectorProvider';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

function findArtistInDataLake(slug: string): Record<string, any> | null {
  try {
    const musicaPath = path.join(process.cwd(), 'public', 'data', 'providers', 'musica.json');
    const canonicalPath = path.join(process.cwd(), 'public', 'data', 'artists', 'artists_canonical.json');
    const items: Record<string, any>[] = [];
    if (fs.existsSync(canonicalPath)) {
      try {
        const canonicalItems = JSON.parse(fs.readFileSync(canonicalPath, 'utf-8'));
        if (Array.isArray(canonicalItems)) items.push(...canonicalItems);
      } catch { }
    }
    if (fs.existsSync(musicaPath)) {
      try {
        const musicaItems = JSON.parse(fs.readFileSync(musicaPath, 'utf-8'));
        if (Array.isArray(musicaItems)) items.push(...musicaItems);
      } catch { }
    }
    if (items.length === 0) return null;
    const cleanSlug = slug.toLowerCase().trim();
    return (
      items.find((item) => {
        const itemSlug = String(item.slug || '').toLowerCase().trim();
        const itemId = String(item.id || '').toLowerCase().trim();
        const itemNameSlug = String(item.name || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        return itemSlug === cleanSlug || itemId === cleanSlug || itemNameSlug === cleanSlug;
      }) ?? null
    );
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const slugLower = slug.toLowerCase().trim();

  if (slugLower === 'edwin-agudelo' || slugLower === 'productora-ear' || slugLower === 'e78903') {
    const p = PRODUCTORA_EAR_E78903_PROFILE;
    const asin = resolveEntityAsin('artist', slugLower);
    return {
      title: `${p.name} · Solista & Tenor de Gala | Productora EAR`,
      description: p.weddingPackSummary,
      alternates: {
        canonical: `https://www.productoraear.com/artistas/${slug}`,
        languages: {
          'es-ES': `https://www.productoraear.com/artistas/${slug}`,
          en: 'https://www.productoraear.com/en#artists',
          'x-default': `https://www.productoraear.com/artistas/${slug}`,
        },
      },
      other: {
        'ear:asin': asin,
        'ear:entity-name': p.name,
        'ear:category': 'Solista',
      },
    };
  }

  const variant = HIGH_VALUE_VARIANTS.find(v => v.slug === slug);

  if (variant) {
    const asin = resolveEntityAsin('artist', slug);
    return {
      title: variant.title,
      description: variant.metaDescription,
      alternates: {
        canonical: `https://www.productoraear.com/artistas/${slug}`,
        languages: {
          'es-ES': `https://www.productoraear.com/artistas/${slug}`,
          en: 'https://www.productoraear.com/en#artists',
          'x-default': `https://www.productoraear.com/artistas/${slug}`,
        },
      },
      other: {
        'ear:asin': asin,
        'ear:entity-name': variant.title,
        'ear:category': variant.showTypeName || 'Artistas',
      },
      openGraph: {
        title: variant.title,
        description: variant.metaDescription,
        url: `https://productoraear.com/artistas/${slug}`,
        siteName: 'Productora EAR',
        locale: 'es_ES',
        type: 'profile',
        images: [
          {
            url: 'https://productoraear.com/images/brand/ear_logo_official_diamond.png',
            alt: `${variant.title} · Productora EAR`
          }
        ]
      }
    };
  }

  try {
    const dbArtist = await (prisma as any).artistProfile.findFirst({
      where: { slug },
      include: {
        user: {
          select: { name: true, displayName: true },
        },
      },
    });
    if (dbArtist) {
      const artistName = dbArtist.stageName || dbArtist.displayName || dbArtist.user?.displayName || dbArtist.user?.name || slug;
      const asin = resolveEntityAsin('artist', slug);
      return {
        title: `${artistName} | Artista Homologado Productora EAR`,
        description: dbArtist.bio || 'Perfil artístico homologado por Productora EAR.',
        alternates: {
          canonical: `https://productoraear.com/artistas/${slug}`,
        },
        other: {
          'ear:asin': asin,
          'ear:entity-name': artistName,
          'ear:category': 'Artistas',
        },
      };
    }
  } catch { }

  const dataLakeArtist = findArtistInDataLake(slug);
  if (dataLakeArtist) {
    const entityName = String(dataLakeArtist.name || slug);
    const category = String(dataLakeArtist.category || 'Música');
    const asin = resolveEntityAsin('artist', slug, typeof dataLakeArtist.asin === 'string' ? dataLakeArtist.asin : null);
    return {
      title: `${entityName} | Productora EAR`,
      description: String(dataLakeArtist.description || 'Artista musical auditado con sonorización Bose F1 y garantía de actuación de referencia.'),
      alternates: {
        canonical: `https://www.productoraear.com/artistas/${slug}`,
        languages: {
          'es-ES': `https://www.productoraear.com/artistas/${slug}`,
          en: 'https://www.productoraear.com/en#artists',
          'x-default': `https://www.productoraear.com/artistas/${slug}`,
        },
      },
      other: {
        'ear:asin': asin,
        'ear:entity-name': entityName,
        'ear:category': category,
      },
    };
  }

  const fallbackAsin = resolveEntityAsin('artist', slug);
  return {
    title: `Artista ${slug} | Productora EAR`,
    description: 'Perfil y rider técnico oficial en Productora EAR',
    alternates: {
      canonical: `https://productoraear.com/artistas/${slug}`,
    },
    other: {
      'ear:asin': fallbackAsin,
      'ear:entity-name': `Artista ${slug}`,
      'ear:category': 'Artistas',
    },
    openGraph: {
      title: `Artista ${slug} | Productora EAR`,
      description: 'Perfil y rider técnico oficial en Productora EAR',
      url: `https://productoraear.com/artistas/${slug}`,
      siteName: 'Productora EAR',
      locale: 'es_ES',
      type: 'website'
    },
  };
}

export default async function ArtistDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const activeVertical = inferVerticalFromPathOrQuery(`/artistas/${slug}`, resolvedSearchParams.vertical);
  const activeProvinceParam = Array.isArray(resolvedSearchParams.provincia)
    ? resolvedSearchParams.provincia[0]
    : resolvedSearchParams.provincia;
  const slugLower = slug.toLowerCase().trim();

  // 0. ESCAPARATE SOBERANO 13 SECCIONES — EDWIN AGUDELO / PRODUCTORA EAR (ID BODAS.NET: e78903)
  if (slugLower === 'edwin-agudelo' || slugLower === 'productora-ear' || slugLower === 'e78903') {
    const p = PRODUCTORA_EAR_E78903_PROFILE;
    const asin = resolveEntityAsin('artist', slugLower);
    const artistJsonLd = buildDynamicArtistSchema(
      'edwin-agudelo',
      activeVertical,
      activeProvinceParam ?? p.headquarters.province,
    );
    return (
      <main
        data-ear-asin={asin}
        data-ear-entity-name={p.name}
        data-ear-category="Solista"
        className="min-h-screen bg-[#FFFFFF] text-[#050609] pt-28 pb-24 font-sans selection:bg-[#FFEEC8]"
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(artistJsonLd) }}
        />
        <div className="max-w-[1440px] mx-auto px-5 md:px-12 lg:px-16 space-y-12">
          <SceneRule
            scene={{
              id: 'art-01-e78903',
              slug: 'art-01-edwin-agudelo',
              label: 'ARTISTA · ESCAPARATE',
              ctaLabel: 'Calcular presupuesto',
              ctaHref: '/presupuesto?artista=edwin-agudelo',
            }}
          />
          {/* CABECERA OFICIAL E78903 (100% DESBLOQUEADA · CERO COMPETIDORES INYECTADOS) */}
          <header className="p-6 sm:p-8 rounded-none bg-[#F9F9F9] border border-black/15 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="px-3 py-1 rounded-full bg-[#F9F9F9] border border-[#E5412D]/40 text-[#E5412D] font-bold">
                  ID Oficial: {p.id} · En Red desde {p.inBodasNetSince}
                </span>
                <span className="px-3 py-1 rounded-full bg-[#FFFFFF] border border-emerald-700/30 text-emerald-700 font-bold">
                  ★ {p.rating.toFixed(1)} Fantástico ({p.reviewsCount} opiniones 5.0)
                </span>
                <span className="px-3 py-1 rounded-full bg-[#F9F9F9] border border-black/10 text-[#52565E]">
                  {p.headquarters.street}, {p.headquarters.postalCode} {p.headquarters.city} ({p.headquarters.province})
                </span>
              </div>
              <span className="font-mono text-xs text-[#E5412D]">
                {p.headquarters.logisticsHub}
              </span>
            </div>

            <h1 className="font-serif uppercase text-[clamp(44px,6.4vw,92px)] leading-[0.9] tracking-[-0.035em] text-[#050609]">
              {p.name}
            </h1>
            <p className="text-sm sm:text-base text-[#52565E] max-w-4xl leading-relaxed">
              {p.weddingPackSummary}
            </p>

            {/* Navegación rápida de las 13 secciones */}
            <div className="pt-3 border-t border-black/10 flex flex-wrap gap-2 text-xs font-mono">
              <a href="#formatos" className="px-3 py-1.5 rounded-[2px] bg-[#E5412D] text-[#FFFFFF] font-bold">1. 5 Formatos & Pack Boda</a>
              <a href="#promociones" className="px-3 py-1.5 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/10 text-[#050609]">2. 12 Promociones</a>
              <a href="#repertorio" className="px-3 py-1.5 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/10 text-[#050609]">3. Repertorio & Estilos</a>
              <a href="#videos" className="px-3 py-1.5 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/10 text-[#050609]">4. 38 Vídeos en Vivo</a>
              <a href="#faqs" className="px-3 py-1.5 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/10 text-[#050609]">5. 23 Preguntas Frecuentes</a>
              <a href="#opiniones" className="px-3 py-1.5 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/10 text-[#050609]">6. 4 Opiniones Verificadas</a>
              <a href="#panel-360" className="px-3 py-1.5 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/10 text-[#E5412D]">7. Calendario & Reserva 100 €</a>
            </div>
          </header>

          {/* SECCIÓN 1: LOS 5 FORMATOS OFICIALES DE SHOW */}
          <section id="formatos" className="space-y-4">
            <h2 className="font-serif uppercase text-[clamp(32px,4.5vw,64px)] leading-[0.94] tracking-[-0.03em] text-[#050609]">
              5 Formatos Oficiales de Actuación (Desde {p.priceRange.minEur} € hasta {p.priceRange.maxEur} €)
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {p.formats.map((fmt) => (
                <div key={fmt.id} className="p-6 rounded-none bg-[#F9F9F9] border border-black/15 hover:border-[#E5412D]/40 transition-colors space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-serif uppercase text-[30px] leading-[1] tracking-[-0.025em] text-[#050609]">{fmt.name}</h3>
                      <span className="px-3 py-1 rounded-[2px] bg-[#F9F9F9] border border-[#E5412D]/40 text-[#E5412D] font-mono text-sm font-bold shrink-0">
                        Desde {fmt.basePriceEur} €
                      </span>
                    </div>
                    <div className="text-xs font-mono text-[#52565E]">
                      Duración: {fmt.duration} · Integrantes: {fmt.musiciansCount}
                    </div>
                    <p className="text-xs sm:text-sm text-[#52565E] leading-relaxed">{fmt.description}</p>
                    <ul className="space-y-1 pt-2">
                      {fmt.includes.map((inc, idx) => (
                        <li key={idx} className="text-xs text-[#52565E] flex items-start gap-2">
                          <CheckCircle2 size={14} className="text-[#E5412D] shrink-0 mt-0.5" />
                          <span>{inc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* SECCIÓN 2: 12 PROMOCIONES DESBLOQUEADAS */}
          <section id="promociones" className="space-y-4">
            <h2 className="text-2xl font-black uppercase text-[#050609] font-sans">
              12 Promociones Activas (Ofertas, Descuentos y Regalos Incluidos)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {p.promotions12.map((promo) => (
                <div key={promo.id} className="p-5 rounded-none bg-[#F9F9F9] border border-black/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded bg-[#F9F9F9] text-[#E5412D] font-bold">
                      {promo.type}
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-700">{promo.valueLabel}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#050609] font-sans">{promo.title}</h3>
                  <p className="text-xs text-[#52565E] leading-relaxed">{promo.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* SECCIÓN 3: REPERTORIO DESTACADO Y ESTILOS */}
          <section id="repertorio" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 p-6 rounded-none bg-[#F9F9F9] border border-black/10 space-y-4">
              <h2 className="text-xl font-black uppercase text-[#050609] font-sans flex items-center gap-2">
                <Music size={20} className="text-[#E5412D]" />
                <span>Repertorio Emblemático (Incluye "Algún día mamá" inédita)</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {p.repertoireHighlights.map((song, idx) => (
                  <div key={idx} className="p-3 rounded-[2px] bg-[#F9F9F9] border border-black/10 flex items-center gap-2.5 text-xs text-zinc-200">
                    <CheckCircle2 size={14} className="text-[#E5412D] shrink-0" />
                    <span>{song}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 p-6 rounded-none bg-[#F9F9F9] border border-black/10 space-y-4">
              <h2 className="text-xl font-black uppercase text-[#050609] font-sans">
                Estilos Musicales, Equipo & Colaboradores
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {p.musicalStyles.map((st, idx) => (
                  <span key={idx} className="px-2.5 py-1 rounded-lg bg-[#F9F9F9] border border-black/10 text-xs font-mono text-[#52565E]">
                    {st}
                  </span>
                ))}
              </div>
              <div className="pt-3 border-t border-black/10 space-y-2 text-xs">
                <div className="font-mono text-[#E5412D] uppercase font-bold">Equipo Directivo</div>
                {p.team.map((member, idx) => (
                  <div key={idx} className="text-[#52565E]">
                    <strong className="text-[#050609]">{member.name}:</strong> {member.role}
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-black/10 space-y-2 text-xs">
                <div className="font-mono text-emerald-700 uppercase font-bold">Empresas Colaboradoras</div>
                {p.collaborators.map((col, idx) => (
                  <div key={idx} className="text-[#52565E] flex justify-between">
                    <span>{col.name} ({col.category})</span>
                    <span className="font-mono text-[#52565E]">{col.city}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* SECCIÓN 4: 38 VÍDEOS REALES SUBIDOS */}
          <section id="videos" className="p-6 sm:p-8 rounded-none bg-[#F9F9F9] border border-black/10 space-y-4">
            <h2 className="text-2xl font-black uppercase text-[#050609] font-sans">
              38 Vídeos de Actuaciones Reales en Directo (100% Desbloqueados)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {p.videos38.map((vid, idx) => (
                <div key={idx} className="p-3 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-xs font-mono text-[#52565E]">
                  {vid}
                </div>
              ))}
            </div>
          </section>

          {/* SECCIÓN 5: LAS 23 PREGUNTAS FRECUENTES OFICIALES */}
          <section id="faqs" className="p-6 sm:p-8 rounded-none bg-[#F9F9F9] border border-black/10 space-y-4">
            <h2 className="text-2xl font-black uppercase text-[#050609] font-sans">
              23 Preguntas Frecuentes Respondidas al Detalle (FAQ Oficial)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {p.faqs23.map((faq, idx) => (
                <div key={idx} className="p-4 rounded-none bg-[#F9F9F9] border border-black/10 space-y-1.5">
                  <h3 className="text-xs sm:text-sm font-bold text-[#E5412D] font-sans">{faq.q}</h3>
                  <p className="text-xs text-[#52565E] leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </section>

          {/* SECCIÓN 6: 4 OPINIONES VERIFICADAS 5.0 */}
          <section id="opiniones" className="p-6 sm:p-8 rounded-none bg-[#F9F9F9] border border-black/10 space-y-4">
            <h2 className="text-2xl font-black uppercase text-[#050609] font-sans">
              4 Opiniones Verificadas de Parejas Reales (5.0 / 5.0 Fantástico)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {p.reviews4.map((rev) => (
                <div key={rev.id} className="p-5 rounded-none bg-[#F9F9F9] border border-black/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#050609] text-sm">{rev.author}</span>
                    <span className="text-xs font-mono text-[#E5412D]">★ {rev.rating.toFixed(1)} · Enviada el {rev.sentDate}</span>
                  </div>
                  <div className="text-xs font-bold text-zinc-200">{rev.title}</div>
                  <p className="text-xs text-[#52565E] leading-relaxed">{rev.comment}</p>
                  {rev.reply && (
                    <div className="p-3 rounded-[2px] bg-[#FFFFFF] border border-black/10 text-[11px] text-[#52565E]">
                      <strong className="text-[#E5412D]">Respuesta de Edwin Agudelo:</strong> {rev.reply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* SECCIÓN 7: PANEL 360 Y CALENDARIO DE RESERVA */}
          <section id="panel-360" className="space-y-8">
            <ArtistPanel360
              artistId={p.id}
              artistName={p.name}
              artistProvince={p.headquarters.province}
              basePrice={p.priceRange.minEur}
              slug={p.slug}
            />
            <ArtistBookingSpecSheet
              artistId={p.id}
              artistName={p.name}
              artistProvince={p.headquarters.province}
              basePrice={p.priceRange.minEur}
              slug={p.slug}
            />
          </section>
        </div>
      </main>
    );
  }

  // 1. COMPROBACIÓN EN MATRIZ DE ALTO VALOR (HIGH_VALUE_VARIANTS)
  const variant = HIGH_VALUE_VARIANTS.find(v => v.slug === slug);

  if (variant) {
    /**
     * ESCALERA DE FORMATOS DERIVADA DEL CATÁLOGO (P0-5 · INV-10).
     *
     * Antes: `solista ? 350 : mariachi-6 ? 850 : show-caballo ? 1200 : 2400`.
     * Ese `1200` no existía en ningún catálogo y el `2400` duplicaba el octeto
     * magistral: dos verdades paralelas sobre el mismo escaparate.
     *
     * Ahora cada `showType` apunta a la ficha REAL de `pricing-catalog.ts`
     * (`PRICING_CATALOG`), que es la que cotizan el configurador y el JSON-LD.
     * Si la ficha faltara, el importe es `null` y el copy dice «Cotización
     * personalizada»: nunca se inventa una cifra (fail-closed).
     */
    const VARIANT_CATALOG_KEY: Readonly<Record<ShowType, string>> = Object.freeze({
      solista: 'edwin-solista-350',
      'mariachi-6': 'grupo-6-mariachi',
      monumental: 'octeto-magistral',
      'show-caballo': 'edwin-show-caballo',
    });
    const catalogEntry = PRICING_CATALOG[VARIANT_CATALOG_KEY[variant.showType]];
    const catalogPrice: number | null =
      catalogEntry && Number.isFinite(catalogEntry.basePrice) && catalogEntry.basePrice > 0
        ? catalogEntry.basePrice
        : null;
    const variantPriceLabel =
      catalogPrice === null ? 'Cotización personalizada' : `Desde ${catalogPrice} €`;
    const asin = resolveEntityAsin('artist', slug);
    const variantWaHref = buildClientWhatsAppHandoffUrl({
      phoneDigits: CENTRALITA.raw,
      text:
        catalogPrice === null
          ? `Hola Productora EAR, deseo consultar presupuesto para ${variant.title} en ${variant.city}.`
          : `Hola Productora EAR, deseo contratar ${variant.title} en ${variant.city}. Precio de referencia: desde ${catalogPrice}€.`,
      asin,
    });

    return (
      <main
        data-ear-asin={asin}
        data-ear-entity-name={variant.title}
        data-ear-category={variant.showTypeName || 'Artistas'}
        className="min-h-screen bg-[#FFFFFF] text-[#050609] pt-32 pb-24 font-sans selection:bg-[#FFEEC8]"
      >
        <div className="max-w-[1440px] mx-auto px-5 md:px-12 lg:px-16 space-y-16">
          <SceneRule
            scene={{
              id: 'art-01-var',
              slug: `art-01-${slug}`,
              label: 'ARTISTA · FORMATO',
              ctaLabel: 'Reservar formato',
              ctaHref: `/presupuesto?artista=${encodeURIComponent(slug)}`,
            }}
          />

          {/* HEADER / HERO DE ARTISTA (EXACTAMENTE UN H1) */}
          <header className="space-y-6 text-center max-w-4xl mx-auto">
            <div className="flex flex-wrap justify-center items-center gap-3">
              <span className="px-3.5 py-1 rounded-[2px] text-[10px] font-bold uppercase tracking-[0.25em] bg-[#F9F9F9] text-[#E5412D] border border-[#E5412D]/30 font-mono flex items-center gap-1.5">
                <Sparkles size={12} /> Artista verificado
              </span>
              <span className="px-3.5 py-1 rounded-[2px] text-[10px] font-mono text-[#52565E] bg-[#F9F9F9] border border-black/10 uppercase">
                <MapPin size={12} className="inline mr-1 text-[#E5412D]" />
                {variant.city}
              </span>
              <span className="px-3.5 py-1 rounded-[2px] text-[10px] font-mono text-emerald-700 bg-emerald-500/10 border border-emerald-500/20 uppercase">
                {variant.eventType.toUpperCase()}
              </span>
            </div>

            <h1 className="font-serif uppercase text-[clamp(44px,6.4vw,92px)] leading-[0.9] tracking-[-0.035em] text-[#050609]">
              {variant.title}
            </h1>

            <p className="text-[#BDBAB3] text-base md:text-lg leading-relaxed max-w-3xl mx-auto">
              {variant.uniqueDescription}
            </p>
          </header>

          {/* TARJETA PRINCIPAL DE ESPECIFICACIONES (H2) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

            {/* COLUMNA IZQUIERDA: DETALLES Y REPERTORIO */}
            <div className="lg:col-span-8 space-y-8">

              {/* Formato y Puesta en Escena */}
              <div className="p-8 rounded-[2px] bg-[#F9F9F9] border border-black/10 space-y-6">
                <div className="flex items-center justify-between border-b border-black/10 pb-4">
                  <h2 className="text-2xl text-[#050609] font-serif">
                    Formato: <span className="italic text-[#E5412D]">{variant.showTypeName}</span>
                  </h2>
                  <span className="text-xs font-mono text-[#BDBAB3]">Estándar técnico profesional</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-[#FFFFFF] rounded-none border border-black/10 space-y-1">
                    <span className="text-[10px] font-mono text-[#52565E] uppercase block">Dirección Artística</span>
                    <span className="text-sm font-bold text-[#050609]">Edwin Agudelo (Tenor)</span>
                  </div>
                  <div className="p-4 bg-[#FFFFFF] rounded-none border border-black/10 space-y-1">
                    <span className="text-[10px] font-mono text-[#52565E] uppercase block">Sonido & Presión</span>
                    <span className="text-sm font-bold text-[#E5412D]">12 sonido calibrado · Bose F1 / L-Acoustics</span>
                  </div>
                  <div className="p-4 bg-[#FFFFFF] rounded-none border border-black/10 space-y-1">
                    <span className="text-[10px] font-mono text-[#52565E] uppercase block">Seguro de Actuación</span>
                    <span className="text-sm font-bold text-emerald-700">RC 600.000 € Incluida</span>
                  </div>
                  <div className="p-4 bg-[#FFFFFF] rounded-none border border-black/10 space-y-1">
                    <span className="text-[10px] font-mono text-[#52565E] uppercase block">Garantía Operativa</span>
                    <span className="text-sm font-bold text-[#050609]">Puntualidad Milimétrica</span>
                  </div>
                </div>
              </div>

              {/* Logística Local */}
              <div className="p-8 rounded-none bg-[#F9F9F9] border border-black/10 space-y-4">
                <h2 className="text-xl font-black uppercase text-[#050609] font-sans flex items-center gap-2">
                  <MapPin className="text-[#E5412D]" size={20} />
                  Logística y Desplazamiento en {variant.city}
                </h2>
                <p className="text-sm text-[#52565E] leading-relaxed">
                  {variant.localLogistics}
                </p>
              </div>

              {/* Repertorio Sugerido */}
              <div className="p-8 rounded-none bg-[#F9F9F9] border border-black/10 space-y-4">
                <h2 className="text-xl font-black uppercase text-[#050609] font-sans flex items-center gap-2">
                  <Music className="text-[#E5412D]" size={20} />
                  Repertorio Destacado de Gala
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {variant.suggestedRepertoire.map((tema, i) => (
                    <div key={i} className="p-3.5 bg-[#FFFFFF] rounded-[2px] border border-black/10 flex items-center gap-3">
                      <CheckCircle2 size={16} className="text-[#E5412D] shrink-0" />
                      <span className="text-sm text-zinc-200 font-medium">"{tema}"</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* COLUMNA DERECHA: TARJETA DE RESERVA Y STRIPE */}
            <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-32">
              <div className="p-8 rounded-none bg-[#F9F9F9] border border-[#E5412D]/40  space-y-6">

                <div className="space-y-1">
                  <span className="text-[10px] font-mono text-[#52565E] uppercase tracking-widest block">
                    {catalogPrice === null ? 'Tarifa' : 'Tarifa Base Estimada'}
                  </span>
                  <div className="p-4 bg-[#FFFFFF] rounded-none border border-black/10 text-center">
                    <span className={`font-black font-sans text-[#E5412D] tracking-tight ${catalogPrice === null ? 'text-base' : 'text-3xl sm:text-4xl'}`}>
                      {variantPriceLabel}
                    </span>
                    <span className="text-[10px] text-[#52565E] block mt-1">IVA no incluido · Tarifa cerrada</span>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <Link
                    href={`/calendario/artista/${encodeURIComponent(slug)}?intent=bloquear`}
                    className="w-full py-4 bg-[#E5412D] text-[#FFFFFF] font-black uppercase tracking-[0.2em] text-xs rounded-none hover:bg-white transition-all text-center block shadow-lg shadow-[#FFEEC8]/10"
                  >
                    Ver agenda y bloquear fecha
                  </Link>

                  <a
                    href={variantWaHref}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3.5 bg-[#F9F9F9] border border-black/10 text-[#050609] hover:bg-[#EFEFEF] font-bold uppercase tracking-wider text-xs rounded-none transition-all text-center flex items-center justify-center gap-2"
                  >
                    <Phone size={14} className="text-[#E5412D]" /> Consultar por WhatsApp
                  </a>
                </div>

                <div className="space-y-2 border-t border-black/10 pt-4 text-[11px] text-[#52565E]">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="text-emerald-700 shrink-0" />
                    <span>Factura oficial con NIF y pago directo transparente</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Star size={14} className="text-amber-400 shrink-0" />
                    <span>Garantía de sustitución en &lt;2 horas</span>
                  </div>
                </div>

              </div>
            </div>

          </section>

          {/* PANEL 360 INTERACTIVO */}
          <section className="pt-8 border-t border-black/10 space-y-4">
            <div className="text-center space-y-1">
              <span className="text-[10px] font-mono text-[#E5412D] uppercase tracking-[0.25em] font-bold">
                PANEL 360° de alta gama · CONFIGURACIÓN Y RESERVA
              </span>
              <h2 className="text-2xl sm:text-3xl font-black uppercase text-[#050609] font-sans">
                Panel Transaccional <span className="text-[#E5412D]">360°</span>
              </h2>
            </div>
            <ArtistPanel360
              artistId={slug}
              artistName={variant.title}
              artistProvince={variant.city}
              basePrice={catalogPrice ?? undefined}
              slug={slug}
            />
          </section>

        </div>
      </main>
    );
  }

  // 2. COMPROBACIÓN EN BASE DE DATOS PRISMA
  let artist = null;
  try {
    artist = await (prisma as any).artistProfile.findFirst({
      where: { slug },
      include: {
        user: {
          select: {
            name: true,
            displayName: true,
          }
        }
      }
    });
  } catch (e) {
    console.warn(`[ARTIST_PAGE] DB query fallback for slug ${slug}:`, e);
  }

  if (artist) {
    const artistName = artist.stageName || artist.displayName || artist.user?.displayName || artist.user?.name || slug;
    const asin = resolveEntityAsin('artist', slug);

    return (
      <main
        data-ear-asin={asin}
        data-ear-entity-name={artistName}
        data-ear-category="Artistas"
        className="min-h-screen bg-[#FFFFFF] text-[#050609] pt-32 pb-24 font-sans selection:bg-[#FFEEC8]"
      >
        <div className="max-w-4xl mx-auto px-6 space-y-8">
          <header className="space-y-4">
            <span className="px-3.5 py-1 rounded-full text-[10px] font-mono text-[#E5412D] bg-[#F9F9F9] border border-[#E5412D]/30 uppercase">
              Artista Homologado EAR
            </span>
            <h1 className="font-serif uppercase text-[clamp(44px,6.4vw,92px)] leading-[0.9] tracking-[-0.035em] text-[#050609]">
              {artistName}
            </h1>
            <p className="text-[#52565E] text-lg leading-relaxed">
              {artist.bio || 'Perfil artístico homologado por Productora EAR.'}
            </p>
          </header>

          <div className="p-8 rounded-none bg-[#F9F9F9] border border-black/15 flex flex-col sm:flex-row justify-between items-center gap-6">
            <div>
              <h2 className="font-serif uppercase text-2xl text-[#050609]">Contratación Directa Garantizada</h2>
              <p className="text-xs text-[#52565E]">Reserva con seguro de actuación y rider técnico garantizado.</p>
            </div>
            <Link
              href={`/checkout/presupuesto?artista=${slug}`}
              className="px-8 py-4 bg-[#FFEEC8] text-[#080807] font-mono font-bold uppercase text-xs rounded-[2px] hover:bg-[#FFEEC8] transition-all"
            >
              Pedir Presupuesto
            </Link>
          </div>

          <div className="pt-8">
            <ArtistPanel360
              artistId={artist.id}
              artistName={artistName}
              artistProvince="España"
              basePrice={350}
              slug={slug}
            />
          </div>
        </div>
      </main>
    );
  }

  // 3. COMPROBACIÓN EN DATA LAKE DE PROVEEDORES Y CELEBRENTS (musica.json y artists_canonical.json)
  const matched = findArtistInDataLake(slug);
  if (matched) {
    const title = matched.name || slug;
    const category = String(matched.category || 'Música');
    const asin = resolveEntityAsin('artist', slug, typeof matched.asin === 'string' ? matched.asin : null);
    const province = matched.province || 'España';
    const description = matched.description || matched.description_full || 'Artista musical auditado con sonorización Bose F1 y garantía de actuación de referencia.';
    /**
     * PRECIO (INV-10 · P0-5): PROHIBIDO inventar el suelo solista.
     *
     * La ficha del Data Lake es un registro de terceros: si no trae `basePrice`
     * verificado, el importe NO se rellena con `TARIFA_BASE_SOLISTA_EUR`. Ese
     * `|| 350` publicaba la tarifa de Edwin Agudelo como si fuera el precio del
     * artista encontrado, y el botón enviaba el importe por WhatsApp. Sin precio
     * verificado el copy dice «Cotización personalizada» y el panel 360 no
     * cotiza (fail-closed).
     */
    const dataLakePrice: number | null =
      typeof matched.basePrice === 'number' && Number.isFinite(matched.basePrice) && matched.basePrice > 0
        ? matched.basePrice
        : typeof matched.basePrice === 'string' && Number.isFinite(Number(matched.basePrice)) && Number(matched.basePrice) > 0
          ? Number(matched.basePrice)
          : null;
    const priceLabel = dataLakePrice === null ? 'Cotización personalizada' : `Desde ${dataLakePrice} €`;
    /**
     * VALORACIONES (INV-21 · JUR-4): PROHIBIDO fabricar reseñas.
     *
     * El antiguo `matched.rating || '5.0'` + `matched.reviews || 28` publicaba
     * «★ 5.0/5.0 (28 opiniones)» para cualquier ficha sin valoraciones reales:
     * reseña fabricada, prohibida por la doctrina. Ahora sólo se muestra si el
     * registro trae AMBOS datos con valor positivo.
     */
    const rawRating = Number(matched.rating);
    const rawReviews = Number(matched.reviews);
    const hasVerifiedRating =
      Number.isFinite(rawRating) && rawRating > 0 && Number.isFinite(rawReviews) && rawReviews > 0;
    const rating = hasVerifiedRating ? rawRating.toFixed(1) : null;
    const reviews = hasVerifiedRating ? rawReviews : 0;
    const photos: string[] = (matched.imageUrls && matched.imageUrls.length > 0)
      ? matched.imageUrls
      : (matched.gallery && matched.gallery.length > 0)
        ? matched.gallery
        : [matched.img || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4'];
    const dataLakeWaHref = buildClientWhatsAppHandoffUrl({
      phoneDigits: CENTRALITA.raw,
      text: `Hola Edwin, deseo consultar presupuesto para el artista ${title} en ${province}.`,
      asin,
    });

    return (
      <main
        data-ear-asin={asin}
        data-ear-entity-name={title}
        data-ear-category={category}
        className="min-h-screen bg-[#FFFFFF] text-[#050609] pt-20 pb-12 font-sans selection:bg-[#FFEEC8]"
      >
        <div className="max-w-[1440px] mx-auto px-5 md:px-12 lg:px-16 space-y-6 pt-8">
          <SceneRule
            scene={{
              id: 'art-01-dl',
              slug: `art-01-${slug}`,
              label: 'ARTISTA · FICHA',
              ctaLabel: 'Solicitar disponibilidad',
              ctaHref: `/presupuesto?artista=${encodeURIComponent(slug)}`,
            }}
          />

          {/* VISTA COMPACTA "DE UN VISTAZO" (ABOVE THE FOLD) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* IZQUIERDA: FOTO HD PRINCIPAL Y MINIATURAS */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="aspect-[6/7] w-full rounded-none overflow-hidden border border-black/15 relative bg-[#F9F9F9]">
                <img
                  src={photos[0]}
                  alt={title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 bg-[#050609]/85 backdrop-blur-md px-2.5 py-1 rounded-[2px] text-[10px] font-mono text-[#FFEEC8] border border-[#E5412D]/30 uppercase font-bold flex items-center gap-1">
                  <Sparkles size={11} /> Artista Verificado
                </div>
              </div>

              {photos.length > 1 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.slice(1, 4).map((p: string, idx: number) => (
                    <img key={idx} src={p} alt={`${title} foto ${idx + 2}`} className="h-20 w-full object-cover rounded-[2px] border border-black/10" />
                  ))}
                </div>
              )}
            </div>

            {/* DERECHA: TÍTULO, ESPECIFICACIONES, TARIFA Y BOTONES DE ACCIÓN */}
            <div className="lg:col-span-7 bg-[#F9F9F9] border border-black/15 p-6 rounded-none flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                  <span className="px-2.5 py-0.5 rounded-full text-[#52565E] bg-[#F9F9F9] border border-black/10 uppercase">
                    <MapPin size={11} className="inline mr-1 text-[#E5412D]" />
                    {province}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-emerald-700 bg-emerald-500/10 border border-emerald-500/20 uppercase">
                    contratación directa transparente
                  </span>
                  {rating !== null && (
                    <span className="px-2.5 py-0.5 rounded-full text-amber-400 bg-amber-500/10 border border-amber-500/20 uppercase flex items-center gap-1">
                      <Star size={11} className="fill-amber-400" /> {rating}/5.0 ({reviews} opiniones)
                    </span>
                  )}
                </div>

                <h1 className="font-serif uppercase text-[clamp(44px,6.4vw,92px)] leading-[0.9] tracking-[-0.035em] text-[#050609]">
                  {title}
                </h1>

                <p className="text-[#52565E] text-xs sm:text-sm leading-relaxed line-clamp-3 font-light">
                  {description}
                </p>
              </div>

              {/* MINI RIDER ACÚSTICO */}
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] pt-2 border-t border-black/10">
                <div className="p-2.5 bg-[#FFFFFF] rounded-[2px] border border-black/10">
                  <span className="text-[9px] text-[#52565E] uppercase block">Sonorización</span>
                  <span className="font-bold text-[#E5412D]">12 sonido calibrado · Bose F1 / S1 Pro</span>
                </div>
                <div className="p-2.5 bg-[#FFFFFF] rounded-[2px] border border-black/10">
                  <span className="text-[9px] text-[#52565E] uppercase block">Microfonía</span>
                  <span className="font-bold text-[#050609]">Shure Beta 87A RF</span>
                </div>
              </div>

              {/* BLOQUE DE TARIFA Y CTAS DIRECTAS */}
              <div className="pt-3 border-t border-black/10 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono">
                <div>
                  <span className="text-[9px] text-[#52565E] uppercase tracking-widest block">
                    {dataLakePrice === null ? 'Tarifa' : 'Tarifa Base Estimada'}
                  </span>
                  <span className={`font-black font-sans text-[#E5412D] ${dataLakePrice === null ? 'text-base sm:text-lg' : 'text-2xl sm:text-3xl'}`}>
                    {priceLabel}
                  </span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <a
                    href={dataLakeWaHref}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 sm:flex-initial px-4 py-3 bg-[#F9F9F9] hover:bg-[#EFEFEF] border border-black/15 text-[#050609] font-bold uppercase text-xs rounded-[2px] transition-all flex items-center justify-center gap-1.5"
                  >
                    <Phone size={13} className="text-[#E5412D]" /> WhatsApp
                  </a>

                  <a
                    href="#contratacion-spec-sheet"
                    className="flex-1 sm:flex-initial px-5 py-3 bg-[#E5412D] text-[#FFFFFF] font-black uppercase text-xs rounded-[2px] hover:bg-white transition-all text-center shadow-lg shadow-[#FFEEC8]/10"
                  >
                    Reserva 100€
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* PANEL 360 INTERACTIVO de referencia */}
          <div className="pt-8">
            <ArtistPanel360
              artistId={matched.id || slug}
              artistName={title}
              artistProvince={province}
              basePrice={dataLakePrice ?? undefined}
              slug={slug}
            />
          </div>

          {/* FICHA TÉCNICA EXHAUSTIVA DE CONTRATACIÓN (CALENDARIO EN TIEMPO REAL + FILTROS DE CONTRATACIÓN) */}
          <div id="contratacion-spec-sheet" className="pt-6 scroll-mt-24">
            <ArtistBookingSpecSheet
              artistId={matched.id || slug}
              artistName={title}
              artistProvince={province}
              basePrice={dataLakePrice ?? undefined}
              slug={slug}
            />
          </div>

        </div>
      </main>
    );
  }

  // 4. FALLBACK LIMPIO CON UN SOLO H1
  const fallbackAsin = resolveEntityAsin('artist', slug);
  return (
    <main
      data-ear-asin={fallbackAsin}
      data-ear-entity-name={`Artista ${slug}`}
      data-ear-category="Artistas"
      className="min-h-screen bg-[#FFFFFF] text-[#050609] pt-32 pb-24 font-sans flex flex-col items-center justify-center px-6"
    >
      <div className="max-w-lg text-center space-y-6">
        <span className="px-3.5 py-1 rounded-full text-[10px] font-mono text-[#E5412D] bg-[#F9F9F9] border border-[#E5412D]/30 uppercase">
          Bóveda de Artistas EAR
        </span>
        <h1 className="font-serif uppercase text-[clamp(44px,6.4vw,92px)] leading-[0.9] tracking-[-0.035em] text-[#050609]">
          Artista: {slug}
        </h1>
        <p className="text-[#52565E] text-sm">
          Perfil en proceso de sincronización con la Bóveda de Talento EAR.
        </p>
        <Link
          href="/artistas"
          className="inline-block px-6 py-3 bg-white/10 hover:bg-[#FFEEC8] hover:text-black text-[#050609] font-semibold text-xs uppercase rounded-[2px] transition-all font-mono"
        >
          Volver al Catálogo de Artistas
        </Link>
      </div>
    </main>
  );
}
