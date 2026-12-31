import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import MariachiJoinNetwork from '@/components/mariachi/MariachiJoinNetwork';
import { isInvitationCode } from '@/lib/mariachi/network-outreach';
import { formatEurCopy } from '@/lib/ssot-v15/00-constitution';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';

const BASE_URL =
    process.env.NEXT_PUBLIC_BASE_URL || 'https://www.productoraear.com';

interface JoinPageProps {
    searchParams: Promise<{ prov?: string; inv?: string }>;
}

/**
 * Nombre de provincia: letras (con acentos), espacios, puntos, apóstrofos y
 * guiones. Cualquier otra cosa se descarta antes de tocar el formulario.
 */
const PROVINCE_PATTERN = /^[\p{L}][\p{L}\s.'-]{0,39}$/u;

function sanitizeProvince(raw: string | undefined): string {
    if (!raw) {
        return '';
    }
    const candidate = raw.trim();
    return PROVINCE_PATTERN.test(candidate) ? candidate : '';
}

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/mariachis/unirse",
    title: "Únete a la Red de Mariachis en España | Productora EAR",
    description: "Únete a la Red de Mariachis con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Únete a la Red de Mariachis en España | Productora EAR",
  description: "Únete a la Red de Mariachis con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/mariachis/unirse",
  },
};

export default async function MariachiJoinPage({
    searchParams,
}: JoinPageProps) {
    const { prov, inv } = await searchParams;
    const defaultProvince = sanitizeProvince(prov);
    const invitationCode =
        inv && isInvitationCode(inv) ? inv.toUpperCase() : null;

    return (
        <main className="spector-root pt-24 w-full min-h-screen overflow-x-hidden bg-[#FFFFFF] px-6 py-20 text-[#050609] selection:bg-[#FFEEC8] selection:text-[#050609]">
            <div className="mx-auto max-w-7xl space-y-8">
                <Link
                    href="/mariachis"
                    className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-[#52565E] transition-colors hover:text-[#E5412D]"
                >
                    <ArrowLeft size={14} aria-hidden="true" />
                    Volver al Contratador de Mariachis
                </Link>

                <MariachiJoinNetwork
                    defaultProvince={defaultProvince}
                    invitationCode={invitationCode}
                />
            </div>
        </main>
    );
}
