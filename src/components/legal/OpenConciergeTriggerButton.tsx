'use client';

import React from 'react';
import { MessageSquare } from 'lucide-react';

export function OpenConciergeTriggerButton(): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new CustomEvent('ear:open-concierge'));
      }}
      className="inline-flex w-full items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
    >
      <MessageSquare strokeWidth={1.5} className="h-3.5 w-3.5" />
      <span>Abrir Asistente IA</span>
    </button>
  );
}
