'use client';

import React, { useState } from 'react';
import { Check, Copy, Phone } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

interface ProveedoresCopyPhoneButtonProps {
  readonly variant?: 'dark' | 'light' | 'compact';
  readonly className?: string;
}

export function ProveedoresCopyPhoneButton({
  variant = 'dark',
  className = '',
}: ProveedoresCopyPhoneButtonProps): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(CENTRALITA_EAR_OS);
    } catch {
      // Fallback visual feedback en contextos sin permisos de portapapeles
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2600);
  };

  const baseClasses =
    variant === 'light'
      ? 'border-[#262A2D]/20 bg-[#FFFFFF] text-[#262A2D] hover:border-[#E5412D] hover:text-[#E5412D]'
      : variant === 'compact'
        ? 'border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-[#F2F2F2] hover:border-[#E5412D] hover:text-[#E5412D]'
        : 'border-white/20 bg-[#0D0F14] px-5 py-3 text-[13px] text-[#F2F2F2] hover:border-[#E5412D] hover:text-[#E5412D]';

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      data-proveedores-copy-phone="true"
      aria-label={`Copiar teléfono de centralita ${CENTRALITA_EAR_OS}`}
      className={`spector-mono inline-flex items-center justify-center gap-2 rounded-[2px] border transition-colors duration-[280ms] whitespace-nowrap cursor-pointer ${
        variant === 'compact' ? '' : 'min-h-[44px]'
      } ${baseClasses} ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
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
