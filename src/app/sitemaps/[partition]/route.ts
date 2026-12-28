import type { MetadataRoute } from 'next';
import { NextResponse } from 'next/server';
import { generateSitemapPartition } from '@/lib/seo/sitemapGenerator';
import {
  isCleanIndexableSitemapUrl,
  normalizePartitionParam,
  normalizeVerticalParam,
  renderUrlsetXml,
  type SitemapVerticalId,
} from '@/lib/seo/sitemapRegistry';
import { resolveSitemapOrigin } from '@/lib/seo/canonicalSite';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import { MARIACHI_LANDINGS } from '@/lib/mariachi/mariachiLandingCatalog';
import {
  loadAllTierAProviderSlugs,
  loadDbTierAProviderSlugs,
} from '@/lib/providers/directory-search-server';
import {
  buildEventShardEntries,
  parseEventShardId,
} from '@/lib/seo/eventSitemapPlanner';

/**
 * PARTICIÓN PÚBLICA DE SITEMAP · `GET /sitemaps/{0..5}.xml`
 *
 * SEC-2 · role: public | tenant: global.
 * SEC-1 · Ruta cerrada por defecto: un id no canónico responde 404, no 500 ni
 *         una partición vacía con 200 (un 200 vacío se lee como "todo bien").
 *
 * Espejo público de `/api/sitemap/[partition]`: misma generación
 * (`generateSitemapPartition`) y mismo render (`renderUrlsetXml`), pero servido
 * fuera de `/api/` para que `Disallow: /api/` no bloquee el rastreo.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function buildVerticalEntries(
  vertical: SitemapVerticalId,
  origin: string,
): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [];

  if (vertical === 'core') {
    const paths = [
      '/',
      '/bodas',
      '/fincas',
      '/proveedores',
      '/artistas',
      '/artistas/edwin-agudelo',
      '/mariachis',
      '/mariachis/unirse',
      '/reservar/solista',
      '/presupuesto',
      '/vimume',
      '/b2g',
      '/ayuntamientos',
      '/empresarios',
      '/alianzas',
      '/blog',
      '/confianza',
      '/servicios',
      '/ezkertza-berria',
    ];
    for (const p of paths) {
      entries.push({
        url: `${origin}${p === '/' ? '' : p}`,
        lastModified,
        changeFrequency: 'daily',
        priority: p === '/' || p === '/artistas/edwin-agudelo' ? 1.0 : 0.9,
      });
    }
    return entries;
  }

  if (vertical === 'mariachis') {
    for (const landing of MARIACHI_LANDINGS) {
      const url = `${origin}/mariachis/${landing.slug}`;
      if (isCleanIndexableSitemapUrl(url)) {
        entries.push({
          url,
          lastModified,
          changeFrequency: 'daily',
          priority: 0.85,
        });
      }
    }
    for (const provSlug of Object.keys(PROVINCIAS_52_GRAPH)) {
      const url = `${origin}/mariachis/${provSlug}`;
      if (isCleanIndexableSitemapUrl(url)) {
        entries.push({
          url,
          lastModified,
          changeFrequency: 'weekly',
          priority: 0.75,
        });
      }
    }
    return entries;
  }

  if (vertical === 'proveedores') {
    const MAX_SITEMAP_URLS = 49000;
    const mergedSlugs = new Set<string>(loadAllTierAProviderSlugs());
    const dbSlugs = await loadDbTierAProviderSlugs(MAX_SITEMAP_URLS);
    for (const slug of dbSlugs) {
      if (mergedSlugs.size >= MAX_SITEMAP_URLS) break;
      mergedSlugs.add(slug);
    }
    for (const slug of mergedSlugs) {
      if (entries.length >= MAX_SITEMAP_URLS) break;
      const url = `${origin}/proveedores/${slug}`;
      if (isCleanIndexableSitemapUrl(url)) {
        entries.push({
          url,
          lastModified,
          changeFrequency: 'weekly',
          priority: 0.8,
        });
      }
    }
    return entries;
  }

  // vertical === 'geo'
  for (const slug of Object.keys(PROVINCIAS_52_GRAPH)) {
    const bodaUrl = `${origin}/bodas/${slug}`;
    const fincaUrl = `${origin}/fincas/p/${slug}`;
    if (isCleanIndexableSitemapUrl(bodaUrl)) {
      entries.push({ url: bodaUrl, lastModified, changeFrequency: 'weekly', priority: 0.8 });
    }
    if (isCleanIndexableSitemapUrl(fincaUrl)) {
      entries.push({ url: fincaUrl, lastModified, changeFrequency: 'weekly', priority: 0.8 });
    }
  }
  return entries;
}

export async function GET(
  _request: Request,
  props: { params: Promise<{ partition: string }> }
): Promise<NextResponse> {
  const resolvedParams = await props.params;
  const origin = resolveSitemapOrigin();

  // ── Familia 0: sitemaps modulares por vertical (`core|mariachis|proveedores|geo.xml`)
  const verticalId = normalizeVerticalParam(resolvedParams.partition);
  if (verticalId) {
    try {
      const entries = await buildVerticalEntries(verticalId, origin);
      return new NextResponse(renderUrlsetXml(entries, origin), {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
          'X-Sitemap-Vertical': verticalId,
          'X-Sitemap-Urls': String(entries.length),
        },
      });
    } catch (error) {
      console.error('[SITEMAP_VERTICAL_ERROR]', verticalId, error);
      return new NextResponse('Error generando sitemap vertical', {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  }

  // ── Familia 1: shards del catálogo de eventos (`eventos-0001.xml`) ──────
  // Se comprueban ANTES que las particiones 0..5 porque su id no es numérico.
  const eventShardCandidate = resolvedParams.partition.replace(/\.xml$/i, '').trim().toLowerCase();
  if (eventShardCandidate.startsWith('eventos-')) {
    if (parseEventShardId(eventShardCandidate) === null) {
      return new NextResponse('Shard de eventos no canónico', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    try {
      const entries = buildEventShardEntries(eventShardCandidate, origin);

      return new NextResponse(renderUrlsetXml(entries, origin), {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
          'X-Sitemap-Partition': eventShardCandidate,
          'X-Sitemap-Urls': String(entries.length),
        },
      });
    } catch (error) {
      console.error('[SITEMAP_EVENT_SHARD_ERROR]', eventShardCandidate, error);
      return new NextResponse('Error generando shard de eventos', {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  }

  // ── Familia 2: particiones canónicas 0..5 ──────────────────────────────
  const cleanId = normalizePartitionParam(resolvedParams.partition);

  if (!cleanId) {
    return new NextResponse('Partición de sitemap no canónica', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  try {
    const entries = await generateSitemapPartition(cleanId);

    return new NextResponse(renderUrlsetXml(entries), {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        'X-Sitemap-Partition': cleanId,
        'X-Sitemap-Urls': String(entries.length),
      },
    });
  } catch (error) {
    console.error('[SITEMAP_PARTITION_PUBLIC_ERROR]', cleanId, error);
    return new NextResponse('Error generando partición de sitemap', {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
