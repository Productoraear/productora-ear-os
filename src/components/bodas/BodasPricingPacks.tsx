'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  MessageCircle,
  ShieldCheck,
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
import { useCart } from '@/components/checkout/CartContext';

type WeddingSegment = 'intima' | 'completa' | 'finca' | 'fiesta';

interface WeddingPack {
  readonly step: string;
  readonly id: string;
  readonly title: string;
  readonly badge: string;
  readonly unitPriceEur: number;
  readonly subtitle: string;
  readonly duration: string;
  readonly featured: boolean;
  readonly segmentMatch: readonly WeddingSegment[];
  readonly features: readonly string[];
}

const SEGMENTS: ReadonlyArray<{
  readonly id: WeddingSegment;
  readonly label: string;
  readonly hint: string;
}> = [
  { id: 'intima', label: 'Boda Íntima', hint: 'Recomendamos Ceremonia en Directo o Cóctel & Ceremonia' },
  { id: 'completa', label: 'Boda Completa', hint: 'Recomendamos Producción Musical Completa con sonido calibrado' },
  { id: 'finca', label: 'Finca + Música', hint: 'Recomendamos Producción Integral Boda con dirección de tiempos' },
  { id: 'fiesta', label: 'Gala & Barra Libre', hint: 'Recomendamos Producción Musical Completa + DJ profesional' },
];

const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const FMT_EUR = new Intl.NumberFormat('es-ES');

export function BodasPricingPacks(): React.JSX.Element {
  const { addItem, setIsOpen: setCartOpen } = useCart();
  const [activeSegment, setActiveSegment] = useState<WeddingSegment>('completa');
  const [addedId, setAddedId] = useState<string | null>(null);

  const packs: readonly WeddingPack[] = useMemo(() => {
    const musicFullPrice = TARIFA_BASE_SOLISTA_EUR + 400;
    const integralPrice = TARIFA_ESTANDAR_SOLISTA_EUR + TARIFA_BASE_SOLISTA_EUR * 2 + 200;

    return [
      {
        step: '01',
        id: 'ceremonia-directo',
        title: 'Ceremonia en Directo',
        badge: 'TARIFA BASE',
        unitPriceEur: TARIFA_BASE_SOLISTA_EUR,
        subtitle: `${SOLISTA_KM_INCLUIDOS} km incluidos desde hub central`,
        duration: 'Ceremonia · 60 min',
        featured: false,
        segmentMatch: ['intima'],
        features: [
          'Interpretación vocal en directo para entrada y momentos clave',
          'Equipo de sonido compacto calibrado para interior o jardín',
          `Fianza de reserva de ${DEPOSITO_STRIPE_EUR} € 100 % deducible`,
          'Repertorio acordado por escrito antes de la boda',
        ],
      },
      {
        step: '02',
        id: 'coctel-ceremonia',
        title: 'Cóctel & Ceremonia',
        badge: 'EQUILIBRIO IDEAL',
        unitPriceEur: TARIFA_ESTANDAR_SOLISTA_EUR,
        subtitle: `Incluye ${SOLISTA_KM_INCLUIDOS} km + microfonía de votos`,
        duration: 'Ceremonia + Cóctel · 2 h 30 min',
        featured: false,
        segmentMatch: ['intima', 'completa'],
        features: [
          'Música en directo para ceremonia y bienvenida en cóctel',
          'Microfonía inalámbrica para votos, lecturas y discursos',
          'Coordinación previa con la finca y el maître',
          `Garantía de relevo y fianza de ${DEPOSITO_STRIPE_EUR} € deducible`,
        ],
      },
      {
        step: '03',
        id: 'produccion-musical',
        title: 'Producción Musical Completa',
        badge: 'MÁS ELEGIDO',
        unitPriceEur: musicFullPrice,
        subtitle: 'Ceremonia, cóctel, entrada y fiesta DJ',
        duration: 'Jornada completa · hasta 8 h',
        featured: true,
        segmentMatch: ['completa', 'fiesta'],
        features: [
          'Directo en ceremonia o cóctel + DJ profesional para barra libre',
          'Sonorización de alto alcance e iluminación de pista',
          'Escaleta cerrada minuto a minuto sin tiempos muertos',
          `Bloqueo prioritario con ${DEPOSITO_STRIPE_EUR} € 100 % deducible`,
        ],
      },
      {
        step: '04',
        id: 'produccion-integral',
        title: 'Producción Integral Boda',
        badge: 'LLAVE EN MANO',
        unitPriceEur: integralPrice,
        subtitle: 'Dirección técnica, músicos y coordinación',
        duration: 'Desde montaje hasta cierre',
        featured: false,
        segmentMatch: ['finca', 'fiesta'],
        features: [
          'Coordinador técnico presencial el día de la boda',
          'Integración de mariachi, solista o banda + sonido e iluminación',
          'Acceso al plano de mesas online y lista de proveedores verificados',
          `Un único contrato cerrado con ${CENTRALITA_EAR_OS}`,
        ],
      },
    ];
  }, []);

  const currentHint = SEGMENTS.find((s) => s.id === activeSegment)?.hint ?? '';

  const handleAddToCart = (pack: WeddingPack): void => {
    addItem({
      id: `boda-pack-${pack.id}`,
      name: `${pack.title} (${pack.duration})`,
      category: 'COORDINACION',
      providerName: 'Productora EAR · División Bodas',
      unitPriceEur: pack.unitPriceEur,
      priceEur: pack.unitPriceEur,
      priceCents: Math.round(pack.unitPriceEur * 100),
      description: pack.subtitle,
      badge: pack.badge,
      availabilityStatus: 'CONFIRMED',
    });
    setAddedId(pack.id);
    setCartOpen(true);
    window.setTimeout(() => setAddedId((cur) => (cur === pack.id ? null : cur)), 2500);
  };

  return (
    <div className="space-y-10" data-bodas-packs="true">
      {/* Autosegmentación por tipo de boda */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-black/10 pb-6">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tipo de boda">
          {SEGMENTS.map((seg) => {
            const isActive = activeSegment === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveSegment(seg.id)}
                className={`spector-mono rounded-[2px] border px-4 py-2.5 text-[11px] uppercase tracking-[0.08em] transition-colors duration-[280ms] cursor-pointer ${
                  isActive
                    ? 'border-[#E5412D] bg-[#E5412D] text-white'
                    : 'border-black/15 bg-[#FFFFFF] text-[#262A2D] hover:border-[#E5412D] hover:text-[#E5412D]'
                }`}
              >
                {seg.label}
              </button>
            );
          })}
        </div>
        <p className="spector-mono text-xs text-[#262A2D]/70">{currentHint}</p>
      </div>

      {/* Escalera de 4 packs */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {packs.map((pack) => {
          const isRecommended = pack.segmentMatch.includes(activeSegment);
          const isAdded = addedId === pack.id;
          const waHref = `https://wa.me/${WA_DIGITS}?text=${encodeURIComponent(
            `Hola Productora EAR, quiero consultar fecha para el pack "${pack.title}" (${FMT_EUR.format(pack.unitPriceEur)} €).`,
          )}`;

          return (
            <article
              key={pack.id}
              data-bodas-pack-id={pack.id}
              className={`spector-card-hover flex h-full flex-col justify-between border p-6 transition-colors duration-[280ms] ${
                pack.featured
                  ? 'border-[#E5412D] bg-[#050609] text-[#F2F2F2]'
                  : isRecommended
                    ? 'border-[#262A2D] bg-[#FFFFFF] text-[#262A2D]'
                    : 'border-black/15 bg-[#FFFFFF] text-[#262A2D]'
              }`}
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="spector-mono text-xs text-[#E5412D]">{pack.step} /</span>
                  <span
                    className={`spector-mono rounded-[2px] px-2.5 py-1 text-[10px] uppercase tracking-[0.08em] ${
                      pack.featured
                        ? 'bg-[#E5412D] text-white'
                        : isRecommended
                          ? 'bg-[#050609] text-[#FFEEC8]'
                          : 'bg-[#F9F9F9] text-[#262A2D]/80 border border-black/10'
                    }`}
                  >
                    {pack.badge}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3
                    className={`text-[22px] font-semibold tracking-[-0.03em] ${
                      pack.featured ? 'text-[#F2F2F2]' : 'text-[#050609]'
                    }`}
                  >
                    {pack.title}
                  </h3>
                  <p
                    className={`spector-mono text-[11px] uppercase tracking-[0.06em] ${
                      pack.featured ? 'text-[#FFEEC8]' : 'text-[#E5412D]'
                    }`}
                  >
                    {pack.duration}
                  </p>
                </div>

                <div className={`border-y py-4 ${pack.featured ? 'border-white/10' : 'border-black/10'}`}>
                  <div className="flex items-baseline gap-1.5">
                    <span className="spector-mono text-3xl font-bold tabular-nums">
                      {FMT_EUR.format(pack.unitPriceEur)} €
                    </span>
                  </div>
                  <p className={`mt-1 text-xs ${pack.featured ? 'text-[#ADADAD]' : 'text-[#262A2D]/70'}`}>
                    {pack.subtitle}
                  </p>
                </div>

                <ul className="space-y-2.5 text-sm">
                  {pack.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          pack.featured ? 'text-[#FFEEC8]' : 'text-[#E5412D]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className={pack.featured ? 'text-[#E4E4E4]' : 'text-[#262A2D]/85'}>
                        {feat}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleAddToCart(pack)}
                  className={`spector-mono inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-[2px] px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                    pack.featured
                      ? 'bg-[#E5412D] text-white hover:bg-[#c83523]'
                      : 'bg-[#050609] text-[#F2F2F2] hover:bg-[#E5412D]'
                  }`}
                >
                  {isAdded ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Añadido a tu evento</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                      <span>Añadir a mi evento</span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={`/presupuesto?rol=boda&pack=${encodeURIComponent(pack.id)}`}
                    className={`spector-mono inline-flex min-h-[40px] items-center justify-center gap-1 rounded-[2px] border px-3 py-2 text-[11px] uppercase tracking-[0.05em] transition-colors ${
                      pack.featured
                        ? 'border-white/20 text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8]'
                        : 'border-black/15 text-[#262A2D] hover:border-[#E5412D] hover:text-[#E5412D]'
                    }`}
                  >
                    <span>Personalizar</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`spector-mono inline-flex min-h-[40px] items-center justify-center gap-1 rounded-[2px] border px-3 py-2 text-[11px] uppercase tracking-[0.05em] transition-colors ${
                      pack.featured
                        ? 'border-[#FFEEC8]/35 text-[#FFEEC8] hover:bg-[#FFEEC8]/10'
                        : 'border-black/15 text-[#262A2D] hover:border-[#050609] hover:bg-[#F9F9F9]'
                    }`}
                  >
                    <MessageCircle className="h-3 w-3" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Reducción de riesgo */}
      <div className="grid grid-cols-1 gap-4 border border-black/10 bg-[#FFFFFF] p-6 md:grid-cols-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#E5412D]" aria-hidden="true" />
          <div>
            <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#050609]">
              Fianza {DEPOSITO_STRIPE_EUR} € deducible
            </p>
            <p className="mt-1 text-xs text-[#262A2D]/75">
              Se descuenta íntegra del importe final de tu boda y bloquea tu fecha por escrito.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#E5412D]" aria-hidden="true" />
          <div>
            <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#050609]">
              Sin comisiones ocultas
            </p>
            <p className="mt-1 text-xs text-[#262A2D]/75">
              Presupuesto cerrado antes de confirmar. Puedes añadir o quitar proveedores sin penalización.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#E5412D]" aria-hidden="true" />
          <div>
            <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#050609]">
              Relevo garantizado
            </p>
            <p className="mt-1 text-xs text-[#262A2D]/75">
              Red nacional en las 52 provincias para garantizar continuidad ante cualquier imprevisto.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
