import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import sitemap from '@/app/sitemap';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export const dynamic = 'force-static';
export const revalidate = 86400;

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/mapa-web',
    title: 'Mapa Web y Directorio Completo | Productora EAR España',
    description:
      'Explora todas las rutas públicas de Productora EAR: bodas, artistas, mariachis, proveedores, herramientas de mesas, eventos y programa VIMUME en España.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/mapa-web',
  },
};

const CURATED_GROUPS: ReadonlyArray<{
  readonly title: string;
  readonly tag: string;
  readonly links: ReadonlyArray<{ readonly label: string; readonly href: string }>;
}> = [
  {
    title: 'Bodas y Herramientas',
    tag: '01',
    links: [
      { label: 'Hub de Bodas', href: '/bodas' },
      { label: 'Gestión de mesas de boda (2D/3D)', href: '/bodas/herramientas/mesas' },
      { label: 'Guías prácticas de boda', href: '/bodas/guias' },
      { label: 'Seating Planner completo', href: '/seating-planner' },
      { label: 'Encargos y producciones', href: '/encargos' },
      { label: 'Sonómetro acústico', href: '/sonometro' },
      { label: 'Canciones prohibidas para boda', href: '/musica/canciones-prohibidas' },
      { label: 'Confirmación de evento', href: '/evento/confirmado' },
    ],
  },
  {
    title: 'Artistas, Mariachis y Producción',
    tag: '02',
    links: [
      { label: 'Representación de artistas', href: '/artistas/representacion' },
      { label: 'Estudio creativo de artistas', href: '/artistas/estudio' },
      { label: 'Precios de mariachis en Madrid', href: '/mariachis/precios/madrid' },
      { label: 'Red de mariachis en Madrid', href: '/mariachis/red/madrid' },
      { label: 'Alquiler de sonido e iluminación en Madrid', href: '/alquiler/sonido-iluminacion-madrid' },
      { label: 'Servicios de eventos Productora EAR', href: '/productora-ear/servicios-eventos' },
      { label: 'Contacto para sonorización de eventos', href: '/contacto/sonorizacion-eventos' },
      { label: 'Valorar actuación de Edwin Agudelo', href: '/valorar/edwin-agudelo' },
    ],
  },
  {
    title: 'Eventos y Cobertura Territorial',
    tag: '03',
    links: [
      { label: 'Eventos de boda', href: '/eventos/bodas' },
      { label: 'Música para bodas', href: '/eventos/bodas/musica' },
      { label: 'Música para bodas en Madrid', href: '/eventos/bodas/musica/madrid' },
      { label: 'Eventos locales en Alcalá de Henares', href: '/eventos/local/madrid/alcala-de-henares' },
      { label: 'Infraestructura para grandes eventos 2026', href: '/infraestructura/mundial-2026' },
      { label: 'Diario y crónicas', href: '/journal' },
      { label: 'Reclamar perfil de afiliado', href: '/afiliados/reclamar' },
    ],
  },
  {
    title: 'VIMUME · Programa Social y Clínico',
    tag: '04',
    links: [
      { label: 'Portada VIMUME', href: '/vimume' },
      { label: 'Archivo clínico', href: '/vimume/archivo-clinico' },
      { label: 'Consorcios institucionales', href: '/vimume/consorcios' },
      { label: 'Fondos europeos', href: '/vimume/fondos-europeos' },
      { label: 'Piloto 5 centros', href: '/vimume/piloto-5-centros' },
      { label: 'Residencias', href: '/vimume/residencias' },
      { label: 'Residencias en Madrid', href: '/vimume/residencias/madrid' },
      { label: 'Base de conocimiento: Alzheimer', href: '/vimume/conocimiento/alzheimer' },
      { label: 'Vista de seguimiento clínico', href: '/vimume/pacientes/demo' },
      { label: 'Proyecto ODS 2030', href: '/proyectos/vimume/ods-2030' },
      { label: 'Recursos del proyecto', href: '/proyectos/vimume/recursos' },
    ],
  },
];

export default async function MapaWebPage(): Promise<React.JSX.Element> {
  const entries = await sitemap();

  return (
    <div className="spector-root pt-24 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/" />
      <main className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 sm:py-16 space-y-14">
        <header className="space-y-4 border-b border-white/10 pb-8">
          <p className="spector-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
            Índice público · Navegación directa
          </p>
          <h1 className="text-[36px] sm:text-[56px] lg:text-[72px] font-normal leading-[0.98] tracking-[-0.05em] text-[#F2F2F2]">
            Mapa web <span className="text-[#E5412D]">Productora EAR</span>
          </h1>
          <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#ADADAD]">
            Acceso ordenado a todas las secciones, herramientas, rutas territoriales y páginas del sitemap ({entries.length} URLs canónicas).
          </p>
        </header>

        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {CURATED_GROUPS.map((group) => (
            <div
              key={group.tag}
              className="rounded-[2px] border border-white/15 bg-[#0D0F14] p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#F2F2F2]">
                  {group.title}
                </h2>
                <span className="spector-mono text-xs text-[#E5412D]">{group.tag}</span>
              </div>
              <ul className="space-y-2">
                {group.links.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="flex items-center justify-between gap-3 py-1.5 text-sm text-[#ADADAD] transition-colors hover:text-[#FFEEC8]"
                    >
                      <span className="truncate">{item.label}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="space-y-5 border-t border-white/10 pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#F2F2F2]">
              Índice completo del sitemap
            </h2>
            <span className="spector-mono text-xs text-[#FFEEC8] tabular-nums">
              {entries.length} URLs canónicas
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {entries.map((entry) => {
              const path = entry.url.replace('https://www.productoraear.com', '') || '/';
              return (
                <Link
                  key={entry.url}
                  href={path}
                  className="flex items-center justify-between gap-2 rounded-[2px] border border-white/10 bg-[#0D0F14] px-3.5 py-2.5 spector-mono text-[11px] text-[#ADADAD] transition-colors hover:border-[#E5412D] hover:text-[#F2F2F2]"
                >
                  <span className="truncate">{path}</span>
                  <span className="shrink-0 text-[#FFEEC8]/75">
                    {(entry.priority ?? 0.8).toFixed(1)}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </main>
      <SpectorFooter sourceRoute="/mapa-web" />
    </div>
  );
}
