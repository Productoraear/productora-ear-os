import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/dj-para-bodas",
    title: "DJ para Bodas en España en España | Productora EAR",
    description: "DJ para Bodas en España con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  }),
  title: "DJ para Bodas en España en España | Productora EAR",
  description: "DJ para Bodas en España con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  alternates: {
    canonical: "https://www.productoraear.com/dj-para-bodas",
  },
};

export default function DjParaBodasAlias() {
  redirect('/bodas/dj');
}
