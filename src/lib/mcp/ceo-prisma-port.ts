/**
 * ════════════════════════════════════════════════════════════════════════════
 * ADAPTADOR PRISMA DEL PUERTO DE LECTURA DEL CEO (INV-20 · SOLO LECTURA)
 * ════════════════════════════════════════════════════════════════════════════
 * Traduce el puerto `CeoReadPort` a consultas Prisma con `select` quirúrgico:
 *
 *   listConfirmedBookings → vendorBooking CONFIRMED (+ split 80/10/10) y
 *                           b2bBookingOrder en estados vivos.
 *   listCalendarBlocks    → calendarBlock (Price-Lock de 72 h).
 *   listLeads             → providerPaymentRequestLog (canal de captura).
 *   listCalls             → telephonyCallSession (Centralita oficial).
 *
 * GARANTÍAS:
 *  · Cero escrituras: no se invoca `create`, `update`, `delete` ni `$executeRaw`.
 *  · INV-20: ningún `findMany` sin `select`; `take` acotado por el llamante.
 *  · INV-14: NO se seleccionan `clientName`, `clientEmail` ni `clientPhone`. Del
 *    número de llamada sólo sobreviven los 3 últimos dígitos, enmascarados aquí
 *    mismo; el motor vuelve a enmascarar (defensa en profundidad).
 *  · Importes `Float` del ledger → CÉNTIMOS ENTEROS con `Math.round` (cero
 *    floats monetarios).
 *
 * MÓDULO DE SERVIDOR. Sólo Route Handlers / Server Actions / scripts tsx.
 * ════════════════════════════════════════════════════════════════════════════
 */

import type { PrismaClient } from '@prisma/client';

import type { CeoBookingRow, CeoCallRow, CeoCalendarBlockRow, CeoLeadRow, CeoReadPort } from '@/lib/mcp/ceo-query-tools';

/** Estados de `B2bBookingOrder` que representan una reserva VIVA (no borrador). */
const B2B_LIVE_STATUSES: readonly string[] = ['PENDING_ACK', 'CONFIRMED', 'PAID', 'DEPOSIT_PAID'];

/** Convierte euros `Float` del ledger a céntimos enteros (cero deriva). */
function toCents(eur: number | null | undefined): number {
  const value: number = typeof eur === 'number' && Number.isFinite(eur) ? eur : 0;
  return Math.round(value * 100);
}

/**
 * Enmascara el número en el ADAPTADOR: ninguna capa intermedia ve la línea en
 * claro. Devuelve `null` cuando no hay dígitos suficientes (nunca inventa).
 */
function maskFromNumber(raw: string): string | null {
  const digits: string = raw.replace(/\D/g, '');
  if (digits.length < 4) return null;
  return `••• ••• ${digits.slice(-3)}`;
}

/**
 * Construye el puerto sobre un cliente Prisma ya resuelto. La ruta inyecta el
 * singleton; el arnés inyecta un doble. Ninguna consulta escribe.
 */
export function createPrismaCeoReadPort(prisma: PrismaClient): CeoReadPort {
  return {
    async listConfirmedBookings({ sinceIso, limit }): Promise<readonly CeoBookingRow[]> {
      const since: Date = new Date(sinceIso);

      const vendorRows = await prisma.vendorBooking.findMany({
        where: { status: 'CONFIRMED', createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          status: true,
          totalPriceEur: true,
          depositPaidEur: true,
          splitArtistEur: true,
          splitEarEur: true,
          splitVimumeEur: true,
          eventDate: true,
          createdAt: true,
        },
      });

      const b2bRows = await prisma.b2bBookingOrder.findMany({
        where: { status: { in: [...B2B_LIVE_STATUSES] }, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          status: true,
          totalCents: true,
          depositTotalCents: true,
          eventDate: true,
          createdAt: true,
        },
      });

      const vendor: CeoBookingRow[] = vendorRows.map((row) => ({
        id: row.id,
        status: row.status,
        totalCents: toCents(row.totalPriceEur),
        depositCents: toCents(row.depositPaidEur),
        splitArtistaCents: toCents(row.splitArtistEur),
        splitEarOsCents: toCents(row.splitEarEur),
        splitVimumeCents: toCents(row.splitVimumeEur),
        createdAtIso: row.createdAt.toISOString(),
        eventDateIso: row.eventDate ? row.eventDate.toISOString() : null,
      }));

      // B2B ya publica céntimos enteros pero NO almacena el reparto por fila: se
      // sirven cuotas 0 para que el MOTOR declare `NO_SUMA_AL_TOTAL` — un hallazgo
      // visible — en lugar de inventar un split que la fila no contiene.
      const b2b: CeoBookingRow[] = b2bRows.map((row) => ({
        id: row.id,
        status: row.status,
        totalCents: row.totalCents,
        depositCents: row.depositTotalCents,
        splitArtistaCents: 0,
        splitEarOsCents: 0,
        splitVimumeCents: 0,
        createdAtIso: row.createdAt.toISOString(),
        eventDateIso: row.eventDate.length > 0 ? row.eventDate : null,
      }));

      return [...vendor, ...b2b]
        .sort((a, b) => (a.createdAtIso < b.createdAtIso ? 1 : a.createdAtIso > b.createdAtIso ? -1 : 0))
        .slice(0, limit);
    },

    async listCalendarBlocks({ sinceIso, limit }): Promise<readonly CeoCalendarBlockRow[]> {
      const since: Date = new Date(sinceIso);
      const rows = await prisma.calendarBlock.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          artistProfileId: true,
          date: true,
          amountCents: true,
          createdAt: true,
        },
      });

      return rows.map((row) => ({
        id: row.id,
        artistProfileId: row.artistProfileId ?? 'sin_asignar',
        dateIso: row.date ? row.date.toISOString() : 'sin_fecha',
        amountCents: row.amountCents ?? 0,
        createdAtIso: row.createdAt.toISOString(),
      }));
    },

    async listLeads({ sinceIso, limit }): Promise<readonly CeoLeadRow[]> {
      const since: Date = new Date(sinceIso);
      const rows = await prisma.providerPaymentRequestLog.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        // INV-14: NO se selecciona clientName / clientPhone / clientEmail.
        select: { channel: true, createdAt: true },
      });

      return rows.map((row) => {
        // El canal declara el túnel cuando el emisor lo etiqueta; si no, UNKNOWN.
        const channel: string = row.channel.length > 0 ? row.channel : 'sin_canal';
        const tunnel: CeoLeadRow['tunnel'] =
          /tunel[_-]?a|tunnel[_-]?a|conversacional/i.test(channel)
            ? 'A_CONVERSATIONAL'
            : /tunel[_-]?b|tunnel[_-]?b|chips/i.test(channel)
              ? 'B_CHIPS'
              : 'UNKNOWN';
        return { tunnel, channel, createdAtIso: row.createdAt.toISOString() };
      });
    },

    async listCalls({ sinceIso, limit }): Promise<readonly CeoCallRow[]> {
      const since: Date = new Date(sinceIso);
      const rows = await prisma.telephonyCallSession.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          intentDetected: true,
          detectedIntent: true,
          countryCode: true,
          fromNumber: true,
          quoteAmountCents: true,
          durationSeconds: true,
          durationSec: true,
          createdAt: true,
        },
      });

      return rows.map((row) => ({
        intent: row.intentDetected ?? row.detectedIntent ?? null,
        countryCode: row.countryCode,
        // El número NUNCA sale del adaptador en claro: se enmascara aquí mismo.
        fromMasked: maskFromNumber(row.fromNumber),
        quoteAmountCents: row.quoteAmountCents ?? null,
        durationSeconds: row.durationSeconds ?? row.durationSec ?? null,
        createdAtIso: row.createdAt.toISOString(),
      }));
    },
  };
}
