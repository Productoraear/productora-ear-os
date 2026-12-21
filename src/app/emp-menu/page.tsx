import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { Metadata } from "next";
import { SClassProEmpMenu } from "@/components/fincas/sclass-pro/SClassProEmpMenu";

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/emp-menu",
    title: "Menú Ejecutivo Corporativo en España | Productora EAR",
    description: "Menú Ejecutivo Corporativo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Menú Ejecutivo Corporativo en España | Productora EAR",
  description: "Menú Ejecutivo Corporativo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/emp-menu",
  },
};

export default function EmpMenuPage() {
  return <SClassProEmpMenu />;
}
