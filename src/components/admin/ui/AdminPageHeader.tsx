import type { ReactNode } from 'react';
import AdminBreadcrumb from '@/components/admin/ui/AdminBreadcrumb';

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export default function AdminPageHeader({ title, subtitle, actions }: AdminPageHeaderProps) {
  return (
    <header className="mb-6">
      <AdminBreadcrumb />
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-sans text-2xl font-semibold tracking-[-0.03em] text-[#050609] sm:text-3xl">
            {title}
          </h1>
          {subtitle ? <p className="mt-1 max-w-2xl font-sans text-sm text-[#52565E]">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
