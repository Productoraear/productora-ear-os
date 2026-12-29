'use client';

import React, { useEffect, useState } from 'react';
import { MapPin, Star, ShieldCheck, ArrowRight, Sparkles, BadgeCheck } from 'lucide-react';
import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import {
  maskContactInfo,
  sanitizeCommercialIdentity,
} from '@/lib/security/contact-gate-sanitizer';
import {
  FUNNEL_TEMP_EVENT,
  readClientFunnelTemperature,
  resolveSilentTemperatureCta,
  writeClientFunnelTemperature,
  type FunnelTemperature,
} from '@/lib/scoring/leadScoreEngine';

interface SClassVendorBodasCardProps {
  vendor: ProviderItem;
  onSelect?: () => void;
  onClaim?: (vendor: ProviderItem) => void;
}

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1200&auto=format&fit=crop';

/** Cinco estrellas doradas con soporte de media estrella según el rating real. */
function StarRating({ rating }: { rating: number }): React.ReactElement {
  const safeRating = Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0;
  const [funnelTemp, setFunnelTemp] = useState<FunnelTemperature>('FRIO');
  useEffect(() => {
    setFunnelTemp(readClientFunnelTemperature());
    const onTemp = () => setFunnelTemp(readClientFunnelTemperature());
    window.addEventListener(FUNNEL_TEMP_EVENT, onTemp);
    return () => window.removeEventListener(FUNNEL_TEMP_EVENT, onTemp);
  }, []);
  const tempCta = resolveSilentTemperatureCta({ temperature: funnelTemp });

  return (
    <span
      className="flex items-center gap-0.5"
      role="img"
      aria-label={`Valoración ${safeRating.toFixed(1)} de 5 estrellas`}
    >
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.min(Math.max(safeRating - index, 0), 1);
        const pct = Math.round(fill * 100);
        const [funnelTemp, setFunnelTemp] = useState<FunnelTemperature>('FRIO');
  useEffect(() => {
    setFunnelTemp(readClientFunnelTemperature());
    const onTemp = () => setFunnelTemp(readClientFunnelTemperature());
    window.addEventListener(FUNNEL_TEMP_EVENT, onTemp);
    return () => window.removeEventListener(FUNNEL_TEMP_EVENT, onTemp);
  }, []);
  const tempCta = resolveSilentTemperatureCta({ temperature: funnelTemp });

  return (
          <span key={index} className="relative inline-flex h-[14px] w-[14px]">
            <Star size={14} className="absolute inset-0 text-white/15" fill="currentColor" />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${pct}%` }}>
              <Star size={14} className="text-[#FFEEC8]" fill="currentColor" />
            </span>
          </span>
        );
      })}
    </span>
  );
}

export default function SClassVendorBodasCard({
  vendor,
  onSelect,
  onClaim,
}: SClassVendorBodasCardProps): React.ReactElement {
  const [imgError, setImgError] = useState<boolean>(false);

  const imageSrc = imgError || !vendor.img ? FALLBACK_IMAGE : vendor.img;

  const isVerified = vendor.verified === true && vendor.has_real_phone === true;
  const rawBadge = (vendor.badge || '').replace(/\s*de\s+referencia\s*/gi, ' ').trim();
  const badgeLabel =
    rawBadge || (isVerified ? 'PROVEEDOR VERIFICADO' : 'FICHA DEL DIRECTORIO');

  const location = vendor.province || 'España';
  const safeName = sanitizeCommercialIdentity(vendor.name);
  const safeDescription = maskContactInfo(sanitizeCommercialIdentity(vendor.description));
  const rawPrice =
    typeof vendor.price === 'number' ? `${vendor.price} €` : (vendor.price || '').trim();
  const hasPrice = rawPrice.length > 0;
  const reviewCount = vendor.reviews ?? 0;
  const hasRating = reviewCount > 0 && typeof vendor.rating === 'number';

  const [funnelTemp, setFunnelTemp] = useState<FunnelTemperature>('FRIO');
  useEffect(() => {
    setFunnelTemp(readClientFunnelTemperature());
    const onTemp = () => setFunnelTemp(readClientFunnelTemperature());
    window.addEventListener(FUNNEL_TEMP_EVENT, onTemp);
    return () => window.removeEventListener(FUNNEL_TEMP_EVENT, onTemp);
  }, []);
  const tempCta = resolveSilentTemperatureCta({ temperature: funnelTemp });

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#09090d]/80 backdrop-blur-md transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#FFEEC8]/40 hover:shadow-[0_24px_60px_-20px_rgba(236,182,19,0.18)]">
      {/* Imagen cinematográfica con zoom suave en hover */}
      <div className="relative aspect-[4/3] overflow-hidden bg-[#0a0a0f]">
        <img
          src={imageSrc}
          alt={vendor.name}
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
        />
        {/* Velo cinematográfico */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080807] via-[#080807]/25 to-transparent" />

        {/* Badge Wedding Awards / Homologación EAR */}
        <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-[#FFEEC8]/30 bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[#FFEEC8] backdrop-blur-md">
          <BadgeCheck size={12} />
          {badgeLabel}
        </div>

        {/* Sello premium */}
        {vendor.isPreferred && (
          <div className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-[#FFEEC8]/40 bg-black/60 text-[#FFEEC8] backdrop-blur-md">
            <Sparkles size={14} />
          </div>
        )}

        {/* Rating real: sin opiniones verificadas no se inventa una puntuación */}
        {hasRating && (
          <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-2.5 py-1.5 backdrop-blur-md">
            <StarRating rating={Number(vendor.rating)} />
            <span className="font-mono text-[11px] font-bold text-white">
              {Number(vendor.rating).toFixed(1)}
            </span>
            <span className="font-mono text-[10px] text-neutral-200 font-medium">({reviewCount})</span>
          </div>
        )}
      </div>

      {/* Contenido */}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="font-sans text-lg font-bold leading-snug text-white">{safeName}</h3>

        {/* Ubicación con pin geográfico */}
        <div className="flex items-center justify-between text-xs text-neutral-300 font-medium">
          <div className="flex items-center gap-1.5">
            <MapPin size={13} className="shrink-0 text-[#BDBAB3]" />
            <span className="truncate font-mono">{location}</span>
          </div>
          {vendor.capacidadMaxPax && (
            <span className="font-mono text-[10px] text-[#FFEEC8] bg-[#FFEEC8]/10 px-2 py-0.5 rounded-full border border-[#FFEEC8]/20 font-semibold">
              {vendor.capacidadMaxPax} pax
            </span>
          )}
        </div>

        {/* Descripción */}
        <p className="line-clamp-2 text-sm font-normal leading-relaxed text-neutral-200">
          {safeDescription}
        </p>

        {/* Precio oficial + contratación directa transparente */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-widest text-neutral-300 font-semibold">
              {hasPrice ? (vendor.priceLabel || 'Desde') : 'Precio'}
            </p>
            <p className="truncate font-sans text-xl font-black text-[#FFEEC8]">
              {hasPrice ? rawPrice : 'Consultar'}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-[#FFEEC8]/20 bg-[#FFEEC8]/5 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFEEC8]">
            contratación directa transparente
          </span>
        </div>

        {/* CTA Solicitar Presupuesto o Ver Ficha VIP */}
        {vendor.customUrl ? (
          <a
            href={
              vendor.customUrl === '/arroces' || vendor.customUrl === '/catering-brasas'
                ? '/catering-de-brasas'
                : vendor.customUrl
            }
            aria-label={`Ver Ficha VIP y Menús de ${vendor.name}`}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFEEC8] px-4 py-3 text-xs font-bold uppercase tracking-wider text-black transition-all duration-300 ease-out hover:bg-[#FFEEC8]/85 hover:shadow-lg hover:shadow-[#FFEEC8]/20 active:scale-[0.98]"
          >
            <span>Ver Ficha VIP & Menús</span>
            <ArrowRight size={15} />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => {
              writeClientFunnelTemperature('TIBIO');
              onSelect?.();
            }}
            aria-label={`${tempCta.primaryLabel} de ${vendor.name}`}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[#BDBAB3] px-4 py-3 text-xs font-bold uppercase tracking-wider text-black transition-all duration-300 ease-out hover:bg-[#BDBAB3]/85 hover:shadow-lg hover:shadow-[#BDBAB3]/20 active:scale-[0.98]"
          >
            <span>{tempCta.primaryLabel}</span>
            <ArrowRight size={15} />
          </button>
        )}

        {/* Reclamar perfil (opcional) */}
        {onClaim && (
          <button
            type="button"
            onClick={() => onClaim(vendor)}
            className="mx-auto -mt-1 flex items-center gap-1.5 text-[11px] font-medium text-neutral-300 transition-colors hover:text-white"
          >
            <ShieldCheck size={12} />
            ¿Eres el propietario? Reclama tu perfil
          </button>
        )}
      </div>
    </article>
  );
}
