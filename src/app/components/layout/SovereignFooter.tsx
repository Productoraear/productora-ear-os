'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Phone } from 'lucide-react';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export default function SovereignFooter() {
  const pathname = usePathname();
  if (
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/panel') ||
    pathname?.startsWith('/portal') ||
    pathname?.startsWith('/despeinadas')
  ) {
    return null;
  }

  if (
    pathname?.startsWith('/mariachis') ||
    pathname?.startsWith('/bodas') ||
    pathname?.startsWith('/servicios') ||
    pathname?.startsWith('/proveedores') ||
    pathname?.startsWith('/artistas')
  ) {
    return <SpectorFooter sourceRoute={pathname} />;
  }

  // Las rutas públicas que ya renderizan <SpectorFooter /> no duplican <footer>.
  const hasSpectorFooter =
    pathname === '/' ||
    pathname?.startsWith('/nosotros') ||
    pathname?.startsWith('/contacto') ||
    pathname?.startsWith('/presupuesto') ||
    pathname?.startsWith('/reservar') ||
    pathname?.startsWith('/empresarios') ||
    pathname?.startsWith('/mi-evento') ||
    pathname?.startsWith('/seating-planner') ||
    pathname?.startsWith('/mapa-web') ||
    pathname?.startsWith('/lab') ||
    pathname?.startsWith('/b2g') ||
    pathname?.startsWith('/ayuntamientos') ||
    pathname?.startsWith('/vimume') ||
    pathname?.startsWith('/aviso-legal') ||
    pathname?.startsWith('/privacidad') ||
    pathname?.startsWith('/cookies');

  if (hasSpectorFooter) {
    return null;
  }

  const isInstitutionalOrHealth = Boolean(
    pathname?.startsWith('/b2g') ||
      pathname?.startsWith('/ayuntamientos') ||
      pathname?.startsWith('/vimume'),
  );

  const isCompactFunnel = Boolean(
    pathname?.startsWith('/reservar') || pathname?.startsWith('/presupuesto')
  );

  if (isCompactFunnel) {
    return (
      <footer className="w-full max-w-full overflow-x-hidden border-t border-white/10 bg-[#080807] pt-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8 text-[#F4F1EA]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 text-xs text-[#BDBAB3] sm:flex-row sm:items-center sm:px-8">
          <span>
            Productora EAR · Creemos en los eventos bien hechos: personas reales, cifras claras y memoria que perdura.
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
            <Link href="/confianza" className="hover:text-[#FFEEC8] transition-colors">
              Registro de Pruebas
            </Link>
            <Link href="/aviso-legal" className="hover:text-[#F4F1EA] transition-colors">
              Aviso Legal
            </Link>
            <a href="tel:+34693693048" className="text-[#FFEEC8] hover:text-[#FFEEC8]">
              +34 693 693 048
            </a>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="w-full max-w-full overflow-x-hidden border-t border-white/10 bg-[#080807] pt-12 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-12 text-[#F4F1EA]">
      <div className="mx-auto max-w-7xl px-6 sm:px-8 space-y-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[1.5fr_1fr_1fr_1fr] border-b border-white/10 pb-10">
          {/* Bloque Editorial Único */}
          <div className="space-y-4 min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#FFEEC8]/60 font-mono text-[10px] font-semibold text-[#FFEEC8]">
                EAR
              </span>
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-[#F4F1EA]">
                PRODUCTORA EAR
              </span>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#BDBAB3]">
              {isInstitutionalOrHealth
                ? 'Organización, dirección técnica y producción cultural para ayuntamientos, instituciones públicas y programas sociales en toda España.'
                : 'Organización, dirección técnica y contratación directa para bodas, eventos corporativos, galas privadas y ayuntamientos en toda España.'}
            </p>
            <a
              href="tel:+34693693048"
              className="inline-flex items-center gap-2 rounded-[2px] border border-white/15 px-3.5 py-2 font-mono text-xs text-[#FFEEC8] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
            >
              <Phone strokeWidth={1.5} className="h-3.5 w-3.5 text-[#FFEEC8]" />
              <span>+34 693 693 048</span>
            </a>
          </div>

          {/* Columna 1 */}
          <div className="space-y-3 text-xs">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FFEEC8]">
              Explorar
            </p>
            <ul className="space-y-2 text-[#BDBAB3]">
              <li>
                <Link href="/proveedores" className="hover:text-[#F4F1EA] transition-colors">
                  Proveedores
                </Link>
              </li>
              <li>
                <Link href="/presupuesto" className="hover:text-[#F4F1EA] transition-colors">
                  Presupuesto
                </Link>
              </li>
              <li>
                <Link href="/seating-planner" className="hover:text-[#F4F1EA] transition-colors">
                  Mesas
                </Link>
              </li>
            </ul>
          </div>

          {/* Columna 2 */}
          <div className="space-y-3 text-xs">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FFEEC8]">
              Verticales
            </p>
            <ul className="space-y-2 text-[#BDBAB3]">
              {!isInstitutionalOrHealth && (
                <li>
                  <Link href="/bodas" className="hover:text-[#F4F1EA] transition-colors">
                    Bodas
                  </Link>
                </li>
              )}
              <li>
                <Link href="/mariachis" className="hover:text-[#F4F1EA] transition-colors">
                  Mariachis y Música
                </Link>
              </li>
              <li>
                <Link href="/b2g" className="hover:text-[#F4F1EA] transition-colors">
                  Ayuntamientos B2G
                </Link>
              </li>
              <li>
                <Link href="/vimume" className="hover:text-[#F4F1EA] transition-colors">
                  VIMUME
                </Link>
              </li>
            </ul>
          </div>

          {/* Columna 3 */}
          <div className="space-y-3 text-xs">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FFEEC8]">
              Profesionales y Legal
            </p>
            <ul className="space-y-2 text-[#BDBAB3]">
              <li>
                <Link href="/alianzas" className="hover:text-[#F4F1EA] transition-colors">
                  Alianzas y Fincas
                </Link>
              </li>
              <li>
                <Link href="/reclamar-perfil" className="hover:text-[#F4F1EA] transition-colors">
                  Reclamar Perfil
                </Link>
              </li>
              <li>
                <Link href="/confianza" className="hover:text-[#F4F1EA] transition-colors">
                  Registro de Pruebas
                </Link>
              </li>
              <li>
                <Link href="/aviso-legal" className="hover:text-[#F4F1EA] transition-colors">
                  Aviso Legal y Privacidad
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-[#A6A299]">
          <p className="text-[#BDBAB3]">
            Productora EAR · Creemos en los eventos bien hechos: personas reales, cifras claras y memoria que perdura.
          </p>
          <span className="font-mono text-[11px]">
            © {new Date().getFullYear()} Productora EAR
          </span>
        </div>
      </div>
    </footer>
  );
}
