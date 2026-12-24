'use client';

import React from 'react';
import {
  dispatchCallCenterIntake,
  type IntakeChannel,
  type IntakeSurface,
} from '@/lib/telemetry/call-center-intake-client';

export interface MariachiCtaLinkProps {
  href: string;
  channel: IntakeChannel;
  intent: string;
  surface?: IntakeSurface;
  origin?: string;
  target?: React.HTMLAttributeAnchorTarget;
  rel?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Envío no bloqueante (sendBeacon / keepalive) hacia /api/telemetry/lead-intent.
 * Cero PII: solo evento, canal, intención, superficie y ruta relativa.
 */
function dispatchLeadIntentBeacon(params: {
  channel: IntakeChannel;
  intent: string;
  surface: IntakeSurface;
  origin: string;
}): void {
  if (typeof window === 'undefined') return;
  const safeOrigin = /^\/[A-Za-z0-9\-._~/%]*$/.test(params.origin) ? params.origin : '/';
  const safeIntent = params.intent.toLowerCase().replace(/[^a-z0-9_.-]/g, '_').slice(0, 80) || 'cta_click';
  const payload = JSON.stringify({
    event: 'cta_click',
    channel: params.channel,
    intent: safeIntent,
    surface: params.surface,
    origin: safeOrigin,
    url: safeOrigin,
  });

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
  target,
  rel,
  className,
  children,
}: MariachiCtaLinkProps) {
  return (
    <a
      href={href}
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
        });
      }}
    >
      {children}
    </a>
  );
}
