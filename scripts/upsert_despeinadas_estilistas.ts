import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
import {
  ClaimStatus,
  PrismaClient,
  Role,
  VendorCategory,
  VendorTier,
} from '@prisma/client';

export const DESPEINADAS_RECORD = {
  slug: 'despeinadas-estilistas',
  kind: 'moda',
  displayName: 'Despeinadas Estilistas',
  email: 'despeinadas-estilistas@productoraear.com',
  city: 'Méntrida',
  province: 'Toledo',
  additionalProvinces: ['Madrid'],
  dailyConcurrentCapacity: 2,
  reviewCount: 0,
  canonicalVertical: 'SERVICIOS_COMPLEMENTARIOS',
  subsector: 'moda',
  bio: 'Estilismo, peluquería y maquillaje nupcial y de eventos en Méntrida (Toledo) con cobertura en la Comunidad de Madrid.',
} as const;

export async function upsertDespeinadasEstilistas(prisma: PrismaClient): Promise<void> {
  const user = await prisma.user.upsert({
    where: { email: DESPEINADAS_RECORD.email },
    update: {
      name: DESPEINADAS_RECORD.displayName,
      displayName: DESPEINADAS_RECORD.displayName,
      role: Role.PROVIDER,
    },
    create: {
      email: DESPEINADAS_RECORD.email,
      name: DESPEINADAS_RECORD.displayName,
      displayName: DESPEINADAS_RECORD.displayName,
      role: Role.PROVIDER,
    },
  });

  await prisma.vendorProfile.upsert({
    where: { userId: user.id },
    update: {
      stageName: DESPEINADAS_RECORD.displayName,
      bio: DESPEINADAS_RECORD.bio,
      status: 'ACTIVE',
    },
    create: {
      userId: user.id,
      tier: VendorTier.FREE,
      stageName: DESPEINADAS_RECORD.displayName,
      bio: DESPEINADAS_RECORD.bio,
      status: 'ACTIVE',
    },
  });

  await prisma.providerProfile.upsert({
    where: { slug: DESPEINADAS_RECORD.slug },
    update: {
      name: DESPEINADAS_RECORD.displayName,
      companyName: DESPEINADAS_RECORD.displayName,
      category: VendorCategory.DECORACION_ILUMINACION,
      city: DESPEINADAS_RECORD.city,
      province: DESPEINADAS_RECORD.province,
      location: `${DESPEINADAS_RECORD.city} (${DESPEINADAS_RECORD.province}) · ${DESPEINADAS_RECORD.additionalProvinces.join(', ')}`,
      reviewsCount: DESPEINADAS_RECORD.reviewCount,
      isVerified: true,
      claimStatus: ClaimStatus.VERIFIED_ACTIVE,
      status: 'ACTIVE_VERIFIED',
      supportedVerticals: ['bodas', DESPEINADAS_RECORD.kind],
      description: DESPEINADAS_RECORD.bio,
      userId: user.id,
    },
    create: {
      slug: DESPEINADAS_RECORD.slug,
      name: DESPEINADAS_RECORD.displayName,
      companyName: DESPEINADAS_RECORD.displayName,
      category: VendorCategory.DECORACION_ILUMINACION,
      city: DESPEINADAS_RECORD.city,
      province: DESPEINADAS_RECORD.province,
      location: `${DESPEINADAS_RECORD.city} (${DESPEINADAS_RECORD.province}) · ${DESPEINADAS_RECORD.additionalProvinces.join(', ')}`,
      reviewsCount: DESPEINADAS_RECORD.reviewCount,
      isVerified: true,
      claimStatus: ClaimStatus.VERIFIED_ACTIVE,
      status: 'ACTIVE_VERIFIED',
      supportedVerticals: ['bodas', DESPEINADAS_RECORD.kind],
      description: DESPEINADAS_RECORD.bio,
      userId: user.id,
    },
  });

  await prisma.providerMarketplaceMeta.upsert({
    where: { providerSlug: DESPEINADAS_RECORD.slug },
    update: {
      canonicalVertical: DESPEINADAS_RECORD.canonicalVertical,
      subsector: DESPEINADAS_RECORD.subsector,
      additionalProvinces: [...DESPEINADAS_RECORD.additionalProvinces],
      dailyConcurrentCapacity: DESPEINADAS_RECORD.dailyConcurrentCapacity,
      verified2025: true,
    },
    create: {
      providerSlug: DESPEINADAS_RECORD.slug,
      canonicalVertical: DESPEINADAS_RECORD.canonicalVertical,
      subsector: DESPEINADAS_RECORD.subsector,
      additionalProvinces: [...DESPEINADAS_RECORD.additionalProvinces],
      dailyConcurrentCapacity: DESPEINADAS_RECORD.dailyConcurrentCapacity,
      verified2025: true,
    },
  });

  const shaHash = createHash('sha256')
    .update(DESPEINADAS_RECORD.slug, 'utf8')
    .digest('hex');

  await prisma.vendorShadowProfile.upsert({
    where: { shaHash },
    update: {
      name: DESPEINADAS_RECORD.displayName,
      category: DESPEINADAS_RECORD.kind,
      province: DESPEINADAS_RECORD.province,
      municipality: DESPEINADAS_RECORD.city,
      reviewsCount: DESPEINADAS_RECORD.reviewCount,
      description: DESPEINADAS_RECORD.bio,
      status: 'VERIFIED_ACTIVE',
    },
    create: {
      id: DESPEINADAS_RECORD.slug,
      shaHash,
      name: DESPEINADAS_RECORD.displayName,
      category: DESPEINADAS_RECORD.kind,
      province: DESPEINADAS_RECORD.province,
      municipality: DESPEINADAS_RECORD.city,
      reviewsCount: DESPEINADAS_RECORD.reviewCount,
      description: DESPEINADAS_RECORD.bio,
      imageUrls: [],
      claimToken: `claim-${DESPEINADAS_RECORD.slug}`,
      status: 'VERIFIED_ACTIVE',
    },
  });
}

async function main(): Promise<void> {
  dotenv.config({ path: '.env' });
  dotenv.config({ path: '.env.local', override: true });
  const prisma = new PrismaClient();
  try {
    await upsertDespeinadasEstilistas(prisma);
    console.log(
      `[OK] Upsert idempotente completado: ${DESPEINADAS_RECORD.slug} (kind=${DESPEINADAS_RECORD.kind}, city=${DESPEINADAS_RECORD.city}, province=${DESPEINADAS_RECORD.province}, additionalProvinces=${DESPEINADAS_RECORD.additionalProvinces.join(',')}, dailyConcurrentCapacity=${DESPEINADAS_RECORD.dailyConcurrentCapacity}, reviewCount=${DESPEINADAS_RECORD.reviewCount})`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  process.argv[1].endsWith('upsert_despeinadas_estilistas.ts');

if (isDirectEntry) {
  main().catch((err) => {
    console.error('[FAIL] Error en upsert_despeinadas_estilistas:', err);
    process.exit(1);
  });
}
