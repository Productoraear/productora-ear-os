import type { Metadata } from 'next';
import EntityCalendarBoard from '@/components/calendar/EntityCalendarBoard';

export const metadata: Metadata = {
  title: 'Disponibilidad de Restaurante Ezkertza Berria · Catering · Productora EAR',
  description:
    'Calendario real de Restaurante Ezkertza Berria (Catering y Banquetes). Consulta días y franjas libres en tiempo real.',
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
