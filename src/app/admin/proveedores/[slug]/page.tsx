import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import {
  buildProviderFieldSet,
  groupProviderFields,
  PROVIDER_CATEGORY_BLUEPRINTS,
  resolveProviderFieldCategory,
  type ProviderFieldCategoryKey,
} from '@/lib/providers/provider-field-catalog';
import {
  loadProviderProfile,
  normalizeProviderSlug,
} from '@/lib/providers/provider-profile-store';
import {
  AdminProviderFieldEditor,
  type AdminProviderCategoryOption,
} from '@/components/admin/AdminProviderFieldEditor';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Auditoría y Editor de Ficha de Proveedor | Admin EAR OS',
  robots: { index: false, follow: false },
};

interface AdminProviderPageProps {
  readonly params: Promise<{ readonly slug: string }>;
  readonly searchParams?: Promise<{ readonly category?: string }>;
}

export default async function AdminProviderFieldsPage({
  params,
  searchParams,
}: AdminProviderPageProps) {
  const { slug: rawSlug } = await params;
  const auth = await requireAdminFromHeaders();

  if (!auth.ok) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#030305] px-4 text-[#F4F1EA]">
        <section className="w-full max-w-md space-y-4 rounded-3xl border border-white/10 bg-[#09090D] p-6 text-center">
          <h1 className="text-lg font-bold">Acceso restringido a Administración</h1>
          <p className="text-sm text-[#8E8A80]">
            Esta superficie expone campos sensibles e internos del proveedor. Inicia sesión como
            administrador para auditar y editar la ficha.
          </p>
          <Link
            href={`/login?from=${encodeURIComponent(`/admin/proveedores/${rawSlug}`)}`}
            className="inline-flex items-center justify-center rounded-xl bg-[#ecb613] px-4 py-2 text-sm font-bold text-black transition-colors hover:bg-[#f7cb45]"
          >
            Iniciar sesión Admin
          </Link>
        </section>
      </main>
    );
  }

  let slug: string;
  try {
    slug = normalizeProviderSlug(rawSlug);
  } catch {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#030305] px-4 text-[#F4F1EA]">
        <section className="w-full max-w-md space-y-3 rounded-3xl border border-rose-500/30 bg-[#09090D] p-6 text-center">
          <h1 className="text-lg font-bold text-rose-300">Slug de proveedor inválido</h1>
          <p className="text-sm text-[#8E8A80]">
            No se pudo normalizar el identificador recibido: <code>{rawSlug}</code>
          </p>
        </section>
      </main>
    );
  }

  const resolvedSearch = searchParams ? await searchParams : {};
  const category = resolveProviderFieldCategory(resolvedSearch.category ?? 'finca');
  const fields = buildProviderFieldSet(category);
  const grouped = groupProviderFields(fields);
  const snapshot = await loadProviderProfile(slug, category);

  const categories: AdminProviderCategoryOption[] = (
    Object.values(PROVIDER_CATEGORY_BLUEPRINTS) as readonly {
      readonly key: ProviderFieldCategoryKey;
      readonly label: string;
    }[]
  ).map((bp) => ({ key: bp.key, label: bp.label }));

  return (
    <main className="min-h-screen w-full bg-[#030305] text-[#F4F1EA]">
      <AdminProviderFieldEditor
        slug={snapshot.providerSlug}
        initialCategory={snapshot.category}
        initialFields={fields}
        initialGroups={grouped.map((entry) => ({
          id: entry.group.id,
          label: entry.group.label,
          description: entry.group.description,
          publicSection: entry.group.publicSection,
          count: entry.fields.length,
        }))}
        initialValues={snapshot.values}
        categories={categories}
      />
    </main>
  );
}
