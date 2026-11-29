/**
 * ════════════════════════════════════════════════════════════════════════════
 * PANIC BUTTON ROUTER — MAMPARO 5: FILTRO DE DESVÍO HUMANO INMEDIATO (<60s)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): Activación inmediata si:
 *   1. El cliente pide un humano ("quiero hablar con una persona", "pásame con alguien", "no me entiendes").
 *   2. El presupuesto acumulado supera los 5.000,00 €.
 *   3. Ocurre una segunda aclaración consecutiva sin resolución.
 *
 * Lógica de enrutamiento contextual:
 *   · Ficha de proveedor específico (ej. Otzarreta):
 *     -> Silencia el agente (agent_state = MUTED_FOR_HUMAN) y deriva en caliente
 *        al NÚMERO DIRECTO REGISTRADO DEL PROVEEDOR (Eduardo Martínez / Sala).
 *   · Catálogo abierto, artista solista o plataforma:
 *     -> Deriva a la Centralita Oficial (+34 693 693 048) o al WhatsApp directo de Edwin.
 *
 * Mensaje sobrio:
 *   "Te pongo en contacto directo con [Nombre del Responsable / Dirección de Sala] ahora mismo: [Teléfono]."
 * ════════════════════════════════════════════════════════════════════════════
 */

import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { getStorefrontData } from './sovereign-agentic-tools';

export interface PanicButtonTriggerInput {
  readonly messageText: string;
  readonly providerSlug?: string | null;
  readonly totalEur?: number | null;
  readonly clarificationCount?: number;
}

export interface PanicButtonVerdict {
  readonly triggered: boolean;
  readonly triggerReason:
    | 'NONE'
    | 'EXPLICIT_HUMAN_REQUEST'
    | 'AMOUNT_ABOVE_5000'
    | 'CONSECUTIVE_CLARIFICATIONS';
  readonly agentState: 'ACTIVE' | 'MUTED_FOR_HUMAN';
  readonly targetName: string;
  readonly targetPhone: string;
  readonly replyText: string;
}

const HUMAN_REQUEST_REGEX =
  /\b(?:quiero hablar con (?:una persona|un humano|alguien|el due[ñn]o|el responsable)|p[aá]same con alguien|no me entiendes|humano|persona real|operador(?:a)?|atenci[oó]n personal|ll[aá]mame|hablar por tel[eé]fono|contactar directamente)\b/i;

export function evaluatePanicButton(input: PanicButtonTriggerInput): PanicButtonVerdict {
  const normText = input.messageText.toLowerCase().trim();

  // Condición 1: Petición explícita de hablar con una persona
  const explicitHuman = HUMAN_REQUEST_REGEX.test(normText);

  // Condición 2: Importe superior al umbral de 5.000,00 €
  const highValue = typeof input.totalEur === 'number' && input.totalEur > 5000;

  // Condición 3: Segunda aclaración consecutiva
  const repeatedClarification = (input.clarificationCount ?? 0) >= 2;

  if (!explicitHuman && !highValue && !repeatedClarification) {
    return {
      triggered: false,
      triggerReason: 'NONE',
      agentState: 'ACTIVE',
      targetName: '',
      targetPhone: '',
      replyText: '',
    };
  }

  let triggerReason: PanicButtonVerdict['triggerReason'] = 'EXPLICIT_HUMAN_REQUEST';
  if (explicitHuman) triggerReason = 'EXPLICIT_HUMAN_REQUEST';
  else if (highValue) triggerReason = 'AMOUNT_ABOVE_5000';
  else if (repeatedClarification) triggerReason = 'CONSECUTIVE_CLARIFICATIONS';

  const providerSlug = (input.providerSlug ?? '').toLowerCase().trim();
  const isOtzarreta =
    providerSlug.includes('otzarreta') ||
    providerSlug.includes('ezkertza') ||
    providerSlug.includes('eduardo-martinez');

  if (isOtzarreta) {
    const storefront = getStorefrontData('otzarreta');
    const targetName = 'Eduardo Martínez (Dirección de Sala de Restaurante Otzarreta)';
    const targetPhone = storefront.directPhone; // +34 944 544 476
    return {
      triggered: true,
      triggerReason,
      agentState: 'MUTED_FOR_HUMAN',
      targetName,
      targetPhone,
      replyText: `Te pongo en contacto directo con ${targetName} ahora mismo: ${targetPhone}. Atenderán tu fecha y necesidades gastronómicas con dedicación personal.`,
    };
  }

  // Si hay otro proveedor identificado en el catálogo
  if (providerSlug && providerSlug !== 'edwin-agudelo' && providerSlug !== 'sovereign-master') {
    const storefront = getStorefrontData(providerSlug);
    if (storefront.found && storefront.directPhone && storefront.directPhone !== CENTRALITA_EAR_OS) {
      const targetName = `${storefront.commercialName} (Dirección)`;
      const targetPhone = storefront.directPhone;
      return {
        triggered: true,
        triggerReason,
        agentState: 'MUTED_FOR_HUMAN',
        targetName,
        targetPhone,
        replyText: `Te pongo en contacto directo con ${targetName} ahora mismo: ${targetPhone}.`,
      };
    }
  }

  // Caso Canónico General: Centralita Soberana EAR OS (+34 693 693 048)
  const targetName = 'la Centralita Oficial de Productora EAR';
  const targetPhone = CENTRALITA_EAR_OS;
  return {
    triggered: true,
    triggerReason,
    agentState: 'MUTED_FOR_HUMAN',
    targetName,
    targetPhone,
    replyText: `Te pongo en contacto directo con ${targetName} ahora mismo: ${targetPhone}. Un responsable de producción te atenderá de inmediato.`,
  };
}
