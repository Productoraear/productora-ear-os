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
import { SceneRule } from '@/components/home/SceneDirectorProvider';
import { CATERING_BRASAS_SEMANTIC_MATRIX } from '@/lib/constants/catering-seo';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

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
    <div className="spector-root pt-24 min-h-screen bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/proveedores" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: 'Directorio Homologado de Proveedores EAR OS',
            description:
              'Selección de profesionales de España con seguro de RC de 1.000.000 €, rider acústico estandarizado y reserva protegida.',
            mainEntity: {
              '@type': 'CollectionPage',
              numberOfItems: PROVIDERS_GRAND_TOTAL,
              isPartOf: {
                '@type': 'WebSite',
                name: 'EAR OS',
              },
            },
          }),
        }}
      />
      <section className="mx-auto max-w-[1440px] px-4 pt-10 pb-4 sm:px-8">
        <div className="border-b border-white/15 pb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="spector-mono text-[12px] uppercase tracking-[0.1em] text-[#F94137]">
              Catálogo Verificado · 52 Provincias
            </p>
            <h1 className="mt-2 text-[36px] sm:text-[58px] lg:text-[80px] font-normal leading-[1.0] tracking-[-0.05em] text-[#F2F2F2]">
              Fincas, artistas y <span className="text-[#F94137]">proveedores</span>
            </h1>
          </div>
          <p className="text-[16px] leading-[1.45] text-[#ADADAD] max-w-md sm:text-right">
            Filtra por provincia, categoría o presupuesto y solicita propuesta directa sin intermediarios.
          </p>
        </div>
      </section>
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
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
        <details className="border border-white/15 bg-[#050609] p-5">
          <summary className="cursor-pointer spector-mono text-xs uppercase tracking-[0.12em] text-[#F2F2F2] select-none">
            Preguntas frecuentes, garantías y cobertura territorial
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
      </div>
      <SpectorFooter sourceRoute="/proveedores" />
    </div>
  );
}
