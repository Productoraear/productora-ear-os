/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SEED DE DEMOSTRACIÓN ETIQUETADO (W53_T31)
 * ════════════════════════════════════════════════════════════════════════════
 * Crea (o reutiliza) el artista demo `demo-career-os` con 90 días de
 * `MetricSnapshot` source:"demo", releases, gigs, contratos, royalties y
 * equipo. Reglas:
 *
 *   1. IDEMPOTENTE: mismo estado tras N ejecuciones. Los datos demo se
 *      regeneran por artista demo (deleteMany + create en la misma
 *      transacción), nunca se acumulan.
 *   2. NUNCA MEZCLA CON DATOS REALES: todas las filas se anclan al
 *      `artistProfile` del artista demo (slug `demo-career-os`), aislado del
 *      `CAREER_OWNER_ARTIST_ID` real. El campo `source` de cada
 *      `MetricSnapshot` es `"demo"` (AF-2: la UI lo declara como SIMULADO).
 *   3. CERO `any`, cero marcas de terceros (JUR-4). Dinero en céntimos.
 *
 * Uso (desde la raíz):
 *   npx tsx scripts/seed_career_demo.ts     (Exit 0 dos veces = idempotente)
 * ════════════════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';

import dotenv from 'dotenv';

import { prisma } from '@/lib/prisma';

if (fs.existsSync('.env.production.local')) dotenv.config({ path: '.env.production.local' });
if (fs.existsSync('.env.local')) dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

if (!process.env.POSTGRES_PRISMA_URL && process.env.DATABASE_URL) {
  process.env.POSTGRES_PRISMA_URL = process.env.DATABASE_URL;
}
if (!process.env.POSTGRES_URL_NON_POOLING && process.env.DATABASE_URL) {
  process.env.POSTGRES_URL_NON_POOLING = process.env.DATABASE_URL;
}

// ── Identidad del artista demo (aislada, jamás el dueño real) ────────────────

const DEMO_USER_EMAIL = 'demo-career@ear.local';
const DEMO_SLUG = 'demo-career-os';
const DEMO_STAGE_NAME = 'Artista Demo Career OS';
const DEMO_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Plataformas del registry SSOT usadas en el seed (nunca inventadas). */
const DEMO_PLATFORMS = ['spotify', 'youtube', 'instagram', 'ticketmaster'] as const;

/** Métricas por plataforma (MetricKey del registry). */
const DEMO_METRICS = {
  spotify: ['plays', 'listeners', 'followers', 'saves'],
  youtube: ['views', 'watch_minutes', 'followers'],
  instagram: ['followers', 'views', 'likes'],
  ticketmaster: ['tickets_sold', 'revenue_cents'],
} as const;

/** Resuelve (crea si falta) el usuario + artistProfile demo. */
async function resolveDemoArtistId(): Promise<string> {
  const existing = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true, artistProfile: { select: { id: true } } },
  });
  if (existing?.artistProfile !== null && existing?.artistProfile !== undefined) {
    return existing.artistProfile.id;
  }

  // Crea el dúo User → artistProfile (SSOT canónico, W53_T01).
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: DEMO_USER_EMAIL },
      update: {},
      create: { email: DEMO_USER_EMAIL, name: DEMO_STAGE_NAME },
      select: { id: true },
    });
    const profile = await tx.artistProfile.upsert({
      where: { slug: DEMO_SLUG },
      update: {},
      create: {
        userId: user.id,
        slug: DEMO_SLUG,
        stageName: DEMO_STAGE_NAME,
        displayName: DEMO_STAGE_NAME,
        status: 'PUBLISHED',
      },
      select: { id: true },
    });
    return profile.id;
  });
}

// ── Generación de datos demo (90 días) ───────────────────────────────────────

interface DemoMetricRow {
  readonly platformId: string;
  readonly metric: string;
  readonly value: number;
  readonly capturedAt: Date;
}

function buildDemoMetrics(artistId: string): DemoMetricRow[] {
  const rows: DemoMetricRow[] = [];
  const now = Date.now();
  for (let dayOffset = DEMO_DAYS - 1; dayOffset >= 0; dayOffset -= 1) {
    const capturedAt = new Date(now - dayOffset * DAY_MS);
    const season = 1 + Math.sin((dayOffset / DEMO_DAYS) * Math.PI * 2);
    for (const platformId of DEMO_PLATFORMS) {
      const metrics = DEMO_METRICS[platformId];
      for (const metric of metrics) {
        const base =
          metric === 'revenue_cents'
            ? 12_000 + Math.round(season * 4_000)
            : metric === 'plays' || metric === 'views'
              ? 800 + Math.round(season * 350)
              : 120 + Math.round(season * 60);
        rows.push({
          platformId,
          metric,
          value: base + ((artistId.length + dayOffset + metric.length) % 17),
          capturedAt,
        });
      }
    }
  }
  return rows;
}

/** Regenera TODOS los datos demo del artista en una transacción idempotente. */
async function seedDemoData(artistId: string): Promise<void> {
  const now = new Date();
  const metrics = buildDemoMetrics(artistId);

  await prisma.$transaction(async (tx) => {
    // Limpieza previa SOLO del artista demo (nunca toca datos reales).
    await tx.metricSnapshot.deleteMany({ where: { artistId } });
    await tx.release.deleteMany({ where: { artistId } });
    await tx.gig.deleteMany({ where: { artistId } });
    await tx.contract.deleteMany({ where: { artistId } });
    await tx.royaltyStatement.deleteMany({ where: { artistId } });
    await tx.teamMember.deleteMany({ where: { artistId } });
    await tx.platformConnection.deleteMany({ where: { artistId } });

    // Conexiones demo (estado honesto: sin OAuth real => not_connected).
    for (const platformId of DEMO_PLATFORMS) {
      await tx.platformConnection.create({
        data: { artistId, platformId, status: 'not_connected' },
        select: { id: true },
      });
    }

    // 90 días de MetricSnapshot con source:"demo" (AF-2, etiquetado).
    await tx.metricSnapshot.createMany({
      data: metrics.map((row) => ({
        artistId,
        platformId: row.platformId,
        metric: row.metric,
        value: row.value,
        capturedAt: row.capturedAt,
        source: 'demo',
      })),
    });

    // Release demo (sin UPC/ISRC inventados: null = no asignado).
    const releaseA = await tx.release.create({
      data: {
        artistId,
        title: 'Demo Single (Career OS)',
        type: 'SINGLE',
        releaseDate: new Date(now.getTime() - 40 * DAY_MS),
        label: 'Demo',
      },
      select: { id: true },
    });
    await tx.track.create({
      data: { releaseId: releaseA.id, title: 'Pista demo A', trackNumber: 1 },
      select: { id: true },
    });

    // Gig confirmado demo (caché en céntimos, INV-01-friendly).
    await tx.gig.create({
      data: {
        artistId,
        venue: 'Sala Demo',
        city: 'Méntrida',
        province: 'Toledo',
        eventDate: new Date(now.getTime() + 21 * DAY_MS),
        status: 'CONFIRMED',
        feeCents: 35_000,
        depositCents: 10_000,
        pax: 120,
      },
      select: { id: true },
    });

    // Contrato demo firmado (estado honesto).
    await tx.contract.create({
      data: {
        artistId,
        title: 'Contrato Demo Actuación',
        counterparty: 'Promotora Demo',
        status: 'SIGNED',
        amountCents: 35_000,
        signedAt: new Date(now.getTime() - 10 * DAY_MS),
        expiresAt: new Date(now.getTime() + 200 * DAY_MS),
      },
      select: { id: true },
    });

    // Royalty demo con reparto Soberano 80/10/10 (INV-02) en céntimos.
    await tx.royaltyStatement.create({
      data: {
        artistId,
        sourcePlatform: 'spotify',
        periodStart: new Date(now.getTime() - 30 * DAY_MS),
        periodEnd: now,
        grossCents: 100_000,
        taxWithheldCents: 10_000,
        netCents: 90_000,
        artistShareCents: 72_000,
        platformShareCents: 9_000,
        vimumeShareCents: 9_000,
      },
      select: { id: true },
    });

    // Equipo demo.
    await tx.teamMember.createMany({
      data: [
        {
          artistId,
          name: 'Manager Demo',
          role: 'MANAGER',
          email: 'manager-demo@ear.local',
          commissionBp: 1_500,
          isActive: true,
        },
        {
          artistId,
          name: 'Booker Demo',
          role: 'BOOKER',
          commissionBp: 800,
          isActive: true,
        },
      ],
    });
  });
}

async function main(): Promise<void> {
  const artistId = await resolveDemoArtistId();
  await seedDemoData(artistId);

  const [metricCount, releaseCount, gigCount, contractCount, teamCount] = await Promise.all([
    prisma.metricSnapshot.count({ where: { artistId } }),
    prisma.release.count({ where: { artistId } }),
    prisma.gig.count({ where: { artistId } }),
    prisma.contract.count({ where: { artistId } }),
    prisma.teamMember.count({ where: { artistId } }),
  ]);

  console.log(`[SEED DEMO] artista=${artistId} slug=${DEMO_SLUG}`);
  console.log(
    `[SEED DEMO] metricas=${metricCount} releases=${releaseCount} gigs=${gigCount} ` +
      `contratos=${contractCount} equipo=${teamCount} source=demo (idempotente)`,
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error('[SEED DEMO] ERROR:', error instanceof Error ? error.message : String(error));
    await prisma.$disconnect();
    process.exit(1);
  });

