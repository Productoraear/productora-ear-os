#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FALSABLE · INTERRUPTOR CHATBOT (GRATUITO) vs. AGENTE COMPLETO (PAGO)
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: «el bot ya distingue fichas gratis de cuentas de pago» es
 * prosa decorativa si nadie demuestra (a) que una ficha sin reclamar NO ejecuta
 * el cruce de agenda ni dispara automatizaciones, (b) que una ficha de pago SÍ
 * las ejecuta, y (c) que manipular el nivel en el cuerpo NO escala permisos.
 *
 * Qué prueba (Exit 1 si algo no cuadra):
 *   C01 · POLICY_MANIFEST      · el módulo puro expone el interruptor.
 *   C02 · FAIL_CLOSED          · sin nivel / null / basura => CHATBOT_INFO.
 *   C03 · UNCLAIMED_INFO       · ficha sin reclamar => CHATBOT_INFO sin agenda.
 *   C04 · CLAIMED_OPERATIVE    · ficha reclamada => AGENT_OPERATIVE completo.
 *   C05 · SOVEREIGN_OPERATIVE  · cuenta soberana => AGENT_OPERATIVE completo.
 *   C06 · DETERMINISTA         · misma entrada => mismo contrato.
 *   C07 · CTA_INFO_ESTANDAR    · el modo informativo ofrece /presupuesto.
 *   C08 · CTA_DEPOSITO_SSOT    · el modo operativo ofrece el deposito 100 EUR.
 *   C09 · JERGA_CERO           · los CTA no usan jerga interna.
 *   C10 · TIER_DESDE_CATALOGO  · nivel real resuelto por ficha del catalogo.
 *   C11 · TIER_NO_ENCONTRADO   · ficha inexistente => DIRECTORY_UNCLAIMED.
 *   C12 · ESCALADA_CLIENTE     · body.membershipTier no concede nada.
 *   C13 · CHATBOT_SIN_AGENDA   · plan informativo: sin agenda ni importes.
 *   C14 · CHATBOT_SIN_N8N      · plan informativo: sin automatizaciones.
 *   C15 · CHATBOT_CTA          · el plan informativo entrega el CTA estandar.
 *   C16 · CHATBOT_SIN_DEPOSITO · el plan informativo no publica enlace de pago.
 *   C17 · AGENTE_CON_AGENDA    · plan operativo: cotizacion y agenda activas.
 *   C18 · AGENTE_CON_MEMORIA   · plan operativo: memoria de sesion habilitada.
 *   C19 · AGENTE_DEPOSITO      · plan operativo: enlace de deposito presente.
 *   C20 · ZERO_ANY             · cero `any` explicito en los modulos tocados.
 *   C21 · RUTA_400_ESCALADA    · /api/concierge/chat: 400 con errorCode.
 *   C22 · RUTA_400_FICHA       · ficha inexistente declarada => 400 publico.
 *   C23 · RUTA_MODO_INFO       · turno normal de ficha sin reclamar = 200 info.
 *   C24..C30 · PRECEDENCIA ESTRICTA DEL CEO y punto de enlace protegido.
 *   C31 · RUTA_AGENTES_SIN_N8N   · /api/agents/chat informativo: 0 envíos a n8n.
 *   C32 · RUTA_AGENTES_SIN_SESION· /api/agents/chat informativo: 0 escrituras de sesión.
 *   C33 · RUTA_AGENTES_DERIVACION · el modo informativo deriva a /presupuesto y a la centralita.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_assistant_capability_switch.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_assistant_capability_switch.ts --json
 *
 * Exit: 0 = contrato vivo · 1 = promesa rota · 2 = fatal.
 * Salida ASCII pura (PowerShell / CI sin mojibake).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readFileSync } from 'node:fs';
import { registerHooks, type Module } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '../src/lib/constants/ear-os-ssot';
import {
  findClientFacingJargon,
  isCapabilityAllowed,
  readClientClaimedTier,
  resolveAssistantCapabilityMode,
  resolveAssistantPolicy,
  type AssistantCapabilityContract,
} from '../src/lib/assistant/capability-policy';
import {
  detectsTierEscalation,
  resolveServerMembershipTier,
} from '../src/lib/assistant/capability-policy-server';
import {
  readCapabilityOverride,
  writeCapabilityOverride,
} from '../src/lib/assistant/capability-override-store';
import { checkDateAvailability } from '../src/lib/availability/atomicDateLockEngine';
import {
  loadDefaultFichas,
  planConciergeReply,
  type ConciergePlan,
  type InboundEvent,
} from '../src/lib/whatsapp/whatsapp-concierge';

const JSON_MODE: boolean = process.argv.includes('--json');
const FIXED_NOW: number = Date.parse('2026-12-11T12:00:00.000Z');

/** Ficha real del catalogo sin reclamar y CON precio publicado. */
const UNCLAIMED_SLUG = 'discomovil-prosonik-valencia';
/** Ficha real reclamada (whitelist de pago). */
const CLAIMED_SLUG = 'edwin-agudelo';

interface CaseResult {
  readonly id: string;
  readonly ok: boolean;
  readonly detail: string;
}

const cases: CaseResult[] = [];

function check(id: string, ok: boolean, detail: string): void {
  cases.push({ id, ok, detail });
}

function event(body: string, fichaSlug: string | null = null): InboundEvent {
  return { waRef: 'waref-test-0001', kind: 'TEXT', messageId: 'wamid.CAP-1', text: body, fichaSlug };
}

async function main(): Promise<number> {
  /* C01 · manifiesto */
  check(
    'C01_POLICY_MANIFEST',
    typeof resolveAssistantCapabilityMode === 'function' &&
      typeof readClientClaimedTier === 'function' &&
      typeof detectsTierEscalation === 'function' &&
      typeof resolveServerMembershipTier === 'function',
    'interruptor + lectura de nivel + resolucion en servidor exportados',
  );

  /* C02 · fail-closed */
  {
    const empty: AssistantCapabilityContract = resolveAssistantCapabilityMode();
    const nul: AssistantCapabilityContract = resolveAssistantCapabilityMode(null);
    const junk: AssistantCapabilityContract = resolveAssistantCapabilityMode('SUPER_ADMIN_TOTAL');
    check(
      'C02_FAIL_CLOSED',
      empty.mode === 'CHATBOT_INFO' &&
        nul.mode === 'CHATBOT_INFO' &&
        junk.mode === 'CHATBOT_INFO' &&
        empty.canCrossCheckLiveCalendar === false,
      `vacio=${empty.mode} null=${nul.mode} basura=${junk.mode}`,
    );
  }

  /* C03 · ficha sin reclamar */
  {
    const contract: AssistantCapabilityContract = resolveAssistantCapabilityMode('DIRECTORY_UNCLAIMED');
    check(
      'C03_UNCLAIMED_INFO',
      contract.mode === 'CHATBOT_INFO' &&
        contract.canRememberSession === false &&
        contract.canCrossCheckLiveCalendar === false &&
        contract.canBlockDate === false &&
        contract.canIssueClosedQuote === false &&
        contract.canLinkDeposit === false &&
        contract.canTriggerProactiveAutomation === false &&
        contract.canEscalateToHumanTeam === false &&
        isCapabilityAllowed(contract, 'FICHA_VERIFIED_QA'),
      `modo=${contract.mode} agenda=${String(contract.canCrossCheckLiveCalendar)} n8n=${String(contract.canTriggerProactiveAutomation)}`,
    );
  }

  /* C04 · ficha reclamada */
  {
    const contract: AssistantCapabilityContract = resolveAssistantCapabilityMode('CLAIMED_PRO');
    check(
      'C04_CLAIMED_OPERATIVE',
      contract.mode === 'AGENT_OPERATIVE' &&
        contract.canRememberSession &&
        contract.canCrossCheckLiveCalendar &&
        contract.canBlockDate &&
        contract.canIssueClosedQuote &&
        contract.canLinkDeposit &&
        contract.canTriggerProactiveAutomation &&
        contract.canEscalateToHumanTeam,
      `modo=${contract.mode} capacidades=${String(contract.capabilities.length)}`,
    );
  }

  /* C05 · cuenta soberana */
  {
    const contract: AssistantCapabilityContract = resolveAssistantCapabilityMode('SOVEREIGN_FOUNDER');
    check(
      'C05_SOVEREIGN_OPERATIVE',
      contract.mode === 'AGENT_OPERATIVE' && contract.canCrossCheckLiveCalendar && contract.canLinkDeposit,
      `modo=${contract.mode}`,
    );
  }

  /* C06 · determinismo */
  {
    const a: AssistantCapabilityContract = resolveAssistantCapabilityMode('CLAIMED_PRO');
    const b: AssistantCapabilityContract = resolveAssistantCapabilityMode('CLAIMED_PRO');
    check(
      'C06_DETERMINISTA',
      a.mode === b.mode &&
        a.capabilities.join('|') === b.capabilities.join('|') &&
        a.cta.message === b.cta.message &&
        a.reason === b.reason,
      `capacidades=${a.capabilities.join(',')}`,
    );
  }

  /* C07 · CTA informativo */
  {
    const cta = resolveAssistantCapabilityMode('DIRECTORY_UNCLAIMED').cta;
    check(
      'C07_CTA_INFO_ESTANDAR',
      cta.available &&
        cta.quoteHref === '/presupuesto' &&
        cta.phone === CENTRALITA_EAR_OS &&
        cta.whatsappHref.startsWith('https://wa.me/34693693048') &&
        cta.message.includes('/presupuesto') &&
        cta.message.includes(CENTRALITA_EAR_OS),
      `href=${cta.quoteHref} phone=${cta.phone}`,
    );
  }

  /* C08 · CTA con deposito del SSOT */
  {
    const cta = resolveAssistantCapabilityMode('CLAIMED_PRO').cta;
    const deposit: string = DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',');
    check(
      'C08_CTA_DEPOSITO_SSOT',
      DEPOSITO_STRIPE_EUR === 100 && cta.label.includes(deposit) && cta.message.includes(deposit),
      `deposito=${deposit} label=${cta.label}`,
    );
  }

  /* C09 · cero jerga en los CTA */
  {
    const info = resolveAssistantCapabilityMode('DIRECTORY_UNCLAIMED').cta;
    const operative = resolveAssistantCapabilityMode('SOVEREIGN_FOUNDER').cta;
    const hits: readonly string[] = [
      ...findClientFacingJargon(info.message),
      ...findClientFacingJargon(info.label),
      ...findClientFacingJargon(operative.message),
      ...findClientFacingJargon(operative.label),
    ];
    check('C09_JERGA_CERO', hits.length === 0, `terminos=[${hits.join(',')}]`);
  }

  /* C10 · nivel real desde el catalogo */
  {
    const unclaimed = await resolveServerMembershipTier(UNCLAIMED_SLUG);
    const claimed = await resolveServerMembershipTier(CLAIMED_SLUG);
    check(
      'C10_TIER_DESDE_CATALOGO',
      unclaimed.tier === 'DIRECTORY_UNCLAIMED' &&
        claimed.tier === 'SOVEREIGN_FOUNDER' &&
        unclaimed.source !== 'not_found',
      `sin_reclamar=${unclaimed.tier}(${unclaimed.source}) reclamada=${claimed.tier}(${claimed.source})`,
    );
  }

  /* C11 · ficha inexistente */
  {
    const missing = await resolveServerMembershipTier('ficha-que-no-existe-en-el-catalogo');
    check(
      'C11_TIER_NO_ENCONTRADO',
      missing.tier === 'DIRECTORY_UNCLAIMED' && missing.source === 'not_found',
      `tier=${missing.tier} source=${missing.source}`,
    );
  }

  /* C12 · el cliente no puede escalar su nivel */
  {
    const forged = { message: 'hola', membershipTier: 'SOVEREIGN_FOUNDER', providerSlug: UNCLAIMED_SLUG };
    const claimedOnUnclaimed: boolean = detectsTierEscalation(forged, 'DIRECTORY_UNCLAIMED');
    const legitOnClaimed: boolean = detectsTierEscalation(forged, 'SOVEREIGN_FOUNDER');
    const noClaim: boolean = detectsTierEscalation({ message: 'hola' }, 'DIRECTORY_UNCLAIMED');
    check(
      'C12_ESCALADA_CLIENTE',
      readClientClaimedTier(forged) === 'SOVEREIGN_FOUNDER' && claimedOnUnclaimed && !legitOnClaimed && !noClaim,
      `escalada_detectada=${String(claimedOnUnclaimed)} legitimo=${String(legitOnClaimed)}`,
    );
  }

  const entries = loadDefaultFichas();
  const infoEvent: InboundEvent = event('Necesito un discomovil para 120 pax en Valencia', UNCLAIMED_SLUG);
  const infoPlan: ConciergePlan = planConciergeReply(infoEvent, {
    entries,
    now: FIXED_NOW,
    membershipTier: 'DIRECTORY_UNCLAIMED',
  });
  const operativeEvent: InboundEvent = event('Boda para 120 pax en Toledo con presupuesto de 1.500,50 euros');
  const operativePlan: ConciergePlan = planConciergeReply(operativeEvent, {
    entries,
    now: FIXED_NOW,
    membershipTier: 'CLAIMED_PRO',
  });

  /* C13 · el modo informativo NO ejecuta el cruce de agenda ni publica importes */
  {
    const nonQuoteCalls = infoPlan.toolCalls.filter((call) => call.name !== 'get_ficha_details');
    // Sonda real: se ejecuta el motor de agenda UNA vez para demostrar que la
    // herramienta existe y responde; el plan informativo NO la invoco.
    const probe = await checkDateAvailability({ date: '2027-06-12', entitySlug: UNCLAIMED_SLUG });
    check(
      'C13_CHATBOT_SIN_AGENDA',
      infoPlan.capabilityMode === 'CHATBOT_INFO' &&
        infoPlan.priceLockHref === null &&
        infoPlan.splitReport === null &&
        nonQuoteCalls.length === 0 &&
        typeof probe.available === 'boolean',
      `modo=${infoPlan.capabilityMode} agenda_en_plan=${String(nonQuoteCalls.length)} sonda=${probe.reason}`,
    );
  }

  /* C14 · el modo informativo NO dispara automatizaciones n8n */
  {
    const mode: AssistantCapabilityContract = resolveAssistantCapabilityMode(infoPlan.membershipTier);
    const routeSource: string = readFileSync('src/app/api/webhooks/whatsapp-concierge/route.ts', 'utf8');
    const guarded: boolean = routeSource.includes('canTriggerProactiveAutomation');
    check(
      'C14_CHATBOT_SIN_N8N',
      infoPlan.capabilityMode === 'CHATBOT_INFO' && mode.canTriggerProactiveAutomation === false && guarded,
      `n8n=${String(mode.canTriggerProactiveAutomation)} guarda_en_ruta=${String(guarded)}`,
    );
  }

  /* C15 · el modo informativo entrega el CTA estandar */
  {
    const reply: string = infoPlan.replyText;
    const jargon: readonly string[] = findClientFacingJargon(reply);
    check(
      'C15_CHATBOT_CTA',
      reply.includes('/presupuesto') &&
        reply.includes(CENTRALITA_EAR_OS) &&
        infoPlan.cta.quoteHref === '/presupuesto' &&
        jargon.length === 0,
      `jerga=${jargon.join(',') || 'ninguna'}`,
    );
  }

  /* C16 · el modo informativo NO publica enlace de pago ni totales */
  {
    check(
      'C16_CHATBOT_SIN_DEPOSITO',
      infoPlan.priceLockHref === null &&
        infoPlan.splitReport === null &&
        infoPlan.requiresHuman === false &&
        !infoPlan.replyText.includes('Congelar fecha') &&
        !infoPlan.replyText.includes('Reparto 80/10/10'),
      `href=${String(infoPlan.priceLockHref)} reparto=${String(infoPlan.splitReport)}`,
    );
  }

  /* C17 · el modo operativo SI cruza la agenda real y cotiza */
  {
    const quoteCall = operativePlan.toolCalls.find((call) => call.name === 'calculate_quote');
    const probe = await checkDateAvailability({ date: '2027-06-12', entitySlug: CLAIMED_SLUG });
    const mode: AssistantCapabilityContract = resolveAssistantCapabilityMode(operativePlan.membershipTier);
    check(
      'C17_AGENTE_CON_AGENDA',
      operativePlan.capabilityMode === 'AGENT_OPERATIVE' &&
        operativePlan.splitReport !== null &&
        quoteCall !== undefined &&
        isCapabilityAllowed(mode, 'LIVE_CALENDAR_CROSSCHECK') &&
        typeof probe.available === 'boolean',
      `modo=${operativePlan.capabilityMode} cotizacion=${String(quoteCall !== undefined)} sonda=${probe.reason}`,
    );
  }

  /* C18 · el modo operativo habilita memoria de sesion */
  {
    const mode: AssistantCapabilityContract = resolveAssistantCapabilityMode(operativePlan.membershipTier);
    check(
      'C18_AGENTE_CON_MEMORIA',
      mode.canRememberSession && operativePlan.membershipTier === 'CLAIMED_PRO',
      `memoria=${String(mode.canRememberSession)} tier=${operativePlan.membershipTier}`,
    );
  }

  /* C19 · el modo operativo entrega enlace de deposito con el importe real */
  {
    const href: string | null = operativePlan.priceLockHref;
    const total: number = operativePlan.splitReport?.totalEur ?? 0;
    check(
      'C19_AGENTE_DEPOSITO',
      href !== null &&
        href.startsWith('/checkout/presupuesto?') &&
        href.includes(`base=${total.toFixed(2)}`) &&
        operativePlan.splitReport?.splitSumsToTotal === true,
      `href=${String(href).slice(0, 60)} total=${total.toFixed(2)}`,
    );
  }

  /* C20 · cero any explicito en los modulos tocados */
  {
    const files: readonly string[] = [
      'src/lib/assistant/capability-policy.ts',
      'src/lib/assistant/capability-policy-server.ts',
      'src/lib/whatsapp/whatsapp-concierge.ts',
    ];
    const offenders: string[] = [];
    for (const file of files) {
      const source: string = readFileSync(file, 'utf8');
      source.split(/\r?\n/).forEach((line: string, index: number) => {
        const forbidden: RegExp = new RegExp(':\\s*' + 'any' + '\\b|<' + 'any' + '>|\\bas\\s+' + 'any' + '\\b');
        if (forbidden.test(line) && !/^\s*(\/\/|\*)/.test(line)) offenders.push(`${file}:${String(index + 1)}`);
      });
    }
    check(
      'C20_ZERO_ANY',
      offenders.length === 0,
      `archivos=${String(files.length)} infracciones=${String(offenders.length)}`,
    );
  }

  /* C21 / C22 / C23 · la ruta real rechaza la escalada y la ficha fantasma */
  {
    const previous: string | undefined = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    const { POST } = await import('../src/app/api/concierge/chat/route');

    const escalated = await POST(
      new Request('https://www.productoraear.com/api/concierge/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.11' },
        body: JSON.stringify({
          message: 'Quiero cruzar la agenda de esta ficha',
          providerSlug: UNCLAIMED_SLUG,
          membershipTier: 'SOVEREIGN_FOUNDER',
        }),
      }),
    );
    const escalatedBody = (await escalated.json()) as { errorCode?: string };
    check(
      'C21_RUTA_400_ESCALADA',
      escalated.status === 400 && escalatedBody.errorCode === 'TIER_NOT_BACKED_BY_SOURCE',
      `status=${String(escalated.status)} code=${String(escalatedBody.errorCode)}`,
    );

    const ghost = await POST(
      new Request('https://www.productoraear.com/api/concierge/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.12' },
        body: JSON.stringify({
          message: 'Hola, quiero informacion',
          providerSlug: 'ficha-que-no-existe-en-el-catalogo',
          membershipTier: 'CLAIMED_PRO',
        }),
      }),
    );
    const ghostBody = (await ghost.json()) as { errorCode?: string };
    check(
      'C22_RUTA_400_FICHA',
      ghost.status === 400 && ghostBody.errorCode === 'PROVIDER_NOT_RESOLVED',
      `status=${String(ghost.status)} code=${String(ghostBody.errorCode)}`,
    );

    const legit = await POST(
      new Request('https://www.productoraear.com/api/concierge/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.13' },
        body: JSON.stringify({ message: 'Hola, quiero informacion para mi boda', providerSlug: UNCLAIMED_SLUG }),
      }),
    );
    const legitBody = (await legit.json()) as { capabilityMode?: string; errorCode?: string };
    check(
      'C23_RUTA_MODO_INFORMATIVO',
      legit.status === 200 && legitBody.capabilityMode === 'CHATBOT_INFO',
      `status=${String(legit.status)} modo=${String(legitBody.capabilityMode)} code=${String(legitBody.errorCode)}`,
    );

    if (previous !== undefined) process.env.DEEPSEEK_API_KEY = previous;
  }

  /* ── PRECEDENCIA ESTRICTA DEL CEO (2026-12-11) ────────────────────────────
     Orden obligatorio: interruptor manual -> Paciente Cero -> plan de pago ->
     modo informativo. Se prueba cada eslabón por separado para que un cambio
     futuro no pueda alterar el orden sin romper el arnés. */

  /* C24 · Paciente Cero => agente operativo (por identidad, sin tabla) */
  {
    const bySlug = resolveAssistantPolicy({ serverResolvedTier: 'SOVEREIGN_FOUNDER', sovereignIdentity: true });
    const byKey = resolveAssistantPolicy({ serverResolvedTier: 'DIRECTORY_UNCLAIMED', sovereignIdentity: true });
    const resolvedSlug = await resolveServerMembershipTier('edwin-agudelo');
    const resolvedKey = await resolveServerMembershipTier('e78903');
    check(
      'C24_PACIENTE_CERO_OPERATIVO',
      bySlug.contract.mode === 'AGENT_OPERATIVE' &&
        byKey.contract.mode === 'AGENT_OPERATIVE' &&
        bySlug.decisionSource === 'SOVEREIGN_OPERATIVE' &&
        resolvedSlug.tier === 'SOVEREIGN_FOUNDER' &&
        resolvedKey.tier === 'SOVEREIGN_FOUNDER',
      `slug=${resolvedSlug.tier} clave=${resolvedKey.tier} modo=${byKey.contract.mode}`,
    );
  }

  /* C25 · ficha gratuita => informativo, y NUNCA inventa precio si falta */
  {
    const contract = resolveAssistantPolicy({ serverResolvedTier: 'DIRECTORY_UNCLAIMED' });
    const noPriceEntry = entries.find((entry) => entry.priceEur === null);
    // La ficha real de ESTE slug no declara tarifa. Los importes de OTRAS fichas
    // que aparecen en el listado son precios publicados (no invención); lo que
    // se prohíbe es publicar un total cerrado para la ficha sin tarifa.
    const planConSinPrecio =
      noPriceEntry === undefined
        ? null
        : planConciergeReply(event('Necesito presupuesto para mi evento', noPriceEntry.slug), {
            entries,
            now: FIXED_NOW,
            membershipTier: 'DIRECTORY_UNCLAIMED',
          });
    const inventaTotal = /Presupuesto simulado\s*:/i.test(planConSinPrecio?.replyText ?? '') ||
      /Congelar fecha\s*:/i.test(planConSinPrecio?.replyText ?? '');
    check(
      'C25_FICHA_GRATUITA_INFORMATIVA',
      contract.contract.mode === 'CHATBOT_INFO' &&
        contract.decisionSource === 'FREE_INFO' &&
        contract.contract.canIssueClosedQuote === false &&
        planConSinPrecio !== null &&
        planConSinPrecio.splitReport === null &&
        planConSinPrecio.priceLockHref === null &&
        !inventaTotal,
      `modo=${contract.contract.mode} ficha_sin_precio=${noPriceEntry?.slug ?? 'ninguna'} total_inventado=${String(inventaTotal)}`,
    );
  }

  /* C26 · rol de pago => operativo */
  {
    const claimed = resolveAssistantPolicy({ serverResolvedTier: 'CLAIMED_PRO' });
    const sovereign = resolveAssistantPolicy({ serverResolvedTier: 'SOVEREIGN_FOUNDER' });
    check(
      'C26_ROL_DE_PAGO_OPERATIVO',
      claimed.contract.mode === 'AGENT_OPERATIVE' &&
        claimed.decisionSource === 'PAID_PLAN_OPERATIVE' &&
        sovereign.contract.mode === 'AGENT_OPERATIVE' &&
        claimed.contract.canCrossCheckLiveCalendar &&
        claimed.contract.canLinkDeposit,
      `reclamada=${claimed.contract.mode}(${claimed.decisionSource}) soberana=${sovereign.contract.mode}`,
    );
  }

  /* C27 · interruptor manual del Director => cambia el estado en ambos sentidos */
  {
    const TEST_SLUG = 'discomovil-prosonik-valencia';
    const on = resolveAssistantPolicy({ serverResolvedTier: 'DIRECTORY_UNCLAIMED', manualOverride: true });
    const off = resolveAssistantPolicy({ serverResolvedTier: 'CLAIMED_PRO', manualOverride: false });
    const previous = readCapabilityOverride(TEST_SLUG);
    const wrote = writeCapabilityOverride({ key: TEST_SLUG, agentEnabled: true, actor: 'arnes@ear-os' });
    const appliedOn = await resolveServerMembershipTier(TEST_SLUG);
    const restored = writeCapabilityOverride({ key: TEST_SLUG, agentEnabled: previous, actor: 'arnes@ear-os' });
    const afterRestore = await resolveServerMembershipTier(TEST_SLUG);
    check(
      'C27_INTERRUPTOR_MANUAL',
      on.contract.mode === 'AGENT_OPERATIVE' &&
        on.decisionSource === 'MANUAL_OVERRIDE' &&
        off.contract.mode === 'CHATBOT_INFO' &&
        off.decisionSource === 'MANUAL_OVERRIDE' &&
        wrote.ok &&
        appliedOn.manualOverride === true &&
        restored.ok &&
        afterRestore.manualOverride === previous,
      `forzado_on=${on.contract.mode} forzado_off=${off.contract.mode} disco=${String(appliedOn.manualOverride)} restaurado=${String(afterRestore.manualOverride)}`,
    );
  }

  /* C28 · el interruptor manual no se puede forjar desde el cuerpo del cliente */
  {
    const forged = { message: 'hola', manualOverride: true, agentEnabled: true, providerSlug: UNCLAIMED_SLUG };
    const policy = resolveAssistantPolicy({
      serverResolvedTier: 'DIRECTORY_UNCLAIMED',
      manualOverride: undefined,
    });
    const serverResolved = await resolveServerMembershipTier(UNCLAIMED_SLUG);
    check(
      'C28_MANIPULACION_IGNORADA',
      policy.contract.mode === 'CHATBOT_INFO' &&
        policy.decisionSource === 'FREE_INFO' &&
        serverResolved.manualOverride === null &&
        readClientClaimedTier(forged) === null,
      `modo=${policy.contract.mode} override_servidor=${String(serverResolved.manualOverride)}`,
    );
  }

  /* C29 · orden de precedencia: el manual gana al Paciente Cero y al plan */
  {
    const manualBeatsSovereign = resolveAssistantPolicy({
      serverResolvedTier: 'SOVEREIGN_FOUNDER',
      manualOverride: false,
      sovereignIdentity: true,
    });
    const manualBeatsPaid = resolveAssistantPolicy({
      serverResolvedTier: 'CLAIMED_PRO',
      manualOverride: false,
    });
    check(
      'C29_ORDEN_PRECEDENCIA',
      manualBeatsSovereign.contract.mode === 'CHATBOT_INFO' &&
        manualBeatsSovereign.decisionSource === 'MANUAL_OVERRIDE' &&
        manualBeatsPaid.contract.mode === 'CHATBOT_INFO' &&
        manualBeatsPaid.decisionSource === 'MANUAL_OVERRIDE',
      `soberano_forzado=${manualBeatsSovereign.contract.mode} pago_forzado=${manualBeatsPaid.contract.mode}`,
    );
  }

  /* C30 · punto de enlace protegido y conexión de las tres superficies únicas */
  {
    const routeSource: string = readFileSync('src/app/api/admin/agents/capability-override/route.ts', 'utf8');
    const pickerSource: string = readFileSync(
      'src/app/(admin)/admin/proveedores/AssistantModeSelector.tsx',
      'utf8',
    );
    const endpoints: readonly string[] = [
      'src/app/api/agents/chat/route.ts',
      'src/app/api/concierge/chat/route.ts',
      'src/app/api/webhooks/whatsapp-concierge/route.ts',
    ];
    const wired: readonly boolean[] = endpoints.map((file: string) =>
      readFileSync(file, 'utf8').includes('resolveAssistantCapabilitiesForRequest'),
    );
    check(
      'C30_ENLACE_ADMIN_PROTEGIDO',
      routeSource.includes('requireAdmin') &&
        pickerSource.includes('/api/admin/agents/capability-override') &&
        wired.every((ok: boolean) => ok),
      `guardian=${String(routeSource.includes('requireAdmin'))} rutas_conectadas=${String(wired.filter((ok: boolean) => ok).length)}/${String(endpoints.length)}`,
    );
  }

  /* ── /api/agents/chat · MODO INFORMATIVO SIN n8n NI MEMORIA DE SESIÓN ─────
     Directiva del CEO (2026-12-12). La ruta `src/app/api/agents/chat/route.ts`
     atiende al asistente único de la web: en modo `CHATBOT_INFO` no puede
     disparar automatizaciones de n8n ni abrir ni actualizar la memoria
     operativa de sesión.

     Se prueba sobre la RUTA REAL, no sobre una copia de su lógica: se
     intercepta el CARGADOR de módulos (`module.registerHooks`) para sustituir
     el puente n8n (nunca se toca la red) y envolver las dos funciones de
     memoria (cada llamada se cuenta y delega en el original). El nivel real lo
     resuelve el propio servidor contra el catálogo en disco, sin forzar nada. */

  /** Llamadas de escritura al almacén de sesión (alta y actualización). */
  const sessionWrites: string[] = [];
  /** Envíos registrados al puente n8n (jamás ejecutados). */
  const n8nDispatches: string[] = [];
  /** Módulos interceptados que el turno real ha consumido (sonda antifachada). */
  const intercepted: string[] = [];

  const filePathOf = (url: string): string => {
    const href: string = url.startsWith('file:') ? url : pathToFileURL(url).href;
    const raw: string = decodeURIComponent(new URL(href).pathname);
    return path.normalize(raw.replace(/^\/([A-Za-z]:)/, '$1'));
  };
  const stripped = (url: string, suffix: string): string => url.slice(0, -suffix.length);

  registerHooks({
    resolve(specifier, context, nextResolve): Module.ResolveResult {
      const resolved: Module.ResolveResult = nextResolve(specifier, context);
      if (!resolved.url.startsWith('file:')) return resolved;
      const base: string = path.basename(filePathOf(resolved.url));
      if (base === 'lead-session-memory.ts') {
        intercepted.push(base);
        return { ...resolved, url: `${resolved.url}?arnes-sesion`, shortCircuit: true };
      }
      if (base === 'n8n-dispatcher.ts') {
        intercepted.push(base);
        return { ...resolved, url: `${resolved.url}?arnes-n8n`, shortCircuit: true };
      }
      return resolved;
    },
    load(url, context, nextLoad): Module.LoadResult {
      if (url.endsWith('?arnes-n8n')) {
        const realUrl: string = stripped(url, '?arnes-n8n');
        return {
          format: 'module',
          shortCircuit: true,
          source:
            `import * as mArnesN8n from ${JSON.stringify(realUrl)};\n` +
            `export * from ${JSON.stringify(realUrl)};\n` +
            `export const dispatchToN8n = (workflow, payload) => { ` +
            `globalThis.__arnesN8n(String(workflow)); void payload; ` +
            `return Promise.reject(new Error('n8n interceptado por el arnes')); };\n` +
            `export const fireAndForgetN8n = (workflow, payload) => { ` +
            `globalThis.__arnesN8n(String(workflow)); void payload; };\n` +
            `export const getDeadLetterQueue = (...a) => mArnesN8n.getDeadLetterQueue(...a);\n` +
            `export const flushDeadLetterQueue = (...a) => mArnesN8n.flushDeadLetterQueue(...a);\n` +
            `export const buildN8nWebhookUrl = (...a) => mArnesN8n.buildN8nWebhookUrl(...a);\n` +
            `export const pingN8nInstance = (...a) => mArnesN8n.pingN8nInstance(...a);\n` +
            `export default { dispatchToN8n, fireAndForgetN8n, buildN8nWebhookUrl, pingN8nInstance };\n`,
        };
      }
      if (url.endsWith('?arnes-sesion')) {
        const realUrl: string = stripped(url, '?arnes-sesion');
        return {
          format: 'module',
          shortCircuit: true,
          source:
            `import * as mArnesSesion from ${JSON.stringify(realUrl)};\n` +
            `export * from ${JSON.stringify(realUrl)};\n` +
            `export const getOrCreateLeadSession = (...a) => { ` +
            `globalThis.__arnesSesion('getOrCreateLeadSession'); return mArnesSesion.getOrCreateLeadSession(...a); };\n` +
            `export const updateLeadSession = (...a) => { ` +
            `globalThis.__arnesSesion('updateLeadSession'); return mArnesSesion.updateLeadSession(...a); };\n` +
            `export const extractParamsFromText = (...a) => mArnesSesion.extractParamsFromText(...a);\n` +
            `export const shouldSkipGreeting = (...a) => mArnesSesion.shouldSkipGreeting(...a);\n` +
            `export const generateSessionHandoffToken = (...a) => mArnesSesion.generateSessionHandoffToken(...a);\n` +
            `export const restoreSessionFromHandoffToken = (...a) => mArnesSesion.restoreSessionFromHandoffToken(...a);\n`,
        };
      }
      return nextLoad(url, context);
    },
  });

  Object.assign(globalThis as unknown as Record<string, unknown>, {
    __arnesSesion: (name: string): number => sessionWrites.push(name),
    __arnesN8n: (workflow: string): number => n8nDispatches.push(workflow),
  });

  /* C31 / C32 / C33 · turno real de `/api/agents/chat` en modo informativo */
  {
    let status: number = 0;
    let infoReply: string = '';
    let infoMode: string | undefined;
    let infoTurns: number = -1;
    let failure: string | null = null;

    const previousDeepSeek: string | undefined = process.env.DEEPSEEK_API_KEY;
    try {
      // Sin LLM: el turno se resuelve de forma determinista y jamás se toca la red.
      delete process.env.DEEPSEEK_API_KEY;

      const routeModule = (await import('../src/app/api/agents/chat/route')) as {
        POST: (req: Request) => Promise<Response>;
      };

      const response: Response = await routeModule.POST(
        new Request('http://localhost/api/agents/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.31' },
          body: JSON.stringify({
            message: 'Quiero hablar ahora con una persona para cerrar la reserva de mi boda',
            agent: 'omni-supervisor-daemon',
          }),
        }),
      );
      status = response.status;
      const payload = (await response.json()) as {
        capabilityMode?: string;
        reply?: string;
        leadSessionSummary?: { turnsCount?: number };
      };
      infoReply = payload.reply ?? '';
      infoMode = payload.capabilityMode;
      infoTurns = payload.leadSessionSummary?.turnsCount ?? -1;
    } catch (routeError: unknown) {
      failure = routeError instanceof Error ? routeError.message : String(routeError);
    } finally {
      if (previousDeepSeek !== undefined) process.env.DEEPSEEK_API_KEY = previousDeepSeek;
    }

    const detailOf = (extra: string): string =>
      failure !== null
        ? `excepcion=${failure}`
        : `status=${String(status)} modo=${String(infoMode)} ${extra}`;

    /* C31 · el modo informativo NO dispara automatizaciones de n8n */
    check(
      'C31_RUTA_AGENTES_SIN_N8N',
      failure === null && status === 200 && infoMode === 'CHATBOT_INFO' && n8nDispatches.length === 0,
      detailOf(
        `envios_n8n=${String(n8nDispatches.length)} puente_interceptado=${String(
          intercepted.includes('n8n-dispatcher.ts'),
        )}`,
      ),
    );

    /* C32 · el modo informativo NO abre ni actualiza la memoria de sesión */
    check(
      'C32_RUTA_AGENTES_SIN_SESION',
      failure === null && sessionWrites.length === 0 && infoTurns === 0,
      detailOf(
        `escrituras_sesion=${String(sessionWrites.length)} turnos=${String(infoTurns)} `
          + `memoria_interceptada=${String(intercepted.includes('lead-session-memory.ts'))}`,
      ),
    );

    /* C33 · el modo informativo deriva a /presupuesto y a la centralita */
    check(
      'C33_RUTA_AGENTES_DERIVACION',
      failure === null && infoReply.includes('/presupuesto') && infoReply.includes(CENTRALITA_EAR_OS),
      detailOf(
        `presupuesto=${String(infoReply.includes('/presupuesto'))} `
          + `centralita=${String(infoReply.includes(CENTRALITA_EAR_OS))}`,
      ),
    );
  }

  const failed: readonly CaseResult[] = cases.filter((item: CaseResult) => !item.ok);
  if (JSON_MODE) {
    process.stdout.write(`${JSON.stringify({ total: cases.length, failed: failed.length, cases }, null, 2)}\n`);
  } else {
    for (const item of cases) {
      process.stdout.write(`${item.ok ? 'PASS' : 'FAIL'}  ${item.id.padEnd(26, ' ')} ${item.detail}\n`);
    }
    process.stdout.write(`\n${String(cases.length - failed.length)}/${String(cases.length)} verificaciones superadas\n`);
    process.stdout.write(
      failed.length === 0 ? 'ASSISTANT_CAPABILITY_SWITCH=PASS\n' : 'ASSISTANT_CAPABILITY_SWITCH=FAIL\n',
    );
  }
  return failed.length === 0 ? 0 : 1;
}

main()
  .then((code: number) => process.exit(code))
  .catch((error: unknown) => {
    process.stderr.write(
      `ASSISTANT_CAPABILITY_SWITCH=FATAL ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(2);
  });
