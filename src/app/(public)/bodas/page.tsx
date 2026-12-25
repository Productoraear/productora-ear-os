'use client';

import React from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Crown,
  Music,
  Wine,
  Mic2,
  Palette,
  Disc,
  ArrowRight,
  Calendar,
  Star,
  Building2,
  BadgeCheck,
  Armchair,
} from 'lucide-react';
import { CENTRALITA } from '@/lib/phone-constants';
import { LocalBusinessSchema } from '@/app/components/seo/LocalBusinessSchema';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';

const HERO_WEDDING_IMAGE = '/images/banana/finca_luxury_gala.jpg';

interface WeddingBlock {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  ctaText: string;
  ctaHref: string;
}

const weddingBlocks: WeddingBlock[] = [
  {
    id: 'musica-directo',
    title: 'Música en directo y mariachi',
    description: 'Solista desde 350 € o mariachi de gala para ceremonia, cóctel y sorpresa.',
    icon: <Music className="w-5 h-5 text-[#FFEEC8]" />,
    ctaText: 'Ver música',
    ctaHref: '/mariachis',
  },
  {
    id: 'catering-gourmet',
    title: 'Fincas y catering de autor',
    description: 'Espacios verificados con cocina propia y menús cerrados sin sorpresas.',
    icon: <Wine className="w-5 h-5 text-[#FFEEC8]" />,
    ctaText: 'Ver catering',
    ctaHref: '/proveedores?categoria=catering',
  },
  {
    id: 'wedding-planners',
    title: 'Coordinación y planners',
    description: 'Dirección integral de tiempos, montaje y logística para disfrutar sin estrés.',
    icon: <Crown className="w-5 h-5 text-[#FFEEC8]" />,
    ctaText: 'Ver planners',
    ctaHref: '/proveedores?categoria=wedding-planners',
  },
  {
    id: 'dj-sound-design',
    title: 'DJ y sonido calibrado',
    description: 'Equipos Bose, microfonía profesional e iluminación adaptada a cada finca.',
    icon: <Disc className="w-5 h-5 text-[#FFEEC8]" />,
    ctaText: 'Ver sonido',
    ctaHref: '/proveedores?categoria=dj-sonido',
  },
  {
    id: 'maestros-ceremonia',
    title: 'Maestros de ceremonia',
    description: 'Guion personalizado y dirección vocal para una ceremonia emotiva.',
    icon: <Mic2 className="w-5 h-5 text-[#FFEEC8]" />,
    ctaText: 'Ver ceremonias',
    ctaHref: '/proveedores?categoria=maestros-de-ceremonia',
  },
  {
    id: 'diseno-espacios',
    title: 'Escenografía y protocolo Plan B',
    description: 'Decoración floral, iluminación arquitectónica y respaldo técnico ante imprevistos.',
    icon: <Palette className="w-5 h-5 text-[#FFEEC8]" />,
    ctaText: 'Ver decoración',
    ctaHref: '/proveedores?categoria=decoracion',
  },
];

const topProvincesBanquetes = [
  { name: 'Madrid', count: '419 banquetes', slug: 'madrid' },
  { name: 'Barcelona', count: '524 banquetes', slug: 'barcelona' },
  { name: 'Valencia', count: '235 banquetes', slug: 'valencia' },
  { name: 'Sevilla', count: '237 banquetes', slug: 'sevilla' },
  { name: 'Málaga', count: '290 banquetes', slug: 'malaga' },
  { name: 'Toledo', count: '185 banquetes', slug: 'toledo' },
  { name: 'Alicante', count: '289 banquetes', slug: 'alicante' },
  { name: 'Cádiz', count: '227 banquetes', slug: 'cadiz' },
];

export default function BodasPage() {
  return (
    <main className="min-h-screen bg-[#080807] text-[#FFFBF2] pt-24 pb-24 px-4 md:px-8 font-sans overflow-x-hidden">
      <div className="max-w-[1440px] mx-auto px-2 md:px-10 space-y-14">
        {/* 1. HERO NUPCIAL CLARO Y DIRECTO */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-[#FFEEC8]">
              Bodas y celebraciones · Toda España
            </p>
            <h1 className="font-serif text-[clamp(38px,5.2vw,72px)] leading-[1.02] tracking-[-0.02em] text-[#FFFBF2]">
              Música en directo y producción de <em className="italic text-[#FFEEC8]">boda</em> con precio cerrado
            </h1>
            <p className="font-sans text-[#C9C4B8] text-base sm:text-lg max-w-xl leading-[1.6]">
              Solista desde <strong className="text-[#FFEEC8]">350 €</strong> (100 km incluidos), mariachis de gala, sonido profesional y red verificada de fincas y catering con señal deducible de <strong className="text-[#FFFBF2]">100 €</strong>.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/presupuesto?rol=boda"
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-6 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] hover:bg-[#FFFBF2] transition-colors"
              >
                <Calendar size={15} aria-hidden="true" />
                Calcular presupuesto de boda
              </Link>
              <a
                href={CENTRALITA.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/25 px-5 py-3.5 font-mono text-xs uppercase tracking-[0.12em] text-[#FFFBF2] hover:border-[#FFEEC8] transition-colors"
              >
                Hablar por WhatsApp
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 border-t border-white/10 font-mono text-[11px] text-[#BDBAB3]">
              <span className="inline-flex items-center gap-1.5">
                <Star size={13} className="fill-[#FFEEC8] text-[#FFEEC8]" aria-hidden="true" /> 5.0 reseñas reales
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck size={14} className="text-[#FFEEC8]" aria-hidden="true" /> Señal 100 % deducible
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#FFEEC8]" aria-hidden="true" /> Plan B técnico incluido
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative aspect-[4/5] max-h-[460px] w-full overflow-hidden rounded-[2px] border border-white/15">
              <img
                src={HERO_WEDDING_IMAGE}
                alt="Edwin Agudelo cantando en directo a los novios durante su enlace"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080807] via-transparent to-transparent" />
              <p className="absolute bottom-4 left-4 right-4 font-mono text-xs uppercase tracking-wider text-[#FFEEC8]">
                Edwin Agudelo · Banda sonora en directo
              </p>
            </div>
          </div>
        </section>

        {/* 2. LOS 6 SERVICIOS CLAVE PARA VUESTRA BODA */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
            <h2 className="font-serif text-3xl text-[#FFFBF2]">
              Todo lo que necesitáis, coordinado en un solo lugar
            </h2>
            <Link
              href="/seating-planner"
              className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#FFEEC8] hover:text-[#FFFBF2]"
            >
              <Armchair size={14} aria-hidden="true" />
              Organizar mesas de invitados
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {weddingBlocks.map((block) => (
              <Link
                key={block.id}
                href={block.ctaHref}
                className="group flex flex-col justify-between rounded-[2px] border border-white/10 bg-[#11110F] p-5 hover:border-[#FFEEC8]/60 transition-colors"
              >
                <div className="space-y-3">
                  <div className="inline-flex p-2.5 rounded-[2px] bg-[#FFEEC8]/10 border border-[#FFEEC8]/25">
                    {block.icon}
                  </div>
                  <h3 className="font-serif text-xl text-[#FFFBF2] group-hover:text-[#FFEEC8] transition-colors">
                    {block.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#C9C4B8]">{block.description}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
                  {block.ctaText}
                  <ArrowRight size={13} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 3. DIRECTORIO POR PROVINCIA Y GARANTÍAS (COLAPSABLE SIN ANIDAR DETAILS) */}
        <details className="rounded-[2px] border border-white/10 bg-[#11110F] p-6">
          <summary className="cursor-pointer font-mono text-xs uppercase tracking-[0.16em] text-[#FFEEC8] select-none">
            Explorar espacios por provincia, garantías y preguntas frecuentes
          </summary>
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {topProvincesBanquetes.map((prov) => (
                <Link
                  key={prov.slug}
                  href={`/fincas/p/${prov.slug}`}
                  className="p-4 rounded-xl bg-[#080807] border border-white/10 hover:border-[#FFEEC8] transition-colors flex items-center justify-between"
                >
                  <div>
                    <p className="font-semibold text-sm text-white">{prov.name}</p>
                    <p className="text-[11px] text-[#A6A299]">{prov.count}</p>
                  </div>
                  <Building2 size={15} className="text-[#FFEEC8]" aria-hidden="true" />
                </Link>
              ))}
            </div>
            <BeliefLadderBand vertical="boda" />
            <div className="grid gap-3 md:grid-cols-2 text-xs text-[#C9C4B8]">
              <div className="rounded-xl border border-white/10 bg-[#080807] p-4 space-y-1">
                <p className="font-semibold text-[#FFFBF2]">¿Qué incluye la señal de 100 €?</p>
                <p>Bloquea la fecha por contrato y se descuenta íntegramente del importe final del evento.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#080807] p-4 space-y-1">
                <p className="font-semibold text-[#FFFBF2]">¿Qué ocurre ante imprevistos técnicos?</p>
                <p>Incluimos respaldo de sonido, equipo propio y protocolo de sustitución equivalente sin sobrecoste.</p>
              </div>
            </div>
          </div>
        </details>

        <LocalBusinessSchema
          city="España"
          serviceName="Bodas y Celebraciones"
          canonicalPath="/bodas"
        />
      </div>
    </main>
  );
}
