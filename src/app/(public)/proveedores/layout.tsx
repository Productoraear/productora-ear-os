import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Selección y Producción a Medida | Productora EAR',
  description:
    'Productora EAR selecciona y coordina internamente el equipo, espacio o servicio ideal para tu evento en toda España. Presupuesto cerrado y centralita +34 693 693 048.',
  alternates: {
    canonical: 'https://www.productoraear.com/proveedores',
  },
  openGraph: {
    title: 'Selección y Producción a Medida · Productora EAR',
    description:
      'Cuéntanos fecha, ciudad y tipo de evento: seleccionamos internamente los profesionales adecuados sin exponer fichas de terceros.',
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
