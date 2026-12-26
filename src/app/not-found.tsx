import type { Metadata } from 'next';
import { Spector404View } from '@/components/spector/Spector404View';

export const metadata: Metadata = {
  title: 'Ruta no encontrada | Productora EAR',
  description:
    'Encuentra al instante proveedores verificados, calcula tu presupuesto o habla con nuestro equipo.',
  robots: { index: false, follow: false },
};

export default function NotFound(): React.JSX.Element {
  return (
    <div className="pt-24">
      <Spector404View />
    </div>
  );
}
