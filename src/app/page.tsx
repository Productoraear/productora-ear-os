import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import Link from 'next/link';
import HomeVerticalsCinematic from '@/components/home/HomeVerticalsCinematic';
import { VarenoFeaturedShowcase } from '@/components/home/VarenoFeaturedShowcase';
import { GpuParallaxLayer, SovereignTabularCounter } from '@/components/ui/SovereignMotionPrimitives';
import { ScrollTelemetryRuler } from '@/components/ui/ViewfinderPrimitives';
import { getVarenoEditorialConfig } from '@/lib/config/vareno-editorial-config';
import {
  PROVIDERS_GRAND_TOTAL,
  PROVIDERS_WITH_VERIFIED_GEO,
} from '@/lib/constants/providers-manifest';
import { ArrowRight, MapPin, ShieldCheck, Music, Truck } from 'lucide-react';
import {
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_KM_EXENTOS,
} from '@/lib/constants/ear-os-ssot';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import { listHomeActs } from '@/lib/home-acts/home-acts-store';

export const metadata: Metadata = {
  title: 'Productora EAR · Bodas, Eventos y Música en 52 Provincias',
  description:
    'Plataforma de contratación directa en 52 provincias de España: fincas verificadas, música en directo con Edwin Agudelo y producción técnica integral con fianza protegida.',
  alternates: {
    canonical: 'https://www.productoraear.com',
  },
  openGraph: {
    title: 'Productora EAR · Bodas, Eventos y Música en 52 Provincias',
    description:
      'Gastronomía y fincas verificadas en toda España, música en directo (Edwin Agudelo) y sonido profesional con presupuesto cerrado.',
    url: 'https://www.productoraear.com',
    siteName: 'Productora EAR',
    locale: 'es_ES',
    type: 'website',
  },
};

// ISR 5 min: la Home queda cacheable pero el `revalidatePath('/')` del cockpit
// (DIRECTIVA CEO §1.2) la refresca al instante tras cada guardado.
export const revalidate = 300;

/**
 * ════════════════════════════════════════════════════════════════════════════
 * HOME ULTRA-LIMPIA · SOLO LOS 7 ACCESOS, SIN MENÚ Y SIN «ACTO»
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA P0 (CEO Edwin Agudelo):
 *   · La Home `/` renderiza ÚNICAMENTE los 7 accesos canónicos y un pie mínimo.
 *   · PROHIBIDO el menú/navbar/hamburguesa/drawer y la palabra «Acto» en `/`.
 *   · Los 7 accesos son las 7 verticales productivas, cada una con su portal
 *     canónico `/universo/<vertical>` (certificado en `CERTIFIED_PRODUCTION_ROUTES`).
 *
 * ARQUITECTURA: Server Component shell (MRAH). `HomeSevenAccesses` es un
 * Server Component puro (cero `'use client'`), por lo que la Home se sirve
 * íntegra en SSR con CLS 0.000 y sin hidratar menús.
 *
 * El menú global (`SovereignNavbar`, `SovereignMobileHUD`) se auto-excluye de
 * `/` (ver los guards `pathname === '/'` en cada componente), de modo que la
 * Home queda limpia sin tocar el resto de rutas públicas.
 * ════════════════════════════════════════════════════════════════════════════
 */
export default async function Home(): Promise<React.JSX.Element> {
  const [snapshot, varenoConfig] = await Promise.all([
    listHomeActs(),
    Promise.resolve(getVarenoEditorialConfig()),
  ]);
  const activeActs = snapshot.acts.filter((act) => act.isActive);
  const acts = activeActs.length > 0 ? activeActs : snapshot.acts;
  const totalProvinces = Object.keys(PROVINCIAS_52_GRAPH).length;
  const heroVideoExists = fs.existsSync(
    path.join(process.cwd(), 'public', 'videos', 'hero-vareno.mp4')
  );

  return (
    <main className="pt-24 relative w-full max-w-full overflow-x-clip bg-[#030305] font-sans text-[#F4F1EA] selection:bg-[#ecb613] selection:text-[#080807]">
      <ScrollTelemetryRuler
        sectionIds={[
          'hero-principal',
          'seleccion-destacada',
          'verticales-ear',
          'indicadores-ear',
          'accesos-ear',
        ]}
      />
      <VarenoFeaturedShowcase
        config={varenoConfig}
        heroVideoSrc={heroVideoExists ? '/videos/hero-vareno.mp4' : null}
        studioNumbers={{
          totalProviders: PROVIDERS_GRAND_TOTAL,
          verifiedGeoCount: PROVIDERS_WITH_VERIFIED_GEO,
          totalProvinces,
          averageRating: '4.7 / 5',
        }}
      />
      <div id="verticales-ear">
        <HomeVerticalsCinematic acts={acts} mode={snapshot.mode} />
      </div>
      <section
        id="indicadores-ear"
        aria-label="Indicadores operativos"
        className="mx-auto max-w-[1440px] px-[20px] py-10 min-[810px]:px-[48px] min-[1200px]:px-[64px]"
      >
        {varenoConfig.showParallaxJourney ? (
          <GpuParallaxLayer speed={0.04} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[2px] border border-white/10 bg-[#050507] p-4">
              <MapPin strokeWidth={1.5} className="mb-2 h-4 w-4 text-[#ecb613]" aria-hidden="true" />
              <div className="text-2xl font-semibold text-[#F4F1EA]">
                <SovereignTabularCounter value={totalProvinces} />
              </div>
              <p className="mt-1 text-xs text-white/60">Provincias cubiertas</p>
            </div>
            <div className="rounded-[2px] border border-white/10 bg-[#050507] p-4">
              <Music strokeWidth={1.5} className="mb-2 h-4 w-4 text-[#ecb613]" aria-hidden="true" />
              <div className="text-2xl font-semibold text-[#F4F1EA]">
                <SovereignTabularCounter value={TARIFA_BASE_SOLISTA_EUR} suffix=" €" />
              </div>
              <p className="mt-1 text-xs text-white/60">Tarifa base oficial</p>
            </div>
            <div className="rounded-[2px] border border-white/10 bg-[#050507] p-4">
              <ShieldCheck strokeWidth={1.5} className="mb-2 h-4 w-4 text-[#ecb613]" aria-hidden="true" />
              <div className="text-2xl font-semibold text-[#F4F1EA]">
                <SovereignTabularCounter value={DEPOSITO_STRIPE_EUR} suffix=" €" />
              </div>
              <p className="mt-1 text-xs text-white/60">Fianza deducible</p>
            </div>
            <div className="rounded-[2px] border border-white/10 bg-[#050507] p-4">
              <Truck strokeWidth={1.5} className="mb-2 h-4 w-4 text-[#ecb613]" aria-hidden="true" />
              <div className="text-2xl font-semibold text-[#F4F1EA]">
                <SovereignTabularCounter value={LOGISTICA_KM_EXENTOS} suffix=" km" />
              </div>
              <p className="mt-1 text-xs text-white/60">Desplazamiento incluido</p>
            </div>
          </GpuParallaxLayer>
        ) : null}
      </section>
      <section
        id="accesos-ear"
        aria-label="Accesos directos del marketplace"
        className="mx-auto max-w-[1440px] px-[20px] pb-16 min-[810px]:px-[48px] min-[1200px]:px-[64px]"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            href="/proveedores"
            className="group flex items-center justify-between rounded-2xl border border-white/10 bg-[#050507] p-6 transition-colors hover:border-[#ecb613]/50"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-[#ecb613]">
                Directorio Nacional
              </p>
              <h2 className="mt-1 font-serif text-xl text-[#F4F1EA]">
                Explorar Proveedores
              </h2>
            </div>
            <ArrowRight className="h-5 w-5 text-[#ecb613] transition-transform group-hover:translate-x-1" />
          </Link>

          <Link
            href="/presupuesto"
            className="group flex items-center justify-between rounded-2xl border border-[#ecb613]/35 bg-[#0A0A0E] p-6 transition-colors hover:border-[#ecb613]"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-[#ecb613]">
                Planificador Multi-Servicio
              </p>
              <h2 className="mt-1 font-serif text-xl text-[#F4F1EA]">
                Configurar Presupuesto
              </h2>
            </div>
            <ArrowRight className="h-5 w-5 text-[#ecb613] transition-transform group-hover:translate-x-1" />
          </Link>

          <Link
            href="/artistas/edwin-agudelo"
            className="group flex items-center justify-between rounded-2xl border border-white/10 bg-[#050507] p-6 transition-colors hover:border-[#ecb613]/50"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-[#ecb613]">
                Contratación Directa
              </p>
              <h2 className="mt-1 font-serif text-xl text-[#F4F1EA]">
                Edwin Agudelo
              </h2>
            </div>
            <ArrowRight className="h-5 w-5 text-[#ecb613] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </section>
    </main>
  );
}

