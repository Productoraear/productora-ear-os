import React from 'react';
import type { Metadata } from 'next';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorHero } from '@/components/spector/SpectorHero';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorClients3D } from '@/components/spector/SpectorClients3D';
import { SpectorProcess0123 } from '@/components/spector/SpectorProcess0123';
import { SpectorTeam } from '@/components/spector/SpectorTeam';
import { SpectorClientStory } from '@/components/spector/SpectorClientStory';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/nosotros',
    title: 'Nosotros | Productora EAR',
    description:
      'Productora independiente de música en directo, sonido profesional y red verificada en las 52 provincias de España. Cifras reales y equipo directo.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/nosotros',
  },
};

export default async function NosotrosPage(): Promise<React.JSX.Element> {
  const showcase = await getPublicEditorialShowcase();
  const primaryStory = showcase.caseStudies[0] ?? null;

  return (
    <div className="spector-root pt-24 w-full max-w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/nosotros" />
      <SpectorHero variant="about" />

      <section className="w-full bg-[#FFFFFF] text-[#262A2D] py-20 lg:py-24">
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5">
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
              Desde 2016 · España
            </p>
          </div>
          <div className="lg:col-span-7 space-y-5">
            <p className="text-[24px] sm:text-[32px] leading-[1.2] tracking-[-0.04em] text-[#262A2D]">
              Eliminamos la incertidumbre de organizar eventos en directo con tarifas transparentes por escrito, sonido propio y una red de proveedores reales en todo el país.
            </p>
            <p className="text-[18px] leading-[1.4] tracking-[-0.02em] text-[#262A2D]/75">
              Cada proyecto se coordina directamente desde nuestra Centralita ({showcase.centralitaPhone}) sin intermediarios opacos ni presupuestos inflados.
            </p>
          </div>
        </div>
      </section>

      <SpectorOdometer
        metrics={showcase.metrics.map((m) => ({
          key: m.key,
          label: m.label,
          value: m.value,
          suffix: m.suffix,
        }))}
      />

      <SpectorClients3D />

      <SpectorProcess0123 />

      <SpectorTeam
        members={showcase.teamMembers.map((tm) => ({
          id: tm.id,
          name: tm.name,
          roleLabel: tm.roleLabel,
          bio: tm.bio,
          isFeaturedContact: tm.isFeaturedContact,
        }))}
      />

      <SpectorClientStory caseStudy={primaryStory} />

      <SpectorFooter sourceRoute="/nosotros" />
    </div>
  );
}
