import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  API_SCOPES_63,
  MCP_TOOLS_177,
  REST_V1_OPERATIONS_177,
  buildProblemJson,
  checkSlidingRateLimit,
  verifyApiKeyBearer,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = randomUUID();
  const key = await verifyApiKeyBearer(request.headers.get('authorization'));
  if (!key) {
    return NextResponse.json(
      buildProblemJson(401, 'Unauthorized', 'Se requiere cabecera Authorization: Bearer fk_live_* válida.', requestId),
      { status: 401, headers: { 'Content-Type': 'application/problem+json', 'X-Request-Id': requestId } },
    );
  }
  const rl = checkSlidingRateLimit(`api:${key.id}:global`, key.rateLimitPerMin);
  if (!rl.allowed) {
    return NextResponse.json(
      buildProblemJson(429, 'Too Many Requests', 'Límite por minuto excedido.', requestId),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/problem+json',
          'X-Request-Id': requestId,
          'Retry-After': String(rl.retryAfterSec),
          'RateLimit-Limit': String(key.rateLimitPerMin),
          'RateLimit-Remaining': '0',
        },
      },
    );
  }
  return NextResponse.json(
    {
      data: {
        tenantId: key.tenantId,
        version: '1.1.0',
        scopesCount: API_SCOPES_63.length,
        operationsCount: REST_V1_OPERATIONS_177.length,
        mcpToolsCount: MCP_TOOLS_177.length,
        operations: REST_V1_OPERATIONS_177,
      },
      pagination: { cursor: null, hasMore: false, total: REST_V1_OPERATIONS_177.length },
    },
    {
      headers: {
        'X-Request-Id': requestId,
        'RateLimit-Limit': String(key.rateLimitPerMin),
        'RateLimit-Remaining': String(rl.remaining),
        'RateLimit-Reset': String(rl.resetSec),
      },
    },
  );
}
