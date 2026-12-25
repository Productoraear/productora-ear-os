'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  Car,
  Flower2,
  HeartHandshake,
  Layers,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Music2,
  PhoneCall,
  ShieldCheck,
  Shirt,
  Sparkles,
  Star,
  UtensilsCrossed,
  Video,
  Volume2,
  Zap,
} from 'lucide-react';

import { useTheme } from '@/app/context/ThemeContext';
import {
  discardProviderInDraft,
  selectProviderInDraft,
} from '@/lib/presupuesto/shared-selection-store';
import {
  AFFILIATE_PARTNER_CREDIT_PCT,
  CONTACT_DIRECT_UNLOCK_EUR,
  DIRECTORY_UNCLAIMED_COMMISSION_PCT,
  canAddToFreeComparator,
  isFreeDirectoryListing,
  isPre2025Listing,
  type MarketplaceEventType,
} from '@/lib/providers/marketplace-rules';
import { AirbnbVendorListingCard } from '@/components/providers/AirbnbVendorListingCard';
import { BentoFilterBar, type CategoryItem, type SubcategoryItem } from '@/components/providers/BentoFilterBar';
import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import { ClaimProviderModal } from '@/components/providers/ClaimProviderModal';
import { PremiumMediaCarousel } from '@/components/providers/PremiumMediaCarousel';
import { PremiumPacksCarousel } from '@/components/providers/PremiumPacksCarousel';
import SClassVendorBodasCard from '@/components/providers/SClassVendorBodasCard';
import { AirbnbFloatingPillSearchBar } from '@/components/search/AirbnbFloatingPillSearchBar';
import { SovereignWhatsAppButton } from '@/components/shared/SovereignWhatsAppButton';
import { AirbnbNeuralBookingBar } from '@/features/search/AirbnbNeuralBookingBar';
import { buildEntityCalendarHref } from '@/lib/calendar/entity-calendar-engine';
import { inferCalendarKindFromCategory } from '@/lib/calendar/entity-calendar-types';
import { DEPOSITO_STRIPE_EUR, TARIFA_ESTANDAR_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';
import { EZKERTZA_DERIO_VENUE } from '@/lib/constants/ezkertza-derio-venue';
import { OTZARRETA_ENTITY } from '@/lib/constants/otzarreta-entity';
import {
  B2C_DIRECTORY_GREMIO_TOTALS,
  PROVIDERS_B2C_TOTAL,
  PROVIDERS_MANIFEST_TOTALS,
} from '@/lib/constants/providers-manifest';
import {
  ALL_SPANISH_PROVINCES,
  ALL_VENUE_TYPOLOGIES,
  findCanonicalProvinceName,
  isProvinceMatch,
  normalizeBodasNetCategory,
} from '@/lib/constants/spain-regions-and-categories';
import { CENTRALITA } from '@/lib/phone-constants';
import {
  maskContactInfo,
  sanitizeCommercialIdentity,
  toCentralitaWaHref,
} from '@/lib/security/contact-gate-sanitizer';
import { resolvePublicProviderDisplayName } from '@/lib/providers/contact-gate';
import {
  EMPTY_FACETS,
  ProveedoresWave1Bar,
  type DirectoryViewMode,
  type FacetState,
} from '@/components/providers/ProveedoresWave1Bar';

export interface ProveedoresDirectoryClientProps {
  initialCategory: string;
  initialSubcategory: string;
  initialProvince: string;
  initialQuery: string;
  initialPage: number;
  initialViewMode?: DirectoryViewMode;
  initialProviders: ProviderItem[];
  initialTotal: number;
}

const formatEuro = (value: number): string =>
  `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} €`;

const SCRAPED_UI_GARBAGE_RE =
  /(?:descubrir\s+proveedores\s+es\s+m[aá]s\s+f[aá]cil\s+desde\s+la\s+app[^.]*\.?|monta\s+tu\s+equipo\s*\d+\s*\/\s*\d+[^.]*\.?|desc[aá]rgala[^.]*\.?)/gi;

function cleanScrapedDescription(raw: string | undefined): string {
  if (!raw) return '';
  const cleaned = raw.replace(SCRAPED_UI_GARBAGE_RE, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 220) return cleaned;
  const cut = cleaned.slice(0, 220);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 120 ? cut.slice(0, lastSpace) : cut).trim()}...`;
}

function hasVerifiablePhone(provider: ProviderItem): boolean {
  if (provider.has_real_phone !== true) return false;
  const raw = String(provider.phone || provider.telephone || '').trim();
  if (!raw) return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9) return false;
  const centralitaDigits = CENTRALITA.raw.slice(-9);
  if (digits.includes(centralitaDigits)) return false;
  const last9 = digits.slice(-9);
  if (/^(\d)\1{8}$/.test(last9) || last9 === '123456789') return false;
  return true;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const CUSTOM_QUOTE_LABEL = 'Cotización personalizada';
const SECTOR_RANGE_LABEL = 'Rango estimado del sector';

function normalizeDirectoryProvider(provider: ProviderItem): ProviderItem {
  const verified = provider.verified === true && hasVerifiablePhone(provider);
  const rawPrice =
    typeof provider.price === 'number'
      ? `${provider.price} €`
      : (provider.price || '').trim();
  const reviewTotal = provider.reviews ?? 0;
  const province =
    findCanonicalProvinceName(provider.province || '') || (provider.province || '');
  const rawBadge = (provider.badge || '').trim();
  const badgeClaimsVerification = /verificad|homologad/i.test(rawBadge);
  const hasPrice =
    rawPrice.length > 0 || (typeof provider.basePrice === 'number' && provider.basePrice > 0);
  const maskedName = resolvePublicProviderDisplayName({
    id: provider.id,
    slug: provider.slug,
    name: provider.name,
    category: provider.category,
    province,
    municipality: provider.municipality,
    isClaimed: provider.isClaimed,
    isPreferred: provider.isPreferred,
  });

  return {
    ...provider,
    name: maskedName,
    description: cleanScrapedDescription(provider.description),
    province,
    price: hasPrice ? rawPrice : CUSTOM_QUOTE_LABEL,
    priceLabel: hasPrice ? provider.priceLabel : SECTOR_RANGE_LABEL,
    rating:
      reviewTotal > 0 && typeof provider.rating === 'number' ? provider.rating : undefined,
    reviews: reviewTotal > 0 ? reviewTotal : undefined,
    verified,
    has_real_phone: verified,
    phone: verified ? (provider.phone || provider.telephone || null) : null,
    telephone: verified ? (provider.telephone || provider.phone || undefined) : undefined,
    badge: verified
      ? rawBadge || 'VERIFICADO S-CLASS'
      : rawBadge && !badgeClaimsVerification
        ? rawBadge
        : 'FICHA DEL DIRECTORIO',
  };
}

const FINCA_SUBCATEGORIES: SubcategoryItem[] = ALL_VENUE_TYPOLOGIES.map((t) => ({
  id: t.id,
  label: t.label,
  count: t.id === 'all' ? PROVIDERS_MANIFEST_TOTALS.finca : undefined,
}));

const MUSICA_SUBCATEGORIES: SubcategoryItem[] = [
  { id: 'all', label: 'Todos los Artistas', count: PROVIDERS_MANIFEST_TOTALS.musica },
  { id: 'solista', label: '🎤 Solistas, Boleros & Baladas' },
  { id: 'mariachi', label: '🎺 Mariachis & Rancheras' },
  { id: 'dj', label: '🎧 DJs & Animación Musical' },
  { id: 'banda', label: '🎸 Bandas & Grupos en Vivo' },
  { id: 'cuerdas', label: '🎻 Cuartetos de Cuerdas & Clásica' },
];

const STATIC_CATEGORY_TOTALS: Record<string, number> = {
  ALL: PROVIDERS_B2C_TOTAL,
  ...B2C_DIRECTORY_GREMIO_TOTALS,
};

const SOVEREIGN_EDWIN_AGUDELO: ProviderItem = {
  id: 'prov-ear-sovereign-01',
  name: 'Productora EAR • Edwin Agudelo',
  slug: 'edwin-agudelo',
  category: 'musica',
  province: 'Madrid',
  description:
    'Show musical en vivo de 1 hora (2 pases de 30 min), sonido profesional Bose F1 812 / S1 Pro, microfonía Shure Beta 87A, ramo de flores en vivo, canción personalizada y sesión de fotos con sombreros temáticos. Artista Solista S-Class.',
  price: formatEuro(TARIFA_ESTANDAR_SOLISTA_EUR),
  priceLabel: 'Tarifa estándar',
  basePrice: TARIFA_ESTANDAR_SOLISTA_EUR,
  rating: 5.0,
  reviews: 128,
  img: '/assets/shadow_vendors/c6831218af2e78b8.jpg',
  gallery: [
    '/assets/shadow_vendors/c6831218af2e78b8.jpg',
    'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1200&auto=format&fit=crop',
  ],
  isPreferred: true,
  badge: 'SOLISTA S-CLASS',
  customUrl: '/artistas/edwin-agudelo',
};

const SOVEREIGN_OTZARRETA: ProviderItem = {
  id: 'v-32714',
  name: sanitizeCommercialIdentity(`${OTZARRETA_ENTITY.commercialName} & Ezkertza Berria • Eduardo Martínez`),
  slug: OTZARRETA_ENTITY.slug,
  category: 'finca',
  province: OTZARRETA_ENTITY.provinceAlias,
  municipality: OTZARRETA_ENTITY.municipality,
  address: OTZARRETA_ENTITY.fullAddress,
  description: `Caserío tradicional vasco y asador en Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia · comarca Txorierri / Gran Bilbao): cocina de cazuela vasca y parrilla al carbón de encina dirigida por Eduardo Martínez. Salón acristalado de 50 a 200 comensales y capacidad total de hasta ${OTZARRETA_ENTITY.capacityPax} pax con jardines botánicos para ceremonias civiles, carpa climatizada, 1 solo evento al día, promoción activa del ${EZKERTZA_DERIO_VENUE.discountPercent}% de descuento (${EZKERTZA_DERIO_VENUE.recommendationPercent}% de recomendación en ${EZKERTZA_DERIO_VENUE.reviewCount} opiniones verificadas) y ${OTZARRETA_ENTITY.parkingSpaces} plazas de aparcamiento privado.`,
  price: formatEuro(OTZARRETA_ENTITY.weddingPriceFromEur),
  priceLabel: 'Desde',
  basePrice: OTZARRETA_ENTITY.weddingPriceFromEur,
  rating: EZKERTZA_DERIO_VENUE.rating,
  reviews: EZKERTZA_DERIO_VENUE.reviewCount,
  img: OTZARRETA_ENTITY.scrapedAssets.facade,
  gallery: [
    OTZARRETA_ENTITY.scrapedAssets.facade,
    OTZARRETA_ENTITY.scrapedAssets.diningHall,
    ...EZKERTZA_DERIO_VENUE.media.galleryPhotos.slice(0, 6),
  ],
  imageUrls: [
    OTZARRETA_ENTITY.scrapedAssets.facade,
    OTZARRETA_ENTITY.scrapedAssets.diningHall,
    ...EZKERTZA_DERIO_VENUE.media.galleryPhotos.slice(0, 6),
  ],
  services_list: [
    ...EZKERTZA_DERIO_VENUE.datosDeInteres,
    `Promoción activa: ${EZKERTZA_DERIO_VENUE.discountPercent}% de descuento nupcial`,
    ...EZKERTZA_DERIO_VENUE.menus.map((m) => `${m.name}: ${m.description}`),
  ],
  faqs: Object.fromEntries(EZKERTZA_DERIO_VENUE.faqs.map((f) => [f.question, f.answer])),
  isPreferred: true,
  isClaimed: true,
  badge: `TOP #1 GRAN BILBAO · ${EZKERTZA_DERIO_VENUE.discountPercent}% DTO · GRUPO OTZARRETA`,
  customUrl: '/otzarreta',
  phone: null,
  has_real_phone: true,
  verified: true,
  capacidadMaxPax: OTZARRETA_ENTITY.capacityPax,
};

function normalizeCategory(inputCat: string | null | undefined, description?: string, name?: string): string {
  const l = (inputCat || '').toLowerCase().trim();
  const CANONICAL_CATEGORIES = new Set([
    'finca',
    'catering',
    'decoracion',
    'musica',
    'sonido',
    'foto',
    'wedding',
    'moda',
    'transporte',
    'servicios',
    'senior_care',
  ]);
  if (CANONICAL_CATEGORIES.has(l)) {
    return l;
  }

  const d = (description || '').toLowerCase();
  const n = (name || '').toLowerCase();
  const full = `${l} ${d} ${n}`;

  if (
    full.includes('fotograf') ||
    full.includes('videograf') ||
    full.includes('videomatón') ||
    full.includes('fotomatón') ||
    l.includes('foto') ||
    l.includes('video')
  ) {
    return 'foto';
  }
  if (
    full.includes('traje') ||
    full.includes('vestid') ||
    full.includes('madrina') ||
    full.includes('joyer') ||
    full.includes('joyas') ||
    full.includes('tocado') ||
    full.includes('atelier') ||
    full.includes('peluquer') ||
    full.includes('maquillaj') ||
    l.includes('moda') ||
    l.includes('belleza')
  ) {
    return 'moda';
  }
  if (
    full.includes('coche') ||
    full.includes('limusina') ||
    full.includes('autobus') ||
    full.includes('autobús') ||
    full.includes('chofer') ||
    l.includes('transporte')
  ) {
    return 'transporte';
  }
  if (
    full.includes('musica') ||
    full.includes('música') ||
    full.includes('mariachi') ||
    full.includes('banda') ||
    full.includes('orquesta') ||
    full.includes('solista') ||
    full.includes('cantante') ||
    full.includes('violin') ||
    full.includes('gospel') ||
    full.includes('grupo musical')
  ) {
    return 'musica';
  }
  if (
    full.includes('audio') ||
    full.includes('sonido') ||
    full.includes('luces') ||
    full.includes('iluminac') ||
    full.includes('dj') ||
    full.includes('discomovil') ||
    full.includes('discomóvil') ||
    full.includes('arsenal')
  ) {
    return 'sonido';
  }
  if (
    full.includes('finca') ||
    full.includes('cortijo') ||
    full.includes('hacienda') ||
    full.includes('masía') ||
    full.includes('masia') ||
    full.includes('casa rural') ||
    full.includes('salon') ||
    full.includes('salón') ||
    full.includes('palacio') ||
    full.includes('castillo') ||
    l.includes('espacio')
  ) {
    return 'finca';
  }
  if (
    full.includes('wedding') ||
    full.includes('planner') ||
    full.includes('organizac') ||
    full.includes('coordinac')
  ) {
    return 'wedding';
  }
  if (full.includes('decor') || full.includes('flor') || full.includes('ambientac')) {
    return 'decoracion';
  }
  if (
    l.includes('cater') ||
    full.includes('banquete') ||
    full.includes('gastro') ||
    full.includes('comida') ||
    full.includes('paella') ||
    full.includes('restaurante')
  ) {
    return 'catering';
  }

  return 'servicios';
}

const CLIENT_FALLBACK_POOLS: Record<string, string[]> = {
  finca: [
    'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1544816155-12df9643f363?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?q=80&w=1200&auto=format&fit=crop',
  ],
  catering: [
    'https://images.unsplash.com/photo-1555244162-803834f70033?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1556910103-1c02745aae4d?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?q=80&w=1200&auto=format&fit=crop',
  ],
  decoracion: [
    'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1478146896981-b80fe463b330?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1469371670807-013ccf25f16a?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1522413452208-996ff3f3e740?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop',
  ],
  musica: [
    'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1511192336575-5a79af67a629?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1525994886773-080587e161c2?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1507838153414-b4b713384a76?q=80&w=1200&auto=format&fit=crop',
  ],
  sonido: [
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=1200&auto=format&fit=crop',
  ],
  foto: [
    'https://images.unsplash.com/photo-1537633552985-df8429e8048b?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1606800052052-a08af7148866?q=80&w=1200&auto=format&fit=crop',
  ],
  wedding: [
    'https://images.unsplash.com/photo-1520854221256-17451cc331bf?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?q=80&w=1200&auto=format&fit=crop',
  ],
  moda: [
    'https://images.unsplash.com/photo-1594552072238-b8a33785b261?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?q=80&w=1200&auto=format&fit=crop',
  ],
  transporte: [
    'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1563720223185-11003d516935?q=80&w=1200&auto=format&fit=crop',
  ],
  servicios: [
    'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1200&auto=format&fit=crop',
  ],
};

function isDirtyClientImage(u: unknown): boolean {
  return (
    !u ||
    typeof u !== 'string' ||
    u.includes('.svg') ||
    u.includes('gen_logoHeader') ||
    u.includes('default_avatar') ||
    u.includes('741e9617168a2484.jpg')
  );
}

function getClientFallbackImage(catKey: string, seed?: string): string {
  const pool = CLIENT_FALLBACK_POOLS[catKey] || CLIENT_FALLBACK_POOLS.servicios;
  if (!seed) return pool[0];
  const hash = seed.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return pool[hash % pool.length];
}

function mapClientApiProviders(items: readonly ProviderItem[], selectedCategory: string): ProviderItem[] {
  return items.map((p) => {
    const rawCat =
      selectedCategory && selectedCategory !== 'ALL'
        ? selectedCategory
        : normalizeCategory(p.category, p.description, p.name);
    const rawImages =
      Array.isArray(p.gallery) && p.gallery.length > 0
        ? p.gallery
        : Array.isArray(p.imageUrls) && p.imageUrls.length > 0
          ? p.imageUrls
          : Array.isArray(p.sourceImageUrls) && p.sourceImageUrls.length > 0
            ? p.sourceImageUrls
            : Array.isArray(p.images) && p.images.length > 0
              ? p.images.map((im) => (typeof im === 'string' ? im : im.url ?? ''))
              : p.img
                ? [p.img]
                : [];
    const validImages: string[] = rawImages.filter(
      (u) => typeof u === 'string' && u.length > 0 && !isDirtyClientImage(u),
    );
    const pool = CLIENT_FALLBACK_POOLS[rawCat] || CLIENT_FALLBACK_POOLS.servicios;
    let poolIdx = 0;
    while (validImages.length < 2 && poolIdx < pool.length) {
      if (!validImages.includes(pool[poolIdx])) {
        validImages.push(pool[poolIdx]);
      }
      poolIdx++;
    }
    const defaultFallback = getClientFallbackImage(rawCat, String(p.id || p.shaHash || p.name));
    const featured = validImages[0] || defaultFallback;
    const finalGallery = validImages.length > 0 ? Array.from(new Set(validImages)) : [featured];

    return {
      id: p.id || p.shaHash || p.name,
      name: (p.name || '').replace(/\s*-\s*Consulta disponibilidad y precios.*/i, '').trim(),
      slug: p.shaHash ? p.shaHash.substring(0, 8) : p.id !== undefined ? String(p.id) : undefined,
      category: rawCat,
      province: p.province || '',
      municipality: p.municipality || '',
      description: p.description || '',
      price:
        typeof p.basePrice === 'number' && p.basePrice > 0 ? `${p.basePrice} €` : p.price || '',
      rating: typeof p.rating === 'number' ? p.rating : undefined,
      reviews:
        typeof p.reviews === 'number'
          ? p.reviews
          : typeof p.reviewsCount === 'number'
            ? p.reviewsCount
            : undefined,
      img: featured,
      gallery: finalGallery,
      isPreferred:
        Boolean(p.isPreferred) || p.status === 'VERIFIED_ACTIVE' || p.status === 'APPROVED_SCLASS',
      badge:
        p.badge ||
        (p.verified === true || p.status === 'VERIFIED_ACTIVE' ? 'VERIFICADO S-CLASS' : undefined),
      customUrl: p.customUrl || undefined,
      capacidadMaxPax: p.capacidadMaxPax,
      phone: p.has_real_phone === true ? p.phone || p.telephone || null : null,
      telephone: p.has_real_phone === true ? p.telephone || p.phone || undefined : undefined,
      has_real_phone: p.has_real_phone === true,
      profile_url: p.profile_url || null,
      sourceUrl: p.sourceUrl || p.profile_url || null,
      originHtml: p.originHtml || p.original_html || null,
      isClaimed: Boolean(p.isClaimed),
      estadoHomologacion: p.estadoHomologacion,
      address: p.address,
      priceLabel: p.priceLabel,
      verified: p.verified === true,
      services_list: p.services_list,
      faqs: p.faqs,
      imageUrls: p.imageUrls,
    };
  });
}

function makeCentralitaWaLink(providerName: string, category?: string, province?: string): string {
  const safeName = sanitizeCommercialIdentity(providerName);
  const msg = `Hola Edwin, solicito asistencia VIP desde Productora EAR para coordinar con el proveedor "${safeName}" (${category || 'Servicio'} en ${province || 'España'}) y gestionar la reserva con el depósito deducible de 100 €.`;
  return toCentralitaWaHref(msg);
}

function buildFilterKey(
  category: string,
  subcategory: string,
  province: string,
  query: string,
  page: number,
  facets: FacetState = EMPTY_FACETS,
): string {
  return `${category}|${subcategory}|${province}|${query}|${page}|${facets.aforoMin}|${facets.exclusividad}|${facets.alojamiento}|${facets.cocinaPropia}|${facets.sonidoPropio}|${facets.alergenos}|${facets.dron}|${facets.iluminacionDmx}`;
}

export function ProveedoresDirectoryClient({
  initialCategory,
  initialSubcategory,
  initialProvince,
  initialQuery,
  initialPage,
  initialViewMode = 'grid',
  initialProviders,
  initialTotal,
}: ProveedoresDirectoryClientProps) {
  const router = useRouter();
  const { isAirbnb } = useTheme();

  const initialKey = buildFilterKey(
    initialCategory,
    initialSubcategory,
    initialProvince,
    initialQuery,
    initialPage,
  );
  const lastResolvedKeyRef = useRef<string>(initialKey);
  const prevIncomingKeyRef = useRef<string>(initialKey);

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(initialSubcategory);
  const [selectedProvince, setSelectedProvince] = useState<string>(initialProvince);
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [apiProviders, setApiProviders] = useState<ProviderItem[]>(initialProviders);
  const [totalApiProviders, setTotalApiProviders] = useState<number>(initialTotal);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [activeModalProvider, setActiveModalProvider] = useState<ProviderItem | null>(null);
  const [eventType, setEventType] = useState<MarketplaceEventType>('todos');
  const [viewMode, setViewMode] = useState<DirectoryViewMode>(initialViewMode);
  const [facets, setFacets] = useState<FacetState>(EMPTY_FACETS);
  const showMapView = viewMode === 'map';
  const handleViewModeChange = (mode: DirectoryViewMode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      params.set('vista', mode);
      const nextUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, '', nextUrl);
    }
  };
  const [comparatorItems, setComparatorItems] = useState<ProviderItem[]>([]);
  const [comparatorNotice, setComparatorNotice] = useState<string | null>(null);
  const [unlockNotice, setUnlockNotice] = useState<string | null>(null);
  const [optOutConfirmOpen, setOptOutConfirmOpen] = useState<boolean>(false);
  const [claimModalProvider, setClaimModalProvider] = useState<{
    id: string;
    name: string;
    slug?: string;
    category?: string;
    province?: string;
    phone?: string;
  } | null>(null);
  const [modalTab, setModalTab] = useState<'info' | 'faqs' | 'services' | 'garantia'>('info');

  useEffect(() => {
    if (initialKey === prevIncomingKeyRef.current) return;
    prevIncomingKeyRef.current = initialKey;
    lastResolvedKeyRef.current = initialKey;
    setSelectedCategory(initialCategory);
    setSelectedSubcategory(initialSubcategory);
    setSelectedProvince(initialProvince);
    setSearchQuery(initialQuery);
    setCurrentPage(initialPage);
    setApiProviders(initialProviders);
    setTotalApiProviders(initialTotal);
    setIsLoading(false);
  }, [
    initialKey,
    initialCategory,
    initialSubcategory,
    initialProvince,
    initialQuery,
    initialPage,
    initialProviders,
    initialTotal,
  ]);

  const handleSearchChange = (q: string): void => {
    setSearchQuery(q);
    setCurrentPage(1);
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (q) params.set('q', q);
    else params.delete('q');
    const newUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    window.history.replaceState(null, '', newUrl);
  };

  const pageSize = 24;

  useEffect(() => {
    const currentKey = buildFilterKey(
      selectedCategory,
      selectedSubcategory,
      selectedProvince,
      searchQuery,
      currentPage,
      facets,
    );
    if (currentKey === lastResolvedKeyRef.current) {
      return;
    }

    let isCancelled = false;
    setIsLoading(true);

    const params = new URLSearchParams();
    if (selectedCategory && selectedCategory !== 'ALL') params.set('category', selectedCategory);
    if (selectedProvince && selectedProvince !== 'ALL') params.set('province', selectedProvince);
    if (
      (selectedCategory === 'finca' || selectedCategory === 'musica') &&
      selectedSubcategory &&
      selectedSubcategory !== 'all'
    ) {
      params.set('subcategory', selectedSubcategory);
    }
    if (searchQuery) params.set('q', searchQuery);
    if (facets.aforoMin.trim()) params.set('aforoMin', facets.aforoMin.trim());
    if (facets.exclusividad) params.set('exclusividad', 'true');
    if (facets.alojamiento) params.set('alojamiento', 'true');
    if (facets.cocinaPropia) params.set('cocinaPropia', 'true');
    if (facets.sonidoPropio) params.set('sonidoPropio', 'true');
    if (facets.alergenos) params.set('alergenos', 'true');
    if (facets.dron) params.set('dron', 'true');
    if (facets.iluminacionDmx) params.set('iluminacionDmx', 'true');
    params.set('page', currentPage.toString());
    params.set('limit', pageSize.toString());

    const fetchDirectStaticFallback = async () => {
      try {
        let files: string[] = [];
        const manRes = await fetch('/data/providers/manifest.json');
        const man = manRes.ok
          ? ((await manRes.json()) as Record<string, { chunks?: string[] } | undefined>)
          : null;

        if (selectedCategory && selectedCategory !== 'ALL') {
          const entry = man?.[selectedCategory];
          files =
            entry && Array.isArray(entry.chunks) && entry.chunks.length > 0
              ? entry.chunks
              : [`${selectedCategory}.json`];
        } else {
          const allCats = [
            'finca',
            'catering',
            'foto',
            'musica',
            'decoracion',
            'wedding',
            'moda',
            'transporte',
            'sonido',
            'servicios',
          ];
          for (const c of allCats) {
            const entry = man?.[c];
            if (entry && Array.isArray(entry.chunks) && entry.chunks.length > 0) {
              files.push(...entry.chunks);
            } else {
              files.push(`${c}.json`);
            }
          }
        }

        const parts = await Promise.all(
          files.map(async (file): Promise<ProviderItem[]> => {
            try {
              const res = await fetch(`/data/providers/${file}`);
              if (!res.ok) return [];
              const json: unknown = await res.json();
              return Array.isArray(json) ? (json as ProviderItem[]) : [];
            } catch {
              return [];
            }
          }),
        );

        const staticList = parts.flat();
        if (isCancelled || staticList.length === 0) return;

        let filtered = staticList;
        if (selectedProvince && selectedProvince !== 'ALL') {
          filtered = filtered.filter((p) => isProvinceMatch(selectedProvince, p.province || ''));
        }
        const urlMaxBudget =
          typeof window !== 'undefined'
            ? Number(new URLSearchParams(window.location.search).get('presupuestoMax') || '0')
            : 0;
        if (Number.isFinite(urlMaxBudget) && urlMaxBudget > 0) {
          filtered = filtered.filter((p) => {
            const rawPrice = typeof p.price === 'number' ? p.price : Number(String(p.price || '').replace(/[^\d.]/g, ''));
            return !Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice <= urlMaxBudget;
          });
        }
        if (searchQuery && searchQuery.trim()) {
          const qLow = searchQuery.toLowerCase().trim();
          filtered = filtered.filter(
            (p) =>
              (p.name || '').toLowerCase().includes(qLow) ||
              (p.description || '').toLowerCase().includes(qLow) ||
              (p.municipality || '').toLowerCase().includes(qLow),
          );
        }
        if (selectedSubcategory && selectedSubcategory !== 'all') {
          const subLow = selectedSubcategory.toLowerCase();
          filtered = filtered.filter((p) => {
            const text = `${p.name || ''} ${p.description || ''} ${p.category || ''}`.toLowerCase();
            return text.includes(subLow);
          });
        }

        const total = filtered.length;
        const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
        const mapped = mapClientApiProviders(paged, selectedCategory);
        lastResolvedKeyRef.current = currentKey;
        setApiProviders(mapped);
        setTotalApiProviders(total);
      } catch (err) {
        console.error('[PROVEEDORES-STATIC] Error en fallback estático:', err);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    fetch(`/api/profiles/search?${params.toString()}`)
      .then((res) => res.json())
      .then((data: { success?: boolean; providers?: ProviderItem[]; total?: number }) => {
        if (!isCancelled && data.success && Array.isArray(data.providers) && data.providers.length > 0) {
          const mapped = mapClientApiProviders(data.providers, selectedCategory);
          lastResolvedKeyRef.current = currentKey;
          setApiProviders(mapped);
          setTotalApiProviders(data.total || mapped.length);
          setIsLoading(false);
        } else if (!isCancelled && data.success && Array.isArray(data.providers)) {
          lastResolvedKeyRef.current = currentKey;
          setApiProviders([]);
          setTotalApiProviders(0);
          setIsLoading(false);
        } else {
          void fetchDirectStaticFallback();
        }
      })
      .catch((err) => {
        console.warn('[PROVEEDORES] API search falló, activando fallback estático directo:', err);
        void fetchDirectStaticFallback();
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedCategory, selectedSubcategory, selectedProvince, searchQuery, currentPage, facets]);

  const providersData = useMemo(() => {
    const qNorm = normalizeSearchText(searchQuery || '');
    const isBasqueQuery =
      qNorm.length > 0 &&
      /derio|bilbao|bizkaia|vizcaya|txorierri|uribe|mungia|getxo|leioa|barakaldo|sondika|zamudio|lezama|larrabetzu|loi|otzarreta|ezkertza|eduardo/.test(
        qNorm,
      );
    const hasExplicitNonBasqueProvince =
      Boolean(selectedProvince) &&
      selectedProvince !== 'ALL' &&
      !isProvinceMatch(selectedProvince, 'Vizcaya') &&
      !isProvinceMatch(selectedProvince, 'Bizkaia');
    const isBasqueProvince =
      !hasExplicitNonBasqueProvince &&
      ((Boolean(selectedProvince) &&
        selectedProvince !== 'ALL' &&
        (isProvinceMatch(selectedProvince, 'Vizcaya') || isProvinceMatch(selectedProvince, 'Bizkaia'))) ||
        isBasqueQuery);

    const isOtzarretaSubcat =
      !selectedSubcategory ||
      selectedSubcategory === 'all' ||
      ['restaurante', 'masia', 'finca', 'salon', 'singular'].includes(selectedSubcategory.toLowerCase());

    const cleanApi = apiProviders.filter(
      (p) =>
        p.id !== 'v-32714' &&
        !p.name?.toLowerCase().includes('otzarreta') &&
        !p.name?.toLowerCase().includes('ezkertza'),
    );

    const list: ProviderItem[] = [];
    if (
      isBasqueProvince &&
      isOtzarretaSubcat &&
      (selectedCategory === 'ALL' || selectedCategory === 'finca' || selectedCategory === 'catering')
    ) {
      list.push(SOVEREIGN_OTZARRETA);
    }
    list.push(...cleanApi);
    return list.map(normalizeDirectoryProvider);
  }, [apiProviders, selectedCategory, selectedSubcategory, selectedProvince, searchQuery]);

  const categories: CategoryItem[] = [
    { id: 'ALL', label: 'Todos los Servicios', count: STATIC_CATEGORY_TOTALS.ALL, icon: Layers },
    { id: 'finca', label: 'Fincas & Espacios', count: STATIC_CATEGORY_TOTALS.finca, icon: Building2 },
    { id: 'catering', label: 'Catering & Gastro', count: STATIC_CATEGORY_TOTALS.catering, icon: UtensilsCrossed },
    { id: 'decoracion', label: 'Decoración & Flores', count: STATIC_CATEGORY_TOTALS.decoracion, icon: Flower2 },
    { id: 'musica', label: 'Música & Artistas', count: STATIC_CATEGORY_TOTALS.musica, icon: Music2 },
    { id: 'sonido', label: 'Sonido & Iluminación', count: STATIC_CATEGORY_TOTALS.sonido, icon: Volume2 },
    { id: 'foto', label: 'Fotografía & Vídeo', count: STATIC_CATEGORY_TOTALS.foto, icon: Video },
    { id: 'wedding', label: 'Wedding Planners', count: STATIC_CATEGORY_TOTALS.wedding, icon: HeartHandshake },
    { id: 'moda', label: 'Moda & Belleza', count: STATIC_CATEGORY_TOTALS.moda, icon: Shirt },
    { id: 'transporte', label: 'Coches & Transporte', count: STATIC_CATEGORY_TOTALS.transporte, icon: Car },
    { id: 'servicios', label: 'Detalles & Recuerdos', count: STATIC_CATEGORY_TOTALS.servicios, icon: Sparkles },
  ];

  const provincesList = useMemo(() => ALL_SPANISH_PROVINCES, []);

  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    setSelectedSubcategory('all');
    setCurrentPage(1);
    const params = new URLSearchParams(window.location.search);
    params.delete('subcat');
    params.delete('subcategory');
    if (catId === 'ALL') {
      params.delete('cat');
      params.delete('categoria');
    } else {
      params.delete('cat');
      params.set('categoria', catId);
    }
    const newUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    router.replace(newUrl, { scroll: false });
  };

  const handleSubcategorySelect = (subId: string) => {
    setSelectedSubcategory(subId);
    setCurrentPage(1);
    const params = new URLSearchParams(window.location.search);
    if (subId === 'all') {
      params.delete('subcat');
      params.delete('subcategory');
    } else {
      params.set('subcat', subId);
    }
    const newUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    router.replace(newUrl, { scroll: false });
  };

  const filteredProviders = useMemo(() => {
    const sclassSpecialServices: ProviderItem[] = [
      {
        id: 'sclass-arroces-showcooking',
        name: 'Maestros Arroceros de Gala: Showcooking de Paellas Gigantes',
        category: 'catering',
        province: 'Madrid',
        description:
          'Puesto gastronómico monumental en directo con leña de sarmiento. 10 recetas maestras: Arroz del Senyoret, Carabinero XL, Gamba Roja, Fideuà Gandiense y Arroz Negro. Desde 30 a 2.000 pax. Incluye sonido Bose S1 Pro de cortesía.',
        price: '16,50 €/pax',
        rating: 5.0,
        reviews: 64,
        img: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=800&auto=format&fit=crop&q=80',
        isPreferred: true,
        badge: 'SHOWCOOKING DE GALA',
        customUrl: '/arroces',
      },
      {
        id: 'sclass-bbq-iberico',
        name: 'Catering de Brasas de Autor: Ritual Ibérico de Gala',
        category: 'catering',
        province: 'Madrid',
        description:
          'Estación de showcooking de fuego vivo con cortes ibéricos seleccionados (secreto, pluma, presa y panceta curada) a la brasa de encina. Incluye sonorización Bose F1 de cortesía y registro sanitario homologado RGEAA.',
        price: '45 €/pax',
        rating: 5.0,
        reviews: 48,
        img: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&auto=format&fit=crop&q=80',
        isPreferred: true,
        badge: 'SERVICIO EAR OS',
        customUrl: '/catering-brasas',
      },
    ];

    const showMadridSpecials =
      !selectedProvince || selectedProvince === 'ALL' || isProvinceMatch(selectedProvince, 'Madrid');
    const baseList =
      showMadridSpecials && (selectedCategory === 'catering' || selectedCategory === 'ALL')
        ? [...sclassSpecialServices, ...providersData]
        : providersData;

    return baseList
      .filter((p) => {
        if (selectedCategory !== 'ALL') {
          const pCat = (p.category || '').toLowerCase().trim();
          if (pCat !== selectedCategory.toLowerCase()) {
            const catNormalized = normalizeBodasNetCategory(p.category, p.description, p.name);
            if (catNormalized !== selectedCategory) {
              return false;
            }
          }
        }

        if (selectedProvince && selectedProvince !== 'ALL') {
          if (!isProvinceMatch(selectedProvince, p.province || '')) {
            return false;
          }
        }

        if (searchQuery && searchQuery.trim()) {
          const q = normalizeSearchText(searchQuery);
          const haystack = normalizeSearchText(
            `${p.name || ''} ${p.description || ''} ${p.category || ''} ${p.province || ''} ${p.municipality || ''}`,
          );
          if (!haystack.includes(q)) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (a.isPreferred && !b.isPreferred) return -1;
        if (!a.isPreferred && b.isPreferred) return 1;
        return 0;
      })
      .map(normalizeDirectoryProvider);
  }, [providersData, selectedCategory, selectedProvince, searchQuery]);

  const effectiveTotal = searchQuery.trim()
    ? filteredProviders.length
    : totalApiProviders > 0
      ? totalApiProviders
      : STATIC_CATEGORY_TOTALS[selectedCategory] || filteredProviders.length;

  const totalPages = Math.max(1, Math.ceil(effectiveTotal / pageSize));
  const paginatedProviders = filteredProviders;

  const openModal = (provider: ProviderItem) => {
    setActiveModalProvider(provider);
    setModalTab('info');
  };

  const modalFaqs: Record<string, string> | null =
    activeModalProvider && activeModalProvider.faqs && !Array.isArray(activeModalProvider.faqs)
      ? activeModalProvider.faqs
      : null;

  return (
    <div
      className={`min-h-screen w-full overflow-x-hidden ${
        isAirbnb
          ? 'bg-[#FFFFFF] text-[#222222]'
          : 'bg-[#080807] text-white font-sans selection:bg-[#BDBAB3] selection:text-black'
      }`}
    >
      <header className="max-w-[1440px] mx-auto px-5 md:px-12 lg:px-16 pt-24 md:pt-28 pb-4 mb-4 space-y-3">
        <nav aria-label="Migas de pan" className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-neutral-400">
          <Link href="/" className="hover:text-black dark:hover:text-white transition-colors">
            Inicio
          </Link>
          <span>/</span>
          <Link href="/proveedores" className="hover:underline font-bold text-black dark:text-white">
            Proveedores
          </Link>
          {selectedCategory !== 'ALL' && (
            <>
              <span>/</span>
              <span className="text-[#FFEEC8] uppercase font-bold">
                {({
                  finca: 'Fincas y Espacios',
                  musica: 'Música y Espectáculos',
                  catering: 'Catering y Gastronomía',
                  foto: 'Foto y Vídeo',
                  sonido: 'Sonido e Iluminación',
                  servicios: 'Servicios Complementarios',
                } as Record<string, string>)[selectedCategory] ?? selectedCategory}
              </span>
            </>
          )}
          {selectedSubcategory && selectedSubcategory !== 'all' && (
            <>
              <span>/</span>
              <span className="text-[#FFEEC8] uppercase font-bold">
                {({
                  masia: 'Masías',
                  masias: 'Masías',
                  finca: 'Fincas',
                  fincas: 'Fincas',
                  cortijo: 'Cortijos',
                  hacienda: 'Haciendas',
                  palacio: 'Palacios',
                  castillo: 'Castillos',
                  hotel: 'Hoteles',
                  bodega: 'Bodegas',
                  carpa: 'Carpas',
                  salon: 'Salones',
                  restaurante: 'Restaurantes',
                  mariachi: 'Mariachis',
                  solista: 'Solistas',
                  dj: 'DJs',
                } as Record<string, string>)[selectedSubcategory] ?? selectedSubcategory}
              </span>
            </>
          )}
          {selectedProvince && (
            <>
              <span>/</span>
              <span className="text-[#E5412D] uppercase font-bold">{selectedProvince}</span>
            </>
          )}
        </nav>

        {isAirbnb ? (
          <div className="py-4 space-y-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F2] text-[#FF385C] text-xs font-bold uppercase tracking-wider mb-2">
                  <Sparkles size={13} className="text-[#FF385C]" /> Directorio nacional ·{' '}
                  {PROVIDERS_B2C_TOTAL.toLocaleString()} fichas
                </span>
                <h2 className="font-serif text-2xl sm:text-3xl uppercase tracking-[-0.03em] text-[#222222]">
                  Encuentra proveedor o espacio para tu evento
                </h2>
                <p className="text-[#717171] text-sm max-w-2xl mt-1">
                  El seguro de RC y el rider acústico se acreditan ficha a ficha. La reserva
                  protegida de 100 € se formaliza en Stripe (reserva segura).
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono text-[#717171]">
                <span className="px-3 py-1.5 rounded-full bg-[#F7F7F7] border border-[#EBEBEB] flex items-center gap-1.5 font-bold">
                  <ShieldCheck size={14} className="text-[#FF385C]" /> Sello por ficha
                </span>
                <a
                  href={CENTRALITA.tel}
                  className="px-3 py-1.5 rounded-full bg-[#FFF0F2] border border-[#FFD9E0] text-[#FF385C] flex items-center gap-1.5 font-bold hover:bg-[#FFE3E8] transition-colors"
                >
                  <PhoneCall size={13} /> {CENTRALITA.display}
                </a>
              </div>
            </div>

            <div className="pt-2">
              <Suspense fallback={null}>
                <AirbnbFloatingPillSearchBar
                  onSearchChange={({ category, province }) => {
                    if (category) handleCategorySelect(category);
                    if (province !== undefined) setSelectedProvince(province);
                    setCurrentPage(1);
                  }}
                />
              </Suspense>
            </div>
          </div>
        ) : (
          <div className="bg-[#11110F] border border-[#2B2A26] rounded-none p-5 sm:p-6 relative overflow-hidden transition-colors">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-[2px] border border-[#2B2A26] bg-[#1A1A17] text-[#FFEEC8] text-[10px] font-mono font-bold uppercase tracking-[0.08em]">
                  <Sparkles size={12} className="text-[#FFEEC8]" /> Productora EAR · Directorio Nacional
                </div>
                <h2 className="font-serif text-[clamp(36px,4.5vw,64px)] leading-[0.94] tracking-[-0.03em] uppercase text-[#FFFBF2]">
                  Directorio de Proveedores con Sello Verificado
                </h2>
                <p className="text-neutral-400 text-xs sm:text-sm max-w-3xl font-light leading-relaxed">
                  Selección de profesionales de España. El seguro de RC de 1.000.000 €, la cobertura acústica y la reserva protegida de 100,00 € se acreditan ficha a ficha: solo las fichas con acreditación completada muestran el distintivo de proveedor verificado.
                </p>
              </div>

              <div className="flex flex-wrap md:flex-col items-start md:items-end gap-2 font-mono text-[10px] text-neutral-300 shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-black/60 border border-white/10 flex items-center gap-1.5">
                  <ShieldCheck size={12} className="text-emerald-400" /> RC acreditada por ficha
                </span>
                <span className="px-2.5 py-1 rounded-[2px] bg-[#151512] border border-[#4A473F] text-[#D6D3CC] flex items-center gap-1.5">
                  <Lock size={12} className="text-[#FFEEC8] shrink-0" /> Presupuesto gratis · Contacto directo 10 € (deducible) · Bloqueo de fecha 100 € (sin cargo si no hay disponibilidad)
                </span>
                <a
                  href={CENTRALITA.tel}
                  className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 hover:border-[#E5412D] text-[#E5412D] flex items-center gap-1.5 transition-colors"
                >
                  <PhoneCall size={12} /> {CENTRALITA.display}
                </a>
              </div>
            </div>
          </div>
        )}
      </header>

      <div className="max-w-7xl mx-auto px-4 space-y-8 overflow-x-hidden">
        {!isAirbnb && (
          <Suspense fallback={null}>
            <AirbnbNeuralBookingBar />
          </Suspense>
        )}

        <BentoFilterBar
          categories={categories}
          selectedCategory={selectedCategory}
          onSelectCategory={handleCategorySelect}
          subcategories={
            selectedCategory === 'finca'
              ? FINCA_SUBCATEGORIES
              : selectedCategory === 'musica'
                ? MUSICA_SUBCATEGORIES
                : undefined
          }
          selectedSubcategory={selectedSubcategory}
          onSelectSubcategory={handleSubcategorySelect}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          selectedProvince={selectedProvince}
          onProvinceChange={(prov) => {
            setSelectedProvince(prov);
            setCurrentPage(1);
          }}
          provincesList={provincesList}
          totalResults={effectiveTotal}
        />

        <ProveedoresWave1Bar
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          facets={facets}
          onFacetsChange={(next) => {
            setFacets(next);
            setCurrentPage(1);
          }}
          selectedCategory={selectedCategory}
          selectedProvince={selectedProvince}
          providersSample={filteredProviders}
          onSelectProvider={(p) => openModal(p)}
        />

        {/* FILTRO TIPO DE EVENTO + TOGGLE MAPA 52 PROVINCIAS + COMPARADOR GRATUITAS */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#07070B] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tipo de evento">
            {(
              [
                ['todos', 'Todos los eventos'],
                ['boda', 'Boda'],
                ['empresa', 'Empresa'],
                ['ayuntamiento', 'Ayuntamiento'],
                ['privado', 'Privado'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEventType(key)}
                className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
                  eventType === key
                    ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#050507] font-semibold'
                    : 'border-white/15 bg-black/40 text-neutral-300 hover:border-white/30'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleViewModeChange(showMapView ? 'grid' : 'map')}
              className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
                showMapView
                  ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                  : 'border-white/15 text-neutral-300 hover:border-white/30'
              }`}
            >
              {showMapView ? 'Ocultar mapa 52 provincias' : 'Vista mapa 52 provincias'}
            </button>

            <span className="rounded-full border border-white/10 bg-black/40 px-3 py-1 font-mono text-[11px] text-neutral-300 tabular-nums">
              Comparador gratuitas: {comparatorItems.length}/3
            </span>
          </div>
        </div>

        {showMapView ? (
          <div className="rounded-2xl border border-white/10 bg-[#07070B] p-4 space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
              Cobertura Territorial · 52 Provincias
            </p>
            <div className="flex flex-wrap gap-1.5">
              {provincesList.map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => {
                    setSelectedProvince(prov);
                    setCurrentPage(1);
                  }}
                  className={`rounded-[2px] border px-2.5 py-1 text-[11px] transition-colors ${
                    selectedProvince === prov
                      ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#050507] font-semibold'
                      : 'border-white/10 bg-[#050507] text-neutral-300 hover:border-[#FFEEC8]/50'
                  }`}
                >
                  {prov}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {comparatorNotice ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
            {comparatorNotice}
          </div>
        ) : null}

        {comparatorItems.length > 0 ? (
          <section
            aria-label="Comparador exclusivo de fichas gratuitas"
            className="rounded-2xl border border-[#FFEEC8]/35 bg-[#08080C] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
                Comparador lado a lado (exclusivo fichas gratuitas · máx. 3)
              </p>
              <button
                type="button"
                onClick={() => {
                  setComparatorItems([]);
                  setComparatorNotice(null);
                }}
                className="text-[11px] text-neutral-400 hover:text-white"
              >
                Limpiar comparador
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {comparatorItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-[#050507] p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <strong className="text-white">{item.name}</strong>
                    <button
                      type="button"
                      onClick={() =>
                        setComparatorItems((prev) =>
                          prev.filter((p) => String(p.id) !== String(item.id))
                        )
                      }
                      className="text-[10px] text-neutral-400 hover:text-rose-300"
                    >
                      Quitar
                    </button>
                  </div>
                  <p className="text-neutral-400">
                    {item.category} · {item.province || 'España'}
                  </p>
                  <p className="text-[#FFEEC8] font-mono">
                    {item.priceLabel || 'Tarifa según ficha'}
                    {isPre2025Listing(item) ? ' · Tarifa sujeta a confirmación' : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {selectedCategory === 'finca' && (
          <div className="bg-gradient-to-r from-[#08080c] via-[#0c1017] to-[#08080c] border border-[#BDBAB3]/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#BDBAB3]/10 border border-[#BDBAB3]/30 flex items-center justify-center text-[#BDBAB3] shrink-0">
                <Building2 size={20} />
              </div>
              <div>
                <span className="text-[10px] font-mono text-[#BDBAB3] uppercase tracking-wider font-semibold block">
                  Acceso Exclusivo B2B · Propietarios & Wedding Planners
                </span>
                <p className="text-sm font-bold text-white font-syne">
                  ¿Gestiona una finca, cortijo o recinto para bodas?
                </p>
                <p className="text-xs text-neutral-400 font-light mt-0.5">
                  Homologación técnica, auditoría acústica calibrada y liquidación garantizada de comisiones ({DIRECTORY_UNCLAIMED_COMMISSION_PCT}% estándar / {AFFILIATE_PARTNER_CREDIT_PCT}% saldo socio en producción técnica) en 7 días hábiles.
                </p>
              </div>
            </div>
            <Link
              href="/fincas"
              className="px-4 py-2.5 rounded-xl bg-[#BDBAB3] text-black font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#BDBAB3]/90 transition-all shrink-0 flex items-center gap-2 shadow-md shadow-[#BDBAB3]/20 cursor-pointer"
            >
              <span>Homologar mi Espacio</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        )}

        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center space-y-4">
            <Loader2 className="w-8 h-8 text-[#BDBAB3] animate-spin" />
            <p className="font-mono text-xs text-neutral-400 uppercase tracking-widest">
              Sincronizando directorio homologado de alta gama...
            </p>
          </div>
        ) : filteredProviders.length === 0 ? (
          <div className="bg-[#08080c] border border-neutral-800 rounded-3xl p-8 sm:p-14 text-center max-w-3xl mx-auto my-6 relative overflow-hidden shadow-2xl space-y-6">
            <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-b from-[#BDBAB3]/10 to-transparent blur-3xl pointer-events-none" />
            <div className="w-14 h-14 rounded-2xl bg-[#BDBAB3]/10 border border-[#BDBAB3]/30 flex items-center justify-center mx-auto text-[#BDBAB3]">
              <Lock size={26} />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#BDBAB3]/30 bg-[#BDBAB3]/5 text-[#FFEEC8] text-xs font-mono font-bold uppercase tracking-wider mb-3">
                Selección Privada & Homologación de alta gama
              </span>
              <h3 className="text-xl sm:text-2xl font-bold uppercase text-white font-syne tracking-tight">
                Espacios & Servicios Disponibles bajo Petición
              </h3>
              <p className="text-neutral-400 text-xs sm:text-sm max-w-xl mx-auto mt-3 font-light leading-relaxed">
                Por riguroso protocolo de calidad de alta gama, rider acústico garantizado (sonido profesional calibrado) y seguro de RC de 1.000.000 €, los proveedores externos permanecen bajo auditoría privada y no se exponen masivamente en abierto. Nuestro equipo de concierge gestiona la auditoría técnica, disponibilidad y reserva con bloqueo de fecha criptográfico verificación digital.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 justify-center pt-2 font-mono">
              <a
                href={CENTRALITA.tel}
                className="px-6 py-3.5 rounded-xl bg-[#BDBAB3] hover:bg-[#BDBAB3]/80 text-black font-bold text-xs uppercase tracking-wider flex items-center gap-2 transition-transform hover:scale-[1.02] shadow-lg shadow-[#BDBAB3]/20"
              >
                <PhoneCall size={14} /> Contactar Centralita {CENTRALITA.display}
              </a>
              <button
                onClick={() => {
                  setSelectedCategory('ALL');
                  setSelectedProvince('');
                  setSearchQuery('');
                }}
                className="px-6 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer"
              >
                Ver Artistas Activos ({providersData.length}) <ArrowRight size={14} />
              </button>
            </div>
          </div>
        ) : (
          <div
            className={
              viewMode === 'list'
                ? 'grid grid-cols-1 gap-4 w-full min-w-0'
                : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 w-full min-w-0'
            }
          >
            {paginatedProviders.map((provider) => (
              <div key={provider.id} className="min-w-0 w-full h-full">
                {isAirbnb ? (
                  <AirbnbVendorListingCard
                    vendor={provider}
                    onSelect={() => openModal(provider)}
                    onClaim={(p) =>
                      setClaimModalProvider({ ...p, id: String(p.id), phone: p.phone ?? undefined })
                    }
                  />
                ) : (
                  <SClassVendorBodasCard
                    vendor={provider}
                    onSelect={() => openModal(provider)}
                    onClaim={(p) =>
                      setClaimModalProvider({ ...p, id: String(p.id), phone: p.phone ?? undefined })
                    }
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-8 pb-12 border-t border-neutral-900 font-mono text-xs">
            <span className="text-neutral-400">
              Mostrando <strong className="text-white">{(currentPage - 1) * pageSize + 1}</strong> -{' '}
              <strong className="text-white">
                {Math.min(currentPage * pageSize, effectiveTotal).toLocaleString()}
              </strong>{' '}
              de <strong className="text-[#BDBAB3]">{effectiveTotal.toLocaleString()}</strong>
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-4 py-2 rounded-xl bg-[#0a0a0f] border border-neutral-800 text-neutral-200 hover:text-white hover:border-[#BDBAB3] disabled:text-neutral-400 disabled:bg-[#06060a] disabled:border-neutral-900 disabled:hover:text-neutral-400 disabled:hover:border-neutral-900 disabled:cursor-not-allowed transition-colors"
              >
                ← Anterior
              </button>
              <span className="px-3.5 py-2 rounded-xl bg-[#08080c] border border-[#BDBAB3]/30 text-white font-bold">
                Pág. <strong className="text-[#5FBEF0]">{currentPage}</strong> / {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-4 py-2 rounded-xl bg-[#0a0a0f] border border-neutral-800 text-neutral-200 hover:text-white hover:border-[#BDBAB3] disabled:text-neutral-400 disabled:bg-[#06060a] disabled:border-neutral-900 disabled:hover:text-neutral-400 disabled:hover:border-neutral-900 disabled:cursor-not-allowed transition-colors"
              >
                Siguiente →
              </button>
            </div>
          </div>
        )}

        <AnimatePresence>
          {activeModalProvider && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[100px] flex justify-center items-center p-3 sm:p-6 overflow-y-auto perspective-[2000px]"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20, rotateX: 5 }}
                animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20, rotateX: -5 }}
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                className="bg-[#08080c]/90 border border-white/10 w-full max-w-5xl max-h-[92vh] rounded-[2.5rem] overflow-y-auto p-6 sm:p-10 relative space-y-8 shadow-[0_0_80px_rgba(37,141,205,0.15)] font-sans scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent"
              >
                <button
                  onClick={() => setActiveModalProvider(null)}
                  className="absolute top-6 right-6 bg-white/5 hover:bg-white/20 text-white h-10 w-10 rounded-full transition-all flex items-center justify-center cursor-pointer border border-white/10 z-50 backdrop-blur-md"
                >
                  ✕
                </button>

                <div className="space-y-4 pr-12">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[10px] font-bold text-[#FFEEC8] uppercase tracking-widest font-mono px-3 py-1 rounded-full bg-white/5 border border-white/10 shadow-[0_0_15px_rgba(170,214,205,0.1)]">
                      {activeModalProvider.badge ||
                        (activeModalProvider.category
                          ? activeModalProvider.category.toUpperCase()
                          : 'HOMOLOGADO')}
                    </span>
                    <span className="text-xs font-mono text-neutral-400 flex items-center gap-1.5">
                      <MapPin size={14} className="text-[#BDBAB3]" />{' '}
                      {activeModalProvider.province?.toUpperCase() || 'ESPAÑA'}
                    </span>
                    {activeModalProvider.rating ? (
                      <span className="text-xs font-mono text-amber-400 font-bold ml-auto flex items-center gap-1.5">
                        <Star size={14} fill="currentColor" /> {activeModalProvider.rating}{' '}
                        <sub>({activeModalProvider.reviews || 0})</sub>
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-neutral-500 ml-auto flex items-center gap-1.5">
                        <ShieldCheck size={14} /> Homologado
                      </span>
                    )}
                  </div>
                  <h2 className="text-4xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-neutral-200 to-neutral-400 font-syne leading-tight tracking-tight">
                    {activeModalProvider.name}
                  </h2>
                  {activeModalProvider.address && (
                    <p className="text-sm text-neutral-500 font-mono flex items-center gap-1.5">
                      📍 {activeModalProvider.address}
                    </p>
                  )}

                  {activeModalProvider.customUrl && (
                    <div className="bg-gradient-to-r from-[#FFEEC8]/20 via-[#FFEEC8]/10 to-transparent border border-[#FFEEC8]/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg">
                      <div>
                        <span className="text-[10px] font-mono text-[#FFEEC8] uppercase tracking-wider font-bold block">
                          ALIANZA ESTRATÉGICA de alta gama · ACCESO EXCLUSIVO
                        </span>
                        <p className="text-sm font-bold text-white font-syne">
                          {activeModalProvider.customUrl === '/otzarreta'
                            ? 'Ficha Oficial, 126 Landings de Dominancia y Menús 2026'
                            : 'Ficha Oficial, Menús y Reserva Directa'}
                        </p>
                        <p className="text-xs text-neutral-400 font-light mt-0.5 line-clamp-2">
                          {maskContactInfo(
                            sanitizeCommercialIdentity(
                              activeModalProvider.description ||
                                `${activeModalProvider.province || 'España'} · Proveedor homologado EAR OS con seguro de responsabilidad civil.`,
                            ),
                          )}
                        </p>
                      </div>
                      <a
                        href={activeModalProvider.customUrl}
                        className="px-5 py-2.5 rounded-xl bg-[#FFEEC8] text-black font-mono text-xs font-black uppercase tracking-wider hover:bg-[#FFEEC8]/90 transition-all shrink-0 flex items-center gap-2 shadow-lg shadow-[#FFEEC8]/20"
                      >
                        <span>
                          {activeModalProvider.customUrl === '/otzarreta'
                            ? 'Ver Showroom VIP & Menús'
                            : 'Ver Ficha Oficial'}
                        </span>
                        <ArrowRight size={14} />
                      </a>
                    </div>
                  )}
                </div>

                <div className="shadow-2xl rounded-[2rem] overflow-hidden ring-1 ring-white/10">
                  <PremiumMediaCarousel
                    images={Array.from(
                      new Set(
                        [
                          ...(Array.isArray(activeModalProvider.gallery) ? activeModalProvider.gallery : []),
                          ...(Array.isArray(activeModalProvider.imageUrls) ? activeModalProvider.imageUrls : []),
                          ...(activeModalProvider.img ? [activeModalProvider.img] : []),
                        ].filter((src): src is string => typeof src === 'string' && src.trim().length > 0),
                      ),
                    )}
                    providerName={activeModalProvider.name}
                  />
                </div>

                <div className="flex gap-2 overflow-x-auto pb-2 text-xs font-mono font-bold relative border-b border-white/5 scrollbar-none">
                  {(
                    [
                      { id: 'info', label: '📋 Descripción & Contacto' },
                      { id: 'faqs', label: '❓ Preguntas Frecuentes' },
                      {
                        id: 'services',
                        label: `🛠️ Packs & Tarifas (${activeModalProvider.services_list?.length || 0})`,
                      },
                      { id: 'garantia', label: '🛡️ Garantía S-Class' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setModalTab(tab.id)}
                      className={`relative px-5 py-3 rounded-2xl transition-all cursor-pointer whitespace-nowrap z-10 ${
                        modalTab === tab.id ? 'text-white' : 'text-neutral-500 hover:text-white'
                      }`}
                    >
                      {modalTab === tab.id && (
                        <motion.div
                          layoutId="activeModalTab"
                          className="absolute inset-0 bg-white/10 border border-white/20 rounded-2xl -z-10 shadow-[0_0_15px_rgba(255,255,255,0.05)]"
                          transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }}
                        />
                      )}
                      {tab.label}
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={modalTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="min-h-[200px]"
                  >
                    {modalTab === 'info' && (
                      <div className="space-y-6 text-sm font-sans leading-relaxed text-neutral-300">
                        <div className="bg-[#050508] p-6 rounded-3xl border border-white/5 space-y-3">
                          <h4 className="text-white font-mono font-bold uppercase tracking-widest text-[10px] opacity-70">
                            Overview
                          </h4>
                          <p className="whitespace-pre-line text-lg font-light tracking-wide text-neutral-300">
                            {maskContactInfo(
                              sanitizeCommercialIdentity(
                                activeModalProvider.description_full ||
                                  activeModalProvider.description ||
                                  'Este proveedor aún no ha publicado descripción en su ficha de origen. Solicita información verificada desde el directorio.',
                              ),
                            )}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
                          <div className="bg-white/[0.02] hover:bg-white/[0.04] transition-colors p-5 rounded-2xl border border-white/5">
                            <span className="text-neutral-500 uppercase block mb-1">
                              Contacto Directo
                            </span>
                            <SovereignWhatsAppButton
                              url={makeCentralitaWaLink(
                                activeModalProvider.name,
                                activeModalProvider.category,
                                activeModalProvider.province,
                              )}
                              providerName={activeModalProvider.name}
                              category={activeModalProvider.category || 'Proveedor Homologado'}
                              className="text-emerald-400 font-bold text-lg hover:text-emerald-300 transition-colors"
                            >
                              🔒 Contacto protegido · Centralita EAR
                            </SovereignWhatsAppButton>
                            <span className="block text-[10px] text-neutral-500 mt-1 leading-relaxed">
                              El teléfono directo se libera con el desbloqueo de 1,00 € (descontable)
                              o si el proveedor reclama su ficha.
                            </span>
                          </div>
                          <div className="bg-white/[0.02] hover:bg-white/[0.04] transition-colors p-5 rounded-2xl border border-white/5 sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <span className="text-neutral-500 uppercase block mb-1">Desplazamiento</span>
                              <span className="text-white font-bold text-lg">
                                {activeModalProvider.province || 'España'}{' '}
                                <span className="text-neutral-500 text-sm font-normal">(Cobertura nacional)</span>
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/presupuesto?proveedor=${encodeURIComponent(
                                  activeModalProvider.slug || activeModalProvider.id
                                )}&categoria=${encodeURIComponent(
                                  activeModalProvider.category || ''
                                )}&provincia=${encodeURIComponent(
                                  activeModalProvider.province || ''
                                )}`}
                                onClick={() => {
                                  const rawBase =
                                    typeof activeModalProvider.basePrice === 'number' &&
                                    Number.isFinite(activeModalProvider.basePrice) &&
                                    activeModalProvider.basePrice > 0
                                      ? Math.round(activeModalProvider.basePrice * 100)
                                      : 150000;
                                  const isEdwin =
                                    (activeModalProvider.slug || activeModalProvider.id) ===
                                    'edwin-agudelo';
                                  selectProviderInDraft({
                                    id: String(activeModalProvider.id),
                                    slug: activeModalProvider.slug || String(activeModalProvider.id),
                                    name: activeModalProvider.name,
                                    category: activeModalProvider.category || 'servicios',
                                    province: activeModalProvider.province || 'Madrid',
                                    estimatedPriceCents: rawBase,
                                    requiredDepositCents: isEdwin
                                      ? Math.round(rawBase * 0.5)
                                      : 10000,
                                    distanceKm: 0,
                                    isEdwinAgudelo: isEdwin,
                                  });
                                }}
                                className="inline-flex items-center gap-2 rounded-xl bg-[#FFEEC8] px-4 py-2.5 text-xs font-bold text-[#080807] hover:bg-[#f5c83b] transition-colors"
                              >
                                Añadir al presupuesto
                              </Link>
                              <button
                                type="button"
                                onClick={() => {
                                  discardProviderInDraft(
                                    activeModalProvider.slug || String(activeModalProvider.id)
                                  );
                                  setActiveModalProvider(null);
                                }}
                                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-neutral-300 hover:border-rose-400/40 hover:text-rose-300 transition-colors"
                              >
                                Descartar
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setUnlockNotice('Iniciando pasarela segura (10,00 €)...');
                                  try {
                                    const res = await fetch('/api/providers/contact-unlock', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        providerSlug:
                                          activeModalProvider.slug || String(activeModalProvider.id),
                                        providerName: activeModalProvider.name,
                                        province: activeModalProvider.province,
                                        returnPath: '/proveedores',
                                      }),
                                      signal: AbortSignal.timeout(8000),
                                    });
                                    const json = (await res.json()) as {
                                      ok?: boolean;
                                      url?: string;
                                      error?: string;
                                    };
                                    if (res.ok && json.ok && json.url) {
                                      window.location.href = json.url;
                                      return;
                                    }
                                    setUnlockNotice(
                                      json.error ??
                                        'No se pudo abrir la pasarela. Puedes consultar gratis en Centralita +34 693 693 048.'
                                    );
                                  } catch {
                                    setUnlockNotice(
                                      'Error de conexión. Puedes consultar gratis por Centralita +34 693 693 048.'
                                    );
                                  }
                                }}
                                className="inline-flex items-center gap-2 rounded-xl border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-3.5 py-2.5 text-xs font-medium text-[#FFEEC8] hover:bg-[#FFEEC8]/20 transition-colors"
                              >
                                Desbloquear contacto directo ({CONTACT_DIRECT_UNLOCK_EUR},00 €)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const check = canAddToFreeComparator(
                                    comparatorItems,
                                    activeModalProvider
                                  );
                                  if (!check.ok) {
                                    setComparatorNotice(check.reason);
                                    return;
                                  }
                                  setComparatorNotice(null);
                                  setComparatorItems((prev) =>
                                    prev.some((p) => String(p.id) === String(activeModalProvider.id))
                                      ? prev
                                      : [...prev, activeModalProvider]
                                  );
                                }}
                                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-neutral-200 hover:border-[#FFEEC8]/50 transition-colors"
                              >
                                Comparar
                              </button>
                              {isFreeDirectoryListing(activeModalProvider) ? (
                                <>
                                  <Link
                                    href={`/portal/proveedor?claim=${encodeURIComponent(
                                      activeModalProvider.slug || String(activeModalProvider.id)
                                    )}`}
                                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-neutral-200 hover:border-[#FFEEC8] transition-colors"
                                  >
                                    Reclamar ficha
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => setOptOutConfirmOpen((prev) => !prev)}
                                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-neutral-400 hover:text-rose-300 transition-colors"
                                  >
                                    Dar de baja
                                  </button>
                                </>
                              ) : null}
                            </div>
                            {unlockNotice ? (
                              <p className="w-full text-[11px] text-[#FFEEC8]">{unlockNotice}</p>
                            ) : null}
                            {optOutConfirmOpen ? (
                              <div className="w-full rounded-xl border border-white/15 bg-[#050507] p-3 text-xs text-neutral-300 space-y-2">
                                <p>
                                  Antes de dar de baja tu ficha pública, puedes reclamarla gratis para actualizar precios y recibir solicitudes verificadas sin coste fijo.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  <Link
                                    href={`/portal/proveedor?claim=${encodeURIComponent(
                                      activeModalProvider.slug || String(activeModalProvider.id)
                                    )}`}
                                    className="rounded-lg bg-[#FFEEC8] px-3 py-1.5 font-semibold text-[#050507]"
                                  >
                                    Prefiero reclamarla gratis
                                  </Link>
                                  <a
                                    href={`mailto:hola@productoraear.com?subject=${encodeURIComponent(
                                      `Solicitud de baja ficha ${activeModalProvider.name}`
                                    )}`}
                                    className="rounded-lg border border-white/15 px-3 py-1.5 text-neutral-300 hover:text-white"
                                  >
                                    Confirmar baja por correo
                                  </a>
                                </div>
                              </div>
                            ) : null}
                          </div>
                          {activeModalProvider.capacidadMaxPax && (
                            <div className="bg-white/[0.02] hover:bg-white/[0.04] transition-colors p-5 rounded-2xl border border-white/5 sm:col-span-2">
                              <span className="text-neutral-500 uppercase block mb-1">
                                Capacidad Máxima Homologada
                              </span>
                              <span className="text-[#FFEEC8] font-bold text-lg font-mono">
                                Hasta {activeModalProvider.capacidadMaxPax} comensales en banquete privado
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {modalTab === 'faqs' && (
                      <div className="grid grid-cols-1 gap-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                        {modalFaqs && Object.keys(modalFaqs).length > 0 ? (
                          Object.entries(modalFaqs).map(([pregunta, respuesta], qIdx) => (
                            <div
                              key={qIdx}
                              className="bg-[#050508] p-5 rounded-2xl border border-white/5 space-y-2 group hover:border-white/20 transition-colors"
                            >
                              <h5 className="text-white font-mono font-bold text-sm flex items-start gap-3">
                                <span className="text-[#BDBAB3] shrink-0">Q:</span>{' '}
                                <span className="pt-0.5">{maskContactInfo(sanitizeCommercialIdentity(pregunta))}</span>
                              </h5>
                              <p className="text-neutral-400 text-sm font-light leading-relaxed pl-6 whitespace-pre-line">
                                {maskContactInfo(sanitizeCommercialIdentity(String(respuesta)))}
                              </p>
                            </div>
                          ))
                        ) : (
                          <div className="space-y-3">
                            <div className="bg-[#050508] p-5 rounded-2xl border border-white/5 space-y-2">
                              <h5 className="text-white font-mono font-bold text-sm flex items-start gap-3">
                                <span className="text-[#BDBAB3]">Q:</span>¿Qué incluye la contratación?
                              </h5>
                              <p className="text-neutral-400 text-sm font-light pl-6">
                                Servicio homologado, rider técnico y seguro RC 1.000.000 €.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {modalTab === 'services' && (
                      <PremiumPacksCarousel
                        providerSlug={String(activeModalProvider.slug || activeModalProvider.id)}
                        providerName={activeModalProvider.name}
                        basePrice={
                          activeModalProvider.basePrice ||
                          (activeModalProvider.price
                            ? parseFloat(String(activeModalProvider.price).replace(/[^\d.-]/g, ''))
                            : undefined) ||
                          TARIFA_ESTANDAR_SOLISTA_EUR
                        }
                        servicesList={activeModalProvider.services_list || []}
                      />
                    )}

                    {modalTab === 'garantia' && (
                      <div className="space-y-4">
                        <div className="bg-[#050508] p-6 rounded-3xl border border-[#FFEEC8]/20 shadow-[0_0_30px_rgba(236,182,19,0.05)] relative overflow-hidden">
                          <div className="absolute top-0 right-0 p-8 opacity-10">
                            <ShieldCheck size={120} className="text-[#FFEEC8]" />
                          </div>
                          <h4 className="text-sm font-bold text-[#FFEEC8] uppercase tracking-widest font-mono mb-4 relative z-10">
                            Protocolo Inmutable de alta gama
                          </h4>
                          <ul className="space-y-4 text-sm font-light text-neutral-300 relative z-10">
                            <li className="flex items-start gap-3">
                              <Zap className="text-[#FFEEC8] shrink-0 mt-0.5" size={18} />{' '}
                              <span>
                                <strong>pago directo transparente:</strong> Transparencia total en el flujo de capital. Sin cuotas de directorio.
                              </span>
                            </li>
                            <li className="flex items-start gap-3">
                              <ShieldCheck className="text-[#FFEEC8] shrink-0 mt-0.5" size={18} />{' '}
                              <span>
                                <strong>Seguro RC 1.000.000 €:</strong> Protección total ante cualquier contingencia en el evento.
                              </span>
                            </li>
                            <li className="flex items-start gap-3">
                              <Lock className="text-[#FFEEC8] shrink-0 mt-0.5" size={18} />{' '}
                              <span>
                                <strong>reserva garantizada:</strong> Depósito de 100€ intocable para blindar la fecha.
                              </span>
                            </li>
                          </ul>
                        </div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="pt-6 mt-6 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-6">
                  <div>
                    <span className="text-[10px] text-neutral-500 uppercase font-mono tracking-widest block mb-1">
                      Cierre Automático de alta gama
                    </span>
                    <span className="text-3xl font-black text-white font-mono tracking-tighter">
                      {typeof activeModalProvider.basePrice === 'number' &&
                      activeModalProvider.basePrice > 0
                        ? `${activeModalProvider.basePrice} €`
                        : activeModalProvider.price
                          ? String(activeModalProvider.price)
                          : 'Consultar'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2.5 w-full sm:w-auto font-mono text-xs sm:text-sm">
                    {activeModalProvider.has_real_phone === true &&
                    activeModalProvider.verified === true ? (
                      <>
                        <SovereignWhatsAppButton
                          url={makeCentralitaWaLink(
                            activeModalProvider.name,
                            activeModalProvider.category,
                            activeModalProvider.province,
                          )}
                          providerName={activeModalProvider.name}
                          category={activeModalProvider.category || 'Proveedor Homologado'}
                          className="px-4 py-3 sm:px-5 sm:py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md"
                        >
                          <MessageCircle size={15} />
                          <span>Coordinar vía Centralita VIP</span>
                        </SovereignWhatsAppButton>
                        <SovereignWhatsAppButton
                          url={makeCentralitaWaLink(
                            activeModalProvider.name,
                            activeModalProvider.category,
                            activeModalProvider.province,
                          )}
                          providerName={activeModalProvider.name}
                          category={activeModalProvider.category || 'Proveedor Homologado'}
                          className="px-4 py-3 sm:px-5 sm:py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#FFEEC8] hover:text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all border border-[#FFEEC8]/40"
                        >
                          <PhoneCall size={14} />
                          <span>Centralita EAR VIP</span>
                        </SovereignWhatsAppButton>
                      </>
                    ) : (
                      <>
                        <SovereignWhatsAppButton
                          url={makeCentralitaWaLink(
                            activeModalProvider.name,
                            activeModalProvider.category,
                            activeModalProvider.province,
                          )}
                          providerName={activeModalProvider.name}
                          category={activeModalProvider.category || 'Proveedor Homologado'}
                          className="px-4 py-3 sm:px-5 sm:py-3.5 rounded-xl bg-gradient-to-r from-[#E61E4D] to-[#D70466] text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md"
                        >
                          <PhoneCall size={14} />
                          <span>Localizar vía Centralita</span>
                        </SovereignWhatsAppButton>
                        <a
                          href={`/proveedores/${encodeURIComponent(
                            String(activeModalProvider.slug || activeModalProvider.id),
                          )}#contacto`}
                          className="px-3.5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all"
                        >
                          <span>🔓 Desbloquear contacto</span>
                        </a>
                        <a
                          href={`/proveedores/${encodeURIComponent(
                            String(activeModalProvider.slug || activeModalProvider.id),
                          )}`}
                          className="px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all border border-white/10"
                        >
                          <span>🌐 Ver Ficha Homologada</span>
                        </a>
                      </>
                    )}

                    <Link
                      href={buildEntityCalendarHref(
                        inferCalendarKindFromCategory(activeModalProvider.category),
                        activeModalProvider.slug || String(activeModalProvider.id),
                        { intent: 'bloquear' },
                      )}
                      className="px-8 py-4 rounded-2xl bg-white hover:bg-neutral-200 text-black font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] hover:scale-105"
                    >
                      <Lock size={16} />
                      <span>Ver agenda · Bloquear {DEPOSITO_STRIPE_EUR} €</span>
                    </Link>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <section className="mt-12 p-6 rounded-2xl bg-[#08080c] border border-neutral-800/80 text-xs font-mono space-y-3">
          <div className="flex items-center gap-2 text-[#FFEEC8]">
            <ShieldCheck size={16} className="text-[#BDBAB3]" />
            <span className="font-bold uppercase tracking-wider">
              Directorio Profesional Homologado • Marco Legal y Transparencia
            </span>
          </div>
          <p className="text-neutral-200 leading-relaxed font-sans text-[11px]">
            Productora EAR opera como directorio público profesional y plataforma de intermediación tecnológica al amparo del
            <strong> Art. 6.1.f del RGPD</strong> y el régimen de Safe Harbor del{' '}
            <strong>Art. 16 de la Ley 34/2002 (LSSI-CE)</strong>.
            Los datos comerciales mostrados proceden de fuentes públicas profesionales y tienen como único fin la dinamización de eventos y la derivación de clientes bajo el protocolo soberano <strong>contratación directa transparente</strong> y depósito de 100 € en Stripe (reserva segura).
          </p>
          <div className="flex flex-wrap items-center gap-4 text-[10px] text-neutral-300 font-medium pt-2 border-t border-neutral-800">
            <span>¿Eres titular de una ficha?</span>
            <Link href="/reclamar-perfil" className="text-[#BDBAB3] hover:underline font-bold">
              Reclamar Ficha Gratuita (0 €/mes)
            </Link>
            <span>•</span>
            <span className="text-neutral-300">
              Baja automática e instantánea garantizada sin trámites
            </span>
          </div>
        </section>

        <ClaimProviderModal
          isOpen={!!claimModalProvider}
          provider={claimModalProvider}
          onClose={() => setClaimModalProvider(null)}
          onClaimSuccess={(id, token) => {
            console.log(`[CLAIM VERIFIED] Provider ${id} claimed with token ${token}`);
          }}
        />
      </div>
    </div>
  );
}
