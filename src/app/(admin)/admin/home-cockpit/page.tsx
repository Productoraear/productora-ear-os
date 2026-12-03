import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { listHomeActs } from '@/lib/home-acts/home-acts-store';
import { HomeCockpitClient } from './HomeCockpitClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Home Cockpit · Gestor Visual de Actos · EAR OS',
  description:
    'Panel de mando del CEO para editar fotos, textos, orden y verticales del scrollytelling de la Home sin tocar código.',
  robots: { index: false, follow: false },
};

/**
 * ════════════════════════════════════════════════════════════════════════════
 * /admin/home-cockpit — GESTOR VISUAL DE ACTOS (DIRECTIVA CEO §1)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component: verifica ADMIN en el servidor (SEC-1), lee los actos del
 * almacén canónico (PostgreSQL → JSON-SSOT → fallback, envelope AF-1) y entrega
 * el snapshot al cliente visual. Cualquier guardado invalida la caché de la
 * Home vía revalidatePath('/') en la API.
 * ════════════════════════════════════════════════════════════════════════════
 */
export default async function HomeCockpitPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/home-cockpit');
  }

  const snapshot = await listHomeActs();

  return <HomeCockpitClient initial={snapshot} />;
}
