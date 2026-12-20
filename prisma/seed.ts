import { PrismaClient, Role, WaybillStatus, VendorCategory, ClaimStatus, CommissionStatus } from '@prisma/client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { upsertDespeinadasEstilistas } from '../scripts/upsert_despeinadas_estilistas';

interface SovereignSeedProvider {
  readonly slug: string;
  readonly vendorId: string | null;
  readonly name: string;
  readonly trojanCategory: string;
  readonly prismaCategory: keyof typeof VendorCategory;
  readonly catalogCategory: string;
  readonly tier: 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER';
  readonly claimStatus: keyof typeof ClaimStatus;
  readonly province: string | null;
  readonly city: string | null;
  readonly contactPhone: string;
  readonly basePriceEur: number | null;
  readonly rating: number | null;
  readonly reviewsCount: number;
  readonly hdPhotos: readonly string[];
}

interface SovereignProvidersSeedFile {
  readonly trojanShowcase: {
    readonly partidasMusicales: ReadonlyArray<{
      readonly code: string;
      readonly name: string;
      readonly summary: string;
      readonly floorPriceEur: number;
    }>;
    readonly equipamientoAcustico: {
      readonly paSystem: string;
      readonly wirelessMics: string;
      readonly digitalMixer: string;
      readonly wattsMaxRider: number;
    };
  };
  readonly sovereignOnboarding: {
    readonly providerSlug: string;
    readonly catalogCategory: string;
    readonly fields: ReadonlyArray<{
      readonly key: string;
      readonly value: string | number | boolean | readonly string[];
    }>;
  };
  readonly providers: readonly SovereignSeedProvider[];
}

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Poblando base de datos PostgreSQL con grafo maestro de datos de EAR OS...');

  // 1. Usuario Artista Principal (Edwin Agudelo)
  const artistUser = await prisma.user.upsert({
    where: { email: 'edwin@productoraear.com' },
    update: {
      name: 'Edwin Agudelo',
      displayName: 'Edwin Agudelo',
      role: Role.ARTIST,
      rank: 'S-Class Principal'
    },
    create: {
      id: 'usr-sovereign-01',
      email: 'edwin@productoraear.com',
      name: 'Edwin Agudelo',
      displayName: 'Edwin Agudelo',
      role: Role.ARTIST,
      rank: 'S-Class Principal'
    }
  });
  console.log('  ✔ Usuario Artista verificado:', artistUser.email);

  // 2. Perfil Artístico
  const artistProfile = await prisma.artistProfile.upsert({
    where: { userId: artistUser.id },
    update: {
      displayName: 'Edwin Agudelo',
      stageName: 'Edwin Agudelo Tenor',
      bio: 'Tenor Lírico y Director Artístico de Productora EAR. 100% valoraciones 5.0 en Bodas.net.',
      status: 'PUBLISHED',
      genres: ['Mariachi de Gala', 'Música Sacra', 'Pop Lírico', 'Boleros']
    },
    create: {
      id: 'ap-sovereign-01',
      userId: artistUser.id,
      slug: 'edwin-agudelo',
      stageName: 'Edwin Agudelo Tenor',
      displayName: 'Edwin Agudelo',
      bio: 'Tenor Lírico y Director Artístico de Productora EAR. 100% valoraciones 5.0 en Bodas.net.',
      status: 'PUBLISHED',
      genres: ['Mariachi de Gala', 'Música Sacra', 'Pop Lírico', 'Boleros']
    }
  });
  console.log('  ✔ Perfil Artístico verificado:', artistProfile.stageName);

  // 3. Aura Wallet del Artista
  const wallet = await prisma.auraWallet.upsert({
    where: { userId: artistUser.id },
    update: {
      balance: 15450.0,
      currency: 'EUR',
      walletAddress: '0xEAR_AURA_SOVEREIGN_MASTER'
    },
    create: {
      id: 'wal-sovereign-01',
      userId: artistUser.id,
      balance: 15450.0,
      currency: 'EUR',
      walletAddress: '0xEAR_AURA_SOVEREIGN_MASTER'
    }
  });
  console.log('  ✔ Aura Wallet verificada. Balance:', wallet.balance, wallet.currency);

  // 4. Perfil de Proveedor Soberano (Productora EAR Sovereign)
  const provider = await prisma.providerProfile.upsert({
    where: { slug: 'productora-ear-sovereign' },
    update: {
      name: 'Productora EAR Sovereign',
      companyName: 'Productora EAR S.L.',
      category: VendorCategory.FINCA_ALQUILER,
      city: 'Madrid',
      location: 'Madrid & Toledo',
      phone: '+34693693048',
      email: 'hola@productoraear.com',
      isVerified: true,
      claimStatus: ClaimStatus.VERIFIED_ACTIVE,
      roiGuaranteeScore: 9.8,
      roiProjected: 3.5
    },
    create: {
      id: 'pv-sovereign-01',
      slug: 'productora-ear-sovereign',
      name: 'Productora EAR Sovereign',
      companyName: 'Productora EAR S.L.',
      category: VendorCategory.FINCA_ALQUILER,
      city: 'Madrid',
      location: 'Madrid & Toledo',
      phone: '+34693693048',
      email: 'hola@productoraear.com',
      isVerified: true,
      claimStatus: ClaimStatus.VERIFIED_ACTIVE,
      roiGuaranteeScore: 9.8,
      roiProjected: 3.5
    }
  });
  console.log('  ✔ Perfil Proveedor verificado:', provider.name);

  // 5. Usuario y Perfil de Cliente Demostración
  const clientUser = await prisma.user.upsert({
    where: { email: 'contacto@bodaspremiummadrid.es' },
    update: {
      name: 'Bodas Premium Madrid',
      displayName: 'Bodas Premium Madrid',
      role: Role.CLIENT
    },
    create: {
      id: 'usr-client-01',
      email: 'contacto@bodaspremiummadrid.es',
      name: 'Bodas Premium Madrid',
      displayName: 'Bodas Premium Madrid',
      role: Role.CLIENT
    }
  });

  const clientProfile = await prisma.clientProfile.upsert({
    where: { userId: clientUser.id },
    update: {
      companyName: 'Bodas Premium Madrid'
    },
    create: {
      id: 'cp-demo-01',
      userId: clientUser.id,
      companyName: 'Bodas Premium Madrid'
    }
  });
  console.log('  ✔ Perfil Cliente verificado:', clientProfile.companyName);

  // 6. Hoja de Ruta / Waybill S-Class (Relacionada con Artista, Proveedor y Cliente)
  const waybill = await prisma.waybill.upsert({
    where: { id: 'wb-demo-01' },
    update: {
      referenceCode: 'EAR-2026-001',
      status: WaybillStatus.COMPLETED,
      originLabel: 'Estudio Méntrida',
      destinationLabel: 'Escorial Park',
      distanceMeters: 45000,
      notes: 'Sonorización Bose F1 2.000W, Shure Axient Digital y protocolo de gala 12 W/pax.',
      artistProfileId: artistProfile.id,
      providerProfileId: provider.id,
      clientProfileId: clientProfile.id
    },
    create: {
      id: 'wb-demo-01',
      referenceCode: 'EAR-2026-001',
      status: WaybillStatus.COMPLETED,
      originLabel: 'Estudio Méntrida',
      destinationLabel: 'Escorial Park',
      distanceMeters: 45000,
      notes: 'Sonorización Bose F1 2.000W, Shure Axient Digital y protocolo de gala 12 W/pax.',
      artistProfileId: artistProfile.id,
      providerProfileId: provider.id,
      clientProfileId: clientProfile.id
    }
  });
  console.log('  ✔ Waybill creada/verificada:', waybill.referenceCode, `[${waybill.status}]`);

  // 7. Registro de Comisión en Ledger (Split 80/10/10)
  const ledger = await prisma.commissionLedger.upsert({
    where: { id: 'cl-demo-01' },
    update: {
      amount: 350.0,
      currency: 'EUR',
      status: CommissionStatus.PAID,
      reference: 'REF-BODAS-2026-001',
      sourceEvent: 'Boda de Gala El Escorial',
      notes: 'Split Soberano: 80% Artista (280€) / 10% EAR OS (35€) / 10% VIMUME (35€)'
    },
    create: {
      id: 'cl-demo-01',
      userId: artistUser.id,
      amount: 350.0,
      currency: 'EUR',
      status: CommissionStatus.PAID,
      reference: 'REF-BODAS-2026-001',
      sourceEvent: 'Boda de Gala El Escorial',
      notes: 'Split Soberano: 80% Artista (280€) / 10% EAR OS (35€) / 10% VIMUME (35€)'
    }
  });
  console.log('  ✔ Asiento en CommissionLedger verificado:', ledger.reference, `(${ledger.amount} €)`);

  // 8. Ingesta Masiva del Escáner Caballo de Troya (`prisma/seeds/sovereign_providers_seed.json`)
  const sovereignSeedPath = path.join(process.cwd(), 'prisma', 'seeds', 'sovereign_providers_seed.json');
  if (existsSync(sovereignSeedPath)) {
    const seedPayload = JSON.parse(readFileSync(sovereignSeedPath, 'utf8')) as SovereignProvidersSeedFile;
    const gear = seedPayload.trojanShowcase.equipamientoAcustico;

    // 8.1 Rider Acústico Oficial (Bose F1 + Shure Axient Digital + Behringer XR18)
    await prisma.providerProfile.update({
      where: { id: provider.id },
      data: {
        technicalRider: {
          upsert: {
            update: {
              powerRequirementWatts: gear.wattsMaxRider,
              mixerModel: gear.digitalMixer,
              micSystem: gear.wirelessMics,
              paSpeakers: gear.paSystem,
            },
            create: {
              powerRequirementWatts: gear.wattsMaxRider,
              mixerModel: gear.digitalMixer,
              micSystem: gear.wirelessMics,
              paSpeakers: gear.paSystem,
            },
          },
        },
      },
    });

    // 8.2 Partidas Musicales del Escaparate (Ceremonia, Cóctel, Banquete, Fiesta)
    await prisma.providerPackage.deleteMany({ where: { providerId: provider.id } });
    if (seedPayload.trojanShowcase.partidasMusicales.length > 0) {
      await prisma.providerPackage.createMany({
        data: seedPayload.trojanShowcase.partidasMusicales.map((partida) => ({
          providerId: provider.id,
          name: `${partida.code} · ${partida.name}`,
          basePrice: partida.floorPriceEur,
          servicesIncluded: partida.summary,
        })),
      });
    }

    // 8.3 Campos Tipados de Ficha Universal (380-field catalog keys)
    for (const field of seedPayload.sovereignOnboarding.fields) {
      const serialized = Array.isArray(field.value) ? field.value.join('\n') : String(field.value);
      await prisma.providerProfileField.upsert({
        where: {
          uniq_provider_field: {
            providerSlug: seedPayload.sovereignOnboarding.providerSlug,
            fieldKey: field.key,
          },
        },
        update: {
          valueText: serialized,
          category: seedPayload.sovereignOnboarding.catalogCategory,
          updatedBy: 'trojan-harvest-seeder',
        },
        create: {
          providerSlug: seedPayload.sovereignOnboarding.providerSlug,
          fieldKey: field.key,
          valueText: serialized,
          category: seedPayload.sovereignOnboarding.catalogCategory,
          updatedBy: 'trojan-harvest-seeder',
        },
      });
    }

    // 8.4 Inserción por lotes de proveedores cosechados (Contact-Gate + Categorías Homologadas)
    const batchSize = 500;
    let seededProviders = 0;
    for (let i = 0; i < seedPayload.providers.length; i += batchSize) {
      const slice = seedPayload.providers.slice(i, i + batchSize);
      const batchData = slice
        .filter((item) => item.slug !== 'productora-ear-sovereign')
        .map((item) => ({
          slug: item.slug,
          name: `${item.name} [${item.slug.slice(0, 24)}]`,
          companyName: item.name,
          category: VendorCategory[item.prismaCategory] ?? VendorCategory.FINCA_ALQUILER,
          city: item.city ?? undefined,
          province: item.province ?? 'España',
          location: [item.city, item.province].filter(Boolean).join(', ') || 'España',
          phone: item.contactPhone,
          isVerified: item.tier !== 'DIRECTORY_UNCLAIMED',
          claimStatus: ClaimStatus[item.claimStatus] ?? ClaimStatus.GHOST_UNCLAIMED,
          rating: item.rating ?? 4.8,
          reviewsCount: item.reviewsCount,
          basePrice: item.basePriceEur ?? 500,
          status: item.tier !== 'DIRECTORY_UNCLAIMED' ? 'ACTIVE_VERIFIED' : 'DRAFT',
        }));

      const res = await prisma.providerProfile.createMany({
        data: batchData,
        skipDuplicates: true,
      });
      seededProviders += res.count;
    }

    // 8.5 Activos fotográficos HD verificados del proveedor soberano
    const sovereignRow = seedPayload.providers.find((p) => p.slug === 'productora-ear-sovereign');
    if (sovereignRow && sovereignRow.hdPhotos.length > 0) {
      await prisma.mediaAsset.deleteMany({ where: { providerId: provider.id } });
      await prisma.mediaAsset.createMany({
        data: sovereignRow.hdPhotos.map((url, idx) => ({
          providerId: provider.id,
          url,
          type: 'IMAGE',
          sizeBytes: 0,
          fileName: path.posix.basename(url),
          fileHashSha256: createHash('sha256').update(url, 'utf8').digest('hex'),
          displayOrder: idx,
        })),
      });
    }

    console.log(
      `  ✔ Escáner Caballo de Troya conectado: ${seedPayload.providers.length} proveedores en seed (${seededProviders} nuevos insertados).`,
    );
  }

  await upsertDespeinadasEstilistas(prisma);
  console.log('  ✔ Proveedor moda verificado: despeinadas-estilistas (Méntrida, Toledo / Madrid)');

  console.log('✅ Poblamiento relacional S-Class completado con éxito (0 violaciones de FK).');
}

main()
  .catch((e) => {
    console.error('❌ Error crítico en el seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
