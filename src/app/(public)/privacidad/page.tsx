import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/privacidad',
    title: 'Política de Privacidad RGPD en España | Productora EAR',
    description:
      'Política de Privacidad RGPD en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.',
  }),
  title: 'Política de Privacidad RGPD en España | Productora EAR',
  description:
    'Política de Privacidad RGPD en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.',
  alternates: {
    canonical: 'https://www.productoraear.com/privacidad',
  },
};

export default function PrivacidadPage() {
  return (
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#262A2D]">
      <SpectorNavbar />
      <main className="mx-auto max-w-[1040px] px-6 lg:px-10 py-16 lg:py-24 space-y-8">
        <header className="border-b border-black/10 pb-8 space-y-3">
          <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
            Documentación Legal · RGPD
          </p>
          <h1 className="text-[40px] sm:text-[64px] lg:text-[84px] font-normal leading-[1.0] tracking-[-0.05em] text-[#262A2D]">
            Política de Privacidad
          </h1>
        </header>

        <div className="space-y-4 text-[18px] leading-[1.55] text-[#262A2D]/80 max-w-3xl">
          <p>
            En Productora EAR, nos comprometemos a proteger la información personal que compartes con nosotros.
          </p>
          <p>
            Esta página describe de forma general cómo recopilamos, usamos y protegemos tus datos en EAR OS v2.
          </p>
          <p className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#262A2D]/60 pt-4">
            Última actualización: 2026.
          </p>
        </div>
      </main>
      <SpectorFooter sourceRoute="/privacidad" />
    </div>
  );
}
