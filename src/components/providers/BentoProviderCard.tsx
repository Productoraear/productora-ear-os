'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Star,
  MapPin,
  ShieldCheck,
  PhoneCall,
  Video,
  ArrowUpRight,
  Lock,
  Sparkles
} from 'lucide-react';
import {
  FUNNEL_TEMP_EVENT,
  readClientFunnelTemperature,
  resolveSilentTemperatureCta,
  writeClientFunnelTemperature,
  type FunnelTemperature,
} from '@/lib/scoring/leadScoreEngine';
import {
  resolveContactAccess,
  type ProviderContactTier,
} from '@/lib/providers/contact-gate';
import {
  maskContactInfo,
  sanitizeCommercialIdentity,
  sanitizeFreeTextContact,
  toCentralitaWaHref,
} from '@/lib/security/contact-gate-sanitizer';
import type { PublicGeoProjection } from '@/lib/providers/geo-privacy';
import type { CancellationPolicyType, CanonicalVertical } from '@/lib/providers/trojan-horse-schema';

export interface ProviderFacetTags {
  readonly exclusividad?: boolean;
  readonly alojamiento?: boolean;
  readonly cocinaPropia?: boolean;
  readonly sonidoPropio?: boolean;
  readonly alergenos?: boolean;
  readonly showcooking?: boolean;
  readonly dron?: boolean;
  readonly iluminacionDmx?: boolean;
}

export interface ProviderItem {
  id: string | number;
  name: string;
  slug?: string;
  category?: string;
  canonicalVertical?: CanonicalVertical;
  subsector?: string;
  province?: string;
  municipality?: string;
  additionalProvinces?: string[];
  description?: string;
  description_full?: string;
  price?: string | number;
  /** Etiqueta canónica del precio (`Desde`, `Precio cerrado`…). */
  priceLabel?: string;
  basePrice?: number;
  rating?: number;
  reviews?: number;
  reviewsCount?: number;
  img?: string;
  gallery?: string[];
  imageUrls?: string[];
  sourceImageUrls?: string[];
  images?: Array<string | { url?: string }>;
  videos?: string[];
  isPreferred?: boolean;
  badge?: string;
  sla?: string;
  customUrl?: string;
  address?: string;
  telephone?: string;
  capacidadMaxPax?: number;
  services_list?: string[];
  faqs?: Record<string, string> | string[];
  completionPct?: number;
  dailyConcurrentCapacity?: number;
  cancellationPolicy?: CancellationPolicyType;
  publicGeo?: PublicGeoProjection;
  affinityScorePct?: number;
  affinityExplanation?: string;
  distanceKm?: number;
  isIslandTerritory?: boolean;
  facets?: ProviderFacetTags;
  // ── TRAZABILIDAD CANÓNICA ──
  phone?: string | null;
  has_real_phone?: boolean;
  hasDirectPhone?: boolean;
  verified?: boolean;
  status?: string;
  shaHash?: string;
  original_html?: string | null;
  profile_url?: string | null;
  sourceUrl?: string | null;
  originHtml?: string | null;
  google_search_url?: string;
  google_maps_url?: string;
  isClaimed?: boolean;
  claimTier?: 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER';
  estadoHomologacion?: 'CERTIFICADA_GOLD_MASTER' | 'AUDITORIA_VIGENTE' | 'ASOCIADO_STANDARD';
}

interface BentoProviderCardProps {
  provider: ProviderItem;
  onSelect: (provider: ProviderItem) => void;
  onClaim: (provider: ProviderItem) => void;
  /**
   * Derecho de contacto de la entidad (doctrina anti-picaresca).
   * Por defecto `DIRECTORY_UNCLAIMED`: FAIL-CLOSED, el número nunca se filtra.
   */
  contactTier?: ProviderContactTier;
  /** El visitante ya abonó el desbloqueo de 1,00 € para esta entidad. */
  paidUnlock?: boolean;
}

const CURATED_FALLBACK_POOLS: Record<string, string[]> = {
  finca: [
    "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1544816155-12df9643f363?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1200&auto=format&fit=crop"
  ],
  catering: [
    "https://images.unsplash.com/photo-1555244162-803834f70033?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1556910103-1c02745aae4d?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?q=80&w=1200&auto=format&fit=crop"
  ],
  decoracion: [
    "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1478146896981-b80fe463b330?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1469371670807-013ccf25f16a?q=80&w=1200&auto=format&fit=crop"
  ],
  musica: [
    "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1511192336575-5a79af67a629?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1465847899084-d164df4dedc6?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1525994886773-080587e161c2?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1507838153414-b4b713384a76?q=80&w=1200&auto=format&fit=crop"
  ],
  sonido: [
    "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=1200&auto=format&fit=crop"
  ],
  foto: [
    "https://images.unsplash.com/photo-1537633552985-df8429e8048b?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1606800052052-a08af7148866?q=80&w=1200&auto=format&fit=crop"
  ],
  wedding: [
    "https://images.unsplash.com/photo-1520854221256-17451cc331bf?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?q=80&w=1200&auto=format&fit=crop"
  ],
  moda: [
    "https://images.unsplash.com/photo-1594552072238-b8a33785b261?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?q=80&w=1200&auto=format&fit=crop"
  ],
  transporte: [
    "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1563720223185-11003d516935?q=80&w=1200&auto=format&fit=crop"
  ],
  servicios: [
    "https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1200&auto=format&fit=crop"
  ]
};

function getDiverseFallback(category?: string, seed?: string | number): string {
  const cat = (category || 'servicios').toLowerCase();
  const pool = CURATED_FALLBACK_POOLS[cat] || CURATED_FALLBACK_POOLS.servicios;
  if (!seed) return pool[0];
  const str = String(seed);
  const hash = str.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return pool[hash % pool.length];
}

function isValidImage(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('.svg') ||
    lower.includes('gen_logoheader') ||
    lower.includes('default_avatar') ||
    lower.includes('741e9617168a2484.jpg')
  ) {
    return false;
  }
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  );
}

export const BentoProviderCard: React.FC<BentoProviderCardProps> = React.memo(({
  provider,
  onSelect,
  onClaim,
  contactTier = 'DIRECTORY_UNCLAIMED',
  paidUnlock = false,
}) => {
  const fallbackImg = getDiverseFallback(provider.category, provider.id || provider.name);
  const rawCover = provider.img || (provider.gallery && provider.gallery[0]);
  const initialImg = isValidImage(rawCover) ? rawCover!.trim() : fallbackImg;
  const [currentImg, setCurrentImg] = React.useState<string>(initialImg);

  React.useEffect(() => {
    const raw = provider.img || (provider.gallery && provider.gallery[0]);
    setCurrentImg(isValidImage(raw) ? raw!.trim() : fallbackImg);
  }, [provider.img, provider.gallery, fallbackImg]);

  const formattedPrice = provider.basePrice || (typeof provider.price === 'number' ? provider.price : 450);
  const provinceDisplay = provider.province && provider.province !== 'None' ? provider.province.toUpperCase() : 'ESPAÑA';
  const categoryDisplay = provider.category ? provider.category.toUpperCase() : 'EVENTOS';

  const safeName = sanitizeCommercialIdentity(provider.name);
  const safeDescription = sanitizeFreeTextContact(
    sanitizeCommercialIdentity(
      provider.description || `${safeName} homologado con cobertura de RC y producción técnica Productora EAR.`,
    ),
    { allowWhitelistedLinks: Boolean(provider.isClaimed || provider.isPreferred) },
  );

  const reservationUrl = provider.customUrl
    ? provider.customUrl
    : `/presupuesto?proveedor=${encodeURIComponent(provider.slug || safeName)}`;

  const [funnelTemp, setFunnelTemp] = useState<FunnelTemperature>('FRIO');
  useEffect(() => {
    setFunnelTemp(readClientFunnelTemperature());
    const onTemp = () => setFunnelTemp(readClientFunnelTemperature());
    window.addEventListener(FUNNEL_TEMP_EVENT, onTemp);
    return () => window.removeEventListener(FUNNEL_TEMP_EVENT, onTemp);
  }, []);

  const tempCta = resolveSilentTemperatureCta({
    temperature: funnelTemp,
    province: provinceDisplay,
    providerSlug: provider.slug || safeName,
  });

  /**
   * ANTI-BYPASS CONTACT-GATE: en tarjetas de catálogo previas a fianza Reserva Garantizada,
   * el contacto se canaliza exclusivamente hacia la Centralita EAR OS (+34 693 693 048).
   */
  const contactAccess = resolveContactAccess({ tier: contactTier, paidUnlock });
  const centralitaWaHref = toCentralitaWaHref(
    `Hola, solicito disponibilidad y tarifa para ${safeName} (${provinceDisplay}) a través de Productora EAR.`,
  );

  return (
    <article
      onClick={() => onSelect(provider)}
      className="group relative bg-[#11110F] border border-[#2B2A26] hover:border-[#FFEEC8]/60 rounded-none overflow-hidden transition-all duration-300 flex flex-col justify-between cursor-pointer hover:-translate-y-0.5"
    >
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
          1. MEDIA HEADER CON ASPECT-RATIO CONTROLADO (ZERO CLS)
         ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="relative aspect-[6/7] w-full overflow-hidden bg-[#1A1A17]">
        <Image
          src={currentImg}
          alt={provider.name}
          fill
          unoptimized
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          onError={() => {
            if (provider.gallery && provider.gallery.length > 1) {
              const currentIdx = provider.gallery.findIndex(g => g === currentImg);
              const nextImg = provider.gallery.find((g, i) => i > currentIdx && isValidImage(g) && g !== currentImg);
              if (nextImg) {
                setCurrentImg(nextImg);
                return;
              }
            }
            if (currentImg !== fallbackImg) {
              setCurrentImg(fallbackImg);
            }
          }}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Gradiente de sombra sutil inferior */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

        {/* Badge de Categoría / Homologación Superior Izquierda */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span className={`px-2.5 py-1 rounded-md text-[9px] font-mono font-bold uppercase tracking-wider backdrop-blur-md border ${provider.isPreferred
              ? 'bg-[#BDBAB3]/20 text-[#FFEEC8] border-[#BDBAB3]/50'
              : 'bg-black/80 text-neutral-300 border-white/10'
            }`}>
            {provider.badge || categoryDisplay}
          </span>
        </div>

        {/* Rating Superior Derecha (solo cuando existen reseñas verificadas > 0) */}
        {typeof provider.reviews === 'number' && provider.reviews > 0 && typeof provider.rating === 'number' && (
          <div className="absolute top-2.5 right-2.5 bg-black/80 backdrop-blur-md border border-white/10 text-white px-2 py-0.5 rounded-md text-[10px] font-mono flex items-center gap-1">
            <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
            <span className="font-bold">{provider.rating.toFixed(1)}</span>
            <span className="text-neutral-400 text-[9px]">({provider.reviews})</span>
          </div>
        )}

        {/* Ubicación Inferior Izquierda */}
        <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1 text-[10px] font-mono text-neutral-300 bg-black/70 backdrop-blur-md px-2 py-0.5 rounded border border-white/5">
          <MapPin className="w-2.5 h-2.5 text-[#BDBAB3]" />
          <span>{provinceDisplay}</span>
        </div>

        {/* Indicador de Vídeo si dispone */}
        {provider.videos && provider.videos.length > 0 && (
          <div className="absolute bottom-2.5 right-2.5 bg-[#BDBAB3] text-black px-1.5 py-0.5 rounded text-[9px] font-mono font-bold flex items-center gap-1">
            <Video className="w-2.5 h-2.5" />
            <span>4K</span>
          </div>
        )}
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
          2. BODY: TIPOGRAFÍA de referencia & TELEMETRÍA DE ALTA DENSIDAD
         ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white group-hover:text-[#BDBAB3] transition-colors leading-snug line-clamp-1 font-sans flex items-center gap-1.5">
            <span>{safeName}</span>
            {provider.isPreferred && (
              <Sparkles className="w-3 h-3 text-[#BDBAB3] shrink-0" />
            )}
          </h3>

          <p className="text-[11px] text-neutral-400 mt-1.5 line-clamp-2 leading-relaxed font-light font-sans">
            {safeDescription}
          </p>
        </div>

        {/* Métricas Técnicas Compactas */}
        <div className="pt-2.5 border-t border-[#1a1a1a] grid grid-cols-2 gap-2 text-[10px] font-mono">
          <div>
            <span className="text-neutral-500 uppercase block text-[9px]">Tarifa Estimada</span>
            <span className="font-bold text-white">Desde {formattedPrice} €</span>
          </div>
          <div>
            <span className="text-neutral-500 uppercase block text-[9px]">Garantía EAR</span>
            <span className="font-bold text-[#FFEEC8] truncate block">
              {provider.sla || 'RC 1M€ • sonido profesional calibrado'}
            </span>
          </div>
        </div>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
          3. FOOTER ACTIONS: CONVERSIÓN RÁPIDA & RECLAMACIÓN SOBERANA
         ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="p-3 bg-[#08080a] border-t border-[#1a1a1a] flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            writeClientFunnelTemperature('TIBIO');
            onSelect(provider);
          }}
          className="flex-1 py-2 px-3 rounded-lg bg-[#111115] hover:bg-[#1a1a24] text-white border border-[#22222a] hover:border-[#BDBAB3]/40 text-[11px] font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
        >
          <span>{tempCta.temperature === 'FRIO' ? 'Ver Ficha' : tempCta.primaryLabel}</span>
          <ArrowUpRight className="w-3 h-3 text-[#BDBAB3]" />
        </button>

        <Link
          href={provider.customUrl ? reservationUrl : tempCta.href}
          onClick={(e) => {
            e.stopPropagation();
            writeClientFunnelTemperature('LISTO');
          }}
          className="py-2 px-3 rounded-lg bg-[#BDBAB3] hover:bg-[#1f74a8] text-black text-[11px] font-mono font-black uppercase tracking-wider flex items-center gap-1 transition-colors"
          title={tempCta.primaryLabel}
        >
          <Lock className="w-2.5 h-2.5" />
          <span>{tempCta.temperature === 'LISTO' ? 'Bloquear 100 €' : tempCta.temperature === 'TIBIO' ? '10 € / 100 €' : 'Gratis'}</span>
        </Link>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClaim(provider);
          }}
          className="p-2 rounded-lg bg-[#111115] hover:bg-[#BDBAB3]/10 text-neutral-400 hover:text-[#BDBAB3] border border-[#22222a] transition-colors"
          title="Reclamar Ficha de Proveedor (2FA)"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
        </button>

        <a
          href={centralitaWaHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="p-2 rounded-lg bg-[#111115] hover:bg-emerald-500/10 text-neutral-400 hover:text-emerald-400 border border-[#22222a] transition-colors"
          title={
            contactAccess.canRevealWhatsapp
              ? 'Coordinar consulta vía Centralita EAR OS'
              : 'Contacto protegido · Centralita EAR OS (el número directo se libera tras la fianza Reserva Garantizada)'
          }
          aria-label="Abrir WhatsApp de la Centralita EAR OS"
        >
          <PhoneCall className="w-3.5 h-3.5" />
        </a>
      </div>
    </article>
  );
});
