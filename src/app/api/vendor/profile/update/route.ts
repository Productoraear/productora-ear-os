import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const urlRegex = /(https?:\/\/[^\s]+)|(www\.[^\s]+)|([a-zA-Z0-9-]+\.[a-zA-Z]{2,})/gi;
const phoneRegex = /(?:\d[\s-]*){9,}/g;

const VendorProfileBioSchema = z.object({
  bio: z.string().trim().min(1, 'Bio is required'),
}).strict();

export async function POST(req: Request) {
  try {
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;
    const userId = auth.uid;

    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = VendorProfileBioSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Bio is required', issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const { bio } = parsed.data;

    // 1. Validar max 1000 palabras
    const wordCount = bio.trim().split(/\s+/).length;
    if (wordCount > 1000) {
      return NextResponse.json({ error: 'La biografía no puede exceder las 1000 palabras.' }, { status: 400 });
    }

    // 2. Anti-Sabotaje: Bloquear URLs y teléfonos
    if (urlRegex.test(bio)) {
      return NextResponse.json({ error: 'No se permiten enlaces o URLs en la biografía. Nuestro sistema lo ha bloqueado.' }, { status: 403 });
    }

    if (phoneRegex.test(bio)) {
      return NextResponse.json({ error: 'No se permiten números de teléfono en la biografía. Nuestro sistema lo ha bloqueado.' }, { status: 403 });
    }

    // 3. Actualizar perfil
    const updatedProfile = await prisma.vendorProfile.upsert({
      where: { userId },
      update: { bio },
      create: {
        userId,
        bio,
      },
    });

    return NextResponse.json({ success: true, profile: updatedProfile });
  } catch (error) {
    console.error('Error updating vendor profile:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
