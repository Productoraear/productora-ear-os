'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, Landmark, Search, Sparkles, X } from 'lucide-react';
import { getXmindServicesCatalog } from '@/lib/catalog/xmind-services-index';
import {
  CANONICAL_VERTICAL_LABELS,
  SECTOR_TO_VERTICAL_MAP,
  type CanonicalVertical,
} from '@/lib/providers/trojan-horse-schema';

export type PaletteSection = 'comercial' | 'b2g';

export interface PaletteItem {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly category: string;
  readonly section: PaletteSection;
  readonly vertical?: CanonicalVertical;
  readonly subsector?: string;
  readonly href: string;
}

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const SECTOR_DISPLAY_LABELS: Readonly<Record<string, string>> = Object.freeze({
  finca: 'Fincas',
  fincas: 'Fincas',
  finca_alquiler: 'Fincas de alquiler',
  masia: 'Masías',
  masias: 'Masías',
  cortijo: 'Cortijos',
  hacienda: 'Haciendas',
  palacio: 'Palacios',
  castillo: 'Castillos',
  hotel: 'Hoteles',
  hoteles: 'Hoteles',
  salon: 'Salones de banquetes',
  restaurante: 'Restaurantes',
  restaurante_boda: 'Restaurantes para boda',
  bodega: 'Bodegas',
  espacio_corporativo: 'Espacios corporativos',
  espacios: 'Espacios singulares',
  carpa: 'Carpas',
  catering: 'Catering',
  catering_boda: 'Catering de boda',
  banquetes: 'Banquetes',
  foodtruck: 'Food Trucks',
  tartas: 'Tartas y pastelería',
  reposteria: 'Repostería creativa',
  mesa_dulce: 'Mesas dulces',
  cortador_jamon: 'Cortador de jamón',
  cocteleria: 'Coctelería móvil',
  musica: 'Música en vivo',
  musica_directo: 'Música en directo',
  mariachi: 'Mariachis',
  mariachis: 'Mariachis',
  solista: 'Solistas y tenores',
  orquesta: 'Orquestas',
  banda: 'Bandas y grupos',
  cuarteto: 'Cuartetos de cuerda',
  flamenco: 'Flamenco en vivo',
  gospel: 'Coros góspel',
  animacion: 'Animación y shows',
  espectaculos: 'Espectáculos',
  shows_ecuestres: 'Shows ecuestres',
  senior_care: 'Música senior / VIMUME',
  dj: 'DJs',
  discomovil: 'Discomóvil',
  sonido: 'Sonido profesional',
  iluminacion: 'Iluminación',
  produccion_tecnica: 'Producción técnica AV',
  escenarios: 'Escenarios y tarimas',
  led: 'Pantallas LED',
  foto: 'Fotógrafos',
  fotografia: 'Fotografía',
  video: 'Vídeo y cine',
  fotografia_video: 'Fotografía y vídeo',
  fotomaton: 'Fotomatón',
  videomaton: 'Videomatón 360',
  dron: 'Dron aéreo',
  floristeria: 'Floristerías',
  decoracion: 'Decoración',
  floristeria_decoracion: 'Floristería y decoración',
  wedding: 'Bodas integrales',
  wedding_planner: 'Wedding Planner',
  moda: 'Moda y vestidos',
  joyeria: 'Joyería y alianzas',
  transporte: 'Transporte',
  autobus: 'Autobuses para invitados',
  coches: 'Coches de boda',
  invitaciones: 'Invitaciones',
  detalles: 'Detalles de boda',
  servicios: 'Servicios generales',
  servicios_complementarios: 'Servicios complementarios',
});

const PRIORITY_COMMERCIAL_ROUTES: readonly PaletteItem[] = Object.freeze([
  {
    id: 'rt-servicios',
    label: 'Servicios de Producción',
    subtitle: 'Sonido profesional, iluminación, DJ y packs con carrito directo',
    category: 'SERVICIOS',
    section: 'comercial',
    href: '/servicios',
  },
  {
    id: 'rt-bodas',
    label: 'Bodas y Celebraciones',
    subtitle: 'Ceremonia, cóctel, banquete y fiesta con presupuesto cerrado',
    category: 'BODAS',
    section: 'comercial',
    href: '/bodas',
  },
  {
    id: 'rt-mariachis',
    label: 'Mariachis de Gala',
    subtitle: 'Serenatas y repertorio en directo en las 52 provincias',
    category: 'MÚSICA',
    section: 'comercial',
    href: '/mariachis',
  },
  {
    id: 'rt-luces-navidad',
    label: 'Luces de Navidad (652 refs. con precio)',
    subtitle: 'Catálogo completo de iluminación festiva, cortinas, arcos y figuras',
    category: 'LUCES',
    section: 'comercial',
    href: '/arsenal/luces-navidad',
  },
  {
    id: 'rt-artistas',
    label: 'Artistas y Directo',
    subtitle: 'Tenores, bandas, cuartetos, DJs y espectáculos verificados',
    category: 'ARTISTAS',
    section: 'comercial',
    href: '/artistas',
  },
  {
    id: 'rt-presupuesto',
    label: 'Calcular Presupuesto',
    subtitle: 'Configura tu evento y recibe propuesta cerrada en minutos',
    category: 'PRESUPUESTO',
    section: 'comercial',
    href: '/presupuesto',
  },
  {
    id: 'rt-reclamar',
    label: 'Soy Proveedor · Reclamar Ficha',
    subtitle: 'Activa tu escaparate y recibe solicitudes cualificadas',
    category: 'PROVEEDOR',
    section: 'comercial',
    href: '/reclamar-perfil',
  },
  {
    id: 'rt-login',
    label: 'Entrar / Mi Evento',
    subtitle: 'Accede a tu reserva, plano de mesas o panel profesional',
    category: 'CUENTA',
    section: 'comercial',
    href: '/login',
  },
  {
    id: 'rt-edwin',
    label: 'Edwin Agudelo · Solista y Mariachis',
    subtitle: 'Formatos oficiales, repertorio, opiniones y disponibilidad',
    category: 'ARTISTA',
    section: 'comercial',
    href: '/artistas/edwin-agudelo',
  },
  {
    id: 'rt-seating',
    label: 'Organizador de Mesas (Seating Planner)',
    subtitle: 'Plano de mesas de 2 a 12 comensales y exportación A4 / SVG',
    category: 'HERRAMIENTA',
    section: 'comercial',
    href: '/seating-planner',
  },
  {
    id: 'rt-proveedores',
    label: 'Catálogo Nacional de Proveedores',
    subtitle: 'Directorio de referencia en las 52 provincias españolas',
    category: 'CATÁLOGO',
    section: 'comercial',
    href: '/proveedores',
  },
  {
    id: 'rt-blog',
    label: 'Journal y Campus EAR',
    subtitle: 'Guías prácticas y crónicas de producción',
    category: 'EDITORIAL',
    section: 'comercial',
    href: '/blog',
  },
]);

const PRIORITY_B2G_ROUTES: readonly PaletteItem[] = Object.freeze([
  {
    id: 'rt-b2g',
    label: 'Instituciones y Ayuntamientos (B2G)',
    subtitle: 'Contratación menor (< 14.250 €), expedientes y facturación electrónica',
    category: 'B2G',
    section: 'b2g',
    href: '/b2g',
  },
  {
    id: 'rt-ayuntamientos',
    label: 'Programación Municipal y Fiestas',
    subtitle: 'Escenarios, conciertos patronales, sonido homologado y alumbrado',
    category: 'MUNICIPAL',
    section: 'b2g',
    href: '/ayuntamientos',
  },
  {
    id: 'rt-vimume',
    label: 'VIMUME · Viaje Musical por la Memoria',
    subtitle: 'Sesiones musicales terapéuticas y bienestar cognitivo en residencias',
    category: 'OBRA SOCIAL',
    section: 'b2g',
    href: '/vimume',
  },
]);

export const CORE_SEARCH_CATEGORIES: readonly PaletteItem[] = Object.freeze([
  {
    id: 'cat-fincas',
    label: CANONICAL_VERTICAL_LABELS.FINCAS_Y_ESPACIOS,
    subtitle: 'Fincas, masías, hoteles, cortijos, castillos, bodegas y carpas',
    category: 'VERTICAL',
    section: 'comercial',
    vertical: 'FINCAS_Y_ESPACIOS',
    subsector: 'fincas',
    href: '/proveedores?vertical=FINCAS_Y_ESPACIOS',
  },
  {
    id: 'cat-musica',
    label: CANONICAL_VERTICAL_LABELS.MUSICA_Y_ESPECTACULOS,
    subtitle: 'Mariachis, Edwin Agudelo, solistas, orquestas, bandas y shows',
    category: 'VERTICAL',
    section: 'comercial',
    vertical: 'MUSICA_Y_ESPECTACULOS',
    subsector: 'musica',
    href: '/proveedores?vertical=MUSICA_Y_ESPECTACULOS',
  },
  {
    id: 'cat-catering',
    label: CANONICAL_VERTICAL_LABELS.CATERING_Y_GASTRONOMIA,
    subtitle: 'Catering, banquetes, food trucks, tartas, coctelería y jamón',
    category: 'VERTICAL',
    section: 'comercial',
    vertical: 'CATERING_Y_GASTRONOMIA',
    subsector: 'catering',
    href: '/proveedores?vertical=CATERING_Y_GASTRONOMIA',
  },
  {
    id: 'cat-foto-video',
    label: CANONICAL_VERTICAL_LABELS.FOTO_Y_VIDEO,
    subtitle: 'Fotógrafos, vídeo de boda, fotomatón, videomatón 360 y dron',
    category: 'VERTICAL',
    section: 'comercial',
    vertical: 'FOTO_Y_VIDEO',
    subsector: 'fotografia',
    href: '/proveedores?vertical=FOTO_Y_VIDEO',
  },
  {
    id: 'cat-sonido',
    label: CANONICAL_VERTICAL_LABELS.SONIDO_E_ILUMINACION,
    subtitle: 'DJs, discomóvil, sonido Bose, iluminación, escenarios y LED',
    category: 'VERTICAL',
    section: 'comercial',
    vertical: 'SONIDO_E_ILUMINACION',
    subsector: 'sonido',
    href: '/proveedores?vertical=SONIDO_E_ILUMINACION',
  },
  {
    id: 'cat-complementarios',
    label: CANONICAL_VERTICAL_LABELS.SERVICIOS_COMPLEMENTARIOS,
    subtitle: 'Floristerías, decoración, wedding planner, coches, autobuses y moda',
    category: 'VERTICAL',
    section: 'comercial',
    vertical: 'SERVICIOS_COMPLEMENTARIOS',
    subsector: 'servicios',
    href: '/proveedores?vertical=SERVICIOS_COMPLEMENTARIOS',
  },
]);

export const ALL_SECTOR_ITEMS: readonly PaletteItem[] = (() => {
  const seenLabels = new Set<string>();
  const items: PaletteItem[] = [];
  for (const [slug, vertical] of Object.entries(SECTOR_TO_VERTICAL_MAP)) {
    const label =
      SECTOR_DISPLAY_LABELS[slug] ??
      slug
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
    const dedupeKey = `${vertical}:${normalizeSearchText(label)}`;
    if (seenLabels.has(dedupeKey)) continue;
    seenLabels.add(dedupeKey);
    const verticalLabel = CANONICAL_VERTICAL_LABELS[vertical];
    items.push({
      id: `sector-${slug}`,
      label,
      subtitle: verticalLabel,
      category: 'SECTOR',
      section: slug === 'senior_care' ? 'b2g' : 'comercial',
      vertical,
      subsector: slug,
      href: `/proveedores?vertical=${encodeURIComponent(vertical)}&subsector=${encodeURIComponent(slug)}`,
    });
  }
  return items;
})();

export const OPEN_COMMAND_PALETTE_EVENT = 'ear:open-command-palette';

const PRIVATE_PREFIXES = ['/admin', '/panel', '/portal', '/login'];

export function PublicCommandPalette(): React.JSX.Element | null {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const isPrivate = PRIVATE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const catalogItems = useMemo<PaletteItem[]>(() => {
    const xmind = getXmindServicesCatalog();
    const xmindItems: PaletteItem[] = xmind.divisions.map((div) => ({
      id: `div-${div.id}`,
      label: div.label,
      subtitle: `Explorar servicios de ${div.label}`,
      category: 'SERVICIO',
      section: 'comercial',
      href: `/proveedores?categoria=${encodeURIComponent(div.directoryCategory)}`,
    }));
    return [
      ...PRIORITY_COMMERCIAL_ROUTES,
      ...PRIORITY_B2G_ROUTES,
      ...CORE_SEARCH_CATEGORIES,
      ...ALL_SECTOR_ITEMS,
      ...xmindItems,
    ];
  }, []);

  const { comercialItems, b2gItems, orderedItems } = useMemo(() => {
    const q = normalizeSearchText(query);
    const matched = !q
      ? [
          ...PRIORITY_COMMERCIAL_ROUTES.slice(0, 8),
          ...CORE_SEARCH_CATEGORIES.slice(0, 4),
          ...PRIORITY_B2G_ROUTES,
        ]
      : catalogItems.filter((item) => {
          const hay = normalizeSearchText(
            `${item.label} ${item.subtitle} ${item.category} ${item.subsector ?? ''} ${item.section}`,
          );
          return hay.includes(q);
        });

    const comercial = matched.filter((item) => item.section === 'comercial').slice(0, 18);
    const b2g = matched.filter((item) => item.section === 'b2g').slice(0, 8);
    return {
      comercialItems: comercial,
      b2gItems: b2g,
      orderedItems: [...comercial, ...b2g],
    };
  }, [catalogItems, query]);

  const closePalette = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
  }, []);

  const navigateToItem = useCallback(
    (item: PaletteItem) => {
      closePalette();
      router.push(item.href);
    },
    [closePalette, router],
  );

  useEffect(() => {
    if (isPrivate) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        closePalette();
      }
    };

    const onCustomOpen = () => {
      setOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, [closePalette, isPrivate, open]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(id);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (isPrivate || !open) return null;

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        orderedItems.length === 0 ? 0 : (prev + 1) % orderedItems.length,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        orderedItems.length === 0
          ? 0
          : (prev - 1 + orderedItems.length) % orderedItems.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = orderedItems[activeIndex];
      if (target) {
        navigateToItem(target);
      } else if (query.trim()) {
        closePalette();
        router.push(`/presupuesto?tipo=${encodeURIComponent(query.trim())}`);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  };

  const renderGroup = (
    items: readonly PaletteItem[],
    offset: number,
    heading: string,
    isB2g: boolean,
  ) => {
    if (items.length === 0) return null;
    return (
      <div className={isB2g ? 'border-t border-black/10 bg-[#F9F9F9]' : 'bg-[#FFFFFF]'}>
        <div className="flex items-center gap-2 border-b border-black/8 px-4 py-2 spector-mono text-[10px] uppercase tracking-[0.12em] text-[#050609]/65">
          {isB2g ? (
            <Landmark className="h-3.5 w-3.5 text-[#050609]" aria-hidden="true" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
          )}
          <span>{heading}</span>
        </div>
        <ul className="divide-y divide-black/6">
          {items.map((item, localIdx) => {
            const globalIdx = offset + localIdx;
            const isSelected = globalIdx === activeIndex;
            return (
              <li key={item.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(globalIdx)}
                  onClick={() => navigateToItem(item)}
                  className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? isB2g
                        ? 'bg-[#050609] text-[#FFFFFF]'
                        : 'bg-[#E5412D]/8 text-[#050609]'
                      : 'text-[#050609] hover:bg-[#F9F9F9]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`spector-mono text-[10px] uppercase tracking-[0.1em] ${
                          isSelected && isB2g
                            ? 'text-[#FFEEC8]'
                            : isB2g
                              ? 'text-[#050609]/70'
                              : 'text-[#E5412D]'
                        }`}
                      >
                        {item.category}
                      </span>
                      <span
                        className={`truncate text-sm font-medium ${
                          isSelected && isB2g ? 'text-[#FFFFFF]' : 'text-[#050609]'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 truncate text-xs ${
                        isSelected && isB2g ? 'text-white/75' : 'text-[#050609]/65'
                      }`}
                    >
                      {item.subtitle}
                    </p>
                  </div>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      isSelected
                        ? isB2g
                          ? 'translate-x-0.5 text-[#FFEEC8]'
                          : 'translate-x-0.5 text-[#E5412D]'
                        : 'text-[#050609]/35'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscador rápido de Productora EAR"
      data-command-palette="true"
      className="spector-root fixed inset-0 z-[120] flex items-start justify-center bg-[#050609]/60 px-4 pt-[10vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closePalette();
      }}
    >
      <div className="w-full max-w-2xl rounded-[2px] border border-black/15 bg-[#FFFFFF] text-[#050609] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 border-b border-black/10 bg-[#F9F9F9] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscar servicios, bodas, mariachis, luces de Navidad o ayuntamientos..."
            aria-label="Buscar servicios, eventos o instituciones"
            className="w-full bg-transparent text-sm text-[#050609] placeholder:text-[#050609]/45 focus:outline-none"
          />
          <button
            type="button"
            onClick={closePalette}
            aria-label="Cerrar buscador rápido"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-black/15 bg-[#FFFFFF] text-[#050609]/70 transition-colors hover:border-[#E5412D] hover:text-[#E5412D] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          role="listbox"
          aria-label="Resultados separados entre comercial e instituciones"
          className="max-h-[58vh] overflow-y-auto"
        >
          {renderGroup(
            comercialItems,
            0,
            'Eventos y Producción (Comercial)',
            false,
          )}
          {renderGroup(
            b2gItems,
            comercialItems.length,
            'Instituciones · B2G y Obra Social',
            true,
          )}
          {orderedItems.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-[#050609]/65">
              Pulsa <span className="spector-mono text-[#E5412D]">Enter</span> para configurar un presupuesto de &ldquo;{query.trim()}&rdquo;.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 bg-[#F9F9F9] px-4 py-2.5 spector-mono text-[10px] uppercase tracking-[0.08em] text-[#050609]/65">
          <span>↑ ↓ navegar · Enter abrir · Esc cerrar</span>
          <span className="text-[#E5412D]">Búsqueda libre · Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
