import {
  canSendConciergeEmailSummary,
  CONCIERGE_MAX_HISTORY_TURNS,
  detectWeddingPlannerMultiService,
  resolveConciergeProviderPhone,
  sanitizeConciergePublicReply,
  validateConciergeDateInText,
} from '../src/lib/concierge/concierge-block7-policy';
import { CENTRALITA_EAR_OS } from '../src/lib/constants/ear-os-ssot';

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function record(name: string, passed: boolean, detail: string): void {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}  ::  ${detail}`);
}

function runOffline(): void {
  // 1. Fechas imposibles / pasadas
  const d1 = validateConciergeDateInText('Quiero boda el 31 de febrero en Madrid');
  const d2 = validateConciergeDateInText('Reserva para 2026-04-31');
  const d3 = validateConciergeDateInText('Fecha 2024-01-10');
  const dOk = validateConciergeDateInText('Boda el 2028-02-29 en Toledo');
  record(
    'OFFLINE_DATE_VALIDATION',
    !d1.valid &&
      d1.errorCode === 'INVALID_EVENT_DATE' &&
      !d2.valid &&
      d2.errorCode === 'INVALID_EVENT_DATE' &&
      !d3.valid &&
      d3.errorCode === 'INVALID_EVENT_DATE' &&
      dOk.valid,
    `31feb=${!d1.valid} 31abr=${!d2.valid} past=${!d3.valid} validLeap=${dOk.valid}`
  );

  // 2. Sanitizador anti-jerga pública
  const dirty = 'Tarifa SSOT S-Class con SHA-256, 12 W/pax en Otzarreta (Zarautz).';
  const cleaned = sanitizeConciergePublicReply(dirty, { isAdminMode: false, isEzkertzaFicha: true });
  const hasLeaks = /S-Class|SSOT|SHA-256|W\/pax|Otzarreta|Zarautz/i.test(cleaned);
  record('OFFLINE_PUBLIC_SANITIZER', !hasLeaks, `cleaned="${cleaned}"`);

  // 3. Consentimiento de teléfono directo
  const freePhone = resolveConciergeProviderPhone({
    phone: '+34 611 222 333',
    isPaid: false,
    acceptDirectPhoneTransfer: true,
  });
  const paidNoConsent = resolveConciergeProviderPhone({
    phone: '+34 611 222 333',
    isPaid: true,
    acceptDirectPhoneTransfer: false,
  });
  const paidWithConsent = resolveConciergeProviderPhone({
    phone: '+34 611 222 333',
    isPaid: true,
    acceptDirectPhoneTransfer: true,
  });
  record(
    'OFFLINE_DIRECT_PHONE_CONSENT_GATE',
    freePhone === CENTRALITA_EAR_OS &&
      paidNoConsent === CENTRALITA_EAR_OS &&
      paidWithConsent === '+34 611 222 333',
    `free=${freePhone} paidNoConsent=${paidNoConsent} paidConsent=${paidWithConsent}`
  );

  // 4. Email summary gate
  const emailBlocked = !canSendConciergeEmailSummary({
    paymentConfirmed: false,
    isPaidCategoryClient: false,
  });
  const emailPaid = canSendConciergeEmailSummary({ paymentConfirmed: true });
  const emailPaidCat = canSendConciergeEmailSummary({ isPaidCategoryClient: true });
  record(
    'OFFLINE_EMAIL_SUMMARY_GATE',
    emailBlocked && emailPaid && emailPaidCat,
    `blocked=${emailBlocked} paid=${emailPaid} paidCategory=${emailPaidCat}`
  );

  // 5. Wedding Planner > 5 servicios + ventana de 8 turnos
  const noRole = detectWeddingPlannerMultiService(
    'Quiero finca, catering, mariachi, dj, sonido, fotografia y flores'
  );
  const withRole = detectWeddingPlannerMultiService(
    'Soy wedding planner y necesito finca, catering, mariachi, dj, sonido, fotografia y flores'
  );
  record(
    'OFFLINE_WEDDING_PLANNER_AND_WINDOW',
    noRole.preloadedBudgetHref === null &&
      withRole.isPlanner &&
      withRole.serviceCount > 5 &&
      Boolean(withRole.preloadedBudgetHref?.startsWith('/presupuesto?')) &&
      CONCIERGE_MAX_HISTORY_TURNS === 8,
    `noRole=${String(noRole.preloadedBudgetHref)} withRole=${String(withRole.preloadedBudgetHref)} window=${CONCIERGE_MAX_HISTORY_TURNS}`
  );
}

async function runLive(baseUrl: string): Promise<void> {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  // L1: Consulta válida -> 200 y sin jerga
  const validRes = await fetch(`${cleanBase}/api/chat/concierge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Necesito finca y música en Madrid para 100 invitados',
      pathname: '/',
    }),
    signal: AbortSignal.timeout(10000),
  });
  const validJson = (await validRes.json()) as { success?: boolean; reply?: string };
  const replyText = String(validJson.reply ?? '');
  const noJargon = !/\b(S-Class|SSOT|SHA-256|W\/pax|Otzarreta|Zarautz)\b/i.test(replyText);
  record(
    'LIVE_CONCIERGE_VALID_200',
    validRes.status === 200 && Boolean(validJson.success) && replyText.length > 0 && noJargon,
    `HTTP ${validRes.status} · replyLen=${replyText.length} · noJargon=${noJargon}`
  );

  // L2: Fecha imposible -> 400 INVALID_EVENT_DATE
  const badDateRes = await fetch(`${cleanBase}/api/chat/concierge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Quiero reservar el 31 de febrero en Madrid',
      pathname: '/',
    }),
    signal: AbortSignal.timeout(8000),
  });
  const badDateJson = (await badDateRes.json()) as { errorCode?: string };
  record(
    'LIVE_CONCIERGE_INVALID_DATE_400',
    badDateRes.status === 400 && badDateJson.errorCode === 'INVALID_EVENT_DATE',
    `HTTP ${badDateRes.status} · errorCode=${String(badDateJson.errorCode)}`
  );

  // L3: Email resumen sin pago -> 403 PAYMENT_REQUIRED
  const emailRes = await fetch(`${cleanBase}/api/chat/concierge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Envíame el resumen por email',
      pathname: '/',
      emailSummaryRequest: {
        recipientEmail: 'cliente@example.com',
        paymentConfirmed: false,
        isPaidCategoryClient: false,
      },
    }),
    signal: AbortSignal.timeout(8000),
  });
  const emailJson = (await emailRes.json()) as { errorCode?: string };
  record(
    'LIVE_CONCIERGE_EMAIL_BLOCKED_403',
    (emailRes.status === 401 || emailRes.status === 403) &&
      emailJson.errorCode === 'PAYMENT_REQUIRED',
    `HTTP ${emailRes.status} · errorCode=${String(emailJson.errorCode)}`
  );

  // L4: Admin CEO mode sin credenciales -> 403 FORBIDDEN
  const adminRes = await fetch(`${cleanBase}/api/chat/concierge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Explícame reglas B2G',
      pathname: '/admin',
      adminAssistantMode: true,
    }),
    signal: AbortSignal.timeout(8000),
  });
  const adminJson = (await adminRes.json()) as { errorCode?: string };
  record(
    'LIVE_CONCIERGE_ADMIN_GUARD_403',
    adminRes.status === 403 && adminJson.errorCode === 'FORBIDDEN',
    `HTTP ${adminRes.status} · errorCode=${String(adminJson.errorCode)}`
  );

  // L5: /api/agents/chat fecha imposible -> 400 INVALID_EVENT_DATE
  const agentsBadDateRes = await fetch(`${cleanBase}/api/agents/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Evento el 2026-04-31 en Sevilla',
      pathname: '/',
    }),
    signal: AbortSignal.timeout(8000),
  });
  const agentsBadDateJson = (await agentsBadDateRes.json()) as { errorCode?: string };
  record(
    'LIVE_AGENTS_CHAT_INVALID_DATE_400',
    agentsBadDateRes.status === 400 && agentsBadDateJson.errorCode === 'INVALID_EVENT_DATE',
    `HTTP ${agentsBadDateRes.status} · errorCode=${String(agentsBadDateJson.errorCode)}`
  );
}

async function main(): Promise<void> {
  const liveArg = process.argv.find((a) => a.startsWith('--live='));
  runOffline();
  if (liveArg) {
    await runLive(liveArg.slice('--live='.length));
  }
  const failures = results.filter((r) => !r.passed);
  console.log(
    `\nCONCIERGE_BLOCK7_VERIFICATION=${failures.length === 0 ? 'PASS' : 'FAIL'} checks=${results.length} failures=${failures.length}`
  );
  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[VERIFY_CONCIERGE_BLOCK7_ERROR]', err);
  process.exitCode = 1;
});
