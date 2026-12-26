import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/aviso-legal',
    title: 'Aviso Legal Corporativo en España | Productora EAR',
    description:
      'Aviso Legal Corporativo en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.',
  }),
  title: 'Aviso Legal Corporativo en España | Productora EAR',
  description:
    'Aviso Legal Corporativo en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.',
  alternates: {
    canonical: 'https://www.productoraear.com/aviso-legal',
  },
};

interface LegalSection {
  readonly id: string;
  readonly heading: string;
  readonly body: string;
}

interface LegalEntity {
  readonly label: string;
  readonly value: string;
}

const LEGAL_ENTITY: readonly LegalEntity[] = [
  { label: 'Razón social', value: 'Productora EAR' },
  { label: 'Actividad', value: 'Ingeniería de eventos y management artístico' },
  { label: 'Sede central', value: 'Méntrida, Toledo (España)' },
  { label: 'Estándar operativo', value: 'EAR OS' },
] as const;

const LEGAL_SECTIONS: readonly LegalSection[] = [
  {
    id: 'titularidad',
    heading: 'Titularidad del Ecosistema',
    body: 'Productora EAR es una entidad dedicada a la ingeniería de eventos y management artístico. Sede central en Méntrida, Toledo.',
  },
  {
    id: 'propiedad-intelectual',
    heading: 'Propiedad Intelectual',
    body: 'Todo el contenido y arquitectura visual son propiedad exclusiva de Productora EAR. Queda prohibida la replicación sin autorización expresa.',
  },
  {
    id: 'responsabilidad-operativa',
    heading: 'Responsabilidad Operativa',
    body: 'La ejecución de servicios está sujeta a auditoría previa de viabilidad por nuestro departamento técnico.',
  },
] as const;

export default function AvisoLegalPage() {
  return (
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#262A2D]">
      <SpectorNavbar />
      <main className="mx-auto max-w-[1040px] px-6 lg:px-10 py-16 lg:py-24 space-y-12">
        <header className="border-b border-black/10 pb-8 space-y-3">
          <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
            Documentación Legal
          </p>
          <h1 className="text-[40px] sm:text-[64px] lg:text-[84px] font-normal leading-[1.0] tracking-[-0.05em] text-[#262A2D]">
            Aviso Legal
          </h1>
          <p className="text-[18px] leading-[1.4] text-[#262A2D]/75">
            Información societaria y legal bajo el estándar de transparencia Productora EAR.
          </p>
        </header>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 border-b border-black/10 pb-10">
          {LEGAL_ENTITY.map((item) => (
            <div key={item.label} className="space-y-1">
              <dt className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#F94137]">
                {item.label}
              </dt>
              <dd className="text-[16px] text-[#262A2D] font-medium">{item.value}</dd>
            </div>
          ))}
        </dl>

        <div className="space-y-8">
          {LEGAL_SECTIONS.map((section) => (
            <section
              key={section.id}
              aria-labelledby={`legal-${section.id}`}
              className="space-y-2 border-t border-black/10 pt-6 first:border-t-0 first:pt-0"
            >
              <h2
                id={`legal-${section.id}`}
                className="text-[24px] font-normal tracking-[-0.03em] normal-case text-[#262A2D]"
              >
                {section.heading}
              </h2>
              <p className="text-[17px] leading-[1.55] text-[#262A2D]/80">{section.body}</p>
            </section>
          ))}
        </div>

        <div className="pt-4 border-t border-black/10">
          <Link
            href="/contacto"
            className="inline-flex items-center gap-2 spector-mono text-[12px] uppercase tracking-[0.08em] text-[#262A2D] hover:text-[#F94137]"
          >
            Contactar con el equipo →
          </Link>
        </div>
      </main>
      <SpectorFooter sourceRoute="/aviso-legal" />
    </div>
  );
}
