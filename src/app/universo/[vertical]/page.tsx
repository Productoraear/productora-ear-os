import { notFound, permanentRedirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const UNIVERSO_REDIRECT_MAP: Record<string, string> = {
  musica: '/proveedores?categoria=musica',
  fincas: '/proveedores?categoria=fincas',
  catering: '/proveedores?categoria=catering',
  sonido: '/proveedores?categoria=sonido',
  decoracion_cad: '/proveedores?categoria=decoracion',
  ecuestre: '/proveedores?categoria=espectaculos',
  vimume: '/vimume',
};

interface PageProps {
  params: Promise<{ vertical: string }>;
}

export default async function UniversoVerticalPage({
  params,
}: PageProps): Promise<never> {
  const { vertical } = await params;
  const target = UNIVERSO_REDIRECT_MAP[vertical];
  if (!target) {
    notFound();
  }
  permanentRedirect(target);
}
