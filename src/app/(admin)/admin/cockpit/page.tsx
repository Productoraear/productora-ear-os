import type { Metadata } from 'next';
import CeoCockpitHub from '@/components/admin/CeoCockpitHub';
import { B2GTenderFeedCard } from '@/components/admin/B2GTenderFeedCard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Sala de Mando CEO · Dirección Productora EAR',
  description:
    'Panel ejecutivo multi-rol de 8 ejes y herramientas locales que generan liquidaciones, contratos y dossiers con sello de integridad.',
  robots: { index: false, follow: false },
};

export default function CeoCockpitPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <CeoCockpitHub />
      <B2GTenderFeedCard />
    </div>
  );
}
