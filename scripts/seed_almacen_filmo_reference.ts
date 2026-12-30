#!/usr/bin/env tsx
/**
 * ════════════════════════════════════════════════════════════════════════════
 * RFC-OPS-2 · SEED IDEMPOTENTE DE CATÁLOGO DE REFERENCIA (ALMACÉN FILMO PARITY)
 * ════════════════════════════════════════════════════════════════════════════
 * - 100 % idempotente: ejecutarlo 1, 2 o 10 veces genera exactamente 0 duplicados.
 * - Prefijos `REF-*` para distinguir datos de referencia (100 % editables/archivales).
 * - Cero floats en dinero: todos los importes en céntimos enteros (`Int`).
 * - Uso:
 *     node ./node_modules/tsx/dist/cli.mjs scripts/seed_almacen_filmo_reference.ts
 * ════════════════════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';

function loadEnvLocal() {
  for (const f of ['.env', '.env.local']) {
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) {
        if (f === '.env.local' || !process.env[m[1]]) {
          process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
        }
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

const REFERENCE_ITEMS = [
  // 8 equipos AV del workspace demo de Filmo OS
  {
    sku: 'REF-CAM-ALEXA35',
    serialNumber: 'REF-SN-ALEXA35-001',
    qrCode: 'EAR-EQ-REF-ALEXA35-001',
    modelName: '[REF] ARRI ALEXA 35',
    category: 'VIDEO',
    isSerialized: true,
    quantityTotal: 2,
    minStock: 1,
    suitableForPax: 500,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    weightKg: 2.9,
    powerWatts: 90,
    costCents: 6_500_000,
    residualValueCents: 1_500_000,
    dailyRateCents: 65_000,
    replacementCents: 7_200_000,
    usefulLifeMonths: 60,
    condition: 'OK',
    accessories: ['Cage + asa superior', 'Visor MVF-2', '2x tarjetas Codex 2TB', 'Cable alimentación'],
    alternatives: ['[REF] Sony FX6 Cinema'],
    checklistOut: ['Comprobar sensor y montura LPL', 'Testear visor MVF-2', 'Formatear tarjetas Codex'],
    checklistIn: ['Revisar píxeles muertos en visor', 'Inspeccionar montura y tapas'],
  },
  {
    sku: 'REF-CAM-FX6',
    serialNumber: 'REF-SN-FX6-001',
    qrCode: 'EAR-EQ-REF-FX6-001',
    modelName: '[REF] Sony FX6 Cinema',
    category: 'VIDEO',
    isSerialized: true,
    quantityTotal: 3,
    minStock: 1,
    suitableForPax: 300,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    weightKg: 0.89,
    powerWatts: 18,
    costCents: 550_000,
    residualValueCents: 120_000,
    dailyRateCents: 18_000,
    replacementCents: 620_000,
    usefulLifeMonths: 48,
    condition: 'FAIR',
    accessories: ['Empuñadura lateral', 'Monitor LCD FX6', '2x CFexpress Type A', 'Cargador dual'],
    alternatives: ['[REF] ARRI ALEXA 35'],
    checklistOut: ['Testear señal HDMI/SDI', 'Comprobar baterías BP-U'],
    checklistIn: ['Verificar cable visor y pantalla LCD', 'Comprobar puerto SDI'],
  },
  {
    sku: 'REF-ILU-FRES2K',
    serialNumber: 'REF-SN-FRES2K-001',
    qrCode: 'EAR-EQ-REF-FRES2K-001',
    modelName: '[REF] ARRI Fresnel 2KW',
    category: 'LIGHTING',
    isSerialized: false,
    quantityTotal: 12,
    minStock: 4,
    suitableForPax: 400,
    bufferBeforeHours: 6,
    bufferAfterHours: 6,
    weightKg: 6.4,
    powerWatts: 2000,
    costCents: 95_000,
    residualValueCents: 15_000,
    dailyRateCents: 4_500,
    replacementCents: 110_000,
    usefulLifeMonths: 72,
    condition: 'OK',
    accessories: ['Viseras 4 hojas', 'Clamp C + eslinga acero', 'Portafiltros'],
    alternatives: ['[REF] Aputure LS 600c Pro'],
    checklistOut: ['Comprobar lámpara 2KW y lente Fresnel', 'Incluir cable de seguridad'],
    checklistIn: ['Esperar enfriamiento', 'Verificar integridad de lente'],
  },
  {
    sku: 'REF-ILU-M18',
    serialNumber: 'REF-SN-M18-001',
    qrCode: 'EAR-EQ-REF-M18-001',
    modelName: '[REF] ARRI M18 HMI 1.8KW',
    category: 'LIGHTING',
    isSerialized: true,
    quantityTotal: 4,
    minStock: 2,
    suitableForPax: 600,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    weightKg: 10.1,
    powerWatts: 1800,
    costCents: 680_000,
    residualValueCents: 150_000,
    dailyRateCents: 19_000,
    replacementCents: 750_000,
    usefulLifeMonths: 72,
    condition: 'OK',
    accessories: ['Balasto electrónico', 'Cable cabeza 7m', 'Viseras 4 hojas'],
    alternatives: ['[REF] Aputure LS 600c Pro'],
    checklistOut: ['Probar encendido con balasto', 'Revisar cable cabeza HMI'],
    checklistIn: ['Confirmar ausencia de vibración en lámpara'],
  },
  {
    sku: 'REF-ILU-AP600C',
    serialNumber: 'REF-SN-AP600C-001',
    qrCode: 'EAR-EQ-REF-AP600C-001',
    modelName: '[REF] Aputure LS 600c Pro',
    category: 'LIGHTING',
    isSerialized: true,
    quantityTotal: 4,
    minStock: 2,
    suitableForPax: 350,
    bufferBeforeHours: 8,
    bufferAfterHours: 8,
    weightKg: 5.9,
    powerWatts: 720,
    costCents: 240_000,
    residualValueCents: 50_000,
    dailyRateCents: 9_500,
    replacementCents: 270_000,
    usefulLifeMonths: 48,
    condition: 'OK',
    accessories: ['Control box DMX', 'Parabola Hyper-Reflector', 'Trolley rígido'],
    alternatives: ['[REF] Astera Titan Tube kit 8'],
    checklistOut: ['Probar modo HSI y DMX', 'Comprobar montura Bowens'],
    checklistIn: ['Revisar ventilador y pestaña Bowens'],
  },
  {
    sku: 'REF-ILU-TITAN8',
    serialNumber: 'REF-SN-TITAN8-001',
    qrCode: 'EAR-EQ-REF-TITAN8-001',
    modelName: '[REF] Astera Titan Tube kit 8',
    category: 'LIGHTING',
    isSerialized: true,
    quantityTotal: 2,
    minStock: 1,
    suitableForPax: 300,
    bufferBeforeHours: 10,
    bufferAfterHours: 10,
    weightKg: 26.0,
    powerWatts: 480,
    costCents: 490_000,
    residualValueCents: 100_000,
    dailyRateCents: 22_000,
    replacementCents: 550_000,
    usefulLifeMonths: 48,
    condition: 'OK',
    accessories: ['Maleta de carga 8 tubos', '16x soportes/pinzas', 'ART7 AsteraBox'],
    alternatives: ['[REF] Aladdin Dimmer RGB'],
    checklistOut: ['Verificar carga al 100% de los 8 tubos', 'Emparejar con ART7'],
    checklistIn: ['Contar 8 tubos + 8 cargadores + bases'],
  },
  {
    sku: 'REF-ILU-ALADDIN',
    serialNumber: 'REF-SN-ALADDIN-001',
    qrCode: 'EAR-EQ-REF-ALADDIN-001',
    modelName: '[REF] Aladdin Dimmer RGB',
    category: 'LIGHTING',
    isSerialized: false,
    quantityTotal: 6,
    minStock: 2,
    suitableForPax: 200,
    bufferBeforeHours: 6,
    bufferAfterHours: 6,
    weightKg: 0.7,
    powerWatts: 100,
    costCents: 38_000,
    residualValueCents: 5_000,
    dailyRateCents: 2_500,
    replacementCents: 42_000,
    usefulLifeMonths: 48,
    condition: 'OK',
    accessories: ['Adaptador V-Mount', 'Cable extensor'],
    alternatives: ['[REF] Astera Titan Tube kit 8'],
    checklistOut: ['Testear potenciómetros RGB y dimmer'],
    checklistIn: ['Comprobar conectores XLR-DMX'],
  },
  {
    sku: 'REF-CAB-25M',
    serialNumber: 'REF-SN-CAB25-001',
    qrCode: 'EAR-EQ-REF-CAB25-001',
    modelName: '[REF] Alargador 25 m (Schuko 16A)',
    category: 'CABLE',
    isSerialized: false,
    quantityTotal: 20,
    minStock: 6,
    suitableForPax: 500,
    bufferBeforeHours: 4,
    bufferAfterHours: 4,
    weightKg: 4.5,
    powerWatts: 3680,
    costCents: 6_500,
    residualValueCents: 1_000,
    dailyRateCents: 900,
    replacementCents: 8_000,
    usefulLifeMonths: 48,
    condition: 'OK',
    accessories: ['Velcro de amarre', 'Etiqueta color longitud'],
    alternatives: ['[REF] Kit cables XLR-5'],
    checklistOut: ['Revisar funda sin cortes ni pines doblados'],
    checklistIn: ['Enrollar limpio sin nudos'],
  },
  // 8 equipos AV propios / operativos Productora EAR
  {
    sku: 'REF-PA-BOSE-F1',
    serialNumber: 'REF-SN-BOSEF1-001',
    qrCode: 'EAR-EQ-REF-BOSEF1-001',
    modelName: '[REF] Bose F1 Model 812',
    category: 'SOUND_PA',
    isSerialized: true,
    quantityTotal: 4,
    minStock: 2,
    suitableForPax: 300,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    weightKg: 20.18,
    powerWatts: 1000,
    costCents: 125_000,
    residualValueCents: 30_000,
    dailyRateCents: 7_500,
    replacementCents: 135_000,
    usefulLifeMonths: 60,
    condition: 'OK',
    accessories: ['Funda acolchada Bose', 'Cable IEC/PowerCON', 'Trípode acústico 35mm'],
    alternatives: ['[REF] Bose F1 Subwoofer'],
    checklistOut: ['Prueba de patrón flexible C/J/Direct', 'Revisar asas'],
    checklistIn: ['Comprobar rejilla frontal y transductores'],
  },
  {
    sku: 'REF-PA-BOSE-SUB',
    serialNumber: 'REF-SN-BOSESUB-001',
    qrCode: 'EAR-EQ-REF-BOSESUB-001',
    modelName: '[REF] Bose F1 Subwoofer',
    category: 'SOUND_PA',
    isSerialized: true,
    quantityTotal: 4,
    minStock: 2,
    suitableForPax: 350,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    weightKg: 25.85,
    powerWatts: 1000,
    costCents: 125_000,
    residualValueCents: 30_000,
    dailyRateCents: 7_000,
    replacementCents: 135_000,
    usefulLifeMonths: 60,
    condition: 'OK',
    accessories: ['Barra mástil integrada', 'Funda acolchada', 'Cable IEC'],
    alternatives: ['[REF] Bose F1 Model 812'],
    checklistOut: ['Verificar mástil de acople y salida line-out'],
    checklistIn: ['Inspeccionar ruedas/esquinas y graves'],
  },
  {
    sku: 'REF-MIX-XR18',
    serialNumber: 'REF-SN-XR18-001',
    qrCode: 'EAR-EQ-REF-XR18-001',
    modelName: '[REF] Behringer XR18 (Mixer Digital)',
    category: 'MIXER',
    isSerialized: true,
    quantityTotal: 2,
    minStock: 1,
    suitableForPax: 400,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    weightKg: 3.2,
    powerWatts: 30,
    costCents: 68_000,
    residualValueCents: 12_000,
    dailyRateCents: 5_500,
    replacementCents: 75_000,
    usefulLifeMonths: 48,
    condition: 'OK',
    accessories: ['Router externo 5GHz', 'Rack 4U acolchado', 'Cable Ethernet Cat6 10m'],
    alternatives: ['[REF] Shure Axient Digital / Beta 87A'],
    checklistOut: ['Comprobar IP/WiFi 5GHz y snapshot base', 'Test 16 previos XLR'],
    checklistIn: ['Reset escena base EAR', 'Guardar antena WiFi'],
  },
  {
    sku: 'REF-MIC-AXIENT',
    serialNumber: 'REF-SN-AXIENT-001',
    qrCode: 'EAR-EQ-REF-AXIENT-001',
    modelName: '[REF] Shure Axient Digital / Beta 87A',
    category: 'MICROPHONE',
    isSerialized: true,
    quantityTotal: 6,
    minStock: 2,
    suitableForPax: 400,
    bufferBeforeHours: 10,
    bufferAfterHours: 10,
    weightKg: 1.4,
    powerWatts: 25,
    costCents: 210_000,
    residualValueCents: 50_000,
    dailyRateCents: 6_500,
    replacementCents: 240_000,
    usefulLifeMonths: 60,
    condition: 'OK',
    accessories: ['Receptor RF', '2x antenas paleta/látigo', 'Pinza y antiviento'],
    alternatives: ['[REF] Behringer XR18 (Mixer Digital)'],
    checklistOut: ['Escanear frecuencias limpias', 'Baterías al 100%'],
    checklistIn: ['Comprobar rejilla Beta 87A y carga de pilas'],
  },
  {
    sku: 'REF-CAB-XLR5',
    serialNumber: 'REF-SN-XLR5-001',
    qrCode: 'EAR-EQ-REF-XLR5-001',
    modelName: '[REF] Kit cables XLR-5 (Pack 5 uds)',
    category: 'CABLE',
    isSerialized: false,
    quantityTotal: 10,
    minStock: 3,
    suitableForPax: 500,
    bufferBeforeHours: 4,
    bufferAfterHours: 4,
    weightKg: 3.1,
    powerWatts: 0,
    costCents: 12_000,
    residualValueCents: 2_000,
    dailyRateCents: 1_500,
    replacementCents: 14_000,
    usefulLifeMonths: 48,
    condition: 'OK',
    accessories: ['Bolsa de transporte', '5x cables XLR 10m Neutrik'],
    alternatives: ['[REF] Alargador 25 m (Schuko 16A)'],
    checklistOut: ['Recuento de 5 cables con tester'],
    checklistIn: ['Recuento de 5 cables limpios'],
  },
  {
    sku: 'REF-VID-LED3X2',
    serialNumber: 'REF-SN-LED3X2-001',
    qrCode: 'EAR-EQ-REF-LED3X2-001',
    modelName: '[REF] Pantalla LED 3x2m P2.9',
    category: 'VIDEO',
    isSerialized: true,
    quantityTotal: 1,
    minStock: 1,
    suitableForPax: 500,
    bufferBeforeHours: 24,
    bufferAfterHours: 24,
    weightKg: 210.0,
    powerWatts: 4200,
    costCents: 1_450_000,
    residualValueCents: 300_000,
    dailyRateCents: 95_000,
    replacementCents: 1_650_000,
    usefulLifeMonths: 60,
    condition: 'OK',
    accessories: ['Procesador Novastar', 'Flightcases 24 módulos', 'Estructura ground-support'],
    alternatives: ['[REF] ARRI ALEXA 35'],
    checklistOut: ['Encender mapa de píxeles 15 min', 'Incluir 2 módulos de repuesto'],
    checklistIn: ['Comprobar esquinas SMD sin píxeles rotos'],
  },
  {
    sku: 'REF-GRIP-OCONNOR',
    serialNumber: 'REF-SN-OCONNOR-001',
    qrCode: 'EAR-EQ-REF-OCONNOR-001',
    modelName: '[REF] Trípode OConnor 2560 con estrella',
    category: 'STAGING',
    isSerialized: true,
    quantityTotal: 3,
    minStock: 1,
    suitableForPax: 300,
    bufferBeforeHours: 8,
    bufferAfterHours: 8,
    weightKg: 10.5,
    powerWatts: 0,
    costCents: 480_000,
    residualValueCents: 150_000,
    dailyRateCents: 8_500,
    replacementCents: 520_000,
    usefulLifeMonths: 96,
    condition: 'OK',
    accessories: ['Estrella de suelo', 'Plato rápido 120mm', 'Estuche rígido'],
    alternatives: ['[REF] ARRI ALEXA 35'],
    checklistOut: ['Probar arrastre fluido pan/tilt y freno'],
    checklistIn: ['Revisar cierres telescópicos y burbuja de nivel'],
  },
  {
    sku: 'REF-PWR-VMOUNT',
    serialNumber: 'REF-SN-VMOUNT-001',
    qrCode: 'EAR-EQ-REF-VMOUNT-001',
    modelName: '[REF] Batería V-Mount 200Wh IDX',
    category: 'OTHER',
    isSerialized: false,
    quantityTotal: 12,
    minStock: 4,
    suitableForPax: 300,
    bufferBeforeHours: 6,
    bufferAfterHours: 6,
    weightKg: 1.1,
    powerWatts: 200,
    costCents: 34_000,
    residualValueCents: 4_000,
    dailyRateCents: 1_200,
    replacementCents: 38_000,
    usefulLifeMonths: 36,
    condition: 'OK',
    accessories: ['Tapa protectora D-Tap'],
    alternatives: ['[REF] Alargador 25 m (Schuko 16A)'],
    checklistOut: ['Cargar al 100% y verificar LED indicador'],
    checklistIn: ['Poner en estación de carga al 50%+'],
  },
] as const;

async function main() {
  const purchaseDate = new Date('2025-06-01T00:00:00.000Z');
  const itemIdsBySku = new Map<string, string>();

  for (const item of REFERENCE_ITEMS) {
    const row = await prisma.equipmentInventory.upsert({
      where: { serialNumber: item.serialNumber },
      update: {
        modelName: item.modelName,
        category: item.category,
        sku: item.sku,
        qrCode: item.qrCode,
        isSerialized: item.isSerialized,
        quantityTotal: item.quantityTotal,
        minStock: item.minStock,
        suitableForPax: item.suitableForPax,
        bufferBeforeHours: item.bufferBeforeHours,
        bufferAfterHours: item.bufferAfterHours,
        weightKg: item.weightKg,
        powerWatts: item.powerWatts,
        purchaseDate,
        usefulLifeMonths: item.usefulLifeMonths,
        costCents: item.costCents,
        residualValueCents: item.residualValueCents,
        dailyRateCents: item.dailyRateCents,
        replacementCents: item.replacementCents,
        condition: item.condition,
        accessoriesJson: [...item.accessories],
        alternativesJson: [...item.alternatives],
        checklistOutJson: [...item.checklistOut],
        checklistInJson: [...item.checklistIn],
      },
      create: {
        modelName: item.modelName,
        serialNumber: item.serialNumber,
        category: item.category,
        sku: item.sku,
        qrCode: item.qrCode,
        isSerialized: item.isSerialized,
        quantityTotal: item.quantityTotal,
        minStock: item.minStock,
        suitableForPax: item.suitableForPax,
        bufferBeforeHours: item.bufferBeforeHours,
        bufferAfterHours: item.bufferAfterHours,
        weightKg: item.weightKg,
        powerWatts: item.powerWatts,
        purchaseDate,
        usefulLifeMonths: item.usefulLifeMonths,
        costCents: item.costCents,
        residualValueCents: item.residualValueCents,
        dailyRateCents: item.dailyRateCents,
        replacementCents: item.replacementCents,
        condition: item.condition,
        accessoriesJson: [...item.accessories],
        alternativesJson: [...item.alternatives],
        checklistOutJson: [...item.checklistOut],
        checklistInJson: [...item.checklistIn],
      },
      select: { id: true, sku: true },
    });
    if (row.sku) itemIdsBySku.set(row.sku, row.id);
  }

  // 2. Kits compuestos de referencia (3)
  const kitDefs = [
    {
      code: 'REF-KIT-SONIDO-300',
      name: '[REF] Pack Sonido + Microfonía (300 pax)',
      description: 'PA Bose F1 completo + mesa digital XR18 + microfonía inalámbrica Shure + cableado.',
      dailyCents: 35_000,
      components: [
        { sku: 'REF-PA-BOSE-F1', quantity: 2 },
        { sku: 'REF-PA-BOSE-SUB', quantity: 2 },
        { sku: 'REF-MIX-XR18', quantity: 1 },
        { sku: 'REF-MIC-AXIENT', quantity: 2 },
        { sku: 'REF-CAB-XLR5', quantity: 2 },
      ],
    },
    {
      code: 'REF-KIT-ALEXA35',
      name: '[REF] Kit Cámara ALEXA 35 Rodaje',
      description: 'Configuración base de rodaje de referencia (paridad demo Filmo OS).',
      dailyCents: 75_900,
      components: [
        { sku: 'REF-CAM-ALEXA35', quantity: 1 },
        { sku: 'REF-GRIP-OCONNOR', quantity: 1 },
        { sku: 'REF-PWR-VMOUNT', quantity: 2 },
      ],
    },
    {
      code: 'REF-KIT-ILUM-GALA',
      name: '[REF] Pack Iluminación Gala',
      description: 'Tubos LED inalámbricos Astera + focos Aputure RGB + distribución de corriente.',
      dailyCents: 44_000,
      components: [
        { sku: 'REF-ILU-TITAN8', quantity: 1 },
        { sku: 'REF-ILU-AP600C', quantity: 2 },
        { sku: 'REF-ILU-ALADDIN', quantity: 2 },
        { sku: 'REF-CAB-25M', quantity: 4 },
      ],
    },
  ];

  for (const k of kitDefs) {
    const kit = await prisma.equipmentKit.upsert({
      where: { code: k.code },
      update: { name: k.name, description: k.description, dailyCents: k.dailyCents, isActive: true },
      create: { code: k.code, name: k.name, description: k.description, dailyCents: k.dailyCents, isActive: true },
      select: { id: true },
    });
    for (const c of k.components) {
      const equipmentId = itemIdsBySku.get(c.sku);
      if (!equipmentId) continue;
      await prisma.equipmentKitItem.upsert({
        where: { kitId_equipmentId: { kitId: kit.id, equipmentId } },
        update: { quantity: c.quantity },
        create: { kitId: kit.id, equipmentId, quantity: c.quantity },
      });
    }
  }

  // 3. Albarán de referencia REF-ALB-2026-0001
  const wb = await prisma.waybill.upsert({
    where: { referenceCode: 'REF-ALB-2026-0001' },
    update: {
      originLabel: 'Nave Central EAR · Méntrida',
      destinationLabel: '[REF] Gala Invierno · Producción Técnica',
      notes: 'Albarán de referencia generado por seed idempotente RFC-OPS-2 (editable).',
      revenueCents: 1_176_000,
      externalCostCents: 325_000,
      internalCostCents: 210_000,
      checklistOutJson: [
        { label: 'Comprobar cables PowerCON/IEC', checked: true },
        { label: 'Verificar flightcases cerrados', checked: true },
        { label: 'Prueba rápida de ganancia RF', checked: false },
      ],
      checklistInJson: [
        { label: 'Inspección física de retorno', checked: false },
        { label: 'Recuento de accesorios', checked: false },
      ],
    },
    create: {
      referenceCode: 'REF-ALB-2026-0001',
      status: 'PENDING',
      originLabel: 'Nave Central EAR · Méntrida',
      destinationLabel: '[REF] Gala Invierno · Producción Técnica',
      startsAt: new Date(Date.now() + 2 * 86_400_000),
      notes: 'Albarán de referencia generado por seed idempotente RFC-OPS-2 (editable).',
      revenueCents: 1_176_000,
      externalCostCents: 325_000,
      internalCostCents: 210_000,
      checklistOutJson: [
        { label: 'Comprobar cables PowerCON/IEC', checked: true },
        { label: 'Verificar flightcases cerrados', checked: true },
        { label: 'Prueba rápida de ganancia RF', checked: false },
      ],
      checklistInJson: [
        { label: 'Inspección física de retorno', checked: false },
        { label: 'Recuento de accesorios', checked: false },
      ],
    },
    select: { id: true },
  });

  const existingWbItems = await prisma.waybillItem.count({ where: { waybillId: wb.id } });
  if (existingWbItems === 0) {
    await prisma.waybillItem.createMany({
      data: [
        { waybillId: wb.id, name: '[REF] Bose F1 Model 812', quantity: 2 },
        { waybillId: wb.id, name: '[REF] Behringer XR18 (Mixer Digital)', quantity: 1 },
        { waybillId: wb.id, name: '[REF] Shure Axient Digital / Beta 87A', quantity: 2 },
        { waybillId: wb.id, name: '[REF] Alargador 25 m (Schuko 16A)', quantity: 6 },
      ],
    });
  }

  // 4. Reservas de referencia (incluye solape real en Aputure / Bose F1 para ver conflictos en Gantt)
  const dayStart = new Date();
  dayStart.setUTCHours(9, 0, 0, 0);
  const plusDays = (d: number, hour = 9) => {
    const dt = new Date(dayStart.getTime() + d * 86_400_000);
    dt.setUTCHours(hour, 0, 0, 0);
    return dt;
  };

  const resDefs = [
    {
      id: 'ref-res-bose-001',
      eventId: 'REF-EVT-2026-0001',
      waybillId: wb.id,
      sku: 'REF-PA-BOSE-F1',
      quantity: 3,
      startsAt: plusDays(1, 10),
      endsAt: plusDays(2, 20),
      effectiveStart: plusDays(0, 22),
      effectiveEnd: plusDays(3, 8),
      status: 'RESERVED',
    },
    {
      id: 'ref-res-bose-002',
      eventId: 'REF-EVT-2026-0002',
      waybillId: null,
      sku: 'REF-PA-BOSE-F1',
      quantity: 2, // 3 + 2 = 5 > 4 -> shortfall de 1 para demostrar alerta roja
      startsAt: plusDays(2, 12),
      endsAt: plusDays(3, 22),
      effectiveStart: plusDays(2, 0),
      effectiveEnd: plusDays(4, 10),
      status: 'PREPARED',
    },
    {
      id: 'ref-res-m18-001',
      eventId: 'REF-EVT-2026-0001',
      waybillId: wb.id,
      sku: 'REF-ILU-M18',
      quantity: 2,
      startsAt: plusDays(3, 9),
      endsAt: plusDays(5, 19),
      effectiveStart: plusDays(2, 21),
      effectiveEnd: plusDays(6, 7),
      status: 'RESERVED',
    },
  ];

  for (const r of resDefs) {
    const equipmentId = itemIdsBySku.get(r.sku);
    if (!equipmentId) continue;
    await prisma.inventoryReservation.upsert({
      where: { id: r.id },
      update: {
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        effectiveStart: r.effectiveStart,
        effectiveEnd: r.effectiveEnd,
        quantity: r.quantity,
        status: r.status,
        waybillId: r.waybillId,
      },
      create: {
        id: r.id,
        eventId: r.eventId,
        waybillId: r.waybillId,
        equipmentId,
        quantity: r.quantity,
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        effectiveStart: r.effectiveStart,
        effectiveEnd: r.effectiveEnd,
        status: r.status,
        statusHistoryJson: [{ status: r.status, userId: 'seed-ref', at: new Date().toISOString() }],
      },
    });
  }

  // 5. Incidencia de referencia con marcador sobre foto (Sony FX6)
  const fx6Id = itemIdsBySku.get('REF-CAM-FX6');
  if (fx6Id) {
    await prisma.equipmentIncident.upsert({
      where: { code: 'REF-INC-2026-0001' },
      update: { blocksAvailability: true, affectedQty: 1 },
      create: {
        code: 'REF-INC-2026-0001',
        equipmentId: fx6Id,
        eventId: 'REF-EVT-2026-0001',
        waybillId: wb.id,
        severity: 'HIGH',
        detectedIn: 'RETURN',
        blocksAvailability: true,
        affectedQty: 1,
        description: '[REF] Visor intermitente al mover el cable SDI; enviado a revisión técnica.',
        imageMarkersJson: [
          {
            url: '/images/fallback-event.svg',
            x: 54,
            y: 42,
            note: 'Falso contacto en conector SDI / visor LCD',
          },
        ],
        estimatedCostCents: 28_000,
        actualCostCents: 0,
        billableCents: 0,
        chargeToClient: false,
        status: 'REPAIRING',
      },
    });
  }

  // 6. Subalquiler de referencia
  const titanId = itemIdsBySku.get('REF-ILU-TITAN8');
  if (titanId) {
    await prisma.subrentalOrder.upsert({
      where: { id: 'ref-sub-titan-001' },
      update: { pickupAt: plusDays(1, 8), returnAt: plusDays(4, 20) },
      create: {
        id: 'ref-sub-titan-001',
        eventId: 'REF-EVT-2026-0001',
        equipmentId: titanId,
        supplierName: '[REF] Partner Iluminación Demo S.L.',
        quantity: 1,
        supplierCostCents: 14_000,
        pickupAt: plusDays(1, 8),
        returnAt: plusDays(4, 20),
        status: 'TO_RECEIVE',
        notes: 'Subalquiler de referencia para reforzar la Gala Invierno (editable).',
      },
    });
  }

  // 7. Flota de referencia con alerta ITV <= 30 días
  const fleetDefs = [
    {
      unitCode: 'REF-VAN-01',
      code: 'REF-VAN-01',
      name: '[REF] Mercedes Sprinter 314 L3H2',
      registrationNumber: '0000-REF',
      payloadKg: 1250,
      seats: 3,
      costPerKmCents: 45,
      status: 'IDLE',
      currentLocation: 'Hub Méntrida',
      nextItvDate: plusDays(14, 9), // <= 30 días -> alerta amarilla
    },
    {
      unitCode: 'REF-VAN-02',
      code: 'REF-VAN-02',
      name: '[REF] Iveco Daily 35S16',
      registrationNumber: '0001-REF',
      payloadKg: 1450,
      seats: 3,
      costPerKmCents: 52,
      status: 'IDLE',
      currentLocation: 'Hub Méntrida',
      nextItvDate: plusDays(180, 9), // OK
    },
  ];

  for (const v of fleetDefs) {
    await prisma.fleetUnit.upsert({
      where: { unitCode: v.unitCode },
      update: {
        name: v.name,
        registrationNumber: v.registrationNumber,
        payloadKg: v.payloadKg,
        seats: v.seats,
        costPerKmCents: v.costPerKmCents,
        nextItvDate: v.nextItvDate,
        currentLocation: v.currentLocation,
      },
      create: v,
    });
  }

  const [itemCount, kitCount, resCount, incCount, subCount, fleetCount] = await Promise.all([
    prisma.equipmentInventory.count({ where: { sku: { startsWith: 'REF-' } } }),
    prisma.equipmentKit.count({ where: { code: { startsWith: 'REF-' } } }),
    prisma.inventoryReservation.count({ where: { id: { startsWith: 'ref-' } } }),
    prisma.equipmentIncident.count({ where: { code: { startsWith: 'REF-' } } }),
    prisma.subrentalOrder.count({ where: { id: { startsWith: 'ref-' } } }),
    prisma.fleetUnit.count({ where: { unitCode: { startsWith: 'REF-' } } }),
  ]);

  console.log(
    JSON.stringify({
      ok: true,
      seed: 'RFC-OPS-2-REFERENCE',
      counts: { itemCount, kitCount, resCount, incCount, subCount, fleetCount },
    }),
  );
}

main()
  .catch((e) => {
    console.error('[SEED_ERROR]', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
