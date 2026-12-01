#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FORMAL — ESCÁNER DE INGESTA CABALLO DE TROYA & RAG WHATSAPP (S-CLASS)
 * ════════════════════════════════════════════════════════════════════════════
 * Verifica mecánicamente (Exit Code 0) toda la Directiva Titán:
 *   1. Extracción completa del escaparate Caballo de Troya (4 partidas musicales,
 *      21 FAQs reales de novios y equipamiento acústico Bose F1 / Shure / 2000W RMS).
 *   2. Conformidad formal contra `trojan-horse-schema.ts` (380 campos × 8 categorías,
 *      CIF AEAT, IBAN ISO 13616 MOD-97 BigInt, literal anti-fraude `true`).
 *   3. Filtro estricto `cdn0.bodas.net/vendor/...` y Contact-Gate (+34 693 693 048)
 *      sobre los 10.754 proveedores del seeder relacional `sovereign_providers_seed.json`.
 *   4. Integración viva en el motor WhatsApp Concierge, Multi-Vault RAG y Cortafuegos
 *      Anti-Alucinación (`interceptAndValidateOutput`).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { CENTRALITA_EAR_OS, TARIFA_BASE_SOLISTA_EUR } from '../src/lib/constants/ear-os-ssot';
import {
  ProviderProfileCategoryEnum,
  ProviderProfileFieldSchema,
  ProviderTrojanOnboardingSchema,
  formatContactGatePhone,
  getCategoryFields,
  validateCifNif,
  validateIbanIso13616,
  type ProviderProfileCategory,
} from '../src/lib/providers/trojan-horse-schema';
import { findProviderFieldDef } from '../src/lib/providers/provider-field-catalog';
import {
  loadTrojanIndexedEntries,
  loadTrojanWhatsappIndex,
  resolveTrojanShowcaseQuery,
} from '../src/lib/whatsapp/trojan-rag-resolver';
import {
  loadDefaultFichas,
  parseInboundEvent,
  planConciergeReply,
} from '../src/lib/whatsapp/whatsapp-concierge';
import { assembleMultiVaultRAGContext } from '../src/lib/rag/multi-vault-aggregator';
import { interceptAndValidateOutput } from '../src/lib/agents/anti-hallucination-firewall';

let assertions = 0;

function assert(condition: boolean, message: string): void {
  assertions += 1;
  if (!condition) {
    console.error(`❌ [FAIL] ${message}`);
    process.exit(1);
  }
}

const seedPath = path.join(process.cwd(), 'prisma', 'seeds', 'sovereign_providers_seed.json');
assert(existsSync(seedPath), 'Debe existir prisma/seeds/sovereign_providers_seed.json');

interface SeedFileShape {
  readonly _meta: {
    readonly hdVerifiedProvidersCount: number;
    readonly unclaimedPhoneLeaks: number;
    readonly trojanFieldTemplateSize: number;
    readonly categoryBreakdown: Record<string, number>;
  };
  readonly trojanShowcase: {
    readonly partidasMusicales: ReadonlyArray<{ readonly code: string; readonly floorPriceEur: number }>;
    readonly faqs: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
    readonly equipamientoAcustico: {
      readonly paSystem: string;
      readonly wirelessMics: string;
      readonly wattsRmsOutdoor: number;
      readonly wattsMaxRider: number;
    };
  };
  readonly sovereignOnboarding: Record<string, unknown> & {
    readonly cifNif: string;
    readonly billingIban: string;
    readonly trojanCategory: ProviderProfileCategory;
    readonly fields: ReadonlyArray<Record<string, unknown> & { readonly key: string }>;
  };
  readonly categoryFieldSamples: ReadonlyArray<{
    readonly providerSlug: string;
    readonly trojanCategory: ProviderProfileCategory;
    readonly fields: ReadonlyArray<Record<string, unknown> & { readonly key: string }>;
  }>;
  readonly providers: ReadonlyArray<{
    readonly slug: string;
    readonly trojanCategory: ProviderProfileCategory;
    readonly tier: string;
    readonly contactPhone: string;
    readonly hdPhotos: readonly string[];
    readonly fieldTemplateCount: number;
  }>;
}

const seed = JSON.parse(readFileSync(seedPath, 'utf8')) as SeedFileShape;

console.log('═'.repeat(78));
console.log('🏛️ AUDITORÍA FORMAL — PIPELINE CABALLO DE TROYA & RAG WHATSAPP');
console.log('═'.repeat(78));

// 1. Verificación del documento Caballo de Troya (Partidas, FAQs y Rider)
const codes = seed.trojanShowcase.partidasMusicales.map((p) => p.code);
assert(
  codes.includes('CEREMONIA') &&
    codes.includes('COCTEL') &&
    codes.includes('BANQUETE') &&
    codes.includes('FIESTA'),
  `Deben existir las 4 partidas musicales canónicas (obtenidas: ${codes.join(', ')})`,
);
for (const partida of seed.trojanShowcase.partidasMusicales) {
  assert(
    partida.floorPriceEur >= TARIFA_BASE_SOLISTA_EUR,
    `Partida ${partida.code} viola el suelo SSOT (${String(partida.floorPriceEur)} < ${String(TARIFA_BASE_SOLISTA_EUR)})`,
  );
}
assert(seed.trojanShowcase.faqs.length >= 20, `Se esperaban >= 20 FAQs reales (obtenidas: ${String(seed.trojanShowcase.faqs.length)})`);
assert(
  seed.trojanShowcase.equipamientoAcustico.paSystem.includes('Bose F1') &&
    seed.trojanShowcase.equipamientoAcustico.wirelessMics.includes('Shure') &&
    seed.trojanShowcase.equipamientoAcustico.wattsRmsOutdoor === 2000,
  'El rider acústico debe certificar Bose F1, Shure y 2.000W RMS',
);
console.log(`  ✔ [1/4] Escaparate verificado: 4 partidas musicales, ${String(seed.trojanShowcase.faqs.length)} FAQs y Rider Bose F1 2.000W RMS.`);

// 2. Verificación Zod estricta (`ProviderTrojanOnboardingSchema` + 380 campos × 8 categorías)
const onboardingParse = ProviderTrojanOnboardingSchema.safeParse(seed.sovereignOnboarding);
assert(onboardingParse.success, `sovereignOnboarding inválido en Zod: ${onboardingParse.success ? '' : JSON.stringify(onboardingParse.error.issues)}`);
assert(validateCifNif(seed.sovereignOnboarding.cifNif), 'CIF soberano debe ser matemáticamente válido');
assert(validateIbanIso13616(seed.sovereignOnboarding.billingIban), 'IBAN soberano debe cumplir ISO 13616 MOD-97');

for (const field of seed.sovereignOnboarding.fields) {
  const fParse = ProviderProfileFieldSchema.safeParse(field);
  assert(fParse.success, `Campo ${field.key} inválido en ProviderProfileFieldSchema`);
  const catDef = findProviderFieldDef(seed.sovereignOnboarding.trojanCategory === 'MUSICA_DIRECTO' ? 'musica' : 'servicios', field.key);
  assert(catDef !== null, `Clave ${field.key} no existe en el catálogo de 380 campos`);
}

assert(seed.categoryFieldSamples.length === 8, 'Deben existir muestras tipadas para las 8 categorías universales');
for (const cat of ProviderProfileCategoryEnum.options) {
  const templateFields = getCategoryFields(cat);
  assert(templateFields.length === 380, `Categoría ${cat} debe tener exactamente 380 campos`);
  assert((seed._meta.categoryBreakdown[cat] ?? 0) > 0, `Categoría ${cat} debe tener proveedores cosechados (> 0)`);
}
for (const sample of seed.categoryFieldSamples) {
  for (const field of sample.fields) {
    const fParse = ProviderProfileFieldSchema.safeParse(field);
    assert(fParse.success, `Muestra ${sample.providerSlug} campo ${field.key} inválido en Zod`);
  }
}
console.log('  ✔ [2/4] Esquemas Zod de 380 campos × 8 categorías validados con 0 desviaciones.');

// 3. Verificación exhaustiva sobre los 10.754 proveedores del seed (CDN HD + Contact-Gate)
const vendorCdnRe = /^https:\/\/cdn0\.bodas\.net\/vendor\/\d+\/.+\.(?:jpe?g|png|webp)$/i;
assert(seed.providers.length === seed._meta.hdVerifiedProvidersCount && seed.providers.length > 10000, 'Conteo de proveedores HD consistente (> 10.000)');
assert(seed._meta.unclaimedPhoneLeaks === 0, 'Cero fugas de teléfono declaradas en telemetría');

for (const p of seed.providers) {
  assert(p.fieldTemplateCount === 380, `Proveedor ${p.slug} debe enlazar plantilla de 380 campos`);
  if (p.tier === 'DIRECTORY_UNCLAIMED') {
    assert(
      p.contactPhone === CENTRALITA_EAR_OS &&
        formatContactGatePhone('600123456', p.tier) === CENTRALITA_EAR_OS,
      `Fuga de Contact-Gate en ${p.slug}: ${p.contactPhone}`,
    );
  }
  for (const photo of p.hdPhotos) {
    assert(vendorCdnRe.test(photo), `URL de imagen fuera de cdn0.bodas.net/vendor/ en ${p.slug}: ${photo}`);
  }
}
console.log(`  ✔ [3/4] ${String(seed.providers.length)} proveedores auditados: 100% CDN vendor HD y 0 fugas Contact-Gate.`);

// 4. Verificación del índice RAG de WhatsApp, Concierge y Cortafuegos Anti-Alucinación
const ragIndex = loadTrojanWhatsappIndex();
assert(ragIndex !== null, 'El índice RAG de WhatsApp debe cargarse desde disco');
const trojanEntries = loadTrojanIndexedEntries();
assert(trojanEntries.length >= 160, `Entradas RAG indexadas esperadas >= 160 (obtenidas: ${String(trojanEntries.length)})`);

const ceremoniaHit = resolveTrojanShowcaseQuery('Queremos musica en vivo para la ceremonia civil');
assert(ceremoniaHit !== null && ceremoniaHit.partidaCode === 'CEREMONIA', 'Debe resolver partida CEREMONIA');

const riderHit = resolveTrojanShowcaseQuery('Que equipo de sonido Bose y cuantos vatios RMS llevais');
assert(riderHit !== null && riderHit.matchedTopic === 'ACOUSTIC_RIDER' && riderHit.factualSummary.includes('2000W'), 'Debe resolver Rider Bose 2000W RMS');

const faqHit = resolveTrojanShowcaseQuery('Que incluye el pack de boda de Edwin');
assert(faqHit !== null && faqHit.matchedTopic === 'SHOWCASE_FAQ', 'Debe resolver FAQ real del pack de boda');

const inbound = parseInboundEvent(
  {
    waId: '34600999888',
    messageId: 'wamid.TROJAN-TEST-01',
    type: 'text',
    text: { body: 'Hola, boda de 150 pax, que equipo Bose llevais para ceremonia y coctel?' },
  },
  'trojan-test-secret',
);
assert(inbound.ok, 'Evento inbound WhatsApp debe parsear correctamente');
if (inbound.ok) {
  const plan = planConciergeReply(inbound.event, {
    entries: loadDefaultFichas(),
    now: Date.parse('2026-12-01T12:00:00.000Z'),
  });
  assert(plan.trojanShowcaseMatch !== null && plan.replyText.includes('Bose F1'), 'El plan de WhatsApp debe inyectar el dossier verificado Bose F1');
}

const pricingFaqHit = resolveTrojanShowcaseQuery('Cuanto cuesta el pack de boda');
for (const snippet of [ceremoniaHit.factualSummary, riderHit.factualSummary, pricingFaqHit?.factualSummary ?? '']) {
  if (!snippet) continue;
  const firewall = interceptAndValidateOutput(snippet, null);
  assert(firewall.passed, `Cortafuegos anti-alucinación bloqueó snippet RAG: ${JSON.stringify(firewall)}`);
}

const multiVaultCtx = assembleMultiVaultRAGContext('Que incluye el pack de boda y sonido Bose', '/artistas');
assert(multiVaultCtx.includes('ESCAPARATE CABALLO DE TROYA'), 'Multi-Vault RAG debe exponer el contexto del Caballo de Troya');

console.log(`  ✔ [4/4] Índice RAG WhatsApp, Multi-Vault y Cortafuegos Anti-Alucinación verificados (${String(assertions)} aserciones).`);
console.log('═'.repeat(78));
console.log(`🏆 RESULTADO FINAL: ${String(assertions)}/${String(assertions)} ASERCIONES SUPERADAS (EXIT CODE 0)`);
console.log('═'.repeat(78));
