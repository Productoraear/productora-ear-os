import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export async function POST(req: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Solo disponible en localhost" }, { status: 403 });
  }
  const { items } = await req.json();
  if (!Array.isArray(items)) return NextResponse.json({ error: "Datos invalidos" }, { status: 400 });
  const file = path.join(process.cwd(), "src/lib/artists/edwin-galeria.ts");
  const out = `export interface GaleriaFotoSeo { readonly src: string; readonly title: string; readonly alt: string; readonly span?: 1 | 2; readonly focal?: "top" | "center" | "bottom"; readonly hidden?: boolean; readonly caption?: string; readonly keywords?: string; }\nexport const EDWIN_GALERIA_SEO: readonly GaleriaFotoSeo[] = ${JSON.stringify(items, null, 2)};\nexport const EDWIN_GALERIA_REAL: readonly string[] = EDWIN_GALERIA_SEO.map((i) => i.src);\n`;
  fs.writeFileSync(file, out, "utf8");
  return NextResponse.json({ ok: true, count: items.length });
}