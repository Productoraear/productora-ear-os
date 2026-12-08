import React from 'react';
import type { Metadata } from 'next';
import HomeVerticalsCinematic from '@/components/home/HomeVerticalsCinematic';
import SovereignScrollytellingStage from '@/components/spatial/SovereignScrollytellingStage';
import { listHomeActs } from '@/lib/home-acts/home-acts-store';

export const metadata: Metadata = {
  title: 'Productora EAR · Distribuidor Soberano de Eventos | EAR OS',
  description:
    'Distribuidor nacional de contratación directa en las 52 provincias de España: Fincas, Caseríos y Asadores Homologados, Roster Artístico S-Class (Edwin Agudelo y agrupaciones de gala) e Ingeniería Acústica & Alquiler de Sonido Line Array.',
  alternates: {
    canonical: 'https://productoraear.com',
  },
  openGraph: {
    title: 'Productora EAR · Distribuidor Soberano de Contratación Directa (52 Provincias)',
    description:
      'Gastronomía y Fincas Homologadas en toda España, Música en Directo (Edwin Agudelo) y Sonorización Profesional Line Array sin intermediarios.',
    url: 'https://productoraear.com',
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
  const snapshot = await listHomeActs();
  const activeActs = snapshot.acts.filter((act) => act.isActive);
  const acts = activeActs.length > 0 ? activeActs : snapshot.acts;

  return (
    <main className="pt-24 relative w-full max-w-full overflow-x-clip bg-[#030305] font-sans text-[#f4f4f5] selection:bg-[#ecb613] selection:text-[#040407]">
      <HomeVerticalsCinematic acts={acts} mode={snapshot.mode} />
      <SovereignScrollytellingStage />
    </main>
  );
}

