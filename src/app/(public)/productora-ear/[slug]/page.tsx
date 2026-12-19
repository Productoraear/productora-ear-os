import type { Metadata } from "next";
import AffiliateV2SovereignPanel from "@/components/affiliates/AffiliateV2SovereignPanel";

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await props.params;
  const nombre = slug.replace(/-/g, " ");
  return {
    title: `Productora EAR · ${nombre} | Música y sonido para eventos`,
    description: `Productora EAR (${nombre}): música en directo, sonido profesional y producción para bodas y eventos con presupuesto cerrado y reserva online.`,
    alternates: { canonical: `https://productoraear.com/productora-ear/${slug}` },
  };
}

export default async function PanelAfiliadoPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  return (
    <main>
      <h1 className="sr-only">Productora EAR · {slug.replace(/-/g, " ")}</h1>
      <AffiliateV2SovereignPanel />
    </main>
  );
}