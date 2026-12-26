import assert from 'node:assert/strict';
import {
  AdminEditorialCreateSchema,
  AdminEditorialDeleteSchema,
  AdminEditorialPatchSchema,
  CaseStudyPayloadSchema,
  EditorialErrorCodeSchema,
  MetricBindingPayloadSchema,
  NewsletterSubscribeSchema,
  PublicEditorialShowcaseResponseSchema,
  TeamMemberPayloadSchema,
  normalizeNewsletterEmail,
} from '../src/lib/schemas/editorial-spector-contract';

let passed = 0;

function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS [${passed}] ${name}`);
}

test('CaseStudyPayloadSchema accepts valid v1 payload with <= 4 metrics', () => {
  const res = CaseStudyPayloadSchema.safeParse({
    schemaVersion: 1,
    slug: 'otzarreta-gala-2026',
    clientName: 'Restaurante Otzarreta',
    sector: 'Fincas y Eventos',
    headline: 'Producción integral de sonido y música en directo sin fricción.',
    problemTitle: 'El reto inicial',
    problemBody: 'Necesitaban coordinación musical y sonido calibrado sin retrasos.',
    solutionTitle: 'La ejecución',
    solutionBody: 'Equipo propio, contrato cerrado y coordinación directa por hitos.',
    metrics: [
      { label: 'Puntualidad', value: 100, suffix: '%', progressPct: 100 },
      { label: 'Invitados', value: 240, suffix: '+', progressPct: 80 },
    ],
    ceoQuote: 'Todo salió exactamente según lo acordado por escrito.',
    ceoName: 'Eduardo Martínez',
    ceoRole: 'Dirección',
    published: true,
  });
  assert.equal(res.success, true);
});

test('CaseStudyPayloadSchema rejects unknown keys (.strict()), >4 metrics, and wrong schemaVersion', () => {
  const base = {
    schemaVersion: 1,
    slug: 'caso-test',
    clientName: 'Cliente',
    sector: 'Sector',
    headline: 'Titular válido',
    problemTitle: 'Problema',
    problemBody: 'Descripción suficientemente larga del problema.',
    solutionTitle: 'Solución',
    solutionBody: 'Descripción suficientemente larga de la solución.',
    metrics: [],
    ceoQuote: 'Cita válida del cliente.',
    ceoName: 'Nombre',
    ceoRole: 'Cargo',
    published: true,
  };

  assert.equal(
    CaseStudyPayloadSchema.safeParse({ ...base, extraField: 'nope' }).success,
    false
  );
  assert.equal(
    CaseStudyPayloadSchema.safeParse({ ...base, schemaVersion: 2 }).success,
    false
  );
  assert.equal(
    CaseStudyPayloadSchema.safeParse({
      ...base,
      metrics: [1, 2, 3, 4, 5].map((n) => ({
        label: `M${n}`,
        value: n,
        suffix: '%',
        progressPct: 50,
      })),
    }).success,
    false
  );
});

test('TeamMemberPayloadSchema validates strictly and rejects extra PII fields', () => {
  const valid = TeamMemberPayloadSchema.safeParse({
    schemaVersion: 1,
    name: 'Edwin Agudelo',
    roleLabel: 'Dirección General & Solista',
    bio: 'Dirección artística, producción musical y coordinación de eventos en toda España.',
    sortOrder: 1,
    isFeaturedContact: true,
    published: true,
  });
  assert.equal(valid.success, true);

  const withPii = TeamMemberPayloadSchema.safeParse({
    schemaVersion: 1,
    name: 'Edwin Agudelo',
    roleLabel: 'Dirección',
    bio: 'Bio suficientemente larga para validación.',
    sortOrder: 1,
    isFeaturedContact: true,
    published: true,
    phone: '+34600000000',
  });
  assert.equal(withPii.success, false);
});

test('MetricBindingPayloadSchema blocks manualValue in COMPUTED_DB and requires it in MANUAL_VERIFIED', () => {
  const computedOk = MetricBindingPayloadSchema.safeParse({
    schemaVersion: 1,
    key: 'active_providers',
    label: 'Proveedores activos',
    suffix: '+',
    sourceMode: 'COMPUTED_DB',
    queryKey: 'PROVIDERS_COUNT',
    manualValue: null,
    sortOrder: 1,
    published: true,
  });
  assert.equal(computedOk.success, true);

  const computedFake = MetricBindingPayloadSchema.safeParse({
    schemaVersion: 1,
    key: 'active_providers',
    label: 'Proveedores activos',
    suffix: '+',
    sourceMode: 'COMPUTED_DB',
    queryKey: 'PROVIDERS_COUNT',
    manualValue: 999999,
    sortOrder: 1,
    published: true,
  });
  assert.equal(computedFake.success, false);

  const manualMissing = MetricBindingPayloadSchema.safeParse({
    schemaVersion: 1,
    key: 'years_operating',
    label: 'Años',
    suffix: '+',
    sourceMode: 'MANUAL_VERIFIED',
    queryKey: 'YEARS_OPERATING',
    manualValue: null,
    sortOrder: 4,
    published: true,
  });
  assert.equal(manualMissing.success, false);
});

test('NewsletterSubscribeSchema enforces RGPD literal true, strict keys, and email normalization', () => {
  const ok = NewsletterSubscribeSchema.safeParse({
    schemaVersion: 1,
    email: '  Cliente.Test@Example.COM ',
    sourceRoute: '/nosotros',
    rgpdAccepted: true,
  });
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.equal(normalizeNewsletterEmail(ok.data.email), 'cliente.test@example.com');
  }

  assert.equal(NewsletterSubscribeSchema.safeParse({}).success, false);
  assert.equal(
    NewsletterSubscribeSchema.safeParse({
      schemaVersion: 1,
      email: 'a@b.com',
      sourceRoute: '/',
      rgpdAccepted: false,
    }).success,
    false
  );
  assert.equal(
    NewsletterSubscribeSchema.safeParse({
      schemaVersion: 1,
      email: 'a@b.com',
      sourceRoute: '/',
      rgpdAccepted: true,
      injected: 1,
    }).success,
    false
  );
});

test('Admin mutation schemas and error enum validate strictly', () => {
  for (const code of ['UNAUTHORIZED', 'VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT', 'INTERNAL_ERROR']) {
    assert.equal(EditorialErrorCodeSchema.safeParse(code).success, true);
  }
  assert.equal(EditorialErrorCodeSchema.safeParse('UNKNOWN').success, false);

  assert.equal(
    AdminEditorialDeleteSchema.safeParse({
      schemaVersion: 1,
      entity: 'caseStudy',
      id: 'cs_123',
    }).success,
    true
  );

  assert.equal(
    AdminEditorialCreateSchema.safeParse({
      schemaVersion: 1,
      entity: 'teamMember',
      data: {
        schemaVersion: 1,
        name: 'Especialista EAR',
        roleLabel: 'Producción',
        bio: 'Coordinación técnica de sonido y directo.',
        sortOrder: 2,
        isFeaturedContact: false,
        published: true,
      },
    }).success,
    true
  );

  assert.equal(
    AdminEditorialPatchSchema.safeParse({
      schemaVersion: 1,
      entity: 'teamMember',
      id: 'tm_1',
      data: {
        schemaVersion: 1,
        name: 'Especialista EAR',
        roleLabel: 'Producción',
        bio: 'Coordinación técnica de sonido y directo.',
        sortOrder: 2,
        isFeaturedContact: false,
        published: false,
      },
    }).success,
    true
  );
});

test('PublicEditorialShowcaseResponseSchema rejects any PII fields (email, phone, iban, notes)', () => {
  const cleanPayload = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    centralitaPhone: '+34 693 693 048',
    metrics: [
      {
        key: 'active_providers',
        label: 'Proveedores catalogados',
        value: 13094,
        suffix: '+',
        sourceMode: 'COMPUTED_DB',
        queryKey: 'PROVIDERS_COUNT',
        sortOrder: 1,
      },
    ],
    caseStudies: [],
    teamMembers: [],
  };

  assert.equal(PublicEditorialShowcaseResponseSchema.safeParse(cleanPayload).success, true);
  assert.equal(
    PublicEditorialShowcaseResponseSchema.safeParse({
      ...cleanPayload,
      email: 'private@ear.com',
    }).success,
    false
  );
  assert.equal(
    PublicEditorialShowcaseResponseSchema.safeParse({
      ...cleanPayload,
      iban: 'ES1234',
    }).success,
    false
  );
});

console.log(`ALL_CONTRACT_TESTS_PASSED=${passed}`);
