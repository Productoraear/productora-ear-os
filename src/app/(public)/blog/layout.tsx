import type { Metadata } from 'next';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/blog',
    title: 'Blog y Recursos de Eventos y Música | Productora EAR',
    description:
      'Guías prácticas, recursos técnicos y artículos sobre música en directo, organización de bodas y producción de eventos con Productora EAR en España.',
  }),
  title: 'Blog y Recursos de Eventos y Música | Productora EAR',
  description:
    'Guías prácticas, recursos técnicos y artículos sobre música en directo, organización de bodas y producción de eventos con Productora EAR en España.',
  alternates: {
    canonical: 'https://www.productoraear.com/blog',
  },
};

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
