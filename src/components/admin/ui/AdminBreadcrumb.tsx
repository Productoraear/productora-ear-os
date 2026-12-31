"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getAdminBreadcrumb } from '@/lib/config/admin-navigation';

export default function AdminBreadcrumb() {
  const pathname = usePathname();
  const crumb = getAdminBreadcrumb(pathname);

  if (!crumb) return null;

  return (
    <nav aria-label="Miga de pan" className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#52565E]">
      <Link href="/admin" className="transition-colors hover:text-[#E5412D]">
        Sala de Mando
      </Link>
      <span aria-hidden="true" className="text-black/25">
        /
      </span>
      <span>{crumb.tab.shortTitle}</span>
      <span aria-hidden="true" className="text-black/25">
        /
      </span>
      <Link
        href={crumb.sub.href}
        aria-current="page"
        className="text-[#E5412D] transition-colors hover:text-[#050609]"
      >
        {crumb.sub.name}
      </Link>
    </nav>
  );
}
