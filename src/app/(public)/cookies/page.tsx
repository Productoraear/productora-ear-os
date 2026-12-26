import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/cookies',
    title: 'Política de Cookies Web en España | Productora EAR',
    description:
      'Política de Cookies Web en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.',
  }),
  title: 'Política de Cookies Web en España | Productora EAR',
  description:
    'Política de Cookies Web en Productora EAR: información clara sobre protección de datos, verificación operativa, reseñas reales y condiciones en España.',
  alternates: {
    canonical: 'https://www.productoraear.com/cookies',
  },
};

export default function CookiesPage() {
  return (
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#262A2D]">
      <SpectorNavbar />
      <main className="mx-auto max-w-[1040px] px-6 lg:px-10 py-16 lg:py-24 space-y-10">
        <header className="border-b border-black/10 pb-8 space-y-3">
          <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
            Documentación Legal
          </p>
          <h1 className="text-[40px] sm:text-[64px] lg:text-[84px] font-normal leading-[1.0] tracking-[-0.05em] text-[#262A2D]">
            Política de Cookies
          </h1>
          <p className="text-[18px] leading-[1.5] text-[#262A2D]/75 max-w-3xl">
            Esta página describe cómo Productora EAR utiliza cookies y tecnologías similares para mejorar la experiencia de navegación, analizar el rendimiento y personalizar contenidos.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-[24px] font-normal tracking-[-0.03em] normal-case text-[#262A2D]">
            ¿Qué son las cookies?
          </h2>
          <p className="text-[17px] leading-[1.55] text-[#262A2D]/80">
            Las cookies son pequeños archivos de texto que se almacenan en tu dispositivo cuando visitas un sitio web. Permiten recordar preferencias, mantener sesiones activas y recopilar métricas de uso.
          </p>
        </section>

        <section className="space-y-3 border-t border-black/10 pt-8">
          <h2 className="text-[24px] font-normal tracking-[-0.03em] normal-case text-[#262A2D]">
            Tipos de cookies que utilizamos
          </h2>
          <ul className="space-y-2 text-[17px] leading-[1.55] text-[#262A2D]/80 list-disc pl-5">
            <li>
              <strong>Esenciales:</strong> necesarias para el funcionamiento básico del sitio.
            </li>
            <li>
              <strong>Analíticas:</strong> nos ayudan a entender cómo se utiliza la plataforma.
            </li>
            <li>
              <strong>Preferencias:</strong> guardan opciones de idioma, tema o accesibilidad.
            </li>
          </ul>
        </section>

        <section className="space-y-3 border-t border-black/10 pt-8">
          <h2 className="text-[24px] font-normal tracking-[-0.03em] normal-case text-[#262A2D]">
            Gestión de cookies
          </h2>
          <p className="text-[17px] leading-[1.55] text-[#262A2D]/80">
            Puedes aceptar, rechazar o configurar las cookies desde el aviso de cookies. También puedes eliminarlas o bloquearlas desde la configuración de tu navegador.
          </p>
        </section>
      </main>
      <SpectorFooter sourceRoute="/cookies" />
    </div>
  );
}
