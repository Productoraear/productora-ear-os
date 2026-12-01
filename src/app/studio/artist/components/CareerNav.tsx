'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Signal } from 'lucide-react';

import { CAREER_NAV_ITEMS, CONNECTIONS_HUB } from '@/lib/career/departments';

/** Opción del selector multi-artista (manager). `label` ya es legible. */
export interface NavArtistOption {
  readonly id: string;
  readonly label: string;
}

export interface CareerNavProps {
  readonly artists: readonly NavArtistOption[];
  readonly activeArtistId: string;
}

/**
 * Navegación del shell Career OS (W53_T14).
 *
 * - Renderiza el SSOT de departamentos (`departments.ts`): ninguna etiqueta,
 *   icono o ruta se inventa aquí.
 * - Los departamentos `pending` se pintan como elemento NO navegable con píldora
 *   "Próximamente": cero clics muertos (INV-09) y cero 404 (done_when de T14).
 * - Selector de artista persistido en cookie `career_artist_id` (1 año, SameSite
 *   Lax). Al cambiar se recarga el shell para que el server lea la nueva cookie.
 */
export default function CareerNav({ artists, activeArtistId }: CareerNavProps) {
  const pathname = usePathname();

  function isActive(href: string): boolean {
    if (href === '/studio/artist') return pathname === '/studio/artist';
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function onSelectArtist(artistId: string): void {
    document.cookie = `career_artist_id=${encodeURIComponent(artistId)}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  }

  return (
    <nav className="space-y-6" aria-label="Departamentos del Career OS">
      {/* Hub de conexiones: siempre visible y navegable. */}
      <div className="space-y-1">
        <NavLink item={CONNECTIONS_HUB} active={isActive(CONNECTIONS_HUB.href)} />
      </div>

      {/* Selector de artista (manager multi-artista). */}
      <div className="pt-1 space-y-2">
        <span className="text-[9px] font-black uppercase tracking-[0.35em] text-white/25">
          Artista en sesión
        </span>
        <div className="relative">
          <select
            value={activeArtistId}
            disabled={artists.length === 0}
            onChange={(event) => onSelectArtist(event.target.value)}
            aria-label="Seleccionar artista"
            className="w-full appearance-none rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 pr-10 text-xs font-bold text-white outline-none transition-colors hover:border-white/20 focus:border-[#ecb613] disabled:opacity-50"
          >
            {artists.length === 0 ? (
              <option value="">Sin artistas disponibles</option>
            ) : (
              artists.map((artist) => (
                <option key={artist.id} value={artist.id}>
                  {artist.label}
                </option>
              ))
            )}
          </select>
          <ChevronDown
            size={14}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/30"
            aria-hidden="true"
          />
        </div>
        {artists.length === 0 && (
          <p className="text-[9px] leading-relaxed text-white/25">
            No se pudo leer la lista de artistas. Revisa la conexión con la base
            de datos.
          </p>
        )}
      </div>

      {/* Los 12 departamentos canónicos. */}
      <div className="space-y-1">
        <span className="text-[9px] font-black uppercase tracking-[0.35em] text-white/25">
          Departamentos
        </span>
        {CAREER_NAV_ITEMS.map((item) =>
          item.buildStatus === 'live' ? (
            <NavLink key={item.id} item={item} active={isActive(item.href)} />
          ) : (
            <PendingNavRow key={item.id} item={item} />
          ),
        )}
      </div>

      {/* Firma del estado del shell: símbolo inerte, no un botón. */}
      <div className="flex items-center gap-2 px-1 pt-1">
        <Signal size={12} className="text-[#ecb613]" aria-hidden="true" />
        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-white/20">
          Career OS Shell
        </span>
      </div>
    </nav>
  );
}

function NavLink({
  item,
  active,
}: {
  item: { readonly href: string; readonly label: string; readonly icon: NavIcon };
  active: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`group flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[11px] font-black uppercase tracking-wider transition-all ${
        active
          ? 'border-[#ecb613]/40 bg-[#ecb613]/10 text-[#ecb613]'
          : 'border-transparent text-white/40 hover:bg-white/[0.04] hover:text-white'
      }`}
    >
      <Icon
        size={16}
        className={active ? 'text-[#ecb613]' : 'text-white/30 group-hover:text-[#ecb613]'}
        aria-hidden="true"
      />
      <span>{item.label}</span>
    </Link>
  );
}

/** Fila de departamento aún no construido: visible pero NO navegable (INV-09). */
function PendingNavRow({
  item,
}: {
  item: { readonly label: string; readonly icon: NavIcon };
}) {
  const Icon = item.icon;
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-transparent px-3.5 py-2.5 opacity-60">
      <span className="flex items-center gap-3 text-[11px] font-black uppercase tracking-wider text-white/35">
        <Icon size={16} className="text-white/25" aria-hidden="true" />
        <span>{item.label}</span>
      </span>
      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-white/30">
        Próximamente
      </span>
    </div>
  );
}

type NavIcon = (props: { readonly size?: number; readonly className?: string }) => ReactNode;
