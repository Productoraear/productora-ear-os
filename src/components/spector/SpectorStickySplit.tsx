import React from 'react';

interface SpectorStickySplitProps {
  readonly main: React.ReactNode;
  readonly aside: React.ReactNode;
  readonly mainClassName?: string;
  readonly asideClassName?: string;
  readonly className?: string;
  readonly asideFirstOnMobile?: boolean;
}

export function SpectorStickySplit({
  main,
  aside,
  mainClassName = 'lg:col-span-8',
  asideClassName = 'lg:col-span-4',
  className = '',
  asideFirstOnMobile = false,
}: SpectorStickySplitProps): React.JSX.Element {
  return (
    <div
      className={`grid grid-cols-1 lg:grid-cols-12 gap-8 items-start overflow-x-clip ${className}`}
    >
      <div className={`min-w-0 ${asideFirstOnMobile ? 'order-2 lg:order-1' : ''} ${mainClassName}`}>
        {main}
      </div>
      <aside
        data-spector-sticky="true"
        className={`min-w-0 lg:sticky lg:top-28 self-start ${
          asideFirstOnMobile ? 'order-1 lg:order-2' : ''
        } ${asideClassName}`}
      >
        {aside}
      </aside>
    </div>
  );
}
