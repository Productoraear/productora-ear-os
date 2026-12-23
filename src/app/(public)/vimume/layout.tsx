import type { Metadata } from 'next';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/vimume',
    title: 'VIMUME · Música para Centros y Residencias | EAR OS',
    description:
      'VIMUME con Productora EAR: programas de música en vivo para centros y residencias, coordinación profesional y documentación técnica en España.',
  }),
  title: 'VIMUME · Música para Centros y Residencias | EAR OS',
  description:
    'VIMUME con Productora EAR: programas de música en vivo para centros y residencias, coordinación profesional y documentación técnica en España.',
  alternates: {
    canonical: 'https://www.productoraear.com/vimume',
  },
};

export default function VimumeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="tide" className="min-h-screen bg-[var(--tide-bg)] text-[var(--tide-sand)]">
      {children}
    </div>
  );
}
