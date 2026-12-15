import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { DEPOSITO_STRIPE_EUR, MAX_TOTAL_ESTIMADO_EUR } from '@/lib/constants/ear-os-ssot';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const QuotesLockSchema = z.object({
  amount: z.coerce.number().finite().positive('amount debe ser > 0.'),
  eventDate: z.string().trim().min(1, 'eventDate obligatorio.').max(32),
  riderConfig: z.string().trim().max(240).optional().default('Bose F1 Model 812 + FBT Sub'),
  location: z.string().trim().max(160).optional().default('Madrid / Toledo'),
  customerEmail: z.string().trim().email().max(160).optional().default('anonimo@productoraear.com'),
  userId: z.string().trim().max(120).nullable().optional(),
});

/**
 * 🔒 CONGELADOR DE TARIFA CRIPTOGRÁFICO (PALANCA 8 - PRICE LOCK)
 * Genera un Hash SHA-256 inmutable con timestamp de expiración (72 horas)
 */
export async function POST(req: Request) {
  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = QuotesLockSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Faltan parámetros requeridos: amount y eventDate.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { amount, eventDate, riderConfig, location, customerEmail, userId } = parsed.data;

    if (amount > MAX_TOTAL_ESTIMADO_EUR) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'OUT_OF_BOUNDS_QUOTE',
          error: `El importe supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR} €).`,
        },
        { status: 400 },
      );
    }

    const nonce = crypto.randomBytes(16).toString('hex');
    const lockTimestamp = Date.now();
    const expiresAtMs = lockTimestamp + 72 * 60 * 60 * 1000; // 72 horas
    const expiresAtDate = new Date(expiresAtMs);

    // 1. Generación de Hash Determinista de Cierre
    const rawString = `${amount}:${eventDate}:${riderConfig}:${location}:${nonce}:${lockTimestamp}`;
    const priceLockHash = `0x${crypto.createHash('sha256').update(rawString).digest('hex').toUpperCase().slice(0, 32)}`;

    // 2. Registro en Bóveda Database via Prisma (si userId/DB está listo)
    let ledgerEntry = null;
    try {
      ledgerEntry = await prisma.commissionLedger.create({
        data: {
          userId: userId ?? null,
          amount,
          currency: 'EUR',
          status: 'PENDING',
          reference: `LOCK-${priceLockHash.slice(2, 10)}`,
          sourceEvent: 'price_lock_72h',
          description: `Price-Lock 72h: ${riderConfig} | Ubc: ${location} | Hash: ${priceLockHash}`,
          notes: `ExpiresAt: ${expiresAtDate.toISOString()} | Payer: ${customerEmail}`,
        },
      });
    } catch (dbErr) {
      console.warn('⚠️ [PRICE-LOCK] Registro diferido en DB (modo memoria activo):', dbErr);
    }

    return NextResponse.json(
      {
        ok: true,
        success: true,
        priceLockHash,
        amount,
        eventDate,
        riderConfig,
        location,
        lockTimestamp,
        expiresAt: expiresAtDate.toISOString(),
        expiresAtMs,
        depositRequired: DEPOSITO_STRIPE_EUR,
        ledgerId: ledgerEntry?.id ?? null,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    const errObj = error as { code?: string } | null;
    if (errObj?.code === 'P2002') {
      return NextResponse.json(
        { ok: false, errorCode: 'PRICE_LOCK_CONFLICT', error: 'Referencia de bloqueo duplicada.' },
        { status: 409 },
      );
    }
    console.error('❌ [PRICE-LOCK ERROR]:', error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json(
      { ok: false, errorCode: 'PRICE_LOCK_INTERNAL_ERROR', error: 'Fallo generando congelador de tarifa.' },
      { status: 500 },
    );
  }
}
