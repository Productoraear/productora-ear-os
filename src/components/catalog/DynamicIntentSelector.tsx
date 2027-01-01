'use client';

import React, { useState } from 'react';
import {
  Activity,
  Building2,
  Crown,
  Heart,
  Hotel,
  Landmark,
  Music,
  SlidersHorizontal,
  Users2,
  Volume2,
} from 'lucide-react';

export type CatalogVertical = 'all' | 'artistas' | 'fincas';

export interface IntentDefinition {
  id: string;
  name: string;
  verticals: CatalogVertical[];
  badge: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  profile?: 'particular' | 'empresa' | 'ayuntamiento';
  route?: string;
}

export const CANONICAL_INTENTS: readonly IntentDefinition[] = Object.freeze([
  {
    id: 'boda_gala',
    name: 'Boda completa',
    verticals: ['all', 'artistas', 'fincas'],
    badge: 'Desde 350 €',
    description: 'Ceremonia, cóctel, banquete y fiesta con música en directo y sonido calibrado.',
    icon: Heart,
    profile: 'particular',
    route: '/presupuesto?tipo=boda_gala&perfil=particular',
  },
  {
    id: 'corporativo',
    name: 'Evento corporativo',
    verticals: ['all', 'artistas', 'fincas'],
    badge: 'Empresas y galas',
    description: 'Convenciones, entregas de premios y cenas con microfonía y facturación desglosada.',
    icon: Building2,
    profile: 'empresa',
    route: '/presupuesto?tipo=corporativo&perfil=empresa',
  },
  {
    id: 'serenata_intima',
    name: 'Mariachis y serenatas',
    verticals: ['all', 'artistas'],
    badge: '52 provincias',
    description: 'Serenatas, entradas nupciales y actuaciones en directo con llegada coordinada.',
    icon: Music,
    profile: 'particular',
    route: '/presupuesto?tipo=serenata_intima&perfil=particular',
  },
  {
    id: 'b2g_fiestas',
    name: 'Ayuntamientos',
    verticals: ['all', 'artistas'],
    badge: 'Contrato menor < 14.250 €',
    description: 'Plazas mayores, conciertos patronales y alumbrado para contratación pública.',
    icon: Landmark,
    profile: 'ayuntamiento',
    route: '/b2g?tipo=b2g_fiestas&perfil=ayuntamiento',
  },
  {
    id: 'exclusiva_1dia',
    name: 'Exclusiva 1 día',
    verticals: ['all', 'fincas'],
    badge: '1 evento por jornada',
    description: 'Espacios singulares que reservan la propiedad completa para tu celebración.',
    icon: Crown,
    profile: 'particular',
    route: '/presupuesto?tipo=exclusiva_1dia&perfil=particular',
  },
  {
    id: 'gran_aforo',
    name: 'Gran aforo',
    verticals: ['all', 'fincas'],
    badge: 'Más de 300 invitados',
    description: 'Producción ampliada con logística de accesos, sonido multizona y técnicos en sitio.',
    icon: Users2,
    profile: 'empresa',
    route: '/presupuesto?tipo=gran_aforo&perfil=empresa',
  },
  {
    id: 'sin_limitador',
    name: 'Sonido controlado',
    verticals: ['all', 'fincas'],
    badge: 'Calibrado en sala',
    description: 'Espacios y montaje acústico ajustado para disfrutar sin cortes ni incidencias.',
    icon: Volume2,
    profile: 'particular',
    route: '/presupuesto?tipo=sin_limitador&perfil=particular',
  },
  {
    id: 'alojamiento_vip',
    name: 'Alojamiento incluido',
    verticals: ['all', 'fincas'],
    badge: 'Estancia en finca',
    description: 'Complejos con habitaciones integradas para familia e invitados.',
    icon: Hotel,
    profile: 'particular',
    route: '/presupuesto?tipo=alojamiento_vip&perfil=particular',
  },
  {
    id: 'vimume_clinico',
    name: 'VIMUME Social',
    verticals: ['all', 'artistas'],
    badge: 'Bienestar senior',
    description: 'Sesiones de música en vivo diseñadas para residencias y centros de mayores.',
    icon: Activity,
    profile: 'ayuntamiento',
    route: '/vimume',
  },
]);

export interface DynamicIntentSelectorProps {
  vertical?: CatalogVertical;
  activeIntent?: string;
  selectedIntent?: string;
  onIntentChange?: (intentId: string) => void;
  onSelectIntent?: (intentId: string) => void;
  onChange?: (intentId: string) => void;
  className?: string;
  showBadges?: boolean;
  compact?: boolean;
}

export function DynamicIntentSelector({
  vertical = 'all',
  activeIntent,
  selectedIntent,
  onIntentChange,
  onSelectIntent,
  onChange,
  className = '',
  showBadges = true,
  compact = false,
}: DynamicIntentSelectorProps): React.JSX.Element {
  const controlledValue = activeIntent ?? selectedIntent;
  const [internalIntent, setInternalIntent] = useState<string>('boda_gala');
  const currentActive = controlledValue ?? internalIntent;

  const availableIntents = CANONICAL_INTENTS.filter(
    (item) => vertical === 'all' || item.verticals.includes(vertical),
  );

  const handleSelect = (intentId: string) => {
    if (controlledValue === undefined) {
      setInternalIntent(intentId);
    }
    onIntentChange?.(intentId);
    onSelectIntent?.(intentId);
    onChange?.(intentId);
  };

  const selectedDef =
    CANONICAL_INTENTS.find((i) => i.id === currentActive) || availableIntents[0];

  return (
    <div
      role="region"
      aria-label="Selector de tipo de evento"
      className={`w-full space-y-2.5 ${className}`}
    >
      {!compact && (
        <div className="flex items-center justify-between spector-mono text-[11px] uppercase tracking-[0.08em] text-[#050609]/65 px-0.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
            <span>
              Tipo de evento ·{' '}
              {vertical === 'artistas'
                ? 'Artistas en directo'
                : vertical === 'fincas'
                  ? 'Espacios y fincas'
                  : 'Acceso rápido'}
            </span>
          </div>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Opciones rápidas de evento"
        className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5"
      >
        {availableIntents.map((intent) => {
          const Icon = intent.icon;
          const isSelected = intent.id === currentActive;

          return (
            <button
              key={intent.id}
              type="button"
              role="tab"
              id={`tab-intent-${intent.id}`}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => handleSelect(intent.id)}
              className={`inline-flex items-center gap-2 rounded-[2px] border px-3 py-2 text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                isSelected
                  ? 'border-[#E5412D] bg-[#050609] text-[#FFFFFF]'
                  : 'border-black/12 bg-[#FFFFFF] text-[#050609]/85 hover:border-[#E5412D] hover:text-[#E5412D]'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`}
                aria-hidden="true"
              />
              <span className="font-medium">{intent.name}</span>

              {showBadges && !compact && (
                <span
                  className={`spector-mono text-[10px] px-1.5 py-0.5 rounded-[2px] ${
                    isSelected
                      ? 'bg-[#E5412D] text-white'
                      : 'bg-[#F9F9F9] text-[#050609]/65 border border-black/8'
                  }`}
                >
                  {intent.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!compact && selectedDef && (
        <div className="rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3.5 py-2 flex items-center justify-between gap-3 text-xs text-[#050609]/75">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5412D] shrink-0" aria-hidden="true" />
            <span className="truncate">
              <strong className="font-semibold text-[#050609]">{selectedDef.name}:</strong>{' '}
              {selectedDef.description}
            </span>
          </div>
          {showBadges && (
            <span className="hidden sm:inline-block shrink-0 spector-mono text-[10px] uppercase tracking-[0.06em] text-[#E5412D]">
              {selectedDef.badge}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
