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
  const pathname = usePathname();
  // `useRef` (no `useState`): un guard anti doble-clic no debe re-renderizar.
  const lastDispatchRef = useRef(0);

  const handleClick = useCallback(() => {
    // El cliente se atiende por WhatsApp real: se registra el lead y se deja
    // que el enlace abra la conversación. Sin consola interna.
    const now = Date.now();
    if (now - lastDispatchRef.current >= DOUBLE_CLICK_GUARD_MS) {
      lastDispatchRef.current = now;
      dispatchLeadIntake(window.location.pathname || '/');
    }
  }, []);

  // Las zonas privadas no muestran superficie comercial (misma regla que
  // DynamicMobileExperienceOrchestrator). Todos los hooks ya se ejecutaron.
  if (pathname?.startsWith('/admin') || pathname?.startsWith('/panel')) {
    return null;
  }

  // El destino se resuelve por ruta: `/otzarreta` entra ya cualificado a la
  // Centralita; el resto del sitio mantiene el copy genérico. El número sigue
  // naciendo del SSOT (INV-12), nunca de un literal.
  const currentPath = pathname ?? '';
  const isOtzarretaFlagship = OTZARRETA_FLAGSHIP_PATTERN.test(currentPath);
  const message = OTZARRETA_SURFACE_PATTERN.test(currentPath) ? OTZARRETA_MESSAGE : DEFAULT_MESSAGE;

  return (
    <a
      href={`https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      data-lead-intake="whatsapp_click"
      className={`fixed bottom-[calc(var(--ear-dock-h,5rem)+0.75rem)] lg:bottom-[5.75rem] left-6 z-[60] ${isOtzarretaFlagship ? 'flex' : 'hidden lg:flex'} items-center justify-center rounded-full border border-[#ecb613]/60 bg-[#09090d]/95 p-3.5 text-[#ecb613] shadow-[0_0_25px_rgba(236,182,19,0.28)] transition-all duration-300 hover:scale-105 hover:bg-[#ecb613] hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505] group`}
      aria-label={`Solicitar disponibilidad por WhatsApp a la Centralita EAR OS (${CENTRALITA_EAR_OS})`}
      title={`WhatsApp directo · Centralita ${CENTRALITA_EAR_OS}`}
    >
      <MessageCircle size={24} className="group-hover:animate-pulse" fill="currentColor" aria-hidden="true" />
      <span className="max-w-0 overflow-hidden group-hover:max-w-xs group-hover:ml-2 transition-all duration-300 text-xs font-mono font-bold whitespace-nowrap">
        WHATSAPP DIRECTO · {CENTRALITA_EAR_OS}
      </span>
    </a>
  );
});