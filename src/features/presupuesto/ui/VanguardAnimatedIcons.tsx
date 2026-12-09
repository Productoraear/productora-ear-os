'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface VanguardIconProps {
  readonly size?: number;
  readonly className?: string;
}

export function VanguardRadarIcon({ size = 20, className = '' }: VanguardIconProps): React.JSX.Element {
  const reduce = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <motion.circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.3"
        animate={reduce ? undefined : { scale: [0.88, 1.06, 0.88], opacity: [0.3, 0.7, 0.3] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '12px 12px' }}
      />
      <motion.circle
        cx="12"
        cy="12"
        r="5.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 3"
        animate={reduce ? undefined : { rotate: 360 }}
        transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
        style={{ transformOrigin: '12px 12px' }}
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function VanguardEqualizerIcon({ size = 20, className = '' }: VanguardIconProps): React.JSX.Element {
  const reduce = useReducedMotion();
  const bars = [
    { x: 4, sMin: 0.35, sMax: 0.9, dur: 0.9, delay: 0 },
    { x: 8.5, sMin: 0.45, sMax: 1.0, dur: 1.1, delay: 0.15 },
    { x: 13, sMin: 0.4, sMax: 0.95, dur: 0.85, delay: 0.3 },
    { x: 17.5, sMin: 0.3, sMax: 0.8, dur: 1.05, delay: 0.45 },
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {bars.map((b) => (
        <motion.rect
          key={b.x}
          x={b.x}
          y="4"
          width="2.5"
          height="16"
          rx="1.25"
          fill="currentColor"
          animate={reduce ? undefined : { scaleY: [b.sMin, b.sMax, b.sMin] }}
          transition={{ duration: b.dur, repeat: Infinity, repeatType: 'mirror', delay: b.delay, ease: 'easeInOut' }}
          style={{ transformOrigin: `${b.x + 1.25}px 12px` }}
        />
      ))}
    </svg>
  );
}

export function VanguardCompassOrbitIcon({ size = 20, className = '' }: VanguardIconProps): React.JSX.Element {
  const reduce = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.35" />
      <motion.polygon
        points="12,5.5 14.2,11.8 12,18.5 9.8,11.8"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="currentColor"
        fillOpacity="0.2"
        animate={reduce ? undefined : { rotate: [-14, 14, -14] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '12px 12px' }}
      />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function VanguardShieldSparkIcon({ size = 20, className = '' }: VanguardIconProps): React.JSX.Element {
  const reduce = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3L19 6V11.5C19 16.2 15.9 19.9 12 21C8.1 19.9 5 16.2 5 11.5V6L12 3Z"
        stroke="currentColor"
        strokeWidth="1.6"
        fill="currentColor"
        fillOpacity="0.1"
      />
      <motion.path
        d="M9 12.2L11.2 14.4L15.5 9.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={reduce ? undefined : { opacity: [0.65, 1, 0.65], scale: [0.96, 1.04, 0.96] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '12px 12px' }}
      />
    </svg>
  );
}

export function VanguardCalendarPulseIcon({ size = 20, className = '' }: VanguardIconProps): React.JSX.Element {
  const reduce = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 3V6.5M16 3V6.5M3.5 9.5H20.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <motion.circle
        cx="12"
        cy="14.5"
        r="2.4"
        fill="currentColor"
        animate={reduce ? undefined : { scale: [0.85, 1.25, 0.85], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '12px 14.5px' }}
      />
    </svg>
  );
}