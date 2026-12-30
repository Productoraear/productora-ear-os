import type React from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface ProviderSlugPageProps {
  params: Promise<{ slug: string }>;
}

const OWN_PROVIDER_REDIRECTS: Readonly<Record<string, string>> = Object.freeze({
  'restaurante-ezkertza-berria': '/ezkertza-berria',
  'edwin-agudelo': '/artistas/edwin-agudelo',
});

function normalizeSlug(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Bloque S7 · Cierre total de fichas públicas de terceros.
 * Solo se conservan las redirecciones canónicas propias; cualquier ficha externa
 * o no reclamada responde con HTTP 404 real (sin soft-404 ni exposición de datos).
 */
export async function generateMetadata({
  params,
}: ProviderSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const clean = normalizeSlug(slug);
  if (clean === 'restaurante-ezkertza-berria') {
    return {
      title: 'Restaurante Ezkertza Berria | Productora EAR',
      robots: { index: false, follow: true },
    };
  }
  if (clean === 'edwin-agudelo') {
    return {
      title: 'Edwin Agudelo | Productora EAR',
      robots: { index: false, follow: true },
    };
  }
  notFound();
}

export default async function ProviderDetailClosedPage({
  params,
}: ProviderSlugPageProps): Promise<React.JSX.Element> {
  const { slug } = await params;
  const clean = normalizeSlug(slug);
  const target = OWN_PROVIDER_REDIRECTS[clean];
  if (target) {
    redirect(target);
  }
  notFound();
}
