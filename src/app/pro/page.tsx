import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { Metadata } from "next";
import { SClassProEmpMenu } from "@/components/fincas/sclass-pro/SClassProEmpMenu";

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/pro",
    title: "Soluciones Pro para Eventos en España | Productora EAR",
    description: "Soluciones Pro para Eventos con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Soluciones Pro para Eventos en España | Productora EAR",
  description: "Soluciones Pro para Eventos con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/pro",
  },
};

export default function ProPortalPage() {
  return <SClassProEmpMenu />;
}
