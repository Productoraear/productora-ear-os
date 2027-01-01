'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Box,
  Check,
  Crown,
  Flame,
  GlassWater,
  MessageCircle,
  Shield,
  ShoppingBag,
  Sparkles,
  Users,
  Volume2,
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
type CatalogTab = 'packs' | 'kits' | 'av';

export interface EarCoreKitDTO {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly dailyCents: number;
  readonly componentsCount: number;
  readonly availableKits?: number;
}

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

interface TechnicalAvItem {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly category: string;
  readonly unitPriceEur: number;
  readonly summary: string;
}

const TECHNICAL_AV_ITEMS: readonly TechnicalAvItem[] = Object.freeze([
  {
    id: 'av-bose-f1',
    code: 'AV-01',
    name: 'Sistema Bose F1 + Subwoofer Activo',
    category: 'Sonido',
    unitPriceEur: 350,
    summary: 'Cobertura limpia para ceremonias, cócteles y salones de hasta 180 personas.',
  },
  {
    id: 'av-microfonia-pro',
    code: 'AV-02',
    name: 'Set Microfonía Inalámbrica Pro (2 uds.)',
    category: 'Sonido',
    unitPriceEur: 120,
    summary: 'Doble canal de mano o solapa con mesa digital compacta y prueba de sala.',
  },
  {
    id: 'av-iluminacion-pista',
    code: 'AV-03',
    name: 'Kit Iluminación LED Arquitectónica + Pista',
    category: 'Iluminación',
    unitPriceEur: 280,
    summary: 'Bañadores cálidos de ambiente y focos de pista sincronizados.',
  },
  {
    id: 'av-pantalla-led',
    code: 'AV-04',
    name: 'Pantalla LED / Proyección Evento Corporativo',
    category: 'Vídeo',
    unitPriceEur: 490,
    summary: 'Visualización nítida para ponencias, presentaciones y galas.',
  },
]);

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

function formatCentsEur(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  const euros = Math.floor(safe / 100);
  const rem = safe % 100;
  return rem === 0
    ? `${FMT_EUR.format(euros)} €`
    : `${FMT_EUR.format(euros)},${String(rem).padStart(2, '0')} €`;
}

export interface ServiciosCatalogPacksProps {
  readonly erpKits?: readonly EarCoreKitDTO[];
}

export function ServiciosCatalogPacks({
  erpKits = [],
}: ServiciosCatalogPacksProps): React.JSX.Element {
  const { addItem, setIsOpen: setCartOpen } = useCart();
  const [activeTab, setActiveTab] = useState<CatalogTab>('packs');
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

  const flashAdded = (id: string) => {
    setAddedId(id);
    setCartOpen(true);
    window.setTimeout(() => setAddedId((cur) => (cur === id ? null : cur)), 2500);
  };

  const handleAddPack = (pack: ServicePack): void => {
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
    flashAdded(pack.id);
  };

  const handleAddKit = (kit: EarCoreKitDTO): void => {
    const safeCents = Math.max(0, Math.round(kit.dailyCents));
    const unitEur = Math.round(safeCents / 100);
    addItem({
      id: `servicio-pack-kit-${kit.code.toLowerCase()}`,
      name: kit.name,
      category: 'SONIDO',
      providerName: 'Productora EAR · Almacén Propio',
      unitPriceEur: unitEur,
      priceEur: unitEur,
      priceCents: safeCents,
      description: kit.description ?? `${kit.componentsCount} componentes incluidos`,
      badge: 'KIT PROPIO',
      availabilityStatus: 'CONFIRMED',
    });
    flashAdded(kit.id);
  };

  const handleAddAvItem = (item: TechnicalAvItem): void => {
    addItem({
      id: `servicio-pack-${item.id}`,
      name: item.name,
      category: 'SONIDO',
      providerName: 'Productora EAR · Técnica AV',
      unitPriceEur: item.unitPriceEur,
      priceEur: item.unitPriceEur,
      priceCents: Math.round(item.unitPriceEur * 100),
      description: item.summary,
      badge: item.category.toUpperCase(),
      availabilityStatus: 'CONFIRMED',
    });
    flashAdded(item.id);
  };

  return (
    <div className="space-y-8" data-servicios-packs="true">
      {/* Selector de pestañas limpias sobre lienzo claro */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-4">
        <div
          role="tablist"
          aria-label="Categorías del catálogo de servicios"
          className="inline-flex flex-wrap items-center gap-1 rounded-[2px] border border-black/12 bg-[#FFFFFF] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'packs'}
            onClick={() => setActiveTab('packs')}
            className={`spector-mono inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
              activeTab === 'packs'
                ? 'bg-[#050609] text-[#FFFFFF]'
                : 'text-[#050609]/75 hover:text-[#E5412D]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Packs de Producción ({packs.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kits'}
            onClick={() => setActiveTab('kits')}
            className={`spector-mono inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
              activeTab === 'kits'
                ? 'bg-[#050609] text-[#FFFFFF]'
                : 'text-[#050609]/75 hover:text-[#E5412D]'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kits Propios ({erpKits.length > 0 ? erpKits.length : 'Base'})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'av'}
            onClick={() => setActiveTab('av')}
            className={`spector-mono inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
              activeTab === 'av'
                ? 'bg-[#050609] text-[#FFFFFF]'
                : 'text-[#050609]/75 hover:text-[#E5412D]'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Catálogo Técnico AV ({TECHNICAL_AV_ITEMS.length})</span>
          </button>
        </div>

        <Link
          href="/arsenal/luces-navidad"
          className="spector-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-[#E5412D] hover:underline"
        >
          <span>Ir a 652 luces de Navidad con precio</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Configurador limpio de atmósfera y aforo */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-[2px] border border-black/12 bg-[#FFFFFF] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#E5412D]">
                01 / Ambiente
              </p>
              <h3 className="mt-0.5 text-lg font-semibold text-[#050609]">
                Define el ritmo de tu evento
              </h3>
            </div>
            <p className="spector-mono text-[11px] text-[#E5412D]">{currentAtm.recommendation}</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {ATMOSPHERES.map((item) => {
              const Icon = item.icon;
              const active = atmosphere === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAtmosphere(item.id)}
                  className={`flex flex-col items-start gap-1.5 rounded-[2px] border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#E5412D] bg-[#050609] text-[#FFFFFF]'
                      : 'border-black/12 bg-[#F9F9F9] text-[#050609] hover:border-[#E5412D]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold leading-tight">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between rounded-[2px] border border-black/12 bg-[#FFFFFF] p-5 sm:p-6 gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="spector-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-[#050609]/70">
                <Users className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                Aforo estimado
              </span>
              <span className="spector-mono text-2xl font-semibold tabular-nums text-[#050609]">
                {guests} inv.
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
            <p className="text-xs text-[#050609]/70">
              <strong className="text-[#E5412D]">{coverage.label}:</strong> {coverage.detail}
            </p>
          </div>
          <Link
            href={`/presupuesto?invitados=${guests}&ambiente=${atmosphere}`}
            className="spector-mono inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
          >
            <span>Calcular presupuesto exacto</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* PANEL 1: PACKS DE PRODUCCIÓN */}
      {activeTab === 'packs' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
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
                className={`flex h-full flex-col justify-between rounded-[2px] border p-5 transition-colors ${
                  pack.featured
                    ? 'border-[#E5412D] bg-[#FFFFFF] shadow-sm'
                    : isMatch
                      ? 'border-[#050609] bg-[#FFFFFF]'
                      : 'border-black/12 bg-[#FFFFFF]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="spector-mono text-xs text-[#E5412D]">{pack.step} /</span>
                    <span
                      className={`spector-mono rounded-[2px] px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] ${
                        pack.featured
                          ? 'bg-[#E5412D] text-white'
                          : isMatch
                            ? 'bg-[#050609] text-[#FFFFFF]'
                            : 'bg-[#F9F9F9] text-[#050609]/75 border border-black/10'
                      }`}
                    >
                      {pack.badge}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#050609]">
                      {pack.title}
                    </h3>
                    <p className="spector-mono text-[11px] uppercase tracking-[0.05em] text-[#E5412D]">
                      {pack.duration}
                    </p>
                  </div>

                  <div className="border-y border-black/10 py-3">
                    <p className="spector-mono text-2xl font-semibold tabular-nums text-[#050609]">
                      {FMT_EUR.format(pack.unitPriceEur)} €
                    </p>
                    <p className="mt-0.5 text-xs text-[#050609]/65">{pack.subtitle}</p>
                  </div>

                  <ul className="space-y-2 text-xs">
                    {pack.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-[#050609]/80">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 space-y-2">
                  <button
                    type="button"
                    onClick={() => handleAddPack(pack)}
                    className={`spector-mono inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-[2px] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                      pack.featured
                        ? 'bg-[#E5412D] text-white hover:bg-[#c83523]'
                        : 'bg-[#050609] text-white hover:bg-[#E5412D]'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Añadido a tu evento</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Añadir a mi evento</span>
                      </>
                    )}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`/presupuesto?pack=${encodeURIComponent(pack.id)}&invitados=${guests}`}
                      className="spector-mono inline-flex min-h-[36px] items-center justify-center gap-1 rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.05em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D] transition-colors"
                    >
                      <span>Ajustar</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="spector-mono inline-flex min-h-[36px] items-center justify-center gap-1 rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.05em] text-[#050609] hover:border-[#050609] hover:bg-[#F9F9F9] transition-colors"
                    >
                      <MessageCircle className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* PANEL 2: KITS REALES DE ALMACÉN PROPIO */}
      {activeTab === 'kits' && (
        <div className="space-y-4">
          {erpKits.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {erpKits.map((kit) => {
                const isAdded = addedId === kit.id;
                return (
                  <article
                    key={kit.id}
                    className="flex h-full flex-col justify-between rounded-[2px] border border-black/12 bg-[#FFFFFF] p-5 hover:border-[#E5412D] transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="spector-mono text-[11px] uppercase text-[#E5412D]">
                          {kit.code}
                        </span>
                        <span className="spector-mono rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 py-0.5 text-[10px] uppercase text-[#050609]/70">
                          {kit.componentsCount} comp.{typeof kit.availableKits === 'number' ? ` · ${kit.availableKits} disp.` : ''}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold text-[#050609]">{kit.name}</h3>
                      <p className="text-xs leading-relaxed text-[#050609]/70">
                        {kit.description ?? 'Equipamiento profesional revisado y listo para salida directa.'}
                      </p>
                      <p className="spector-mono text-2xl font-semibold tabular-nums text-[#050609] pt-1">
                        {formatCentsEur(kit.dailyCents)}
                        <span className="ml-1 text-xs font-normal text-[#050609]/60">/ evento</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddKit(kit)}
                      className="spector-mono mt-5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#050609] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#E5412D] transition-colors cursor-pointer"
                    >
                      {isAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Añadido al carrito</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Añadir kit</span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[2px] border border-black/12 bg-[#FFFFFF] p-6 text-center space-y-3">
              <p className="text-sm text-[#050609]/75">
                Nuestros kits completos de sonido e iluminación están disponibles bajo los packs principales o presupuesto directo.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('packs')}
                className="spector-mono inline-flex items-center gap-2 rounded-[2px] bg-[#050609] px-4 py-2 text-xs uppercase tracking-[0.06em] text-white hover:bg-[#E5412D] cursor-pointer"
              >
                <span>Ver Packs de Producción</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* PANEL 3: CATÁLOGO TÉCNICO AV */}
      {activeTab === 'av' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {TECHNICAL_AV_ITEMS.map((item) => {
            const isAdded = addedId === item.id;
            return (
              <article
                key={item.id}
                className="flex h-full flex-col justify-between rounded-[2px] border border-black/12 bg-[#FFFFFF] p-5 hover:border-[#E5412D] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="spector-mono text-[11px] uppercase text-[#E5412D]">
                      {item.code}
                    </span>
                    <span className="spector-mono rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 py-0.5 text-[10px] uppercase text-[#050609]/70">
                      {item.category}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#050609]">{item.name}</h3>
                  <p className="text-xs leading-relaxed text-[#050609]/70">{item.summary}</p>
                  <p className="spector-mono text-2xl font-semibold tabular-nums text-[#050609]">
                    {FMT_EUR.format(item.unitPriceEur)} €
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddAvItem(item)}
                  className="spector-mono mt-5 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#050609] px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#E5412D] transition-colors cursor-pointer"
                >
                  {isAdded ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Añadido</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Añadir al evento</span>
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
