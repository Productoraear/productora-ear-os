'use client';

import React, { useState } from 'react';
import { Check, Copy, Phone } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

interface MariachiCopyPhoneButtonProps {
  readonly variant?: 'dark' | 'light' | 'compact';
  readonly className?: string;
}

export function MariachiCopyPhoneButton({
  variant = 'light',
  className = '',
}: MariachiCopyPhoneButtonProps): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(CENTRALITA_EAR_OS);
    } catch {
      // Fallback visual feedback in restricted contexts
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2600);
  };

  const baseClasses =
    variant === 'compact'
      ? 'border-black/15 bg-[#FFFFFF] px-3 py-1.5 text-[11px] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]'
      : variant === 'dark'
        ? 'border-[#050609] bg-[#050609] px-5 py-3 text-[13px] text-[#FFFFFF] hover:border-[#E5412D] hover:bg-[#E5412D]'
        : 'border-black/20 bg-[#FFFFFF] px-5 py-3 text-[13px] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]';

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      data-mariachi-copy-phone="true"
      aria-label={`Copiar teléfono de centralita ${CENTRALITA_EAR_OS}`}
      className={`spector-mono inline-flex items-center justify-center gap-2 rounded-[2px] border transition-colors duration-[280ms] whitespace-nowrap cursor-pointer ${
        variant === 'compact' ? '' : 'min-h-[48px]'
      } ${baseClasses} ${className}`}
    >
      {copied ? (
        <>
          <Check className={`h-3.5 w-3.5 ${variant === 'dark' ? 'text-[#FFEEC8]' : 'text-emerald-700'}`} aria-hidden="true" />
          <span aria-live="polite">Teléfono copiado</span>
        </>
      ) : (
        <>
          <Phone className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
          <span>{CENTRALITA_EAR_OS}</span>
          <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />
        </>
      )}
    </button>
  );
}
