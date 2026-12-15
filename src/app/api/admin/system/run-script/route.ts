import { NextRequest, NextResponse } from 'next/server';
import { exec } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { ADMIN_SYSTEM_SCRIPTS } from '@/lib/constants/admin-system-scripts';
import { requireAdmin } from '@/lib/security/adminGuard';

const execAsync = promisify(exec);

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RunScriptSchema = z.object({
  scriptId: z.string().trim().min(1, 'Parámetro scriptId requerido').max(120),
});

/** Lista blanca estricta de IDs permitidos para evitar inyección de comandos */
const ALLOWED_SCRIPT_MAP = new Map(
  ADMIN_SYSTEM_SCRIPTS.map((s) => [s.id, s.command])
);

export async function POST(req: NextRequest) {
  // 🔐 SEC-1 · Ejecutar un script del sistema es la operación más destructiva del
  // panel: primero el caso negativo (401/403), después la lista blanca.
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, errorCode: 'INVALID_JSON', error: 'JSON inválido.', traceId },
        { status: 400 }
      );
    }

    const parsed = RunScriptSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          errorCode: 'INVALID_PAYLOAD',
          error: parsed.error.issues[0]?.message ?? 'Parámetro scriptId no proporcionado.',
          traceId,
        },
        { status: 400 }
      );
    }

    const { scriptId } = parsed.data;
    const commandToRun = ALLOWED_SCRIPT_MAP.get(scriptId);

    if (!commandToRun) {
      return NextResponse.json(
        {
          success: false,
          errorCode: 'FORBIDDEN_SCRIPT',
          error: `Script '${scriptId}' no autorizado en la lista blanca de gobernanza.`,
          traceId,
        },
        { status: 403 }
      );
    }

    const startTime = Date.now();
    let stdoutOutput = '';
    let stderrOutput = '';
    let exitCode = 0;

    try {
      const { stdout, stderr } = await execAsync(commandToRun, {
        cwd: process.cwd(),
        timeout: 45000, // 45 segundos máximo
        maxBuffer: 10 * 1024 * 1024,
      });
      stdoutOutput = stdout;
      stderrOutput = stderr;
    } catch (execErr: unknown) {
      const errObj = execErr as { code?: number; stdout?: string; stderr?: string; message?: string };
      exitCode = typeof errObj.code === 'number' ? errObj.code : 1;
      stdoutOutput = errObj.stdout ?? '';
      stderrOutput = errObj.stderr ?? errObj.message ?? '';
    }

    const durationMs = Date.now() - startTime;

    return NextResponse.json({
      success: exitCode === 0,
      traceId,
      scriptId,
      command: commandToRun,
      exitCode,
      durationMs,
      output: (stdoutOutput + (stderrOutput ? `\n[STDERR]:\n${stderrOutput}` : '')).trim(),
    });
  } catch (err: unknown) {
    console.error('[RUN_SCRIPT] Error:', traceId, err);
    return NextResponse.json(
      {
        success: false,
        errorCode: 'SCRIPT_EXECUTION_ERROR',
        error: 'Error interno al ejecutar script de operaciones',
        traceId,
      },
      { status: 500 }
    );
  }
}
