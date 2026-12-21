import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import type { Metadata } from 'next';
import { SovereignFullCheckoutExperience } from '@/components/checkout/SovereignFullCheckoutExperience';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/checkout",
    title: "Reserva y Pago Protegido en España | Productora EAR",
    description: "Reserva y Pago Protegido con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  }),
  title: "Reserva y Pago Protegido en España | Productora EAR",
  description: "Reserva y Pago Protegido con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  alternates: {
    canonical: "https://www.productoraear.com/checkout",
  },
};

export default function CheckoutPage() {
  return (
    <main>
      <SovereignFullCheckoutExperience />
    </main>
  );
}

