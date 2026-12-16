import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Directorio de Proveedores y Fincas | Productora EAR',
  description:
    'Directorio de fincas, música en directo, catering y sonido para bodas. Cada ficha acreditada cuenta con teléfono verificado y depósito de 100 € en Stripe (reserva protegida).',
  alternates: {
    canonical: 'https://www.productoraear.com/proveedores',
  },
  openGraph: {
    title: 'Directorio de Proveedores y Fincas · Productora EAR',
    description:
      'Directorio de fincas, música en directo, catering y sonido para bodas. Acreditación ficha a ficha.',
    url: 'https://www.productoraear.com/proveedores',
    type: 'website',
  },
};

export default function ProveedoresLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
