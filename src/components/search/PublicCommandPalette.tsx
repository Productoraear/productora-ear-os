'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, Search, X } from 'lucide-react';
import { getXmindServicesCatalog } from '@/lib/catalog/xmind-services-index';
import {
  CANONICAL_VERTICAL_LABELS,
  SECTOR_TO_VERTICAL_MAP,
  type CanonicalVertical,
} from '@/lib/providers/trojan-horse-schema';

export interface PaletteItem {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly category: string;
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

export const CORE_SEARCH_CATEGORIES: readonly PaletteItem[] = Object.freeze([
  {
    id: 'cat-fincas',
    label: CANONICAL_VERTICAL_LABELS.FINCAS_Y_ESPACIOS,
    subtitle: 'Fincas, masías, hoteles, cortijos, castillos, bodegas y carpas',
    category: 'VERTICAL',
    vertical: 'FINCAS_Y_ESPACIOS',
    subsector: 'fincas',
    href: '/proveedores?vertical=FINCAS_Y_ESPACIOS',
  },
  {
    id: 'cat-musica',
    label: CANONICAL_VERTICAL_LABELS.MUSICA_Y_ESPECTACULOS,
    subtitle: 'Mariachis, Edwin Agudelo, solistas, orquestas, bandas y shows',
    category: 'VERTICAL',
    vertical: 'MUSICA_Y_ESPECTACULOS',
    subsector: 'musica',
    href: '/proveedores?vertical=MUSICA_Y_ESPECTACULOS',
  },
  {
    id: 'cat-catering',
    label: CANONICAL_VERTICAL_LABELS.CATERING_Y_GASTRONOMIA,
    subtitle: 'Catering, banquetes, food trucks, tartas, coctelería y jamón',
    category: 'VERTICAL',
    vertical: 'CATERING_Y_GASTRONOMIA',
    subsector: 'catering',
    href: '/proveedores?vertical=CATERING_Y_GASTRONOMIA',
  },
  {
    id: 'cat-foto-video',
    label: CANONICAL_VERTICAL_LABELS.FOTO_Y_VIDEO,
    subtitle: 'Fotógrafos, vídeo de boda, fotomatón, videomatón 360 y dron',
    category: 'VERTICAL',
    vertical: 'FOTO_Y_VIDEO',
    subsector: 'fotografia',
    href: '/proveedores?vertical=FOTO_Y_VIDEO',
  },
  {
    id: 'cat-sonido',
    label: CANONICAL_VERTICAL_LABELS.SONIDO_E_ILUMINACION,
    subtitle: 'DJs, discomóvil, sonido Bose, iluminación, escenarios y LED',
    category: 'VERTICAL',
    vertical: 'SONIDO_E_ILUMINACION',
    subsector: 'sonido',
    href: '/proveedores?vertical=SONIDO_E_ILUMINACION',
  },
  {
    id: 'cat-complementarios',
    label: CANONICAL_VERTICAL_LABELS.SERVICIOS_COMPLEMENTARIOS,
    subtitle: 'Floristerías, decoración, wedding planner, coches, autobuses y moda',
    category: 'VERTICAL',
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
      vertical,
      subsector: slug,
      href: `/proveedores?vertical=${encodeURIComponent(vertical)}&subsector=${encodeURIComponent(slug)}`,
    });
  }
  return items;
})();

const QUICK_ROUTES: readonly PaletteItem[] = [
  {
    id: 'rt-presupuesto',
    label: 'Diseñar Presupuesto en 5 Pasos',
    subtitle: 'Pack llave en mano o selección a medida partida por partida',
    category: 'ACCIÓN',
    href: '/presupuesto',
  },
  {
    id: 'rt-edwin',
    label: 'Edwin Agudelo · Solista y Mariachis',
    subtitle: 'Formatos oficiales, repertorio, opiniones y disponibilidad',
    category: 'ARTISTA',
    href: '/artistas/edwin-agudelo',
  },
  {
    id: 'rt-proveedores',
    label: 'Catálogo Nacional de Proveedores',
    subtitle: 'Directorio completo en las 52 provincias españolas',
    category: 'CATÁLOGO',
    href: '/proveedores',
  },
  {
    id: 'rt-seating',
    label: 'Seating Planner Profesional',
    subtitle: 'Plano de mesas de 2 a 12 comensales y exportación A4 / SVG',
    category: 'HERRAMIENTA',
    href: '/seating-planner',
  },
  {
    id: 'rt-b2g',
    label: 'Ayuntamientos B2G y LCSP',
    subtitle: 'Contratos menores Art. 118 LCSP y facturación DIR3 / FACe',
    category: 'INSTITUCIONAL',
    href: '/b2g',
  },
  {
    id: 'rt-vimume',
    label: 'Programa Social VIMUME',
    subtitle: 'Música en vivo y neuroacústica 40 Hz en residencias',
    category: 'IMPACTO',
    href: '/vimume',
  },
  {
    id: 'rt-blog',
    label: 'Journal y Campus EAR',
    subtitle: 'Guías técnicas y crónicas de producción',
    category: 'EDITORIAL',
    href: '/blog',
  },
];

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
      subtitle: `Explorar proveedores de ${div.label}`,
      category: 'SERVICIO',
      href: `/proveedores?categoria=${encodeURIComponent(div.directoryCategory)}`,
    }));
    return [...CORE_SEARCH_CATEGORIES, ...ALL_SECTOR_ITEMS, ...QUICK_ROUTES, ...xmindItems];
  }, []);

  const filteredItems = useMemo<PaletteItem[]>(() => {
    const q = normalizeSearchText(query);
    if (!q) return catalogItems.slice(0, 24);
    return catalogItems.filter((item) => {
      const hay = normalizeSearchText(
        `${item.label} ${item.subtitle} ${item.category} ${item.subsector ?? ''}`,
      );
      return hay.includes(q);
    });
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
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  if (isPrivate || !open) return null;

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredItems.length === 0 ? 0 : (prev + 1) % filteredItems.length,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredItems.length === 0
          ? 0
          : (prev - 1 + filteredItems.length) % filteredItems.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[activeIndex];
      if (target) {
        navigateToItem(target);
      } else if (query.trim()) {
        closePalette();
        router.push(`/proveedores?q=${encodeURIComponent(query.trim())}`);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscador inteligente del catálogo"
      className="fixed inset-0 z-[100] flex items-start justify-center bg-[#080807]/85 px-4 pt-[10vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closePalette();
      }}
    >
      <div className="w-full max-w-2xl rounded-[2px] border border-[#4A473F] bg-[#11110F] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[#2B2A26] bg-[#151512] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#FFEEC8]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscar sector, servicio, artista, finca o provincia..."
            aria-label="Buscar servicio, artista, finca o provincia"
            className="w-full bg-transparent text-sm text-[#FFFBF2] placeholder:text-[#A39F96] focus:outline-none"
          />
          <button
            type="button"
            onClick={closePalette}
            aria-label="Cerrar buscador inteligente"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#4A473F] text-[#A6A299] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <ul
          role="listbox"
          aria-label="Resultados y accesos rápidos"
          className="max-h-[55vh] overflow-y-auto divide-y divide-[#2B2A26]/70"
        >
          {filteredItems.map((item, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <li key={item.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => navigateToItem(item)}
                  className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#1A1A17] text-[#FFFBF2]'
                      : 'text-[#D6D3CC] hover:bg-[#1A1A17]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#FFEEC8]">
                        {item.category}
                      </span>
                      <span className="truncate text-sm font-medium text-[#FFFBF2]">
                        {item.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#A6A299]">
                      {item.subtitle}
                    </p>
                  </div>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      isSelected ? 'translate-x-0.5 text-[#FFEEC8]' : 'text-[#A6A299]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
          {filteredItems.length === 0 && (
            <li className="px-4 py-6 text-center text-xs text-[#A6A299]">
              Pulsa <span className="font-mono text-[#FFEEC8]">Enter</span> para buscar &ldquo;{query.trim()}&rdquo; en todo el catálogo.
            </li>
          )}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B2A26] bg-[#080807] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#A6A299]">
          <span>↑ ↓ navegar · Enter abrir · Esc cerrar</span>
          <span className="text-[#FFEEC8]">{catalogItems.length} rutas y sectores · Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
