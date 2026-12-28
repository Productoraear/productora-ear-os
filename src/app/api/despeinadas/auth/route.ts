import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  DESPEINADAS_SESSION_COOKIE,
  DESPEINADAS_SESSION_TTL_SECONDS,
  isDespeinadasAuthConfigured,
  signDespeinadasSession,
  verifyDespeinadasPassword,
  verifyDespeinadasSessionToken,
} from '@/lib/despeinadas/despeinadas-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const loginSchema = z
  .object({
    email: z.string().trim().max(120).optional(),
    password: z.string().min(1).max(200),
  })
  .strict();

export async function GET(request: NextRequest) {
  const token = request.cookies.get(DESPEINADAS_SESSION_COOKIE)?.value;
  const session = verifyDespeinadasSessionToken(token);
  return NextResponse.json(
    {
      ok: true,
      authenticated: session.authenticated,
      email: session.email,
    },
    { status: 200 },
  );
}

export async function POST(request: Request) {
  if (!isDespeinadasAuthConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'AUTH_NOT_CONFIGURED',
        message: 'Autenticación no configurada en el servidor.',
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_JSON',
        message: 'Solicitud inválida.',
      },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_INPUT',
        message: 'Introduce una clave de acceso válida.',
      },
      { status: 400 },
    );
  }

  if (!verifyDespeinadasPassword(parsed.data.password.trim())) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_CREDENTIALS',
        message: 'Clave de acceso incorrecta.',
      },
      { status: 401 },
    );
  }

  const email = parsed.data.email?.trim() || 'tere@despeinadas.es';
  const token = signDespeinadasSession(email);
  if (!token) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'AUTH_NOT_CONFIGURED',
        message: 'Autenticación no configurada en el servidor.',
      },
      { status: 503 },
    );
  }

  const response = NextResponse.json(
    { ok: true, authenticated: true, email },
    { status: 200 },
  );
  response.cookies.set(DESPEINADAS_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: DESPEINADAS_SESSION_TTL_SECONDS,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json(
    { ok: true, authenticated: false },
    { status: 200 },
  );
  response.cookies.set(DESPEINADAS_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });
  return response;
}
