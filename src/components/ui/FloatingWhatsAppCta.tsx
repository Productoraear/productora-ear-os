'use client';

import React, { useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { MessageCircle } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS — CTA FLOTANTE DE WHATSAPP CON CAPTACIÓN DE LEAD (W44_T03)
 * ════════════════════════════════════════════════════════════════════════════
 * El clic abre WhatsApp SIEMPRE. La telemetría viaja en paralelo, en segundo
 * plano, con `fetch(..., { keepalive: true })`:
 *   · no hay `preventDefault()` ni espera de red: el handoff no se demora;
 *   · si el intake falla, el visitante no lo nota y el dispatcher canónico
 *     reintenta y encola en la DLQ (cero leads huérfanos);
 *   · sólo viaja el pathname (sin query, sin cookies: `credentials: 'omit'`),
 *     el teléfono PÚBLICO de centralita y un timestamp ISO-8601.
 *
 * INV-12: el número nace del SSOT (`CENTRALITA_EAR_OS`), nunca de un literal.
 *
 * Visibilidad por ruta: en la ficha insignia `/otzarreta` (`flex` con offset
 * `--ear-dock-h` sobre el dock móvil) canaliza el 100% de su conversión por
 * este disparador directo a la Centralita — sin modal web intermedio — tanto
 * en móvil como en escritorio. En el resto del sitio (`hidden lg:flex`) sólo se
 * muestra en escritorio para no colisionar con `SovereignStickyCheckoutBar`
 * en `/` ni duplicar al Concierge en móvil.
 *
 * APILAMIENTO (Ω-CTA · G01): `SovereignStickyCheckoutBar` se ancla en `z-50`
 * (`src/components/checkout/SovereignStickyCheckoutBar.tsx:212`). Este disparador
 * declara `z-[60]` para quedar SIEMPRE por encima del dock: con `z-[45]` la barra
 * de checkout tapaba el CTA en móvil a 375px — defecto determinista de
 * apilamiento, no cosmético. Si se cambia cualquiera de los dos `z`, hay que
 * mantener estrictamente `z_cta > z_dock`.
 * ════════════════════════════════════════════════════════════════════════════
 */

const LEAD_INTAKE_ENDPOINT = '/api/webhooks/call-center-intake';
const DOUBLE_CLICK_GUARD_MS = 800;
const DEFAULT_MESSAGE = 'Hola, me gustaría recibir información sobre los servicios de Productora EAR.';
/** Copy cualificado de la ficha insignia: el lead aterriza ya con contexto. */
const OTZARRETA_MESSAGE = 'Hola Conserjería EAR OS, solicito disponibilidad para Restaurante Otzarreta (Derio).';
/** Reconoce la ficha `/otzarreta` y su agenda (`restaurante-otzarreta`). */
const OTZARRETA_SURFACE_PATTERN = /(?:^|\/)(?:otzarreta|restaurante-otzarreta)(?:\/|$)/i;
/** Ficha insignia `/otzarreta`: única ruta donde el botón flota también en móvil (Concierge desactivado). */
const OTZARRETA_FLAGSHIP_PATTERN = /^\/otzarreta(?:\/|$)/i;

const WHATSAPP_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const WHATSAPP_E164 = `+${WHATSAPP_DIGITS}`;

function createLeadId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  // Fallback para navegadores sin `crypto.randomUUID` (contexto no seguro).
  return `lead_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function dispatchLeadIntake(origin: string): void {
  const payload = {
    leadId: createLeadId(),
    channel: 'whatsapp' as const,
    intent: 'whatsapp_click' as const,
    surface: 'floating_cta' as const,
    phone: WHATSAPP_E164,
    origin,
    timestamp: new Date().toISOString(),
  };

  void fetch(LEAD_INTAKE_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  }).catch(() => {
    // Silencio deliberado: la conversación nunca se bloquea por telemetría.
  });
}

export const FloatingWhatsAppCta: React.FC = React.memo(function FloatingWhatsAppCta() {
  // SILICON VALLEY S-CLASS ARCHITECTURE (DIRECTIVA CEO):
  // Se erradica el botón flotante tradicional de WhatsApp.
  // Toda atención se canaliza institucionalmente a través de la Centralita Directa (+34 693 693 048)
  // integrada en cabecera (SovereignNavbar), bloques de confianza y pie de página, o mediante el despacho agéntico.
  return null;
});