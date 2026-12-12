import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/adminGuard";

const Item = z.object({
  src: z.string().min(1), title: z.string().min(1), alt: z.string().min(1),
  span: z.union([z.literal(1), z.literal(2)]).optional(),
  focal: z.enum(["top", "center", "bottom"]).optional(),
  hidden: z.boolean().optional(), caption: z.string().optional(), keywords: z.string().optional(),
});
const Body = z.object({ items: z.array(Item).min(1) });

export async function GET(req: Request) {
  const a = await requireAdmin(req).catch(() => null);
  const ok = Boolean(a && !(a instanceof Response)) || process.env.NODE_ENV === "development";
  return NextResponse.json({ canEdit: ok });
}

export async function POST(req: Request) {
  const a = await requireAdmin(req);
  if (a instanceof Response) return a;
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Datos invalidos" }, { status: 400 });
  const h = 'export interface GaleriaFotoSeo { readonly src: string; readonly title: string; readonly alt: string; readonly span?: 1 | 2; readonly focal?: "top" | "center" | "bottom"; readonly hidden?: boolean; readonly caption?: string; readonly keywords?: string; }\n';
  const out = h + "export const EDWIN_GALERIA_SEO: readonly GaleriaFotoSeo[] = " + JSON.stringify(p.data.items, null, 2) + ";\nexport const EDWIN_GALERIA_REAL: readonly string[] = EDWIN_GALERIA_SEO.map((i) => i.src);\n";
  fs.writeFileSync(path.join(process.cwd(), "src/lib/artists/edwin-galeria.ts"), out, "utf8");
  return NextResponse.json({ ok: true, count: p.data.items.length });
}