import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import { ProveedoresDirectoryClient } from '@/components/providers/ProveedoresDirectoryClient';
import { PROVIDERS_GRAND_TOTAL } from '@/lib/constants/providers-manifest';
import {
  findCanonicalProvinceName,
  normalizeBodasNetCategory,
} from '@/lib/constants/spain-regions-and-categories';
import { getVarenoEditorialConfig } from '@/lib/config/vareno-editorial-config';
import {
  computeDynamicRankingScore,
  resolvePublicListingName,
} from '@/lib/providers/marketplace-rules';
import {
  sanitizePublicDirectoryProviders,
  searchProvidersServer,
} from '@/lib/providers/directory-search-server';
import { getLocalConversionStats } from '@/lib/seo/local-conversion-stats';
import LocalConversionInsightsBlock from '@/components/seo/LocalConversionInsightsBlock';
import IntentFaqAccordion from '@/components/seo/IntentFaqAccordion';
import { CATERING_BRASAS_SEMANTIC_MATRIX } from '@/lib/constants/catering-seo';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import Link from 'next/link';
import { ArrowRight, Check, ShieldCheck, Sparkles } from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { ProveedoresActProgressNav } from '@/components/providers/ProveedoresActProgressNav';
import { ProveedoresCopyPhoneButton } from '@/components/providers/ProveedoresCopyPhoneButton';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  searchParams,
}: ProveedoresPageProps): Promise<Metadata> {
  const resolved = await searchParams;
  const rawCat = (
    firstParam(resolved.cat) ||
    firstParam(resolved.categoria) ||
    firstParam(resolved.category) ||
    firstParam(resolved.subsector) ||
    firstParam(resolved.vertical)
  ).toLowerCase();
  const isCatering = rawCat.includes('catering') || rawCat.includes('brasa') || rawCat.includes('banquet');
  const title = isCatering
    ? 'Catering, Brasas y Banquetes para Eventos | Productora EAR'
    : 'Proveedores de Bodas y Eventos en España | Productora EAR';
  const description = isCatering
    ? 'Catering de autor, parrilladas y banquetes verificados para bodas y eventos en toda España. Presupuesto claro y centralita +34 693 693 048.'
    : 'Directorio de DJs, fincas, catering, coches y pantallas LED. Acceso sin cuotas fijas ni comisiones ocultas para proveedores fundadores. Tel: +34 693 693 048.';

  return {
    ...buildCanonicalMetadata({
      path: '/proveedores',
      title,
      description,
    }),
    title,
    description,
    ...(isCatering
      ? {
          keywords: CATERING_BRASAS_SEMANTIC_MATRIX.slice(0, 12).map((node) => node.entity),
        }
      : {}),
    alternates: {
      canonical: 'https://www.productoraear.com/proveedores',
    },
  };
}

interface ProveedoresPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function ProveedoresPage({ searchParams }: ProveedoresPageProps) {
  const resolved = await searchParams;

  const rawCat =
    firstParam(resolved.cat) ||
    firstParam(resolved.categoria) ||
    firstParam(resolved.category) ||
    firstParam(resolved.subsector) ||
    firstParam(resolved.vertical);
  const rawSubcat =
    firstParam(resolved.subcat) ||
    firstParam(resolved.subcategory) ||
    firstParam(resolved.subsector) ||
    'all';
  const rawProv =
    firstParam(resolved.provincia) ||
    firstParam(resolved.province) ||
    firstParam(resolved.prov) ||
    firstParam(resolved.location);
  const rawQ = firstParam(resolved.q) || firstParam(resolved.search);
  const rawPage = firstParam(resolved.page);
  const rawVista = firstParam(resolved.vista).toLowerCase();
  const initialViewMode =
    rawVista === 'list' || rawVista === 'map' || rawVista === 'grid' ? rawVista : 'grid';

  const initialCategory = rawCat ? normalizeBodasNetCategory(rawCat) : 'ALL';
  const initialSubcategory = rawSubcat || 'all';
  const initialProvince = rawProv
    ? findCanonicalProvinceName(rawProv) || rawProv
    : '';
  const initialQuery = rawQ.trim();
  const parsedPage = parseInt(rawPage || '1', 10);
  const initialPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const searchResult = await searchProvidersServer({
    category: initialCategory === 'ALL' ? null : initialCategory,
    subcategory: initialSubcategory,
    province: initialProvince || null,
    q: initialQuery || null,
    page: initialPage,
    limit: 9,
  });

  const localStats = await getLocalConversionStats({
    province: initialProvince || null,
    category: initialCategory === 'ALL' ? null : initialCategory,
    categoryLabel: initialCategory === 'ALL' ? 'Proveedores de Eventos' : initialCategory,
  });

  const config = getVarenoEditorialConfig();
  const hourSeed = new Date().getUTCHours();
  const initialProviders = sanitizePublicDirectoryProviders(searchResult.providers)
    .map((p) => ({
      ...p,
      name: resolvePublicListingName(p, config.antiBypassInitialsMode),
    }))
    .sort((a, b) => computeDynamicRankingScore(b, hourSeed) - computeDynamicRankingScore(a, hourSeed));

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: 'Directorio Verificado de Proveedores Productora EAR',
            description:
              'Selección de profesionales de España con disponibilidad verificada, presupuesto cerrado y reserva protegida.',
            mainEntity: {
              '@type': 'CollectionPage',
              numberOfItems: PROVIDERS_GRAND_TOTAL,
              isPartOf: {
                '@type': 'WebSite',
                name: 'Productora EAR',
              },
            },
          }),
        }}
      />

      {/* ACTO 01 · PROMESA Y ACCESO */}
      <section id="acto-01" data-proveedores-act="01" className="scroll-mt-24 border-b border-white/10 bg-[#050609]">
        <div className="mx-auto max-w-[1440px] px-4 pt-12 pb-10 sm:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="spector-mono text-[12px] uppercase tracking-[0.1em] text-[#E5412D]">
                01 / Catálogo Verificado · 52 Provincias
              </p>
              <h1 className="mt-3 text-[36px] sm:text-[58px] lg:text-[78px] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
                Fincas, artistas y <span className="text-[#E5412D]">proveedores</span>
              </h1>
              <p className="mt-4 max-w-2xl text-[16px] leading-[1.5] text-[#ADADAD]">
                Filtra por provincia, categoría o presupuesto, añade cada servicio a tu evento y recibe propuesta directa sin intermediarios ni comisiones ocultas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/presupuesto"
                className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
              >
                <span>Pedir presupuesto</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <ProveedoresCopyPhoneButton variant="dark" />
            </div>
          </div>
        </div>
      </section>

      <ProveedoresActProgressNav />

      <main className="w-full">
        {/* ACTO 02 · DIRECTORIO INTERACTIVO Y CARRITO */}
        <section id="acto-02" data-proveedores-act="02" className="scroll-mt-28">
          <ProveedoresDirectoryClient
            initialCategory={initialCategory}
            initialSubcategory={initialSubcategory}
            initialProvince={initialProvince}
            initialQuery={initialQuery}
            initialPage={initialPage}
            initialViewMode={initialViewMode}
            initialProviders={initialProviders}
            initialTotal={searchResult.total}
          />
        </section>

        {/* ACTO 03 · GARANTÍAS Y REDUCCIÓN DE RIESGO */}
        <section
          id="acto-03"
          data-proveedores-act="03"
          className="scroll-mt-28 border-y border-white/10 bg-[#0D0F14] py-16 text-[#F2F2F2]"
        >
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 space-y-8">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">
                  03 / Garantías de contratación
                </p>
                <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">
                  Un evento cerrado con respaldo real
                </h2>
              </div>
              <ProveedoresCopyPhoneButton variant="dark" />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="border border-white/12 bg-[#050609] p-6 space-y-2">
                <ShieldCheck className="h-5 w-5 text-[#E5412D]" aria-hidden="true" />
                <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#FFEEC8]">
                  Fianza {DEPOSITO_STRIPE_EUR} € deducible
                </p>
                <p className="text-sm text-[#ADADAD]">
                  Bloquea fecha por escrito y se descuenta íntegra del importe final confirmado.
                </p>
              </div>
              <div className="border border-white/12 bg-[#050609] p-6 space-y-2">
                <Check className="h-5 w-5 text-[#E5412D]" aria-hidden="true" />
                <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#FFEEC8]">
                  Verificación en menos de 2 h
                </p>
                <p className="text-sm text-[#ADADAD]">
                  Confirmamos disponibilidad real desde Centralita {CENTRALITA_EAR_OS} sin spam ni subastas.
                </p>
              </div>
              <div className="border border-white/12 bg-[#050609] p-6 space-y-2">
                <Sparkles className="h-5 w-5 text-[#E5412D]" aria-hidden="true" />
                <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#FFEEC8]">
                  Cero cuotas fijas
                </p>
                <p className="text-sm text-[#ADADAD]">
                  ¿Ofreces servicios para eventos? Reclama tu ficha gratis y recibe solicitudes cualificadas.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ACTO 04 · COBERTURA, CONFIANZA Y FAQ */}
        <section id="acto-04" data-proveedores-act="04" className="scroll-mt-28 mx-auto max-w-[1440px] px-4 py-12 sm:px-8">
          <details className="border border-white/15 bg-[#0D0F14] p-5">
            <summary className="cursor-pointer spector-mono text-xs uppercase tracking-[0.12em] text-[#F2F2F2] select-none">
              04 / Preguntas frecuentes, garantías y cobertura territorial
            </summary>
            <div className="mt-6 space-y-6">
              <LocalConversionInsightsBlock stats={localStats} />
              <BeliefLadderBand
                vertical="proveedor_ficha"
                locationLabel={initialProvince || undefined}
              />
              <IntentFaqAccordion vertical="bodas_eventos_gala" />
            </div>
          </details>
        </section>
      </main>
    </div>
  );
}
