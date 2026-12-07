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
      onClick={() =>
        dispatchCallCenterIntake({
          channel,
          intent,
          surface,
          origin,
        })
      }
    >
      {children}
    </a>
  );
}
