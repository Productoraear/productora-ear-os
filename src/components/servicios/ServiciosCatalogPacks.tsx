'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Crown,
  Flame,
  GlassWater,
  MessageCircle,
  Shield,
  ShoppingBag,
  Users,
} from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { useCart } from '@/components/checkout/CartContext';

type AtmosphereId = 'gala' | 'fiesta' | 'corporativo' | 'intimo';

interface ServicePack {
  readonly step: string;
  readonly id: string;
  readonly title: string;
  readonly badge: string;
  readonly unitPriceEur: number;
  readonly subtitle: string;
  readonly duration: string;
  readonly featured: boolean;
  readonly matches: readonly AtmosphereId[];
  readonly features: readonly string[];
}

const ATMOSPHERES: ReadonlyArray<{
  readonly id: AtmosphereId;
  readonly label: string;
  readonly desc: string;
  readonly recommendation: string;
  readonly icon: typeof Crown;
}> = [
  {
    id: 'gala',
    label: 'Gala & Ceremonia',
    desc: 'Voz en directo, iluminación cálida y sonido limpio en todo el espacio.',
    recommendation: 'Recomendamos Solista & Voz o Producción Musical + DJ',
    icon: Crown,
  },
  {
    id: 'fiesta',
    label: 'Fiesta & Directo',
    desc: 'Mayor pegada sonora, pista iluminada y DJ coordinado con músicos.',
    recommendation: 'Recomendamos Producción Musical + DJ o Técnica Integral',
    icon: Flame,
  },
  {
    id: 'corporativo',
    label: 'Corporativo & Marca',
    desc: 'Microfonía nítida para ponencias, tiempos puntuales y montaje discreto.',
    recommendation: 'Recomendamos Sonido Profesional o Producción Técnica Integral',
    icon: Shield,
  },
  {
    id: 'intimo',
    label: 'Acústico Íntimo',
    desc: 'Formato cercano para cócteles, aniversarios y celebraciones privadas.',
    recommendation: 'Recomendamos Solista & Voz en Directo',
    icon: GlassWater,
  },
];

const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const FMT_EUR = new Intl.NumberFormat('es-ES');

function describeCoverage(guests: number): { label: string; detail: string } {
  if (guests <= 80) {
    return {
      label: 'Formato Compacto',
      detail: 'Dos altavoces activos + microfonía inalámbrica calibrada para salón o jardín pequeño.',
    };
  }
  if (guests <= 180) {
    return {
      label: 'Formato Profesional',
      detail: 'Sistema con refuerzo de graves y mezcla digital para ceremonias, banquetes y pista.',
    };
  }
  return {
    label: 'Gran Formato',
    detail: 'Cobertura ampliada con doble zona (cóctel + escenario principal) y técnico presencial.',
  };
}

export function ServiciosCatalogPacks(): React.JSX.Element {
  const { addItem, setIsOpen: setCartOpen } = useCart();
  const [atmosphere, setAtmosphere] = useState<AtmosphereId>('gala');
  const [guests, setGuests] = useState(140);
  const [addedId, setAddedId] = useState<string | null>(null);

  const packs: readonly ServicePack[] = useMemo(() => {
    const soundPackPrice = TARIFA_BASE_SOLISTA_EUR + DEPOSITO_STRIPE_EUR;
    const djMusicPrice = TARIFA_BASE_SOLISTA_EUR + 400;
    const integralPrice = TARIFA_ESTANDAR_SOLISTA_EUR + TARIFA_BASE_SOLISTA_EUR * 2 + 200;

    return [
      {
        step: '01',
        id: 'solista-directo',
        title: 'Solista & Voz en Directo',
        badge: 'TARIFA BASE',
        unitPriceEur: TARIFA_BASE_SOLISTA_EUR,
        subtitle: `${SOLISTA_KM_INCLUIDOS} km incluidos desde hub central`,
        duration: 'Actuación · 60–90 min',
        featured: false,
        matches: ['intimo', 'gala'],
        features: [
          'Interpretación profesional adaptada al momento del evento',
          'Sonido compacto propio listo para interior o exterior',
          `Fianza de reserva de ${DEPOSITO_STRIPE_EUR} € 100 % deducible`,
          'Repertorio acordado por escrito sin sorpresas',
        ],
      },
      {
        step: '02',
        id: 'sonido-microfonia',
        title: 'Sonido & Microfonía Pro',
        badge: 'TÉCNICA LIMPIA',
        unitPriceEur: soundPackPrice,
        subtitle: 'Montaje, prueba de sonido y desmontaje',
        duration: 'Jornada evento · hasta 6 h',
        featured: false,
        matches: ['corporativo'],
        features: [
          'Sistema de sonorización calibrado según aforo y espacio',
          'Mesa digital y microfonía inalámbrica para discursos',
          'Control técnico durante el desarrollo del evento',
          `Reserva segura con ${DEPOSITO_STRIPE_EUR} € deducible`,
        ],
      },
      {
        step: '03',
        id: 'musica-dj-pack',
        title: 'Producción Musical + DJ',
        badge: 'MÁS ELEGIDO',
        unitPriceEur: djMusicPrice,
        subtitle: 'Directo + sesión DJ e iluminación de pista',
        duration: 'Evento completo · hasta 8 h',
        featured: true,
        matches: ['gala', 'fiesta'],
        features: [
          'Combinación de música en directo y DJ para la fiesta',
          'Iluminación LED de pista y coordinación de tiempos',
          'Escaleta musical definida con el cliente antes del evento',
          `Relevo garantizado y fianza de ${DEPOSITO_STRIPE_EUR} € deducible`,
        ],
      },
      {
        step: '04',
        id: 'tecnica-integral',
        title: 'Producción Técnica Integral',
        badge: 'LLAVE EN MANO',
        unitPriceEur: integralPrice,
        subtitle: 'Sonido, luces, músicos y dirección en sitio',
        duration: 'Desde montaje hasta cierre',
        featured: false,
        matches: ['fiesta', 'corporativo'],
        features: [
          'Director técnico presencial coordinando proveedores',
          'Cobertura multizona (recepción, escenario y barra libre)',
          'Posibilidad de añadir transporte VIP y equipo audiovisual',
          `Un único presupuesto cerrado con ${CENTRALITA_EAR_OS}`,
        ],
      },
    ];
  }, []);

  const currentAtm = ATMOSPHERES.find((a) => a.id === atmosphere) ?? ATMOSPHERES[0];
  const coverage = describeCoverage(guests);

  const handleAddToCart = (pack: ServicePack): void => {
    addItem({
      id: `servicio-pack-${pack.id}`,
      name: `${pack.title} (${pack.duration})`,
      category: 'SONIDO',
      providerName: 'Productora EAR · Producción Técnica',
      unitPriceEur: pack.unitPriceEur,
      priceEur: pack.unitPriceEur,
      priceCents: Math.round(pack.unitPriceEur * 100),
      description: `${coverage.label} · ${guests} invitados`,
      badge: pack.badge,
      availabilityStatus: 'CONFIRMED',
    });
    setAddedId(pack.id);
    setCartOpen(true);
    window.setTimeout(() => setAddedId((cur) => (cur === pack.id ? null : cur)), 2500);
  };

  return (
    <div className="space-y-12" data-servicios-packs="true">
      {/* Configurador limpio de atmósfera y aforo */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 border border-black/12 bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#E5412D]">
                01 / Tipo de ambiente
              </p>
              <h3 className="mt-1 text-xl font-semibold text-[#050609]">
                Define el ritmo de tu evento
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ATMOSPHERES.map((item) => {
              const Icon = item.icon;
              const active = atmosphere === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAtmosphere(item.id)}
                  className={`flex flex-col items-start gap-2 border p-4 text-left transition-colors duration-[280ms] cursor-pointer ${
                    active
                      ? 'border-[#E5412D] bg-[#050609] text-[#F2F2F2]'
                      : 'border-black/12 bg-[#F9F9F9] text-[#262A2D] hover:border-[#E5412D]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 ${active ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`} aria-hidden="true" />
                    <span className="text-sm font-semibold">{item.label}</span>
                  </div>
                  <p className={`text-xs leading-relaxed ${active ? 'text-[#ADADAD]' : 'text-[#262A2D]/75'}`}>
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>
          <p className="spector-mono text-xs text-[#E5412D]">{currentAtm.recommendation}</p>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between border border-[#E5412D] bg-[#050609] p-6 sm:p-8 text-[#F2F2F2] space-y-6">
          <div className="space-y-4">
            <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#FFEEC8]">
              02 / Aforo orientativo
            </p>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm text-[#ADADAD]">
                <Users className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                Invitados estimados
              </span>
              <span className="spector-mono text-3xl font-bold tabular-nums text-[#F2F2F2]">
                {guests}
              </span>
            </div>
            <input
              type="range"
              min={30}
              max={500}
              step={10}
              value={guests}
              aria-label="Número estimado de invitados"
              onChange={(e) => setGuests(Number(e.target.value))}
              className="w-full accent-[#E5412D] cursor-pointer"
            />
            <div className="border-t border-white/10 pt-4 space-y-1">
              <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#E5412D]">
                {coverage.label}
              </p>
              <p className="text-sm text-[#ADADAD]">{coverage.detail}</p>
            </div>
          </div>

          <Link
            href={`/presupuesto?invitados=${guests}&ambiente=${atmosphere}`}
            className="spector-mono inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
          >
            <span>Calcular presupuesto exacto</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Escalera de 4 packs */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {packs.map((pack) => {
          const isMatch = pack.matches.includes(atmosphere);
          const isAdded = addedId === pack.id;
          const waHref = `https://wa.me/${WA_DIGITS}?text=${encodeURIComponent(
            `Hola Productora EAR, quiero información del pack "${pack.title}" (${FMT_EUR.format(pack.unitPriceEur)} €) para ${guests} invitados.`,
          )}`;

          return (
            <article
              key={pack.id}
              data-servicios-pack-id={pack.id}
              className={`spector-card-hover flex h-full flex-col justify-between border p-6 transition-colors duration-[280ms] ${
                pack.featured
                  ? 'border-[#E5412D] bg-[#050609] text-[#F2F2F2]'
                  : isMatch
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
                        : isMatch
                          ? 'bg-[#050609] text-[#FFEEC8]'
                          : 'bg-[#F9F9F9] text-[#262A2D]/80 border border-black/10'
                    }`}
                  >
                    {pack.badge}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className={`text-[22px] font-semibold tracking-[-0.03em] ${pack.featured ? 'text-[#F2F2F2]' : 'text-[#050609]'}`}>
                    {pack.title}
                  </h3>
                  <p className={`spector-mono text-[11px] uppercase tracking-[0.06em] ${pack.featured ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`}>
                    {pack.duration}
                  </p>
                </div>

                <div className={`border-y py-4 ${pack.featured ? 'border-white/10' : 'border-black/10'}`}>
                  <p className="spector-mono text-3xl font-bold tabular-nums">
                    {FMT_EUR.format(pack.unitPriceEur)} €
                  </p>
                  <p className={`mt-1 text-xs ${pack.featured ? 'text-[#ADADAD]' : 'text-[#262A2D]/70'}`}>
                    {pack.subtitle}
                  </p>
                </div>

                <ul className="space-y-2.5 text-sm">
                  {pack.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${pack.featured ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`}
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
                    href={`/presupuesto?pack=${encodeURIComponent(pack.id)}&invitados=${guests}`}
                    className={`spector-mono inline-flex min-h-[40px] items-center justify-center gap-1 rounded-[2px] border px-3 py-2 text-[11px] uppercase tracking-[0.05em] transition-colors ${
                      pack.featured
                        ? 'border-white/20 text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8]'
                        : 'border-black/15 text-[#262A2D] hover:border-[#E5412D] hover:text-[#E5412D]'
                    }`}
                  >
                    <span>Ajustar</span>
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
    </div>
  );
}
