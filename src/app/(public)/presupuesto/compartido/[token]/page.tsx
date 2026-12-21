import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/presupuesto/compartido",
    title: "Presupuesto Compartido en España · Eventos | Productora EAR",
    description: "Presupuesto Compartido con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
    robots: { index: false, follow: false },
  }),
  title: "Presupuesto Compartido en España · Eventos | Productora EAR",
  description: "Presupuesto Compartido con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  alternates: {
    canonical: "https://www.productoraear.com/presupuesto/compartido",
  },
};

interface SharedQuotePageProps {
  params: Promise<{ token: string }>;
}

const EUR_FMT = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCents(cents: number): string {
  return `${EUR_FMT.format(cents / 100)} €`;
}

export default async function SharedPresupuestoPage({
  params,
}: SharedQuotePageProps): Promise<React.JSX.Element> {
  const { token } = await params;
  const cleanToken = decodeURIComponent(token).trim();

  if (!cleanToken || cleanToken.length < 8) {
    notFound();
  }

  const proposal = await prisma.proposal
    .findFirst({
      where: {
        OR: [{ token: cleanToken }, { id: cleanToken }],
      },
      include: {
        lines: { orderBy: { order: 'asc' } },
      },
    })
    .catch(() => null);

  if (!proposal) {
    notFound();
  }

  let meta: {
    mode?: string;
    province?: string;
    eventDate?: string;
    pax?: number;
    unpricedSlugs?: string[];
  } = {};
  if (proposal.replyText) {
    try {
      meta = JSON.parse(proposal.replyText) as typeof meta;
    } catch {
      meta = {};
    }
  }

  const now = new Date();
  const expired =
    proposal.validUntil !== null && proposal.validUntil.getTime() < now.getTime();
  const hasClosedPrice =
    proposal.totalCents > 0 && proposal.lines.every((l) => l.totalCents > 0);
  const eventDateLabel =
    meta.eventDate ||
    (proposal.eventDate ? proposal.eventDate.toISOString().slice(0, 10) : 'Por confirmar');
  const provinceLabel = meta.province || proposal.location || 'España';

  return (
    <main className="min-h-screen bg-[#080807] pt-28 pb-24 px-4 sm:px-8 text-[#F4F1EA]">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="rounded-2xl border border-[#FFEEC8]/30 bg-[#08080C] p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {hasClosedPrice
                ? 'Paquete Llave en Mano · Precio Cerrado'
                : 'Paquete Llave en Mano · Centralita Verificando Precios'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] ${
                expired
                  ? 'border-rose-500/40 bg-rose-950/30 text-rose-300'
                  : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {expired
                ? 'Vigencia de 72 h expirada — requiere re-verificación'
                : `Vigente hasta ${proposal.validUntil ? proposal.validUntil.toISOString().slice(0, 10) : '72 h'}`}
            </span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl text-[#FFFBF2]">
            {proposal.title}
          </h1>

          <div className="flex flex-wrap gap-4 font-mono text-xs text-[#BDBAB3]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#FFEEC8]" />
              {eventDateLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#FFEEC8]" />
              {provinceLabel}
            </span>
            {typeof meta.pax === 'number' && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#FFEEC8]" />
                {meta.pax} asistentes
              </span>
            )}
          </div>
        </header>

        <section className="rounded-2xl border border-white/10 bg-[#0A0A0E] p-6 space-y-4">
          <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-[#FFEEC8]">
            Servicios incluidos en tu propuesta ({proposal.lines.length})
          </h2>

          <div className="divide-y divide-white/10">
            {proposal.lines.map((line) => (
              <div
                key={line.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-[#FFFBF2]">{line.description}</p>
                  <p className="font-mono text-[11px] uppercase text-[#8E8A80]">
                    {line.chapter}
                  </p>
                </div>
                <span className="font-mono text-sm tabular-nums text-[#FFEEC8]">
                  {line.totalCents > 0
                    ? formatCents(line.totalCents)
                    : 'Confirmando tarifa real en Centralita'}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
            <div>
              <p className="font-mono text-[11px] uppercase text-[#8E8A80]">
                {hasClosedPrice ? 'Importe total cerrado (IVA incl.)' : 'Fianza de bloqueo tras confirmación'}
              </p>
              <p className="font-serif text-2xl text-[#FFFBF2] tabular-nums">
                {hasClosedPrice
                  ? formatCents(proposal.totalCents)
                  : `${DEPOSITO_STRIPE_EUR},00 € deducibles`}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href={`/presupuesto?quote=${encodeURIComponent(proposal.token)}&provincia=${encodeURIComponent(provinceLabel)}&fecha=${encodeURIComponent(eventDateLabel)}`}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#f5c83b]"
              >
                <CheckCircle2 className="h-4 w-4" />
                {expired ? 'Re-verificar disponibilidad' : 'Abrir en configurador y abonar fianza'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={`https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
                  `Hola Productora EAR, consulto mi Paquete Llave en Mano ref. ${proposal.number} para ${provinceLabel} (${eventDateLabel}).`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/20 px-4 py-3 text-xs font-semibold text-[#FFFBF2] hover:border-[#FFEEC8]"
              >
                <PhoneCall className="h-4 w-4 text-[#FFEEC8]" />
                Centralita {CENTRALITA_EAR_OS}
              </a>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
