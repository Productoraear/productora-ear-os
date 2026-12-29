import { NextRequest, NextResponse } from 'next/server';
import { PaymentStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { MAX_TOTAL_ESTIMADO_EUR } from '@/lib/constants/ear-os-ssot';
import { requireAdmin } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const BudgetPaymentSchema = z.object({
  budgetId: z.string().trim().min(1, 'budgetId obligatorio.').max(120),
  expenseId: z.string().trim().max(120).nullable().optional(),
  categoryId: z.string().trim().max(120).nullable().optional(),
  amount: z.coerce.number().finite().positive('El importe debe ser positivo.'),
  paymentDate: z.string().trim().min(1, 'paymentDate obligatorio.').max(64),
  dueDate: z.string().trim().max(64).nullable().optional(),
  status: z.nativeEnum(PaymentStatus).optional().default(PaymentStatus.PENDING),
  notes: z.string().max(1000).nullable().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = BudgetPaymentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Datos de pago inválidos.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { budgetId, expenseId, categoryId, amount: parsedAmount, paymentDate, dueDate, status, notes } =
      parsed.data;

    if (parsedAmount > MAX_TOTAL_ESTIMADO_EUR) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'OUT_OF_BOUNDS_QUOTE',
          error: `El importe supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR} €).`,
        },
        { status: 400 },
      );
    }

    const parsedDate = new Date(paymentDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'paymentDate inválido.' },
        { status: 400 },
      );
    }
    const parsedDueDate = dueDate ? new Date(dueDate) : null;
    if (parsedDueDate && Number.isNaN(parsedDueDate.getTime())) {
      return NextResponse.json(
        { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'dueDate inválido.' },
        { status: 400 },
      );
    }

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          budgetId,
          expenseId: expenseId ?? null,
          categoryId: categoryId ?? null,
          amount: parsedAmount,
          paymentDate: parsedDate,
          dueDate: parsedDueDate,
          status,
          notes: notes ?? null,
        },
        include: {
          expense: true,
        },
      });

      if (status === 'COMPLETED') {
        if (categoryId) {
          await tx.budgetCategory.update({
            where: { id: categoryId },
            data: {
              paidAmount: { increment: parsedAmount },
              pendingAmount: { decrement: parsedAmount },
            },
          });
        }

        await tx.budget.update({
          where: { id: budgetId },
          data: {
            paidAmount: { increment: parsedAmount },
            pendingAmount: { decrement: parsedAmount },
          },
        });
      }

      return created;
    });

    revalidatePath('/budget');
    return NextResponse.json(payment, { status: 201 });
  } catch (error: unknown) {
    const prismaErr = error as { code?: string } | null;
    if (prismaErr?.code === 'P2002') {
      return NextResponse.json(
        { ok: false, errorCode: 'PAYMENT_CONFLICT', error: 'Pago duplicado.' },
        { status: 409 },
      );
    }
    if (prismaErr?.code === 'P2025') {
      return NextResponse.json(
        { ok: false, errorCode: 'BUDGET_NOT_FOUND', error: 'Presupuesto o categoría no encontrada.' },
        { status: 404 },
      );
    }
    console.error('Error creating payment:', error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json(
      { ok: false, errorCode: 'BUDGET_PAYMENT_INTERNAL_ERROR', error: 'Error al crear pago.' },
      { status: 500 },
    );
  }
}
