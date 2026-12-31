import { headers } from 'next/headers';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireUser, type UserAuthResult } from '@/lib/security/adminGuard';
import { UserService } from '@/lib/services/UserService';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * RFC-OPS-3 · CONTEXTO MULTI-TENANT ESTRICTO (`src/modules/rental-erp`)
 * ════════════════════════════════════════════════════════════════════════════
 * Garantías:
 * - Ninguna operación en `rental-erp` se ejecuta sin `tenantId` válido.
 * - `scopeByTenant()` fuerza `tenantId` AL FINAL del objeto `where` para impedir
 *   que cualquier caller sobreescriba el tenant.
 * - `assertSameTenant()` aborta con `CROSS_TENANT_FORBIDDEN` ante cualquier
 *   intento de acceso o mutación cruzada.
 * - En `/portal/alquileres*`, la identidad se resuelve por `RentalMember` activo
 *   o por rol `Role.ADMIN` verificado en BD (`ear-core`). Default-deny (`null`).
 */

export const ROOT_TENANT_ID = 'ear-core';
const TENANT_ID_SAFE_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/i;

export interface RentalOrganizationDto {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly cif: string | null;
  readonly planTier: string;
  readonly isActive: boolean;
}

export interface ResolvedTenantContext {
  readonly tenantId: string;
  readonly role: string;
  readonly organization: RentalOrganizationDto;
}

export class CrossTenantError extends Error {
  readonly code = 'CROSS_TENANT_FORBIDDEN';
  constructor(message = 'CROSS_TENANT_FORBIDDEN') {
    super(message);
    this.name = 'CrossTenantError';
  }
}

export function assertTenantId(tenantId: string): string {
  const clean = typeof tenantId === 'string' ? tenantId.trim() : '';
  if (!clean || !TENANT_ID_SAFE_RE.test(clean)) {
    throw new Error('INVALID_TENANT_ID');
  }
  return clean;
}

export function assertSameTenant(resourceTenantId: string, activeTenantId: string): void {
  const expected = assertTenantId(activeTenantId);
  if (resourceTenantId !== expected) {
    throw new CrossTenantError('CROSS_TENANT_FORBIDDEN');
  }
}

export function scopeByTenant<T extends Record<string, unknown>>(
  tenantId: string,
  where?: T,
): T & { tenantId: string } {
  const validTenantId = assertTenantId(tenantId);
  return {
    ...(where ?? ({} as T)),
    tenantId: validTenantId,
  };
}

function toOrgDto(org: {
  id: string;
  slug: string;
  name: string;
  cif: string | null;
  planTier: string;
  isActive: boolean;
}): RentalOrganizationDto {
  return {
    id: org.id,
    slug: org.slug,
    name: org.name,
    cif: org.cif,
    planTier: org.planTier,
    isActive: org.isActive,
  };
}

/**
 * Resuelve el tenant del administrador para `/api/admin/almacen/*`.
 * Por defecto opera en `ear-core`. Si se envía `x-rental-tenant` o `?tenantId=`,
 * exige que la organización exista y esté activa.
 */
export async function resolveAdminTenantId(request: Request): Promise<string> {
  const headerTenant = request.headers.get('x-rental-tenant')?.trim();
  const queryTenant = new URL(request.url).searchParams.get('tenantId')?.trim();
  const candidate = headerTenant || queryTenant || ROOT_TENANT_ID;

  if (!TENANT_ID_SAFE_RE.test(candidate)) {
    return ROOT_TENANT_ID;
  }
  if (candidate === ROOT_TENANT_ID) {
    return ROOT_TENANT_ID;
  }

  const org = await prisma.rentalOrganization.findFirst({
    where: {
      OR: [{ id: candidate }, { slug: candidate }],
      isActive: true,
    },
    select: { id: true },
  });
  return org?.id ?? ROOT_TENANT_ID;
}

/**
 * Resuelve la organización activa de un usuario verificado en `/portal/alquileres*`.
 * Default-deny: devuelve `null` si no pertenece a ninguna organización activa
 * ni tiene rol `Role.ADMIN`.
 */
export async function resolvePortalTenantForIdentity(identity: {
  uid: string;
  email: string;
}): Promise<ResolvedTenantContext | null> {
  const emailNormalized = identity.email.trim().toLowerCase();

  const membership = await prisma.rentalMember.findFirst({
    where: {
      isActive: true,
      organization: { isActive: true },
      OR: [
        ...(identity.uid ? [{ userId: identity.uid }] : []),
        ...(emailNormalized
          ? [{ email: { equals: emailNormalized, mode: 'insensitive' as const } }]
          : []),
      ],
    },
    include: { organization: true },
    orderBy: { createdAt: 'asc' },
  });

  if (membership) {
    return {
      tenantId: membership.organization.id,
      role: membership.role,
      organization: toOrgDto(membership.organization),
    };
  }

  const isAdmin = await UserService.hasRole(identity.uid, Role.ADMIN);
  if (isAdmin) {
    const rootOrg = await prisma.rentalOrganization.findFirst({
      where: { id: ROOT_TENANT_ID, isActive: true },
    });
    if (rootOrg) {
      return {
        tenantId: rootOrg.id,
        role: 'OWNER',
        organization: toOrgDto(rootOrg),
      };
    }
    return {
      tenantId: ROOT_TENANT_ID,
      role: 'OWNER',
      organization: {
        id: ROOT_TENANT_ID,
        slug: ROOT_TENANT_ID,
        name: 'Productora EAR',
        cif: null,
        planTier: 'SOVEREIGN',
        isActive: true,
      },
    };
  }

  return null;
}

/**
 * Verifica sesión en Server Components (`/portal/alquileres/page.tsx`) usando
 * `requireUser` sobre los headers entrantes (sin modificar `adminGuard.ts`).
 */
export async function requirePortalSessionFromHeaders(): Promise<UserAuthResult> {
  const headerStore = await headers();
  const bearer = headerStore.get('authorization') ?? '';
  const cookie = headerStore.get('cookie') ?? '';
  return requireUser(
    new Request('https://productoraear.com/portal/alquileres', {
      headers: {
        authorization: bearer,
        cookie,
      },
    }),
  );
}
