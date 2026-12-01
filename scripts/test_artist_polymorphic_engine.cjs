#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * HARNESS DE VERIFICACIÓN MECÁNICA — MOTOR POLIMÓRFICO UNIVERSAL (NIVEL 5)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Omega §4 · Protocolo Black-Box Ledger (FinOps Zero-Token Tax):
 *   1. Genera y verifica las 5 variantes de URLs y Breadcrumbs para `edwin-agudelo`
 *      en Madrid, Toledo, Bizkaia y Sevilla (5 x 4 = 20 grafos artísticos) +
 *      proyección polimórfica de `restaurante-otzarreta`.
 *   2. Comprueba que los grafos JSON-LD devuelvan sintaxis válida y `@type` exactos:
 *      - `/bodas`     -> `["MusicGroup", "Service"]`
 *      - `/empresas`  -> `["PerformingGroup", "BusinessEvent"]`
 *      - `/gobiernos` -> `["GovernmentService", "MusicEvent"]`
 *      - `/familia`   -> `["Service", "IndividualProduct"]`
 *      - `/arsenal`   -> `["Service", "Product"]`
 *   3. Valida los 6 formatos de Edwin Agudelo (350€, 600€, 750€, 900€, 1.300€,
 *      2.800€–5.500€), la fianza Stripe de 100 € y el Split 80/10/10 intactos.
 *   4. Valida el triaje RAG de WhatsApp (+34 693 693 048) en las 4 consultas
 *      arquetípicas (boda, empresa, ayuntamiento, serenata madre).
 *   5. Persiste telemetría completa en `.ear_state.json` y emite una única línea
 *      `SIGMA://ACK` en stdout.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EAR_STATE_PATH = path.join(ROOT, '.ear_state.json');

async function main() {
  await import('tsx/esm');

  const ssot = await import('../src/lib/constants/ear-os-ssot.ts');
  const router = await import('../src/lib/taxonomy/universal-taxonomy-router.ts');
  const schemaGen = await import('../src/lib/seo/schemaOrgGenerator.ts');
  const pricingCatalog = await import('../src/lib/constants/pricing-catalog.ts');
  const artistsRoster = await import('../src/lib/constants/sovereign-artists-roster.ts');
  const providerCtx = await import('../src/lib/agents/context/provider-context.ts');

  const expectedVerticals = ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal'];
  assert.deepEqual([...ssot.UNIVERSAL_VERTICALS], expectedVerticals);
  assert.deepEqual([...router.MACRO_VERTICALS], expectedVerticals);
  assert.equal(ssot.DEPOSITO_STRIPE_EUR, 100);
  assert.equal(ssot.SPLIT_SOBERANO.artista, 0.8);
  assert.equal(ssot.SPLIT_SOBERANO.earOs, 0.1);
  assert.equal(ssot.SPLIT_SOBERANO.vimume, 0.1);
  assert.equal(ssot.CENTRALITA_EAR_OS, '+34 693 693 048');

  const expectedMacroGremios = {
    bodas: 'musica',
    empresas: 'shows-corporativos',
    gobiernos: 'festejos-cultura',
    familia: 'serenatas-homenajes',
    arsenal: 'sonorizacion-directo',
  };

  const expectedSchemaTypes = {
    bodas: ['MusicGroup', 'Service'],
    empresas: ['PerformingGroup', 'BusinessEvent'],
    gobiernos: ['GovernmentService', 'MusicEvent'],
    familia: ['Service', 'IndividualProduct'],
    arsenal: ['Service', 'Product'],
  };

  const provinces = [
    { input: 'Madrid', expectedSlug: 'madrid', expectedKm: 60 },
    { input: 'Toledo', expectedSlug: 'toledo', expectedKm: 45 },
    { input: 'Bizkaia', expectedSlug: 'bizkaia', expectedKm: 440 },
    { input: 'Sevilla', expectedSlug: 'sevilla', expectedKm: 530 },
  ];

  const resolutionMatrix = [];
  let assertionsCount = 0;

  for (const prov of provinces) {
    for (const vertical of expectedVerticals) {
      const projection = artistsRoster.projectRosterArtistToVertical(
        'edwin-agudelo',
        vertical,
        prov.input,
      );
      const node = projection.taxonomyNode;

      assert.equal(node.level1Vertical.slug, vertical);
      assert.equal(node.level2MacroGremio.slug, expectedMacroGremios[vertical]);
      assert.equal(node.level3Subcategory.slug, 'solistas');
      assert.equal(node.level4Territory.slug, prov.expectedSlug);
      assert.equal(node.level4Territory.distanceFromHubKm, prov.expectedKm);
      assert.equal(node.level5ArtistStorefront.storefrontPath, '/artistas/edwin-agudelo');
      const expectedPolymorphicUrl = `/${vertical}/${expectedMacroGremios[vertical]}/solistas/${prov.expectedSlug}/edwin-agudelo`;
      assert.equal(node.level5ArtistStorefront.polymorphicPath, expectedPolymorphicUrl);
      assertionsCount += 7;

      // Verificar grafo JSON-LD y sintaxis serializable
      const jsonLd = schemaGen.buildDynamicArtistSchema('edwin-agudelo', vertical, prov.input);
      const serialized = JSON.stringify(jsonLd);
      const parsed = JSON.parse(serialized);
      assert.equal(parsed['@context'], 'https://schema.org');
      assert.equal(Array.isArray(parsed['@graph']), true);
      assert.equal(parsed['@graph'].length, 2);

      const primary = parsed['@graph'][0];
      const breadcrumb = parsed['@graph'][1];
      assert.deepEqual(primary['@type'], expectedSchemaTypes[vertical]);
      assert.equal(primary.url, `https://productoraear.com${expectedPolymorphicUrl}`);
      assert.equal(breadcrumb['@type'], 'BreadcrumbList');
      assert.equal(breadcrumb.itemListElement.length, 6);
      assert.equal(breadcrumb.itemListElement[0].name, 'Inicio');
      assert.equal(breadcrumb.itemListElement[1].name, node.level1Vertical.label);
      assert.equal(breadcrumb.itemListElement[2].name, node.level2MacroGremio.label);
      assert.equal(breadcrumb.itemListElement[3].name, node.level3Subcategory.label);
      assert.equal(breadcrumb.itemListElement[4].name, node.level4Territory.name);
      assert.equal(breadcrumb.itemListElement[5].name, 'Edwin Agudelo');
      assertionsCount += 12;

      resolutionMatrix.push({
        entity: 'edwin-agudelo',
        vertical,
        province: prov.expectedSlug,
        distanceKm: prov.expectedKm,
        logisticsEur: node.level4Territory.logistics.totalLogistics,
        polymorphicPath: expectedPolymorphicUrl,
        schemaTypes: expectedSchemaTypes[vertical],
      });
    }
  }

  // Verificar proyección polimórfica de Venues (`restaurante-otzarreta`)
  const otzarretaBodas = router.projectPolymorphicProvider({
    vertical: 'bodas',
    trojanCategory: 'RESTAURANTE_BODA',
    providerSlug: 'restaurante-otzarreta',
    providerName: 'Restaurante Ezkertza Berria',
    province: 'Bizkaia',
    municipality: 'Derio',
  });
  const otzarretaEmpresas = router.projectPolymorphicProvider({
    vertical: 'empresas',
    trojanCategory: 'RESTAURANTE_BODA',
    providerSlug: 'restaurante-otzarreta',
    providerName: 'Restaurante Ezkertza Berria',
    province: 'Bizkaia',
    municipality: 'Derio',
  });
  const otzarretaFamilia = router.projectPolymorphicProvider({
    vertical: 'familia',
    trojanCategory: 'RESTAURANTE_BODA',
    providerSlug: 'restaurante-otzarreta',
    providerName: 'Restaurante Ezkertza Berria',
    province: 'Bizkaia',
    municipality: 'Derio',
  });
  assert.deepEqual(otzarretaBodas.schemaTypes, ['EventVenue', 'Restaurant']);
  assert.deepEqual(otzarretaEmpresas.schemaTypes, ['BusinessEvent', 'ConferenceCenter']);
  assert.deepEqual(otzarretaFamilia.schemaTypes, ['FoodEstablishment', 'Restaurant']);
  assertionsCount += 3;

  // Verificar los 6 formatos de Edwin Agudelo sin precios huérfanos ni rotura de Split 80/10/10
  const edwinFormats = pricingCatalog.EDWIN_AGUDELO_POLYMORPHIC_FORMATS;
  assert.equal(edwinFormats.length, 6);
  const prices = edwinFormats.map((f) => f.basePrice);
  assert.deepEqual(prices, [350, 600, 750, 900, 1300, 2800]);
  assert.equal(edwinFormats[5].priceRangeMaxEur, 5500);
  for (const fmt of edwinFormats) {
    assert.equal(fmt.depositEur, 100);
    assert.equal(fmt.split.artist, 0.8);
    assert.equal(fmt.split.platform, 0.1);
    assert.equal(fmt.split.vimume, 0.1);
    assertionsCount += 4;
  }

  // Verificar Triaje RAG de WhatsApp (+34 693 693 048) en los 4 casos del §3
  const tBoda = providerCtx.triageWhatsAppVerticalContext('Hola, nos casamos y buscamos música para nuestra boda');
  const tEmpresa = providerCtx.triageWhatsAppVerticalContext('Somos una empresa y necesitamos factura para cena corporativa');
  const tGob = providerCtx.triageWhatsAppVerticalContext('Escribo desde la concejalía de festejos del ayuntamiento');
  const tMadre = providerCtx.triageWhatsAppVerticalContext('Soy un particular y quiero una sorpresa para el cumpleaños de mi madre');

  assert.equal(tBoda.vertical, 'bodas');
  assert.equal(tBoda.protocolCode, 'PROTOCOLO_GALA_NUPCIAL');
  assert.equal(tEmpresa.vertical, 'empresas');
  assert.equal(tEmpresa.protocolCode, 'PROTOCOLO_CORPORATIVO_MULTIPISTA');
  assert.equal(tGob.vertical, 'gobiernos');
  assert.equal(tGob.protocolCode, 'PROTOCOLO_B2G_LCSP_VIMUME');
  assert.equal(tMadre.vertical, 'familia');
  assert.equal(tMadre.protocolCode, 'PROTOCOLO_SERENATA_MADRE_FLORES');
  assert.equal(tMadre.recommendedBasePriceEur, 350);
  assertionsCount += 9;

  // Actualizar `.ear_state.json` sin verborrea en stdout
  let currentState = {};
  if (fs.existsSync(EAR_STATE_PATH)) {
    try {
      currentState = JSON.parse(fs.readFileSync(EAR_STATE_PATH, 'utf8'));
    } catch {}
  }

  const updatedState = {
    ...currentState,
    polymorphicEngine: {
      verifiedAt: new Date().toISOString(),
      assertionsPassed: assertionsCount,
      artistVariantsTested: resolutionMatrix.length,
      edwinCanonicalPricesEur: [350, 600, 750, 900, 1300, '2800-5500'],
      stripeDepositEur: 100,
      sovereignSplit: '80/10/10',
      venuePolymorphism: {
        bodas: otzarretaBodas.schemaTypes,
        empresas: otzarretaEmpresas.schemaTypes,
        familia: otzarretaFamilia.schemaTypes,
      },
      sampleRoutes: resolutionMatrix.slice(0, 5),
    },
  };
  fs.writeFileSync(EAR_STATE_PATH, `${JSON.stringify(updatedState, null, 2)}\n`, 'utf8');

  process.stdout.write(
    'SIGMA://ACK | STEP:TEST_ARTIST_POLYMORPHIC_ENGINE | RESULT:PASS | NEXT:MASS_VENDOR_INGESTION\n',
  );
}

main().catch((err) => {
  process.stderr.write(`[FAIL] test_artist_polymorphic_engine: ${err?.message || String(err)}\n`);
  process.exit(1);
});
