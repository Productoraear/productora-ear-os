'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Briefcase, HeartHandshake, Landmark } from 'lucide-react';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  DEPOSITO_STRIPE_EUR,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

interface DoorDefinition {
  readonly id: string;
  readonly index: string;
  readonly badge: string;
  readonly title: string;
  readonly description: string;
  readonly primaryHref: string;
  readonly primaryLabel: string;
  readonly quickLinks: ReadonlyArray<{ readonly label: string; readonly href: string }>;
  readonly icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  readonly tone: 'light' | 'muted' | 'accent';
}

const FMT_EUR = new Intl.NumberFormat('es-ES');

export function SovereignThreeDoorsDistributor(): React.JSX.Element {
  const artistPct = Math.round(SPLIT_SOBERANO.artista * 100);
  const vimumePct = Math.round(SPLIT_SOBERANO.vimume * 100);

  const doors: readonly DoorDefinition[] = [
    {
      id: 'door-evento',
      index: '01',
      badge: 'Particulares & Empresas',
      title: 'Organizo un Evento',
      description: `Bodas, celebraciones privadas y galas corporativas desde ${TARIFA_BASE_SOLISTA_EUR} € con presupuesto cerrado y fianza de ${DEPOSITO_STRIPE_EUR} € deducible.`,
      primaryHref: '/presupuesto',
      primaryLabel: 'Calcular mi presupuesto',
      quickLinks: [
        { label: 'Bodas', href: '/bodas' },
        { label: 'Servicios', href: '/servicios' },
        { label: 'Mariachis', href: '/mariachis/madrid' },
        { label: 'Empresas', href: '/empresarios' },
      ],
      icon: HeartHandshake,
      tone: 'light',
    },
    {
      id: 'door-proveedor',
      index: '02',
      badge: 'Red Profesional',
      title: 'Soy Proveedor o Artista',
      description: `Activa tu escaparate, recibe encargos filtrados y gestiona tu calendario desde tu panel. ${artistPct} % directo para el profesional.`,
      primaryHref: '/reclamar-perfil',
      primaryLabel: 'Activar mi perfil',
      quickLinks: [
        { label: 'Artistas', href: '/artistas' },
        { label: 'Catálogo', href: '/proveedores' },
        { label: 'Entrar / Panel', href: '/login' },
      ],
      icon: Briefcase,
      tone: 'muted',
    },
    {
      id: 'door-b2g',
      index: '03',
      badge: 'Sector Público · B2G',
      title: 'Soy Ayuntamiento · B2G',
      description: `Programación cultural, fiestas patronales, alumbrado navideño y sesiones VIMUME (${vimumePct} % impacto social) bajo contrato menor (< ${FMT_EUR.format(AJUSTE_PREVENTIVO_B2G_EUR)} €).`,
      primaryHref: '/b2g',
      primaryLabel: 'Acceder al área institucional',
      quickLinks: [
        { label: 'Ayuntamientos', href: '/ayuntamientos' },
        { label: 'VIMUME', href: '/vimume' },
        { label: 'Luces Navidad', href: '/arsenal/luces-navidad' },
      ],
      icon: Landmark,
      tone: 'accent',
    },
  ];

  return (
    <section
      aria-label="Accesos principales por perfil"
      data-three-doors="true"
      className="w-full"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {doors.map((door) => {
          const Icon = door.icon;
          const cardClass =
            door.tone === 'accent'
              ? 'border-[#050609] bg-[#050609] text-[#F2F2F2]'
              : door.tone === 'muted'
                ? 'border-black/12 bg-[#F9F9F9] text-[#050609]'
                : 'border-black/12 bg-[#FFFFFF] text-[#050609]';

          return (
            <article
              key={door.id}
              data-door-id={door.id}
              className={`flex h-full flex-col justify-between rounded-[2px] border p-6 transition-colors duration-200 hover:border-[#E5412D] ${cardClass}`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="spector-mono text-xs text-[#E5412D]">{door.index} /</span>
                  <span
                    className={`spector-mono inline-flex items-center gap-1.5 rounded-[2px] px-2 py-1 text-[10px] uppercase tracking-[0.06em] ${
                      door.tone === 'accent'
                        ? 'border border-[#FFEEC8]/30 bg-[#FFEEC8]/10 text-[#FFEEC8]'
                        : 'border border-black/10 bg-[#FFFFFF] text-[#050609]/70'
                    }`}
                  >
                    <Icon className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                    <span>{door.badge}</span>
                  </span>
                </div>

                <div className="space-y-2">
                  <h2
                    className={`text-2xl font-semibold tracking-[-0.03em] leading-tight ${
                      door.tone === 'accent' ? 'text-[#FFFFFF]' : 'text-[#050609]'
                    }`}
                  >
                    {door.title}
                  </h2>
                  <p
                    className={`text-sm leading-relaxed ${
                      door.tone === 'accent' ? 'text-[#ADADAD]' : 'text-[#050609]/75'
                    }`}
                  >
                    {door.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {door.quickLinks.map((ql) => (
                    <Link
                      key={ql.href}
                      href={ql.href}
                      className={`spector-mono rounded-[2px] border px-2 py-1 text-[10px] uppercase tracking-[0.05em] transition-colors ${
                        door.tone === 'accent'
                          ? 'border-white/15 text-[#F2F2F2]/85 hover:border-[#FFEEC8] hover:text-[#FFEEC8]'
                          : 'border-black/12 text-[#050609]/75 hover:border-[#E5412D] hover:text-[#E5412D]'
                      }`}
                    >
                      {ql.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-current/10">
                <Link
                  href={door.primaryHref}
                  className={`spector-mono inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[2px] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.06em] transition-colors ${
                    door.tone === 'accent'
                      ? 'bg-[#E5412D] text-[#FFFFFF] hover:bg-[#c83523]'
                      : 'bg-[#050609] text-[#FFFFFF] hover:bg-[#E5412D]'
                  }`}
                >
                  <span>{door.primaryLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
