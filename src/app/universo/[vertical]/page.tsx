import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getVerticalPortal, type VerticalPortalContent } from '@/lib/universo/vertical-portals';
import { DualTunnelPortal } from '@/components/universo/DualTunnelPortal';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ vertical: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { vertical } = await params;
  const portal = getVerticalPortal(vertical);
  if (!portal) {
    return { title: 'Portal no encontrado · EAR OS', robots: { index: false, follow: false } };
  }
  return {
    title: `${portal.actNumber} · ${portal.name} | Productora EAR`,
    description: portal.heroCopy.slice(0, 158),
    robots: { index: false, follow: false },
  };
}

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🌌 /universo/[vertical] — PORTAL DE VERTICAL CON DOBLE TÚNEL COGNITIVO
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA CEO §3: al entrar en un Acto de la Home, este portal despliega:
 *   · Túnel A (Neural/Conversacional) · Túnel B (Chips Ocasión/Localidad/Clímax)
 *   · Diagnóstico logístico Hub Méntrida · Repertorio 35 temas (música)
 *   · Embudo elástico 3–20 pasos · Condición financiera soberana (50 % Edwin /
 *     100 € terceros) · Centralita (+34 693 693 048).
 * Ruta desconocida → `notFound()` (SEC-1: caso negativo primero).
 * ════════════════════════════════════════════════════════════════════════════
 */
export default async function UniversoVerticalPage({
  params,
}: PageProps): Promise<React.JSX.Element> {
  const { vertical } = await params;
  const portal: VerticalPortalContent | null = getVerticalPortal(vertical);
  if (!portal) {
    notFound();
  }
  return <DualTunnelPortal content={portal} />;
}
