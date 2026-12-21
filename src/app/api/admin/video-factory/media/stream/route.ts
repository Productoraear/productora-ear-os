import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

import { requireAdmin } from "@/lib/security/adminGuard";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Endpoint S-Class Blindado: Stream de Medios (Videos MP4/WEBM, Audio MP3/WAV)
// Soporta HTTP 206 Partial Content, scrubbing Remotion, whitelisting de rutas y cabeceras de seguridad
const ALLOWED_ROOTS = [
  path.normalize(path.join("H:", "ComfyUI", "output")),
  path.normalize(path.join("D:", "BRUTOS_AUDIO")),
  path.normalize(path.join("D:", "01_PRODUCCION_AUDIO")),
  path.normalize(path.join(process.cwd(), "public")),
  path.normalize(path.join(process.cwd(), "src", "remotion")),
];

const ALLOWED_EXTENSIONS = new Set([
  ".mp4", ".webm", ".mov", ".mkv",
  ".mp3", ".wav", ".ogg", ".flac", ".aac",
  ".png", ".jpg", ".jpeg", ".webp"
]);

// El endpoint ya no es un recurso público: el CORS `*` anterior permitía a
// cualquier origen leer el stream. Ahora es same-origin estricto.
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "https://productoraear.com",
      "Vary": "Origin",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Range, Content-Type",
      "Access-Control-Allow-Credentials": "true",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function GET(request: NextRequest) {
  // 🔐 F-08 · SEC-1 (default-deny): el stream sirve archivos del disco del
  // compositor local (rutas permitidas por whitelist de servidor). Se exige sesión firmada con
  // rol ADMIN antes de resolver la ruta, de modo que la whitelist de directorios
  // y extensiones queda como segunda barrera y no como única defensa.
  // Los media tags del navegador envían la cookie `__session` en same-origin,
  // por lo que la reproducción del panel admin sigue funcionando.
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const filePathParam = searchParams.get("file");

    if (!filePathParam) {
      return NextResponse.json({ error: "Parámetro 'file' es requerido" }, { status: 400 });
    }

    // Resolver ruta segura
    let targetPath = path.isAbsolute(filePathParam)
      ? filePathParam
      : path.join("H:", "ComfyUI", "output", filePathParam);

    targetPath = path.resolve(/*turbopackIgnore: true*/ targetPath);

    // Fallback relativo a public si no existe en la ruta primaria
    if (!fs.existsSync(/*turbopackIgnore: true*/ targetPath)) {
      const publicPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "public", filePathParam);
      if (fs.existsSync(/*turbopackIgnore: true*/ publicPath)) {
        targetPath = publicPath;
      } else {
        return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
      }
    }

    // 1. Blindaje S-Class: Comprobación de Whitelist de Directorios (Anti-Path Traversal)
    const isAllowedRoot = ALLOWED_ROOTS.some((root) => targetPath.toLowerCase().startsWith(root.toLowerCase()));
    if (!isAllowedRoot) {
      console.warn(`[SECURITY_BLINDAJE] Acceso denegado fuera de raíces permitidas: ${targetPath}`);
      return NextResponse.json({ error: "Acceso no autorizado al recurso solicitado" }, { status: 403 });
    }

    // 2. Blindaje S-Class: Whitelist de Extensiones Multimedia
    const ext = path.extname(targetPath).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json({ error: `Tipo de archivo '${ext}' no admitido para streaming` }, { status: 403 });
    }

    const stat = fs.statSync(/*turbopackIgnore: true*/ targetPath);
    const fileSize = stat.size;
    const range = request.headers.get("range");

    // Determinar Content-Type
    let contentType = "application/octet-stream";
    if (ext === ".mp4") contentType = "video/mp4";
    else if (ext === ".webm") contentType = "video/webm";
    else if (ext === ".mov") contentType = "video/quicktime";
    else if (ext === ".mp3") contentType = "audio/mpeg";
    else if (ext === ".wav") contentType = "audio/wav";
    else if (ext === ".ogg") contentType = "audio/ogg";
    else if (ext === ".flac") contentType = "audio/flac";
    else if (ext === ".aac") contentType = "audio/aac";
    else if (ext === ".png") contentType = "image/png";
    else if (ext === ".jpg" || ext === ".jpeg") contentType = "image/jpeg";
    else if (ext === ".webp") contentType = "image/webp";

    const baseHeaders = {
      // CORS cerrado: el recurso ahora está protegido por sesión ADMIN.
      "Access-Control-Allow-Origin": "https://productoraear.com",
      "Vary": "Origin",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "X-Content-Type-Options": "nosniff",
      // Sin caché compartida: un stream autenticado no debe quedar en proxys.
      "Cache-Control": "private, no-store, max-age=0",
    };

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunksize = end - start + 1;

      const fileStream = fs.createReadStream(/*turbopackIgnore: true*/ targetPath, { start, end });
      const stream = new ReadableStream({
        start(controller) {
          fileStream.on("data", (chunk) => controller.enqueue(chunk));
          fileStream.on("end", () => controller.close());
          fileStream.on("error", (err) => controller.error(err));
        },
      });

      return new NextResponse(stream as unknown as BodyInit, {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunksize.toString(),
          "Content-Type": contentType,
        },
      });
    } else {
      const fileStream = fs.createReadStream(/*turbopackIgnore: true*/ targetPath);
      const stream = new ReadableStream({
        start(controller) {
          fileStream.on("data", (chunk) => controller.enqueue(chunk));
          fileStream.on("end", () => controller.close());
          fileStream.on("error", (err) => controller.error(err));
        },
      });

      return new NextResponse(stream as unknown as BodyInit, {
        status: 200,
        headers: {
          ...baseHeaders,
          "Content-Length": fileSize.toString(),
          "Content-Type": contentType,
          "Accept-Ranges": "bytes",
        },
      });
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error al transmitir archivo";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
