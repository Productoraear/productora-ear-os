import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { FileText } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getStripe } from '@/lib/payments';
import { calculateHaversineDistance } from '@/features/search/utils/mentridaDistanceEngine';
import { ReservaConfirmadaLiveView } from '@/features/fleet/ui/ReservaConfirmadaLiveView';
import type { ClientLiveTrackingData } from '@/features/fleet/ui/ClientLiveTrackingDrawer';
import { CENTRALITA } from '@/lib/phone-constants';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/boda/reserva-confirmada",
    title: "Reserva de Boda Confirmada en España | Productora EAR",
    description: "Reserva de Boda Confirmada con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
    robots: { index: false, follow: false },
  }),
  title: "Reserva de Boda Confirmada en España | Productora EAR",
  description: "Reserva de Boda Confirmada con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/boda/reserva-confirmada",
  },
};

interface ReservaConfirmadaPageProps {
  searchParams: Promise<{
    session_id?: string;
    production_id?: string;
    order_id?: string;
    quote?: string;
    tipo?: string;
  }>;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asCoords(
  value: unknown,
  fallback: { lat: number; lng: number }
): { lat: number; lng: number } {
  const rec = asRecord(value);
  return {
    lat: asNumber(rec.lat, fallback.lat),
    lng: asNumber(rec.lng, fallback.lng),
  };
}

/**
 * Server Component: resuelve searchParams (async), confirma el pago del presupuesto
 * si procede vía PATCH /api/quotes/lock, consulta ProductionEvent o la sesión Stripe
 * y construye el ClientLiveTrackingData inicial para el mapa Leaflet HD + drawer.
 */
export default async function ReservaConfirmadaPage({
  searchParams,
}: ReservaConfirmadaPageProps) {
  const resolvedParams = await searchParams;
  const sessionId = resolvedParams.session_id ?? '';
  const productionId = resolvedParams.production_id ?? '';
  const quoteParam = resolvedParams.quote ?? '';

  let confirmedQuoteToken = quoteParam;

  if (sessionId) {
    try {
      const hdrs = await headers();
      const host = hdrs.get('host');
      const proto = hdrs.get('x-forwarded-proto') || 'http';
      const internalOrigin =
        (host ? `${proto}://${host}` : null) ||
        process.env.NEXT_PUBLIC_APP_URL ||
        `http://127.0.0.1:${process.env.PORT || '3007'}`;

      const confirmRes = await fetch(`${internalOrigin}/api/quotes/lock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CONFIRM_PAYMENT',
          stripeSessionId: sessionId,
          ...(quoteParam ? { quoteToken: quoteParam } : {}),
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });

      if (confirmRes.ok) {
        const confirmJson = (await confirmRes.json()) as {
          ok?: boolean;
          quoteToken?: string;
        };
        if (confirmJson.ok && typeof confirmJson.quoteToken === 'string') {
          confirmedQuoteToken = confirmJson.quoteToken;
        }
      }
    } catch {
      // Confirmación no bloqueante: el mapa de seguimiento sigue operativo.
    }
  }

  let initialData: ClientLiveTrackingData | null = null;

  if (productionId) {
    try {
      const production = await prisma.productionEvent.findUnique({
        where: { id: productionId },
      });

      if (production) {
        const metadata = asRecord(production.metadata);
        const convoy = asRecord(metadata.convoy);

        const destinationCoords = asCoords(convoy.destinationCoords, {
          lat: 40.2383,
          lng: -4.1956,
        });
        const originCoords = asCoords(convoy.originCoords, {
          lat: 40.2383,
          lng: -4.1956,
        });

        let currentLocationCoords = originCoords;
        let speedKmh = 0;
        let currentStatus:
          | 'EN_ORIGEN'
          | 'EN_TRANSITO'
          | 'EN_DESTINO'
          | 'COMPLETADO' = 'EN_ORIGEN';

        const fleetUnitId = asString(convoy.fleetUnitId, '');
        if (fleetUnitId) {
          const lastPosition = await prisma.fleetPosition.findFirst({
            where: { unitId: fleetUnitId },
            orderBy: { timestamp: 'desc' },
          });
          if (lastPosition) {
            currentLocationCoords = {
              lat: lastPosition.latitude,
              lng: lastPosition.longitude,
            };
            speedKmh = Math.round(lastPosition.speed ?? 0);
            currentStatus = speedKmh > 5 ? 'EN_TRANSITO' : 'EN_ORIGEN';
          }
        }

        const remainingKm = calculateHaversineDistance(
          currentLocationCoords.lat,
          currentLocationCoords.lng,
          destinationCoords.lat,
          destinationCoords.lng
        );
        const effectiveSpeed = speedKmh > 5 ? speedKmh : 60;
        const etaMinutes = Math.max(
          1,
          Math.round((remainingKm / effectiveSpeed) * 60)
        );

        const slotTime = asString(metadata.timeSlot || metadata.horaTramo, '18:00');
        const dateFormatted = production.eventDate
          ? new Date(production.eventDate).toLocaleDateString('es-ES', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : '';

        initialData = {
          bookingId: production.id,
          clientName: asString(production.clientName, 'Cliente Productora EAR'),
          venueName: asString(production.location, production.title),
          venueAddress: asString(
            production.location,
            'Dirección pendiente de confirmar'
          ),
          destinationCoords,
          originPointName: asString(
            convoy.originPointName,
            'Base Logística Productora EAR'
          ),
          originCoords,
          currentLocationCoords,
          assignedProviderName: asString(
            convoy.assignedProviderName || metadata.artistName,
            'Productora EAR'
          ),
          driverName: asString(convoy.driverName, 'Jefe de Convoy Productora EAR'),
          driverPhone: asString(convoy.driverPhone, CENTRALITA.phone),
          vehiclePlate: asString(convoy.vehiclePlate, 'PENDIENTE'),
          vehicleModel: asString(
            convoy.vehicleModel,
            'Furgón Logístico Productora EAR'
          ),
          currentStatus,
          etaMinutes,
          speedKmh,
          depositStripeConfirmed:
            convoy.depositStripeConfirmed === true || Boolean(sessionId),
          clientAccessNotes: asString(
            convoy.clientAccessNotes,
            'Acceso por el portón principal. El convoy se anunciará por teléfono al llegar.'
          ),
          timeSlot: slotTime,
          eventDate: asString(metadata.fecha, dateFormatted),
          serviceType: asString(metadata.formato, 'Artista / Agrupación de Gala'),
          bufferMinutes: asNumber(metadata.bufferMinutes, 30),
        };
      }
    } catch {
      initialData = null;
    }
  }

  // Fallback si viene directamente de Stripe Checkout sin productionId en query
  if (!initialData && sessionId) {
    try {
      const stripe = getStripe();
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session && session.metadata) {
        const meta = session.metadata;
        initialData = {
          bookingId: meta.orderId || sessionId,
          clientName: asString(
            session.customer_details?.name,
            'Cliente Productora EAR'
          ),
          venueName: asString(
            meta.municipio || 'Ubicación Confirmada',
            'Ubicación de Gala'
          ),
          venueAddress: asString(meta.municipio, 'Provincia / Sede Seleccionada'),
          destinationCoords: { lat: 40.4168, lng: -3.7038 },
          originPointName: 'Base Logística Productora EAR',
          originCoords: { lat: 40.2383, lng: -4.1956 },
          currentLocationCoords: { lat: 40.2383, lng: -4.1956 },
          assignedProviderName: asString(
            meta.artistName,
            'Artista de Catálogo Verificado'
          ),
          driverName: 'Despacho Central Productora EAR',
          driverPhone: CENTRALITA.phone,
          vehiclePlate: 'EAR-VERIFICADO',
          vehicleModel: 'Logística In Situ',
          currentStatus: 'EN_ORIGEN',
          etaMinutes: 45,
          speedKmh: 0,
          depositStripeConfirmed: true,
          clientAccessNotes:
            'Reserva con bloqueo de tramo horario y margen previo de 30 min para accesos y montaje.',
          timeSlot: asString(meta.horaTramo, '18:00'),
          eventDate: asString(meta.fecha, 'Fecha Confirmada'),
          serviceType: asString(meta.formato, 'Artista / Agrupación'),
          bufferMinutes: asNumber(meta.bufferMinutes, 30),
        };
      }
    } catch {
      // Ignorar fallos de Stripe en local
    }
  }

  const dossierParams = new URLSearchParams();
  if (sessionId) dossierParams.set('session_id', sessionId);
  if (confirmedQuoteToken) dossierParams.set('token', confirmedQuoteToken);
  const dossierHref = dossierParams.toString()
    ? `/api/dossier/pdf?${dossierParams.toString()}`
    : null;

  return (
    <div className="relative">
      <ReservaConfirmadaLiveView
        sessionId={sessionId}
        productionId={productionId}
        initialData={initialData}
      />

      {dossierHref ? (
        <div className="fixed bottom-4 right-4 z-[600] flex flex-wrap items-center gap-2">
          <a
            href={dossierHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#FFEEC8]/60 bg-black/90 px-4 py-2 text-xs font-bold text-[#FFEEC8] shadow-xl backdrop-blur-md transition hover:bg-[#FFEEC8] hover:text-black"
          >
            <FileText className="h-4 w-4" />
            Descargar Dossier Oficial (PDF)
          </a>
        </div>
      ) : null}
    </div>
  );
}
