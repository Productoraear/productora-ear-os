#!/usr/bin/env tsx
/**
 * ════════════════════════════════════════════════════════════════════════════
 * OLEADA 3 · SEED IDEMPOTENTE DEL INVENTARIO REAL DE PRODUCTORA EAR (`ear-core`)
 * ════════════════════════════════════════════════════════════════════════════
 * 1. Archiva/retira los equipos y kits `[REF]` de cine (sin borrar FKs).
 * 2. Crea/actualiza el almacén real de Méntrida (`RentalSpace`).
 * 3. Siembra los equipos propios reales de Productora EAR (`EAR-EQ-*`).
 * 4. Importa el Top 30 de `src/data/luces_navidad_2026_ear.json` (`EAR-NAV-*`).
 * 5. Crea/actualiza los 4 kits activos reales (`EAR-KIT-*`) vinculados.
 *
 * Todo importe financiero en céntimos enteros (`Int`). 100 % idempotente.
 * ════════════════════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const TENANT_ID = 'ear-core';

function loadEnvLocal() {
  for (const f of ['.env', '.env.local']) {
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && (f === '.env.local' || !process.env[m[1]])) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  }
}

loadEnvLocal();

const prisma = new PrismaClient({
  datasources: process.env.POSTGRES_PRISMA_URL
    ? { db: { url: process.env.POSTGRES_PRISMA_URL } }
    : undefined,
});

interface RealEquipmentSeed {
  sku: string;
  serialNumber: string;
  qrCode: string;
  modelName: string;
  category: 'SOUND_PA' | 'MIXER' | 'MICROPHONE' | 'LIGHTING' | 'STAGING' | 'CABLE';
  isSerialized: boolean;
  quantityTotal: number;
  minStock: number;
  suitableForPax: number;
  bufferBeforeHours: number;
  bufferAfterHours: number;
  weightKg: number;
  powerWatts: number;
  costCents: number;
  residualValueCents: number;
  dailyRateCents: number;
  replacementCents: number;
}

const REAL_EAR_EQUIPMENT: readonly RealEquipmentSeed[] = [
  {
    sku: 'EAR-EQ-BOSE-F1-812',
    serialNumber: 'EAR-SN-BOSE-F1-812-001',
    qrCode: 'EAR-QR-BOSE-F1-812',
    modelName: 'Bose F1 Model 812 (Array Flexible)',
    category: 'SOUND_PA',
    isSerialized: true,
    quantityTotal: 4,
    minStock: 2,
    suitableForPax: 300,
    bufferBeforeHours: 8,
    bufferAfterHours: 8,
    weightKg: 20.1,
    powerWatts: 1000,
    costCents: 135_000,
    residualValueCents: 30_000,
    dailyRateCents: 12_000,
    replacementCents: 150_000,
  },
  {
    sku: 'EAR-EQ-BOSE-F1-SUB',
    serialNumber: 'EAR-SN-BOSE-F1-SUB-001',
    qrCode: 'EAR-QR-BOSE-F1-SUB',
    modelName: 'Bose F1 Subwoofer Activo',
    category: 'SOUND_PA',
    isSerialized: true,
    quantityTotal: 4,
    minStock: 2,
    suitableForPax: 350,
    bufferBeforeHours: 8,
    bufferAfterHours: 8,
    weightKg: 25.8,
    powerWatts: 1000,
    costCents: 145_000,
    residualValueCents: 32_000,
    dailyRateCents: 11_000,
    replacementCents: 160_000,
  },
  {
    sku: 'EAR-EQ-SHURE-WL',
    serialNumber: 'EAR-SN-SHURE-WL-001',
    qrCode: 'EAR-QR-SHURE-WL',
    modelName: 'Shure Microfonía Inalámbrica Pro (Dual)',
    category: 'MICROPHONE',
    isSerialized: true,
    quantityTotal: 4,
    minStock: 2,
    suitableForPax: 400,
    bufferBeforeHours: 6,
    bufferAfterHours: 6,
    weightKg: 3.4,
    powerWatts: 40,
    costCents: 110_000,
    residualValueCents: 20_000,
    dailyRateCents: 9_000,
    replacementCents: 125_000,
  },
  {
    sku: 'EAR-EQ-XR18',
    serialNumber: 'EAR-SN-XR18-001',
    qrCode: 'EAR-QR-XR18',
    modelName: 'Behringer X Air XR18 (Mesa Digital 18 Canales)',
    category: 'MIXER',
    isSerialized: true,
    quantityTotal: 2,
    minStock: 1,
    suitableForPax: 400,
    bufferBeforeHours: 6,
    bufferAfterHours: 6,
    weightKg: 3.2,
    powerWatts: 30,
    costCents: 69_000,
    residualValueCents: 15_000,
    dailyRateCents: 7_500,
    replacementCents: 79_000,
  },
  {
    sku: 'EAR-EQ-ILU-GALA',
    serialNumber: 'EAR-SN-ILU-GALA-001',
    qrCode: 'EAR-QR-ILU-GALA',
    modelName: 'Kit Iluminación Gala LED DMX (Bañadores + Focos)',
    category: 'LIGHTING',
    isSerialized: false,
    quantityTotal: 6,
    minStock: 2,
    suitableForPax: 300,
    bufferBeforeHours: 6,
    bufferAfterHours: 6,
    weightKg: 18.0,
    powerWatts: 600,
    costCents: 180_000,
    residualValueCents: 35_000,
    dailyRateCents: 28_000,
    replacementCents: 210_000,
  },
  {
    sku: 'EAR-EQ-DJ-PIONEER',
    serialNumber: 'EAR-SN-DJ-PIONEER-001',
    qrCode: 'EAR-QR-DJ-PIONEER',
    modelName: 'Cabina DJ Pioneer Pro (Controladora + Flightcase)',
    category: 'MIXER',
    isSerialized: true,
    quantityTotal: 2,
    minStock: 1,
    suitableForPax: 350,
    bufferBeforeHours: 8,
    bufferAfterHours: 8,
    weightKg: 24.0,
    powerWatts: 180,
    costCents: 220_000,
    residualValueCents: 50_000,
    dailyRateCents: 19_000,
    replacementCents: 250_000,
  },
  {
    sku: 'EAR-EQ-TRUSS-ESC',
    serialNumber: 'EAR-SN-TRUSS-ESC-001',
    qrCode: 'EAR-QR-TRUSS-ESC',
    modelName: 'Truss & Torres Elevadoras Escénicas',
    category: 'STAGING',
    isSerialized: false,
    quantityTotal: 4,
    minStock: 1,
    suitableForPax: 500,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    weightKg: 65.0,
    powerWatts: 0,
    costCents: 260_000,
    residualValueCents: 60_000,
    dailyRateCents: 22_000,
    replacementCents: 290_000,
  },
  {
    sku: 'EAR-EQ-CETAC32-CAB',
    serialNumber: 'EAR-SN-CETAC32-CAB-001',
    qrCode: 'EAR-QR-CETAC32-CAB',
    modelName: 'Distribución Eléctrica CETAC 32A + Mangueras XLR/DMX',
    category: 'CABLE',
    isSerialized: false,
    quantityTotal: 6,
    minStock: 2,
    suitableForPax: 500,
    bufferBeforeHours: 4,
    bufferAfterHours: 4,
    weightKg: 14.5,
    powerWatts: 0,
    costCents: 85_000,
    residualValueCents: 15_000,
    dailyRateCents: 6_500,
    replacementCents: 95_000,
  },
];

interface LuzNavidadRaw {
  id?: string;
  sku?: string;
  name?: string;
  category?: string;
  priceNumeric?: number;
  powerWatts?: number;
  weightKg?: number;
}

function loadTop30ChristmasLights(): RealEquipmentSeed[] {
  const jsonPath = path.join(process.cwd(), 'src', 'data', 'luces_navidad_2026_ear.json');
  if (!fs.existsSync(jsonPath)) return [];
  const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as LuzNavidadRaw[] | { items?: LuzNavidadRaw[] };
  const list = Array.isArray(parsed) ? parsed : (parsed.items ?? []);
  const priced = list
    .filter((item) => typeof item.priceNumeric === 'number' && Number.isFinite(item.priceNumeric) && item.priceNumeric > 0 && item.name)
    .slice(0, 30);

  return priced.map((item, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const dailyRateCents = Math.round((item.priceNumeric ?? 100) * 100);
    const sku = `EAR-NAV-${num}`;
    return {
      sku,
      serialNumber: `EAR-SN-NAV-${num}`,
      qrCode: `EAR-QR-NAV-${num}`,
      modelName: `${item.name}`.slice(0, 150),
      category: 'LIGHTING' as const,
      isSerialized: false,
      quantityTotal: 4,
      minStock: 1,
      suitableForPax: 500,
      bufferBeforeHours: 12,
      bufferAfterHours: 12,
      weightKg: typeof item.weightKg === 'number' && Number.isFinite(item.weightKg) ? Math.max(0.5, item.weightKg) : 12.0,
      powerWatts: typeof item.powerWatts === 'number' && Number.isFinite(item.powerWatts) ? Math.max(0, Math.round(item.powerWatts)) : 120,
      costCents: dailyRateCents * 3,
      residualValueCents: Math.round(dailyRateCents * 0.5),
      dailyRateCents,
      replacementCents: dailyRateCents * 4,
    };
  });
}

async function main() {
  // 1. Archivar/retirar equipos y kits [REF] de cine sin borrar FKs
  const retiredEq = await prisma.equipmentInventory.updateMany({
    where: {
      tenantId: TENANT_ID,
      OR: [
        { sku: { startsWith: 'REF-' } },
        { modelName: { startsWith: '[REF]' } },
        { modelName: { contains: 'ARRI ALEXA' } },
        { modelName: { contains: 'Sony FX6' } },
        { modelName: { contains: 'OConnor' } },
      ],
    },
    data: {
      isAvailable: false,
      condition: 'RETIRED',
    },
  });

  const retiredKits = await prisma.equipmentKit.updateMany({
    where: {
      tenantId: TENANT_ID,
      OR: [
        { code: { startsWith: 'REF-' } },
        { name: { startsWith: '[REF]' } },
        { name: { contains: 'ALEXA 35' } },
      ],
    },
    data: {
      isActive: false,
    },
  });

  // 2. Almacén real de Méntrida
  const warehouse = await prisma.rentalSpace.upsert({
    where: {
      tenantId_name: {
        tenantId: TENANT_ID,
        name: 'Almacén Central Méntrida (Productora EAR)',
      },
    },
    update: {
      internalReference: 'EAR-ALM-MENTRIDA',
      isWarehouse: true,
      isActive: true,
      locationLabel: 'Calle La Fuente 12, 45930 Méntrida, Toledo',
      description: 'Base logística principal de Productora EAR: sonido Bose F1, microfonía Shure, iluminación gala y alumbrado festivo.',
    },
    create: {
      tenantId: TENANT_ID,
      name: 'Almacén Central Méntrida (Productora EAR)',
      internalReference: 'EAR-ALM-MENTRIDA',
      isWarehouse: true,
      isActive: true,
      locationLabel: 'Calle La Fuente 12, 45930 Méntrida, Toledo',
      description: 'Base logística principal de Productora EAR: sonido Bose F1, microfonía Shure, iluminación gala y alumbrado festivo.',
      areaM2: 320,
      dailyRateCents: 0,
      depositValueCents: 0,
    },
  });

  // 3. Equipos propios reales + Top 30 luces de Navidad
  const top30Lights = loadTop30ChristmasLights();
  const allSeeds = [...REAL_EAR_EQUIPMENT, ...top30Lights];
  const skuToId = new Map<string, string>();

  for (const item of allSeeds) {
    const rec = await prisma.equipmentInventory.upsert({
      where: { sku: item.sku },
      update: {
        tenantId: TENANT_ID,
        modelName: item.modelName,
        category: item.category,
        isAvailable: true,
        condition: 'OK',
        isSerialized: item.isSerialized,
        quantityTotal: item.quantityTotal,
        minStock: item.minStock,
        suitableForPax: item.suitableForPax,
        bufferBeforeHours: item.bufferBeforeHours,
        bufferAfterHours: item.bufferAfterHours,
        weightKg: item.weightKg,
        powerWatts: item.powerWatts,
        costCents: item.costCents,
        residualValueCents: item.residualValueCents,
        dailyRateCents: item.dailyRateCents,
        replacementCents: item.replacementCents,
      },
      create: {
        tenantId: TENANT_ID,
        sku: item.sku,
        serialNumber: item.serialNumber,
        qrCode: item.qrCode,
        modelName: item.modelName,
        category: item.category,
        isAvailable: true,
        condition: 'OK',
        isSerialized: item.isSerialized,
        quantityTotal: item.quantityTotal,
        minStock: item.minStock,
        suitableForPax: item.suitableForPax,
        bufferBeforeHours: item.bufferBeforeHours,
        bufferAfterHours: item.bufferAfterHours,
        weightKg: item.weightKg,
        powerWatts: item.powerWatts,
        costCents: item.costCents,
        residualValueCents: item.residualValueCents,
        dailyRateCents: item.dailyRateCents,
        replacementCents: item.replacementCents,
      },
    });
    skuToId.set(item.sku, rec.id);
  }

  // 4. Kits reales activos
  const kitDefs = [
    {
      code: 'EAR-KIT-SOLISTA',
      name: 'Kit Solista & Voz en Directo',
      description: 'Sistema Bose F1 compacto con microfonía inalámbrica Shure listo para ceremonia, cóctel o serenata.',
      dailyCents: 35_000,
      components: [
        { sku: 'EAR-EQ-BOSE-F1-812', quantity: 1 },
        { sku: 'EAR-EQ-SHURE-WL', quantity: 1 },
      ],
    },
    {
      code: 'EAR-KIT-SONIDO-PRO',
      name: 'Kit Sonido + Microfonía Pro (300 pax)',
      description: 'Doble Bose F1 812 + subwoofer + XR18 + microfonía dual y cableado protegido.',
      dailyCents: 45_000,
      components: [
        { sku: 'EAR-EQ-BOSE-F1-812', quantity: 2 },
        { sku: 'EAR-EQ-BOSE-F1-SUB', quantity: 1 },
        { sku: 'EAR-EQ-XR18', quantity: 1 },
        { sku: 'EAR-EQ-SHURE-WL', quantity: 1 },
        { sku: 'EAR-EQ-CETAC32-CAB', quantity: 1 },
      ],
    },
    {
      code: 'EAR-KIT-MUSICA-DJ',
      name: 'Kit Música en Directo + DJ & Pista',
      description: 'Cabina Pioneer Pro, sonorización completa Bose F1 e iluminación LED DMX de pista.',
      dailyCents: 75_000,
      components: [
        { sku: 'EAR-EQ-BOSE-F1-812', quantity: 2 },
        { sku: 'EAR-EQ-BOSE-F1-SUB', quantity: 2 },
        { sku: 'EAR-EQ-DJ-PIONEER', quantity: 1 },
        { sku: 'EAR-EQ-ILU-GALA', quantity: 1 },
      ],
    },
    {
      code: 'EAR-KIT-ILUMINACION-GALA',
      name: 'Kit Iluminación Gala & Estructura',
      description: 'Bañadores LED DMX, torres elevadoras y distribución eléctrica CETAC 32A.',
      dailyCents: 44_000,
      components: [
        { sku: 'EAR-EQ-ILU-GALA', quantity: 1 },
        { sku: 'EAR-EQ-TRUSS-ESC', quantity: 1 },
        { sku: 'EAR-EQ-CETAC32-CAB', quantity: 1 },
      ],
    },
  ];

  for (const kd of kitDefs) {
    const kit = await prisma.equipmentKit.upsert({
      where: { code: kd.code },
      update: {
        tenantId: TENANT_ID,
        name: kd.name,
        description: kd.description,
        dailyCents: kd.dailyCents,
        isActive: true,
      },
      create: {
        tenantId: TENANT_ID,
        code: kd.code,
        name: kd.name,
        description: kd.description,
        dailyCents: kd.dailyCents,
        isActive: true,
      },
    });

    for (const comp of kd.components) {
      const equipmentId = skuToId.get(comp.sku);
      if (!equipmentId) continue;
      await prisma.equipmentKitItem.upsert({
        where: {
          kitId_equipmentId: {
            kitId: kit.id,
            equipmentId,
          },
        },
        update: { quantity: comp.quantity },
        create: {
          kitId: kit.id,
          equipmentId,
          quantity: comp.quantity,
        },
      });
    }
  }

  const activeRealItems = await prisma.equipmentInventory.count({
    where: { tenantId: TENANT_ID, isAvailable: true, sku: { startsWith: 'EAR-' } },
  });
  const retiredRefItems = await prisma.equipmentInventory.count({
    where: { tenantId: TENANT_ID, condition: 'RETIRED', sku: { startsWith: 'REF-' } },
  });
  const activeRealKits = await prisma.equipmentKit.count({
    where: { tenantId: TENANT_ID, isActive: true, code: { startsWith: 'EAR-KIT-' } },
  });

  console.log(
    JSON.stringify({
      ok: true,
      tenantId: TENANT_ID,
      warehouseId: warehouse.id,
      warehouseRef: warehouse.internalReference,
      retiredRefUpdated: retiredEq.count,
      retiredRefKitsUpdated: retiredKits.count,
      realCoreSeeded: REAL_EAR_EQUIPMENT.length,
      christmasLightsSeeded: top30Lights.length,
      activeRealItems,
      retiredRefItems,
      activeRealKits,
    }),
  );
}

main()
  .catch((err) => {
    console.error('[SEED_EAR_CORE_REAL] ERROR:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
