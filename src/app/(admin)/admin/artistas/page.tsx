import React from 'react';
import { prisma } from '@/lib/prisma';
import { ArtistMultimediaStudio } from '@/components/admin/ArtistMultimediaStudio';
import ArtistMediaUploader from '@/components/artists/ArtistMediaUploader';
import {
  ArtistShowcaseConfigSchema,
  DEFAULT_EDWIN_SHOWCASE_CONFIG,
  type ArtistShowcaseConfig,
} from '@/lib/schemas/artist-showcase-config';

export const dynamic = 'force-dynamic';

async function loadInitialArtistConfig(slug: string): Promise<ArtistShowcaseConfig> {
  try {
    const profile = await prisma.artistProfile.findUnique({
      where: { slug },
      select: {
        careerProfile: {
          select: { careerNotes: true },
        },
      },
    });

    const raw = profile?.careerProfile?.careerNotes;
    if (!raw) return DEFAULT_EDWIN_SHOWCASE_CONFIG;

    const decoded = JSON.parse(raw) as { showcaseConfig?: unknown };
    const parsed = ArtistShowcaseConfigSchema.safeParse(decoded?.showcaseConfig);
    return parsed.success ? parsed.data : DEFAULT_EDWIN_SHOWCASE_CONFIG;
  } catch {
    return DEFAULT_EDWIN_SHOWCASE_CONFIG;
  }
}

export default async function AdminArtistasPage(): Promise<React.JSX.Element> {
  const initialConfig = await loadInitialArtistConfig('edwin-agudelo');

  return (
    <main className="min-h-screen bg-[#080807] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <ArtistMultimediaStudio initialConfig={initialConfig} />
        <ArtistMediaUploader />
      </div>
    </main>
  );
}
