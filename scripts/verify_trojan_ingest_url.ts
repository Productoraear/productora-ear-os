/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS DE VERIFICACIÓN — EXTRACTOR SOBERANO BODAS.NET POR URL (TROJAN INGEST)
 * ════════════════════════════════════════════════════════════════════════════
 * Ejecución:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_trojan_ingest_url.ts
 * ════════════════════════════════════════════════════════════════════════════
 */

import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  BodasExtractorError,
  detectAntiBotChallenge,
  extractBodasStorefrontFromHtml,
  fetchAndExtractBodasStorefront,
  validatePublicHttpsUrl,
} from '@/lib/providers/bodas-url-extractor';
import {
  getCategoryFields,
  ProviderTrojanOnboardingSchema,
} from '@/lib/providers/trojan-horse-schema';
import { POST as ingestUrlPost } from '@/app/api/trojan/ingest-url/route';

let passed = 0;

function check(label: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  [PASS] ${label}`);
}

async function checkAsync(label: string, fn: () => Promise<void>): Promise<void> {
  await fn();
  passed += 1;
  console.log(`  [PASS] ${label}`);
}

const BODAS_RESTAURANT_FIXTURE_URL =
  'https://www.bodas.net/restaurantes/asador-de-gala-derio--e98765';

const BODAS_RESTAURANT_FIXTURE_HTML = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Restaurante Ezkertza Berria - Bodas.net</title>
    <meta property="og:title" content="Restaurante Ezkertza Berria - Bodas.net" />
    <meta
      property="og:description"
      content="Caserío vasco con parrilla de carbón de encina para bodas de 50 a 350 invitados. Menú desde 145€ hasta 185€. Llama al 944 544 476 o escribe a +34 619 455 396."
    />
    <meta property="og:image" content="https://cdn0.bodas.net/vendor/98765/3_2/1280/jpg/salon-principal.jpeg" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebSite",
            "name": "Bodas.net"
          },
          {
            "@type": ["Restaurant", "LocalBusiness"],
            "name": "Restaurante Ezkertza Berria",
            "description": "Caserío gastronómico tradicional en Derio con cocina vasca de autor, menús de gala 145€ - 185€, opciones sin gluten y veganas, ceremonia en jardín exterior y barra libre. Contacto directo 944 544 476, WhatsApp +34 619 455 396 o wa.me/34619455396 y reservas@asador-externo.es.",
            "priceRange": "145€ - 185€",
            "servesCuisine": ["Cocina Vasca", "Brasa de Carbón"],
            "maximumAttendeeCapacity": 350,
            "address": {
              "@type": "PostalAddress",
              "streetAddress": "Carretera Mungia Km 8 · Tel 944 544 476",
              "addressLocality": "Derio",
              "addressRegion": "Bizkaia",
              "postalCode": "48160",
              "addressCountry": "España"
            },
            "geo": {
              "@type": "GeoCoordinates",
              "latitude": 43.2918,
              "longitude": -2.8857
            },
            "aggregateRating": {
              "@type": "AggregateRating",
              "ratingValue": "4.9",
              "reviewCount": "128"
            },
            "image": [
              "https://cdn0.bodas.net/vendor/98765/3_2/1920/jpg/jardin-ceremonia.jpeg",
              {
                "@type": "ImageObject",
                "url": "/media/98765/full/parrilla-brasa.jpg"
              }
            ]
          }
        ]
      }
    </script>
  </head>
  <body>
    <main>
      <h1>Restaurante Ezkertza Berria</h1>
      <div class="storefrontHeading__location">Derio, Bizkaia</div>
      <div class="storefrontDescription">
        Celebramos bodas exclusivas de 50 a 350 invitados con parking privado gratuito y carpa climatizada Plan B.
        Pide presupuesto llamando al 944 544 476 o al móvil +34 619 455 396.
      </div>
      <section class="gallery">
        <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="pixel" width="1" height="1" />
        <img src="https://cdn0.bodas.net/vendor/98765/thumbs/100x100/thumb_jardin.jpg" alt="thumb" />
        <img
          src="/media/98765/small_thumb.jpg"
          data-src="https://cdn0.bodas.net/vendor/98765/3_2/1600/jpg/carpa-climatizada.jpeg"
          srcset="https://cdn0.bodas.net/vendor/98765/3_2/400/jpg/coctel.jpeg 400w, https://cdn0.bodas.net/vendor/98765/3_2/1600/jpg/coctel.jpeg 1600w"
          alt="Carpa climatizada"
        />
        <img src="https://cdn0.bodas.net/assets/1x1-tracking.png" alt="tracker" />
      </section>
    </main>
  </body>
</html>`;

const BODAS_FINCA_FIXTURE_HTML = `<!doctype html>
<html lang="es">
  <head>
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "EventVenue",
        "name": "Finca Monte Real",
        "description": "Finca privada para bodas exclusivas en Toledo con jardines centenarios y aforo para 280 invitados.",
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "Camino del Bosque 12",
          "addressLocality": "Illescas",
          "addressRegion": "Toledo",
          "postalCode": "45200"
        },
        "image": "https://cdn0.bodas.net/fincas/monte-real/full-hero.jpg"
      }
    </script>
  </head>
  <body><h1>Finca Monte Real</h1></body>
</html>`;

const BODAS_MUSIC_FIXTURE_HTML = `<!doctype html>
<html lang="es">
  <head>
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "MusicGroup",
        "name": "Cuarteto Armonía Gala",
        "description": "Música en directo para ceremonia civil, cóctel y banquete de bodas en Madrid desde 650€.",
        "image": "https://cdn0.bodas.net/musica/cuarteto/concierto-hd.jpg"
      }
    </script>
  </head>
  <body><h1>Cuarteto Armonía Gala</h1></body>
</html>`;

async function main(): Promise<void> {
  console.log('=== VERIFICACIÓN EXTRACTOR SOBERANO BODAS.NET POR URL ===');

  const extracted = extractBodasStorefrontFromHtml(
    BODAS_RESTAURANT_FIXTURE_HTML,
    BODAS_RESTAURANT_FIXTURE_URL,
  );

  check('1. Validación estricta ProviderTrojanOnboardingSchema === true', () => {
    const parsed = ProviderTrojanOnboardingSchema.safeParse(extracted.onboardingPayload);
    assert.equal(parsed.success, true, `Schema inválido: ${parsed.success ? '' : parsed.error.message}`);
    assert.equal(extracted.onboardingPayload.membershipTier, 'DIRECTORY_UNCLAIMED');
    assert.equal(extracted.onboardingPayload.acceptsAntiFraudPolicy, true);
    assert.match(extracted.onboardingPayload.providerSlug, /^[a-z0-9-]+$/);
    assert.ok(extracted.onboardingPayload.fields.length >= 15, 'Debe poblar múltiples campos tipados');
  });

  check('2. Cero teléfonos locales sin enmascarar y canalización a CENTRALITA_EAR_OS', () => {
    const serialized = JSON.stringify(extracted);
    const forbiddenTokens = [
      '944 544 476',
      '944544476',
      '619 455 396',
      '619455396',
      'wa.me/34619455396',
      'reservas@asador-externo.es',
      'Ezkertza Berria',
    ];
    for (const token of forbiddenTokens) {
      assert.equal(
        serialized.includes(token),
        false,
        `Fuga anti-bypass detectada: apareció "${token}" en la extracción`,
      );
    }

    assert.equal(extracted.metadata.maskedPhone, CENTRALITA_EAR_OS);
    assert.equal(extracted.onboardingPayload.contactPhone, '+34693693048');
    assert.equal(extracted.fieldValues['cont.telefono_principal'], CENTRALITA_EAR_OS);
    assert.equal(extracted.fieldValues['cont.telefono_whatsapp'], CENTRALITA_EAR_OS);
  });

  check('3. Extracción de metadatos JSON-LD (categoría, ubicación, geo, rating, precio y aforo)', () => {
    assert.equal(extracted.category, 'RESTAURANTE_BODA');
    assert.equal(extracted.capacityMax, 350);
    assert.equal(extracted.metadata.city, 'Derio');
    assert.equal(extracted.metadata.latitude, 43.2918);
    assert.equal(extracted.metadata.longitude, -2.8857);
    assert.equal(extracted.metadata.ratingValue, 4.9);
    assert.equal(extracted.metadata.reviewCount, 128);
    assert.equal(extracted.metadata.priceRange, '145€ - 185€');
    assert.equal(extracted.fieldValues['ubic.lat'], '43.2918');
    assert.equal(extracted.fieldValues['ubic.lng'], '-2.8857');
    assert.equal(extracted.fieldValues['gastro.precio_menu_desde_eur'], '145');
    assert.equal(extracted.fieldValues['gastro.precio_menu_hasta_eur'], '185');
    assert.equal(extracted.fieldValues['tar.pax_minimo'], '50');
    assert.equal(extracted.fieldValues['tar.pax_maximo'], '350');
    assert.equal(extracted.fieldValues['gastro.opciones_sin_gluten'], 'true');
    assert.equal(extracted.fieldValues['gastro.opciones_veganas'], 'true');
  });

  check('4. Todas las claves de fieldValues pertenecen al catálogo SSOT de 380 campos y cero sensibles', () => {
    const catalogDefs = getCategoryFields(extracted.category);
    const validKeyMap = new Map(catalogDefs.map((d) => [d.key, d]));
    const keys = Object.keys(extracted.fieldValues);
    assert.ok(keys.length >= 15, `Esperados >=15 campos hidratados, obtenidos ${keys.length}`);
    for (const key of keys) {
      const def = validKeyMap.get(key);
      assert.ok(def !== undefined, `Clave fuera del catálogo SSOT: ${key}`);
      assert.notEqual(def?.sensitive, true, `Campo sensible no debe poblarse desde scraping: ${key}`);
    }
  });

  check('5. Galería de imágenes en resolución completa (normalización relativa + exclusión thumbs/1x1/data:)', () => {
    assert.ok(extracted.galleryUrls.length >= 4, `Esperadas >=4 imágenes full-res, obtenidas ${extracted.galleryUrls.length}`);
    assert.ok(
      extracted.galleryUrls.includes(
        'https://cdn0.bodas.net/vendor/98765/3_2/1920/jpg/jardin-ceremonia.jpeg',
      ),
    );
    assert.ok(
      extracted.galleryUrls.includes('https://www.bodas.net/media/98765/full/parrilla-brasa.jpg'),
      'Debe normalizar URLs relativas a absolutas',
    );
    assert.ok(
      extracted.galleryUrls.includes(
        'https://cdn0.bodas.net/vendor/98765/3_2/1600/jpg/coctel.jpeg',
      ),
      'Debe seleccionar la mayor resolución en srcset',
    );
    for (const url of extracted.galleryUrls) {
      assert.equal(url.startsWith('https://'), true, `URL de galería no HTTPS: ${url}`);
      assert.equal(/thumb|1x1|tracking|data:/i.test(url), false, `Miniatura o pixel colado: ${url}`);
    }
  });

  check('6. Inferencia de categoría en fincas (EventVenue) y música (MusicGroup)', () => {
    const finca = extractBodasStorefrontFromHtml(
      BODAS_FINCA_FIXTURE_HTML,
      'https://www.bodas.net/fincas/finca-monte-real--e111',
    );
    assert.equal(finca.category, 'FINCA_ALQUILER');
    assert.equal(finca.capacityMax, 280);
    assert.equal(ProviderTrojanOnboardingSchema.safeParse(finca.onboardingPayload).success, true);

    const music = extractBodasStorefrontFromHtml(
      BODAS_MUSIC_FIXTURE_HTML,
      'https://www.bodas.net/musica/cuarteto-armonia-gala--e222',
    );
    assert.equal(music.category, 'MUSICA_DIRECTO');
    assert.equal(music.metadata.latitude, null);
    assert.equal(music.metadata.longitude, null);
    assert.equal(ProviderTrojanOnboardingSchema.safeParse(music.onboardingPayload).success, true);
  });

  check('7. Guardia Anti-SSRF síncrona (bloqueo de loopback, metadata, RFC1918, IPv6 y HTTP)', () => {
    const blockedUrls = [
      'http://127.0.0.1:3007/api/health',
      'http://169.254.169.254/latest/meta-data/',
      'https://169.254.169.254/latest/meta-data/',
      'https://127.0.0.1:3007/',
      'https://localhost/admin',
      'https://10.0.0.5/internal',
      'https://192.168.1.1/router',
      'https://172.16.0.10/db',
      'https://172.31.255.1/db',
      'https://[::1]/loopback',
      'https://[fc00::1]/ula',
      'https://[fe80::1]/link-local',
      'http://www.bodas.net/restaurantes/solo-https',
      'https://user:pass@www.bodas.net/restaurantes/creds',
    ];

    for (const badUrl of blockedUrls) {
      assert.throws(
        () => validatePublicHttpsUrl(badUrl),
        (err: unknown) =>
          err instanceof BodasExtractorError &&
          err.code === 'SSRF_BLOCKED' &&
          err.httpStatus === 400,
        `La URL peligrosa NO fue bloqueada por SSRF: ${badUrl}`,
      );
    }

    const okUrl = validatePublicHttpsUrl(BODAS_RESTAURANT_FIXTURE_URL);
    assert.equal(okUrl.protocol, 'https:');
  });

  await checkAsync('8. fetchAndExtractBodasStorefront rechaza SSRF antes de tocar red', async () => {
    for (const badUrl of [
      'http://127.0.0.1:3007/api/trojan/ingest-url',
      'http://169.254.169.254/latest/meta-data/iam/',
    ]) {
      await assert.rejects(
        () => fetchAndExtractBodasStorefront(badUrl),
        (err: unknown) =>
          err instanceof BodasExtractorError &&
          err.code === 'SSRF_BLOCKED' &&
          err.httpStatus === 400,
      );
    }
  });

  check('9. Detección limpia de bloqueos anti-bot / Cloudflare sin bypass', () => {
    assert.ok(detectAntiBotChallenge(403, new Headers(), '<html>Forbidden</html>') !== null);
    assert.ok(detectAntiBotChallenge(503, new Headers(), '<html>Service Unavailable</html>') !== null);
    assert.ok(
      detectAntiBotChallenge(
        200,
        new Headers({ 'cf-mitigated': 'challenge' }),
        '<html></html>',
      ) !== null,
    );
    assert.ok(
      detectAntiBotChallenge(
        200,
        new Headers(),
        '<html><head><title>Just a moment...</title></head><body>cf-browser-verification</body></html>',
      ) !== null,
    );
    assert.equal(
      detectAntiBotChallenge(200, new Headers(), BODAS_RESTAURANT_FIXTURE_HTML),
      null,
    );
  });

  await checkAsync('10. Route POST /api/trojan/ingest-url valida Zod .strict() y rechaza SSRF con 400', async () => {
    const strictRejectReq = new NextRequest('http://127.0.0.1:3007/api/trojan/ingest-url', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: BODAS_RESTAURANT_FIXTURE_URL, extraField: true }),
    });
    const strictRes = await ingestUrlPost(strictRejectReq);
    assert.equal(strictRes.status, 400);
    const strictJson = (await strictRes.json()) as { success: boolean; code: string };
    assert.equal(strictJson.success, false);
    assert.equal(strictJson.code, 'VALIDATION_ERROR');

    const ssrfReq = new NextRequest('http://127.0.0.1:3007/api/trojan/ingest-url', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data/' }),
    });
    const ssrfRes = await ingestUrlPost(ssrfReq);
    assert.equal(ssrfRes.status, 400);
    const ssrfJson = (await ssrfRes.json()) as { success: boolean; code: string };
    assert.equal(ssrfJson.success, false);
    assert.equal(ssrfJson.code, 'SSRF_BLOCKED');
  });

  console.log(`\nVERIFY_TROJAN_INGEST_URL=PASS (${passed}/${passed} assertions)`);
}

main().catch((err: unknown) => {
  console.error('VERIFY_TROJAN_INGEST_URL=FAIL', err);
  process.exit(1);
});
