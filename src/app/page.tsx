import React from 'react';
import type { Metadata } from 'next';
import { LumenNoiseGrain } from '@/components/lumen/LumenNoiseGrain';
import { HomeVerticalsCinematic } from '@/components/home/HomeVerticalsCinematic';
import { SovereignThreeDoorsDistributor } from '@/components/home/SovereignThreeDoorsDistributor';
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
 * Escaparate Cinematográfico "Champagne & Noche de Gala" sobre base #040407.
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA CEO 2026-12-03 · SCROLL DE VERTICALES SOBERANAS:
 * consume dinámicamente los actos activos del almacén canónico `HomeAct`
 * (PostgreSQL → JSON-SSOT → fallback en memoria, envelope AF-1). Cada pantalla
 * completa es una vertical / gremio (Música, Fincas, Catering, Sonido, Seating
 * CAD, Ecuestre, VIMUME) con su botón portal «Explorar Universo de X ➔».
 * Debajo, el Distribuidor Soberano de 3 Puertas hacia los embudos asistidos.
 * Cero apilamiento vertical mono-proveedor.
 *
 * NOTA DE ARQUITECTURA (sticky): `overflow-x-clip` sustituye a
 * `overflow-x-hidden` porque `overflow-x: hidden` convierte `<main>` en scroll
 * container y anularía el `position: sticky` del stage del túnel.
 * ════════════════════════════════════════════════════════════════════════════
 */
export default async function Home(): Promise<React.JSX.Element> {
  const snapshot = await listHomeActs();
  const activeActs = snapshot.acts.filter((act) => act.isActive);

  return (
    <main
      className="bg-[#040407] relative w-full max-w-full min-h-screen overflow-x-clip pt-24 text-[#f4f4f5] font-sans selection:bg-[#ecb613] selection:text-[#040407] pb-20"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 0%, rgba(236,182,19,0.12) 0%, rgba(4,4,7,0.98) 75%)',
      }}
    >
      <HomeVerticalsCinematic acts={activeActs} mode={snapshot.mode} />
      <LumenNoiseGrain />
      <SovereignThreeDoorsDistributor />
    </main>
  );
}

