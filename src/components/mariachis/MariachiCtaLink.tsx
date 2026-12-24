'use client';

import React from 'react';
import {
  dispatchCallCenterIntake,
  type IntakeChannel,
  type IntakeSurface,
} from '@/lib/telemetry/call-center-intake-client';

export type LeadUrgency = 'alta' | 'media' | 'exploracion';

export interface MariachiCtaLinkProps {
  href: string;
  channel: IntakeChannel;
  intent: string;
  surface?: IntakeSurface;
  origin?: string;
  eventDate?: string;
  province?: string;
  vertical?: string;
  entitySlug?: string;
  urgency?: LeadUrgency;
  step?: string;
  target?: React.HTMLAttributeAnchorTarget;
  rel?: string;
  className?: string;
  children: React.ReactNode;
}

function buildHandoffHref(
  rawHref: string,
  handoff: {
    eventDate?: string;
    province?: string;
    vertical?: string;
    entitySlug?: string;
  },
): string {
  if (!rawHref.startsWith('https://wa.me/')) return rawHref;
  const parts: string[] = [];
  if (handoff.vertical) parts.push(`Vertical: ${handoff.vertical}`);
  if (handoff.province) parts.push(`Provincia: ${handoff.province}`);
  if (handoff.eventDate) parts.push(`Fecha: ${handoff.eventDate}`);
  if (handoff.entitySlug) parts.push(`Ref: ${handoff.entitySlug}`);
  if (parts.length === 0) return rawHref;

  try {
    const url = new URL(rawHref);
    const existing = url.searchParams.get('text') || 'Hola Productora EAR, quiero consultar disponibilidad.';
    const suffix = ` [${parts.join(' · ')}]`;
    if (!existing.includes(parts[0])) {
      url.searchParams.set('text', `${existing}${suffix}`);
    }
    return url.toString();
  } catch {
    return rawHref;
  }
}

function sanitizeToken(raw: string | undefined, maxLen: number, re: RegExp): string | undefined {
  if (!raw) return undefined;
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, maxLen);
  return clean.length >= 2 && re.test(clean) ? clean : undefined;
}

/**
 * Envío no bloqueante (sendBeacon / keepalive) hacia /api/telemetry/lead-intent.
 * Cero PII: solo evento, canal, intención, superficie, ruta relativa y metadatos de contexto.
 */
function dispatchLeadIntentBeacon(params: {
  channel: IntakeChannel;
  intent: string;
  surface: IntakeSurface;
  origin: string;
  province?: string;
  vertical?: string;
  entitySlug?: string;
  urgency?: LeadUrgency;
  step?: string;
}): void {
  if (typeof window === 'undefined') return;
  const safeOrigin = /^\/[A-Za-z0-9\-._~/%]*$/.test(params.origin) ? params.origin : '/';
  const safeIntent =
    params.intent.toLowerCase().replace(/[^a-z0-9_.-]/g, '_').slice(0, 80) || 'cta_click';

  const body: Record<string, string> = {
    event: 'cta_click',
    channel: params.channel,
    intent: safeIntent,
    surface: params.surface,
    origin: safeOrigin,
    url: safeOrigin,
  };

  const safeVertical = sanitizeToken(params.vertical, 40, /^[a-z0-9_-]+$/);
  if (safeVertical) body.vertical = safeVertical;

  const safeSlug = sanitizeToken(params.entitySlug, 100, /^[a-z0-9_-]+$/);
  if (safeSlug) body.entitySlug = safeSlug;

  if (params.province) {
    const cleanProv = params.province.trim().slice(0, 60);
    if (/^[a-zA-ZÀ-ÿ0-9\s_-]{2,60}$/.test(cleanProv)) {
      body.province = cleanProv;
    }
  }

  if (params.urgency) body.urgency = params.urgency;

  const safeStep = sanitizeToken(params.step, 40, /^[a-z0-9_-]+$/);
  if (safeStep) body.step = safeStep;

  const payload = JSON.stringify(body);

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/telemetry/lead-intent', blob);
      if (sent) return;
    }
  } catch {
    // fallback keepalive fetch abajo
  }

  void fetch('/api/telemetry/lead-intent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export default function MariachiCtaLink({
  href,
  channel,
  intent,
  surface = 'inline',
  origin = '/mariachis',
  eventDate,
  province,
  vertical,
  entitySlug,
  urgency,
  step,
  target,
  rel,
  className,
  children,
}: MariachiCtaLinkProps) {
  const finalHref = buildHandoffHref(href, { eventDate, province, vertical, entitySlug });

  return (
    <a
      href={finalHref}
      target={target}
      rel={rel}
      className={className}
      onClick={() => {
        dispatchCallCenterIntake({
          channel,
          intent,
          surface,
          origin,
        });
        dispatchLeadIntentBeacon({
          channel,
          intent,
          surface,
          origin,
          province,
          vertical,
          entitySlug,
          urgency,
          step,
        });
      }}
    >
      {children}
    </a>
  );
}
