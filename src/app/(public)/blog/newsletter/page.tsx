"use client";

import Link from 'next/link';
import BlogClusterPage from '@/app/components/public/BlogClusterPage';

export default function NewsletterPage() {
  const posts: {
    id: number;
    title: string;
    slug: string;
    date: string;
    excerpt: string;
    author: string;
    image: string;
    href: string;
    readTime: string;
    tag: string;
  }[] = [];

  return (
    <div className="bg-[#080807]">
      <BlogClusterPage
        title="Newsletter Institucional"
        category="VIMUME / COMUNICACIÓN"
        description="Boletín de actualidad sobre hitos, nuevos convenios y avances técnicos del ecosistema Productora EAR."
        posts={posts}
      />
      <section className="mx-auto max-w-4xl px-4 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-4 border border-[#2B2A26] bg-[#11110F] p-6">
          <p className="font-mono text-xs text-[#D6D3CC]">
            ¿Organizas un evento o proyecto institucional? Calcula tu propuesta cerrada en minutos.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/presupuesto"
              className="rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-semibold uppercase text-[#080807] hover:bg-[#ecb613]"
            >
              Presupuesto gratis
            </Link>
            <Link
              href="/proveedores"
              className="rounded-[2px] border border-[#4A473F] px-4 py-2 font-mono text-xs uppercase text-[#FFFBF2] hover:border-[#FFEEC8]"
            >
              Explorar catálogo
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
