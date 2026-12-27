import React from 'react';

interface SpectorSectionHeaderProps {
  readonly eyebrow: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly tone?: 'dark' | 'light';
  readonly className?: string;
}

export function SpectorSectionHeader({
  eyebrow,
  title,
  subtitle,
  tone = 'dark',
  className = '',
}: SpectorSectionHeaderProps): React.JSX.Element {
  const subtitleClass = tone === 'light' ? 'text-[#262A2D]/80' : 'text-[#ADADAD]';
  const borderClass = tone === 'light' ? 'border-black/10' : 'border-white/15';

  return (
    <div
      className={`grid grid-cols-1 lg:grid-cols-12 gap-6 pb-8 border-b ${borderClass} ${className}`}
    >
      <div className="lg:col-span-7">
        <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137] mb-3">
          {eyebrow}
        </p>
        <h2 className="text-[34px] sm:text-[56px] lg:text-[84px] font-normal leading-[0.97] tracking-[-0.05em] uppercase text-[#ADADAD]">
          {title}
        </h2>
      </div>
      {subtitle && (
        <div className="lg:col-span-5 flex items-end">
          <p className={`text-[18px] leading-[1.35] tracking-[-0.03em] ${subtitleClass}`}>
            {subtitle}
          </p>
        </div>
      )}
    </div>
  );
}
