import React from 'react';

interface SpectorMonoBadgeProps {
  readonly children: React.ReactNode;
  readonly variant?: 'dark' | 'light' | 'accent';
  readonly className?: string;
}

export function SpectorMonoBadge({
  children,
  variant = 'dark',
  className = '',
}: SpectorMonoBadgeProps): React.JSX.Element {
  const styleClass =
    variant === 'accent'
      ? 'border-[#E5412D]/60 bg-[#E5412D]/10 text-[#E5412D]'
      : variant === 'light'
        ? 'border-black/15 bg-black/5 text-[#262A2D]'
        : 'border-white/15 bg-white/5 text-[#F2F2F2]';

  return (
    <span
      className={`spector-mono inline-flex items-center gap-1.5 border px-2.5 py-1 text-[12px] uppercase tracking-[0.08em] ${styleClass} ${className}`}
    >
      {children}
    </span>
  );
}
