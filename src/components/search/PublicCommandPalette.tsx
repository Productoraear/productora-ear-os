'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, Search, X } from 'lucide-react';
import { getXmindServicesCatalog } from '@/lib/catalog/xmind-services-index';

export interface PaletteItem {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly category: string;
  readonly href: string;
}

export const CORE_SEARCH_CATEGORIES: readonly PaletteItem[] = [
  {
    id: 'cat-musica',
    label: 'Música en Vivo y Mariachis',
    subtitle: 'Edwin Agudelo, mariachis de gala, grupos y solistas verificados',
    category: 'CATEGORÍA',
    href: '/proveedores?categoria=Musica',
  },
  {
    id: 'cat-fincas',
    label: 'Fincas y Espacios',
    subtitle: 'Fincas, masías, hoteles y salones con aforo real en 52 provincias',
    category: 'CATEGORÍA',
    href: '/proveedores?categoria=Espacios',
  },
  {
    id: 'cat-catering',
    label: 'Catering de Autor',
    subtitle: 'Gastronomía para bodas, banquetes y eventos de empresa',
    category: 'CATEGORÍA',
    href: '/proveedores?categoria=Catering',
  },
  {
    id: 'cat-sonido',
    label: 'Sonido e Iluminación',
    subtitle: 'Equipos Bose, microfonía Shure y producción técnica AV',
    category: 'CATEGORÍA',
    href: '/servicios',
  },
  {
    id: 'cat-b2b',
    label: 'Eventos Corporativos B2B',
    subtitle: 'Convenciones, galas, ferias y briefings para empresas',
    category: 'CATEGORÍA',
    href: '/empresarios',
  },
  {
    id: 'cat-b2g',
    label: 'Ayuntamientos B2G y VIMUME',
    subtitle: 'Contratos menores Art. 118 LCSP, FACe/DIR3 e impacto social',
    category: 'CATEGORÍA',
    href: '/b2g',
  },
];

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
      category: 'VERTICAL',
      href: `/proveedores?categoria=${encodeURIComponent(div.directoryCategory)}`,
    }));
    return [...CORE_SEARCH_CATEGORIES, ...QUICK_ROUTES, ...xmindItems];
  }, []);

  const filteredItems = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalogItems.slice(0, 12);
    return catalogItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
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
      className="fixed inset-0 z-[100] flex items-start justify-center bg-[#080807]/85 px-4 pt-[12vh] backdrop-blur-sm"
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
            placeholder="Buscar servicio, artista, finca o provincia..."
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
          <span className="text-[#FFEEC8]">Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
}
