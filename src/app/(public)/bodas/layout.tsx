import type { Metadata } from 'next';
import React from 'react';

const BASE_URL = 'https://www.productoraear.com';

export const metadata: Metadata = {
  title: 'Bodas de Lujo, Fincas y Música en Directo en España | Productora EAR',
  description:
    'Organiza tu boda en 52 provincias con fincas verificadas, catering gourmet, música en directo y fianza protegida de 100 € deducible.',
  alternates: {
    canonical: `${BASE_URL}/bodas`,
    languages: {
      'es-ES': `${BASE_URL}/bodas`,
      en: `${BASE_URL}/en`,
      'x-default': `${BASE_URL}/bodas`,
    },
  },
};

export default function BodasLayout({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return <>{children}</>;
}
