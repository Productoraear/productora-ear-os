import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import ArtistasPage from '../artistas/page';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/artists",
    title: "Catálogo de Artistas en Vivo en España | Productora EAR",
    description: "Catálogo de Artistas en Vivo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Catálogo de Artistas en Vivo en España | Productora EAR",
  description: "Catálogo de Artistas en Vivo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/artists",
  },
};

export default function PublicArtistsListPage() {
  return (
    <main
      className="min-h-screen w-full bg-[#080807] text-white antialiased selection:bg-white/10 selection:text-white"
      data-page="public-artists"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <ArtistasPage />
      </div>
    </main>
  );
}