import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { SpectorLabArticleView } from '@/components/spector/SpectorLabArticleView';
import {
  SPECTOR_LAB_ARTICLES,
  getLabArticleBySlug,
} from '@/components/spector/SpectorLabCatalog';

interface LabArticlePageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): Array<{ slug: string }> {
  return SPECTOR_LAB_ARTICLES.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: LabArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getLabArticleBySlug(slug);
  if (!article) {
    return { title: 'Artículo no encontrado | Productora EAR', robots: { index: false, follow: false } };
  }
  return {
    ...buildCanonicalMetadata({
      path: `/lab/${article.slug}`,
      title: `${article.title} | Productora EAR`,
      description: article.excerpt,
    }),
    alternates: {
      canonical: `https://www.productoraear.com/lab/${article.slug}`,
    },
  };
}

export default async function LabArticlePage({
  params,
}: LabArticlePageProps): Promise<React.JSX.Element> {
  const { slug } = await params;
  const article = getLabArticleBySlug(slug);
  if (!article) {
    notFound();
  }
  return <SpectorLabArticleView article={article} />;
}
