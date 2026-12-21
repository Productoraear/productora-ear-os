import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import EntityCalendarBoard from '@/components/calendar/EntityCalendarBoard';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/calendario/catering/restaurante-ezkertza-berria",
    title: "Calendario Ezkertza Berria en España | Productora EAR",
    description: "Calendario Ezkertza Berria con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Calendario Ezkertza Berria en España | Productora EAR",
  description: "Calendario Ezkertza Berria con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/calendario/catering/restaurante-ezkertza-berria",
  },
};

export default function EzkertzaBerriaCalendarPage() {
  return (
    <EntityCalendarBoard
      kind="catering"
      slug="restaurante-ezkertza-berria"
      canMutate={false}
    />
  );
}
