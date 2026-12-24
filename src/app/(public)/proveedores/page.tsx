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
    limit: 24,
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
    <>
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
      <section className="mx-auto max-w-[1440px] px-4 pt-[88px] pb-3 sm:px-8">
        <div className="mb-3">
          <SceneRule
            scene={{
              id: 'prov-01',
              slug: 'prov-01-catalogo',
              label: 'CATÁLOGO · DIRECTORIO',
              ctaLabel: 'Calcular presupuesto',
              ctaHref: '/presupuesto',
            }}
          />
        </div>
        <div className="border-b border-[#2B2A26] pb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#FFEEC8]">
              Catálogo Verificado · 52 Provincias
            </p>
            <h1 className="mt-1.5 font-serif uppercase text-[clamp(36px,4.8vw,64px)] leading-[0.92] tracking-[-0.035em] text-[#FFFBF2]">
              Fincas, artistas y <span className="italic text-[#FFEEC8]">proveedores</span>
            </h1>
          </div>
          <p className="font-mono text-[11px] text-[#BDBAB3] max-w-md sm:text-right">
            Acceso sin cuotas fijas ni comisiones ocultas para proveedores fundadores · Fianza de reserva 100 € en Stripe · Presupuesto 72 h · Centralita +34 693 693 048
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
      <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-8">
        <SceneRule
          scene={{
            id: 'prov-02',
            slug: 'prov-02-metricas-locales',
            label: 'MÉTRICAS · TERRITORIO',
            ctaLabel: 'Abrir Mi Evento',
            ctaHref: '/mi-evento',
          }}
        />
      </div>
      <LocalConversionInsightsBlock stats={localStats} />
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 space-y-6 pb-8">
        <BeliefLadderBand
          vertical="proveedor_ficha"
          locationLabel={initialProvince || undefined}
        />
        <IntentFaqAccordion vertical="bodas_eventos_gala" />
      </div>
    </>
  );
}
