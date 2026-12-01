/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FALSABLE · CONTRATO CRUD DEL DEPARTAMENTO FANS (W53_T26)
 * ════════════════════════════════════════════════════════════════════════════
 * Verifica la capa PURA del contrato (Zod fail-closed, normalización RGPD y
 * parser CSV) SIN red y SIN tocar la base de datos: cada aserción es falsable
 * (si alguien "relaja" el contrato, la aserción falla y el arnés hace Exit 1).
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_fan_crud_contract.ts
 *
 * Exit codes: 0 = contrato íntegro · 1 = hueco / aserción rota.
 * ════════════════════════════════════════════════════════════════════════════
 */
import {
  createFanInputSchema,
  updateFanInputSchema,
  fanListQuerySchema,
  parseFanCsv,
  buildCreateFanModel,
  buildUpdateFanModel,
  upperCountry,
  valueOrNull,
  FAN_IMPORT_LIMIT,
} from '@/lib/career/fan-crud';

let assertions = 0;
let failures = 0;

function check(label: string, condition: boolean): void {
  assertions += 1;
  if (!condition) {
    failures += 1;
    console.error(`  · FAIL ${label}`);
  }
}

const NOW = new Date('2026-11-05T10:00:00.000Z');

// 1 · Alta: payload válido con opt-in explícito.
const validCreate = createFanInputSchema.safeParse({
  displayName: 'Ana García',
  email: 'ana@ejemplo.es',
  phone: '612 345 678',
  city: 'Madrid',
  country: 'es',
  tags: ['fiel', 'fan'],
  source: 'manual',
  consentGranted: true,
});
check('create: payload válido aceptado', validCreate.success === true);
if (validCreate.success) {
  const model = buildCreateFanModel(validCreate.data, NOW);
  check('create: país normalizado a mayúsculas', model.country === 'ES');
  check('create: opt-in granted sella consentAt', model.consent === 'granted' && model.consentAt === NOW);
  check('create: email preservado', model.email === 'ana@ejemplo.es');
}

// 2 · Alta: SIN opt-in RGPD el contacto nace `unknown` (nunca granted).
const noOptIn = createFanInputSchema.safeParse({ displayName: 'Luis' });
check('create: sin opt-in es válido', noOptIn.success === true);
if (noOptIn.success) {
  const model = buildCreateFanModel(noOptIn.data, NOW);
  check(
    'create: sin opt-in consentimiento unknown (RGPD)',
    model.consent === 'unknown' && model.consentAt === null,
  );
}

// 3 · Alta: email inválido es rechazado (fail-closed).
const badEmail = createFanInputSchema.safeParse({ email: 'no-es-correo' });
check('create: email inválido rechazado', badEmail.success === false);

// 4 · Alta: claves desconocidas rechazadas (schema .strict, 0 `any`).
const strictReject = createFanInputSchema.safeParse({ displayName: 'A', bogus: 1 });
check('create: claves foráneas rechazadas (.strict)', strictReject.success === false);

// 5 · Normalización pura.
check('upperCountry: minúsculas → mayúsculas', upperCountry('es') === 'ES');
check('upperCountry: vacío → ES', upperCountry('') === 'ES');
check('valueOrNull: vacío → null', valueOrNull(' ') === null);
check('valueOrNull: undefined → null', valueOrNull(undefined) === null);
check('valueOrNull: recorta', valueOrNull('  x  ') === 'x');

// 6 · Update: objeto vacío rechazado (EMPTY_UPDATE).
const emptyUpdate = updateFanInputSchema.safeParse({});
check('update: payload vacío rechazado', emptyUpdate.success === false);

// 7 · Update: consentimiento granted sella consentAt; revoked lo anula.
const grantUpdate = updateFanInputSchema.safeParse({ consent: 'granted' });
check('update: consent en solitario aceptado', grantUpdate.success === true);
if (grantUpdate.success) {
  const model = buildUpdateFanModel(grantUpdate.data, NOW);
  check('update: granted sella consentAt', model.consent === 'granted' && model.consentAt === NOW);
}
const revokeUpdate = updateFanInputSchema.safeParse({ consent: 'revoked', country: 'es' });
check('update: revoked+país aceptado', revokeUpdate.success === true);
if (revokeUpdate.success) {
  const model = buildUpdateFanModel(revokeUpdate.data, NOW);
  check(
    'update: revoked anula consentAt y normaliza país',
    model.consent === 'revoked' && model.consentAt === null && model.country === 'ES',
  );
}

// 8 · Update: email inválido rechazado.
const badUpdateEmail = updateFanInputSchema.safeParse({ email: 'mal' });
check('update: email inválido rechazado', badUpdateEmail.success === false);

// 9 · Listado: coerce de page/take desde strings de query.
const listQuery = fanListQuerySchema.safeParse({ page: '2', take: '25' });
check('list: query de paginación válida', listQuery.success === true);
if (listQuery.success) {
  check(
    'list: page/take coercean a número',
    listQuery.data.page === 2 && listQuery.data.take === 25,
  );
}
const badConsent = fanListQuerySchema.safeParse({ consent: 'spam' });
check('list: consent fuera de enum rechazado', badConsent.success === false);

// 10 · CSV: parsea válidas, rechaza vacías y maneja opt_in + tags.
const parsedCsv = parseFanCsv(`nombre,email,ciudad,pais,tags,opt_in
Ana García,ana@ejemplo.es,Madrid,ES,fiel|fan,si
Sin correo,,Madrid,ES,,
,no-name@x.es,Madrid,ES,,false`);
check('csv: 2 filas aceptadas', parsedCsv.rows.length === 2);
check('csv: 1 fila rechazada (sin nombre)', parsedCsv.rejected.length === 1);
if (parsedCsv.rows.length === 2) {
  const [rowA, rowB] = parsedCsv.rows;
  check('csv: email fila A', rowA.email === 'ana@ejemplo.es');
  check('csv: etiquetas split por |', rowA.tags.length === 2 && rowA.tags[0] === 'fiel');
  check('csv: opt_in true fila A', rowA.optIn === true);
  check('csv: email ausente fila B y sin opt-in', rowB.email === undefined && rowB.optIn === false);
}

// 11 · CSV delimitador `;` y país por defecto.
const semiCsv = parseFanCsv(`nombre;ciudad;pais
Berto;Valencia;es`);
check('csv: delimitador ; aceptado', semiCsv.rows.length === 1);
if (semiCsv.rows.length === 1) {
  check('csv: país por defecto ES', semiCsv.rows[0].country === 'ES');
}

// 12 · Límite duro de importación declarado.
check('import: límite duro presente', FAN_IMPORT_LIMIT === 500);

const verdict = failures === 0 ? 'PASS' : 'FAIL';
console.log(`FANS_CRUD_CONTRACT=${verdict} assertions=${assertions} failures=${failures}`);
process.exit(failures === 0 ? 0 : 1);