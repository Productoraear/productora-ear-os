'use client';

export type IntakeChannel = 'whatsapp' | 'call';
export type IntakeSurface = 'floating_cta' | 'mobile_dock' | 'inline';

export interface CallCenterIntakeParams {
  channel: IntakeChannel;
  intent: string;
  surface?: IntakeSurface;
  origin?: string;
}

function buildSafeLeadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ear-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `ear-${Date.now().toString(36)}-k`;
}

function sanitizeOrigin(rawOrigin?: string): string {
  const candidate =
    rawOrigin ??
    (typeof window !== 'undefined' ? window.location.pathname : '/');
  const trimmed = candidate.trim().slice(0, 180);
  return /^\/[A-Za-z0-9\-._~/%]*$/.test(trimmed) ? trimmed : '/';
}

/**
 * Envío no bloqueante (keepalive) hacia /api/webhooks/call-center-intake
 * cumpliendo exactamente leadIntakeSchema sin frenar el salto a WhatsApp/tel:.
 */
export function dispatchCallCenterIntake(params: CallCenterIntakeParams): void {
  if (typeof window === 'undefined') return;

  const cleanIntent = params.intent
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .slice(0, 64);

  const payload = {
    leadId: buildSafeLeadId(),
    channel: params.channel,
    intent: cleanIntent.length >= 3 ? cleanIntent : 'ear_direct_cta',
    surface: params.surface ?? 'inline',
    phone: '+34693693048',
    origin: sanitizeOrigin(params.origin),
    timestamp: new Date().toISOString(),
  };

  void fetch('/api/webhooks/call-center-intake', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {});
}
