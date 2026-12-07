'use client';

import React, { useCallback } from 'react';
import {
  dispatchCallCenterIntake,
  type IntakeChannel,
  type IntakeSurface,
} from '@/lib/telemetry/call-center-intake-client';

export interface EzkertzaCtaTelemetryLinkProps {
  readonly href: string;
  readonly intent: string;
  readonly channel?: IntakeChannel;
  readonly surface?: IntakeSurface;
  readonly origin?: string;
  readonly external?: boolean;
  readonly className?: string;
  readonly ariaLabel?: string;
  readonly trackAttr?: string;
  readonly children: React.ReactNode;
}

/**
 * Enlace CTA instrumentado para /ezkertza-berria: dispara telemetría no bloqueante
 * hacia /api/webhooks/call-center-intake antes de navegar al calendario o a WhatsApp.
 */
export function EzkertzaCtaTelemetryLink({
  href,
  intent,
  channel = 'whatsapp',
  surface = 'inline',
  origin = '/ezkertza-berria',
  external = false,
  className,
  ariaLabel,
  trackAttr,
  children,
}: EzkertzaCtaTelemetryLinkProps): React.JSX.Element {
  const handleClick = useCallback(() => {
    dispatchCallCenterIntake({
      channel,
      intent,
      surface,
      origin,
    });
  }, [channel, intent, surface, origin]);

  return (
    <a
      href={href}
      onClick={handleClick}
      className={className}
      aria-label={ariaLabel}
      data-ear-track={trackAttr}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {children}
    </a>
  );
}

export default EzkertzaCtaTelemetryLink;
