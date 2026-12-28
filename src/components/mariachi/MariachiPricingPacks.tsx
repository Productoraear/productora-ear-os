'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CreditCard,
  MessageCircle,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  MARIACHI_DISPATCH_HUBS,
  MARIACHI_FORMATS,
  calculateMariachiQuote,
  type MariachiFormatId,
} from '@/lib/mariachi/mariachiDispatchCore';
import { useCart } from '@/components/checkout/CartContext';
import MariachiCtaLink from '@/components/mariachis/MariachiCtaLink';

type AudienceSegment = 'boda' | 'serenata' | 'empresa' | 'ayuntamiento';

interface TacticalPack {
  readonly step: string;
  readonly id: MariachiFormatId;
  readonly title: string;
  readonly badge: string;
  readonly priceHeadline: string;
  readonly priceSubline: string;
  readonly unitPriceEur: number;
  readonly membersLabel: string;
  readonly duration: string;
  readonly featured: boolean;
  readonly audienceMatch: readonly AudienceSegment[];
  readonly features: readonly string[];
}

const SEGMENTS: ReadonlyArray<{
  readonly id: AudienceSegment;
  readonly label: string;
  readonly hint: string;
}> = [
  { id: 'boda', label: 'Boda / Finca', hint: 'Recomendamos Ensamble Oficial (mín. 5 músicos)' },
  { id: 'serenata', label: 'Serenata / Cumpleaños', hint: 'Recomendamos Solista de Gala o Trío Clásico' },
  { id: 'empresa', label: 'Empresa / Gala', hint: 'Recomendamos Ensamble Oficial o Gran Show' },
  { id: 'ayuntamiento', label: 'Ayuntamiento / Fiesta Mayor', hint: 'Recomendamos Gran Show Gala & Producción' },
];

const RESERVATION_HUB = MARIACHI_DISPATCH_HUBS[0];
const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');

export default function MariachiPricingPacks(): React.JSX.Element {
  const { addItem, setIsOpen: setCartOpen } = useCart();
  const [activeSegment, setActiveSegment] = useState<AudienceSegment>('boda');
  const [loadingId, setLoadingId] = useState<MariachiFormatId | null>(null);
  const [addedId, setAddedId] = useState<MariachiFormatId | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const formatsById = useMemo(() => {
    const map = new Map<MariachiFormatId, (typeof MARIACHI_FORMATS)[number]>();
    for (const f of MARIACHI_FORMATS) map.set(f.id, f);
    return map;
  }, []);

  const packs: readonly TacticalPack[] = useMemo(() => {
    const cuartetoBase = formatsById.get('cuarteto')?.basePrice ?? 600;
    const ensambleBase = 750;
    const monumentalBase = Math.max(1800, formatsById.get('monumental')?.basePrice ?? 1800);

    return [
      {
        step: '01',
        id: 'solista',
        title: 'Solista de Gala',
        badge: 'Íntimo & Directo',
        priceHeadline: `Desde ${TARIFA_BASE_SOLISTA_EUR} €`,
        priceSubline: `${TARIFA_ESTANDAR_SOLISTA_EUR} € estándar · ${SOLISTA_KM_INCLUIDOS} km incluidos`,
        unitPriceEur: TARIFA_BASE_SOLISTA_EUR,
        membersLabel: '1 voz tenor',
        duration: '40 min',
        featured: false,
        audienceMatch: ['serenata'],
        features: [
          '1 cantante solista con traje de gala',
          `${SOLISTA_KM_INCLUIDOS} km de desplazamiento incluidos desde Hub Méntrida`,
          'Sonido portátil calibrado al espacio',
          'Repertorio clásico de 8–10 canciones',
          `Fianza de ${DEPOSITO_STRIPE_EUR} € deducible al 100 %`,
        ],
      },
      {
        step: '02',
        id: 'cuarteto',
        title: 'Dúo / Trío Clásico',
        badge: 'Cóctel & Familia',
        priceHeadline: `${cuartetoBase - 50} € – ${cuartetoBase + 200} €`,
        priceSubline: 'Tarifa según provincia y duración',
        unitPriceEur: cuartetoBase,
        membersLabel: '2–3 músicos',
        duration: '50 min',
        featured: false,
        audienceMatch: ['serenata'],
        features: [
          'Trompeta en vivo, vihuela y guitarrón',
          'Uniforme charro de etiqueta completo',
          'Ideal para cóctel de boda, sobremesa o sorpresa',
          'Microfonía inalámbrica para exterior',
          `Reserva de fecha con ${DEPOSITO_STRIPE_EUR} € deducible`,
        ],
      },
      {
        step: '03',
        id: 'gala',
        title: 'Ensamble Mariachi Oficial',
        badge: 'MÁS ELEGIDO',
        priceHeadline: `Desde ${ensambleBase} €`,
        priceSubline: 'Mín. 5 músicos · Entrada triunfal y show completo',
        unitPriceEur: ensambleBase,
        membersLabel: '5–6 músicos',
        duration: '60 min',
        featured: true,
        audienceMatch: ['boda', 'empresa'],
        features: [
          'Formación completa: trompetas, violines, vihuela y guitarrón',
          'Dirección musical y repertorio personalizado',
          'Coordinación directa con finca, catering o empresa',
          'Factura oficial y seguro de responsabilidad civil',
          `Bloqueo garantizado con ${DEPOSITO_STRIPE_EUR} € deducible`,
        ],
      },
      {
        step: '04',
        id: 'monumental',
        title: 'Gran Show Gala & Producción',
        badge: 'Alto Impacto',
        priceHeadline: `${monumentalBase.toLocaleString('es-ES')} € – 3.000 €+`,
        priceSubline: 'Escenario, sonido perimetral y producción integral',
        unitPriceEur: monumentalBase,
        membersLabel: '8+ músicos',
        duration: '90 min',
        featured: false,
        audienceMatch: ['empresa', 'ayuntamiento'],
        features: [
          'Gran ensamble de 8+ músicos de concierto',
          'Sonorización perimetral de alta fidelidad',
          'Coordinación técnica en sala o plaza pública',
          'Documentación administrativa completa para empresas y ayuntamientos',
          `Fianza de ${DEPOSITO_STRIPE_EUR} € deducible del total`,
        ],
      },
    ];
  }, [formatsById]);

  const quotesByFormat = useMemo(() => {
    const map = new Map<MariachiFormatId, ReturnType<typeof calculateMariachiQuote>>();
    for (const format of MARIACHI_FORMATS) {
      map.set(
        format.id,
        calculateMariachiQuote(
          format.id,
          { lat: RESERVATION_HUB.lat, lng: RESERVATION_HUB.lng },
          `Reserva ${format.name}`,
          2,
          RESERVATION_HUB.id,
        ),
      );
    }
    return map;
  }, []);

  const handleAddToCart = (pack: TacticalPack): void => {
    addItem({
      id: `mariachi-pack-${pack.id}`,
      name: `${pack.title} (${pack.membersLabel})`,
      category: 'artista',
      providerName: 'Centralita de Mariachis · Productora EAR',
      unitPriceEur: pack.unitPriceEur,
      priceEur: pack.unitPriceEur,
      priceCents: Math.round(pack.unitPriceEur * 100),
      description: `${pack.duration} · ${pack.priceSubline}`,
      badge: pack.badge,
      availabilityStatus: 'CONFIRMED',
    });
    setAddedId(pack.id);
    window.setTimeout(() => setAddedId((cur) => (cur === pack.id ? null : cur)), 2500);
  };

  const handleStripeCheckout = async (pack: TacticalPack): Promise<void> => {
    const format = formatsById.get(pack.id);
    const quote = quotesByFormat.get(pack.id);
    if (!format || !quote) return;

    try {
      setLoadingId(pack.id);
      setErrorMsg(null);

      const orderId = `mariachi_pack_${pack.id}_${Date.now().toString(36)}`;
      const response = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          amount: DEPOSITO_STRIPE_EUR,
          currency: 'EUR',
          concept: `Reserva Garantizada ${pack.title} — Productora EAR`,
          metadata: {
            type: 'RESERVA_MARIACHI_PACK',
            formatId: pack.id,
            formatName: pack.title,
            members: String(format.members),
            basePrice: String(pack.unitPriceEur),
            depositAmount: String(DEPOSITO_STRIPE_EUR),
            priceLockHash: quote.priceLockHash,
            origin: '/mariachis',
          },
        }),
      });

      const data: { ok?: boolean; url?: string; error?: string; details?: string } =
        await response.json().catch(() => ({}));

      if (!response.ok || !data.ok || !data.url) {
        setErrorMsg(
          data.details ||
            data.error ||
            'No se pudo iniciar la pasarela Stripe. Inténtalo de nuevo o escríbenos por WhatsApp.',
        );
        return;
      }

      window.location.assign(data.url);
    } catch {
      setErrorMsg('Error de conexión con la pasarela de pago.');
    } finally {
      setLoadingId(null);
    }
  };

  const buildWhatsAppHref = (pack: TacticalPack): string => {
    const text = encodeURIComponent(
      `Hola Productora EAR, quiero consultar disponibilidad para:\n` +
        `• Formato: ${pack.title} (${pack.membersLabel})\n` +
        `• Orientación: ${pack.priceHeadline}\n` +
        `• Duración: ${pack.duration}\n` +
        `¿Podéis confirmarme fecha y provincia?`,
    );
    return `https://wa.me/${WA_DIGITS}?text=${text}`;
  };

  const activeSegInfo = SEGMENTS.find((s) => s.id === activeSegment) ?? SEGMENTS[0];

  return (
    <div id="precios" className="space-y-8">
      {/* Autosegmentación */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-black/10 pb-6">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tipo de evento">
          {SEGMENTS.map((seg) => {
            const isSelected = activeSegment === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveSegment(seg.id)}
                className={`spector-mono rounded-[2px] border px-4 py-2 text-[12px] uppercase tracking-[0.06em] transition-colors duration-[280ms] cursor-pointer ${
                  isSelected
                    ? 'border-[#E5412D] bg-[#050609] text-white'
                    : 'border-black/15 bg-[#F9F9F9] text-[#262A2D] hover:border-[#E5412D]'
                }`}
              >
                {seg.label}
              </button>
            );
          })}
        </div>
        <p className="spector-mono text-[12px] text-[#262A2D]/75">{activeSegInfo.hint}</p>
      </div>

      {/* Espacio reservado para errores sin CLS */}
      <div className="min-h-[20px]" aria-live="polite">
        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-3 rounded-[2px] border border-[#E5412D] bg-[#E5412D]/10 px-4 py-3 text-sm text-[#262A2D]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Escalera Táctica de 4 Packs */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {packs.map((pack) => {
          const isMatched = pack.audienceMatch.includes(activeSegment);
          const isDark = pack.featured;
          const isAdded = addedId === pack.id;

          return (
            <article
              key={pack.id}
              data-mariachi-pack={pack.id}
              className={`spector-card-hover relative flex flex-col justify-between rounded-[2px] border p-6 transition-all duration-[280ms] ${
                isDark
                  ? 'border-[#E5412D] bg-[#050609] text-[#F2F2F2]'
                  : isMatched
                    ? 'border-[#E5412D]/80 bg-[#FFFFFF] text-[#262A2D]'
                    : 'border-black/15 bg-[#F9F9F9] text-[#262A2D]'
              }`}
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
                    {pack.step} / {pack.membersLabel}
                  </span>
                  <span
                    className={`spector-mono rounded-[2px] px-2.5 py-1 text-[10px] uppercase tracking-[0.08em] ${
                      isDark
                        ? 'bg-[#E5412D] text-white'
                        : isMatched
                          ? 'bg-[#050609] text-[#FFEEC8]'
                          : 'border border-black/15 bg-white text-[#262A2D]/75'
                    }`}
                  >
                    {pack.featured ? (
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        {pack.badge}
                      </span>
                    ) : (
                      pack.badge
                    )}
                  </span>
                </div>

                <div>
                  <h3
                    className={`text-[24px] font-semibold tracking-[-0.03em] leading-[1.1] ${
                      isDark ? 'text-white' : 'text-[#262A2D]'
                    }`}
                  >
                    {pack.title}
                  </h3>
                  <p className={`mt-2 spector-mono text-[28px] leading-none tracking-[-0.04em] ${isDark ? 'text-[#FFEEC8]' : 'text-[#050609]'}`}>
                    {pack.priceHeadline}
                  </p>
                  <p className={`mt-2 text-[13px] ${isDark ? 'text-[#ADADAD]' : 'text-[#262A2D]/70'}`}>
                    {pack.priceSubline} · {pack.duration}
                  </p>
                </div>

                <ul className="space-y-2.5 border-t pt-4 text-[14px] leading-[1.4] border-current/10">
                  {pack.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#E5412D]"
                        aria-hidden="true"
                      />
                      <span className={isDark ? 'text-[#F2F2F2]/90' : 'text-[#262A2D]/85'}>
                        {feat}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 space-y-2.5 pt-4 border-t border-current/10">
                <button
                  type="button"
                  onClick={() => handleAddToCart(pack)}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] px-4 text-[13px] font-semibold transition-colors duration-[280ms] cursor-pointer ${
                    isDark
                      ? 'bg-[#E5412D] text-white hover:bg-[#c93523]'
                      : 'bg-[#050609] text-white hover:bg-[#E5412D]'
                  }`}
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  <span>{isAdded ? 'Añadido a tu evento' : 'Añadir a mi evento'}</span>
                </button>

                {isAdded && (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className={`spector-mono w-full text-center text-[11px] uppercase tracking-[0.08em] underline cursor-pointer ${
                      isDark ? 'text-[#FFEEC8]' : 'text-[#E5412D]'
                    }`}
                  >
                    Ver carrito ahora
                  </button>
                )}

                <button
                  type="button"
                  disabled={loadingId === pack.id}
                  onClick={() => void handleStripeCheckout(pack)}
                  className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[2px] border px-4 text-[12px] font-medium transition-colors duration-[280ms] cursor-pointer disabled:opacity-60 ${
                    isDark
                      ? 'border-white/25 bg-white/5 text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8]'
                      : 'border-black/20 bg-transparent text-[#262A2D] hover:border-[#E5412D] hover:text-[#E5412D]'
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {loadingId === pack.id
                      ? 'Abriendo Stripe...'
                      : `Reservar fecha (${DEPOSITO_STRIPE_EUR} €)`}
                  </span>
                </button>

                <MariachiCtaLink
                  href={buildWhatsAppHref(pack)}
                  channel="whatsapp"
                  intent={`mariachi_pack_wa_${pack.id}`}
                  surface="inline"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`spector-mono inline-flex w-full items-center justify-center gap-1.5 py-1.5 text-[11px] uppercase tracking-[0.06em] transition-colors ${
                    isDark
                      ? 'text-[#ADADAD] hover:text-white'
                      : 'text-[#262A2D]/65 hover:text-[#E5412D]'
                  }`}
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Consultar por WhatsApp</span>
                </MariachiCtaLink>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
