import React from 'react';
import type { Metadata } from 'next';
import { PublicValorarClient } from '@/components/reviews/PublicValorarClient';
import {
  loadProviderReviews,
  resolveWorkspaceVendorEntity,
} from '@/lib/portal/provider-workspace-store';

export const dynamic = 'force-dynamic';

interface ValorarPageProps {
  readonly params: Promise<{ readonly slug: string }>;
}

export async function generateMetadata({ params }: ValorarPageProps): Promise<Metadata> {
  const { slug } = await params;
  const entity = await resolveWorkspaceVendorEntity(slug);
  return {
    title: `Valorar a ${entity.businessName} | Productora EAR`,
    description: `Deja tu opinión verificada sobre ${entity.businessName} tras tu boda o evento en España.`,
    alternates: {
      canonical: `https://www.productoraear.com/valorar/${encodeURIComponent(slug)}`,
    },
  };
}

export default async function ValorarProviderPage({
  params,
}: ValorarPageProps): Promise<React.JSX.Element> {
  const { slug } = await params;
  const [entity, rep] = await Promise.all([
    resolveWorkspaceVendorEntity(slug),
    loadProviderReviews(slug),
  ]);

  return (
    <main className="min-h-screen bg-[#080807] pt-28 pb-24 text-[#FFFBF2]">
      <div className="mx-auto max-w-[1440px] px-5 md:px-12 lg:px-16 space-y-10">
        <header className="border-b border-white/10 pb-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
            Reputación verificada · Productora EAR
          </p>
          <h1 className="mt-2 font-serif text-3xl text-[#FFFBF2] md:text-5xl">
            Opiniones sobre <span className="italic text-[#FFEEC8]">{entity.businessName}</span>
          </h1>
        </header>

        <PublicValorarClient
          providerSlug={slug}
          businessName={entity.businessName}
          initialReviews={rep.reviews}
          initialAvgRating={rep.avgRating}
          initialTotalReviews={rep.totalReviews}
        />
      </div>
    </main>
  );
}
