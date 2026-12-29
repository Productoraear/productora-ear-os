import { NextResponse } from "next/server";
import { requireAdmin } from '@/lib/security/adminGuard';
import { prisma } from "@/lib/prisma";

export const runtime = 'nodejs';

export const dynamic = 'force-dynamic';

/**
 * 🛰️ API: GET /api/fleet/map
 * Estado global de la flota para el God Mode Dashboard.
 */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const units = await prisma.fleetUnit.findMany({
      include: {
        positions: {
          orderBy: { timestamp: 'desc' },
          take: 1
        },
        waybills: {
          where: { status: 'IN_TRANSIT' },
          take: 1
        }
      }
    });

    return NextResponse.json(units);

  } catch (error: unknown) {
    console.error('FLEET_MAP_ERROR:', error);
    return NextResponse.json({ error: "Failed to fetch map data" }, { status: 500 });
  }
}
