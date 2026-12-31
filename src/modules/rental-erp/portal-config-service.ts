import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { assertTenantId } from '@/modules/rental-erp/tenant-context';

export const PORTAL_SECTIONS_CANONICAL = [
  'Inicio',
  'Facturas',
  'Presupuestos',
  'Proformas',
  'Contratos',
  'Abonos',
  'Trabajos',
  'Material',
  'Mensajes',
  'Catálogo',
] as const;

export type PortalSectionKey = (typeof PORTAL_SECTIONS_CANONICAL)[number];
export type VisibleSectionsMap = Record<PortalSectionKey, boolean>;

export const DEFAULT_VISIBLE_SECTIONS: VisibleSectionsMap = {
  Inicio: true,
  Facturas: true,
  Presupuestos: true,
  Proformas: true,
  Contratos: true,
  Abonos: true,
  Trabajos: true,
  Material: true,
  Mensajes: true,
  Catálogo: true,
};

export const UpdatePortalConfigSchema = z
  .object({
    visibleSections: z
      .record(z.enum(PORTAL_SECTIONS_CANONICAL), z.boolean())
      .optional(),
    onlinePaymentsEnabled: z.boolean().optional(),
    digitalSignatureEnabled: z.boolean().optional(),
    digitalWaybillEnabled: z.boolean().optional(),
    brandAccentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    welcomeHeadline: z.string().trim().max(160).optional().nullable(),
  })
  .strict();

export interface PortalConfigDto {
  tenantId: string;
  visibleSections: VisibleSectionsMap;
  onlinePaymentsEnabled: boolean;
  digitalSignatureEnabled: boolean;
  digitalWaybillEnabled: boolean;
  brandAccentHex: string;
  welcomeHeadline: string | null;
}

export async function getPortalConfig(tenantId: string): Promise<PortalConfigDto> {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.rentalPortalConfig.findUnique({ where: { tenantId: tid } });
  if (!existing) {
    return {
      tenantId: tid,
      visibleSections: { ...DEFAULT_VISIBLE_SECTIONS },
      onlinePaymentsEnabled: true,
      digitalSignatureEnabled: true,
      digitalWaybillEnabled: true,
      brandAccentHex: '#E5412D',
      welcomeHeadline: 'Espacio operativo y documental',
    };
  }
  const rawSections = (existing.visibleSectionsJson ?? {}) as Partial<VisibleSectionsMap>;
  return {
    tenantId: tid,
    visibleSections: {
      ...DEFAULT_VISIBLE_SECTIONS,
      ...rawSections,
    },
    onlinePaymentsEnabled: existing.onlinePaymentsEnabled,
    digitalSignatureEnabled: existing.digitalSignatureEnabled,
    digitalWaybillEnabled: existing.digitalWaybillEnabled,
    brandAccentHex: existing.brandAccentHex,
    welcomeHeadline: existing.welcomeHeadline,
  };
}

export async function updatePortalConfig(
  input: z.infer<typeof UpdatePortalConfigSchema>,
  tenantId: string,
): Promise<PortalConfigDto> {
  const tid = assertTenantId(tenantId);
  const current = await getPortalConfig(tid);
  const nextSections: VisibleSectionsMap = {
    ...current.visibleSections,
    ...(input.visibleSections ?? {}),
  };

  const saved = await prisma.rentalPortalConfig.upsert({
    where: { tenantId: tid },
    create: {
      tenantId: tid,
      visibleSectionsJson: nextSections,
      onlinePaymentsEnabled: input.onlinePaymentsEnabled ?? current.onlinePaymentsEnabled,
      digitalSignatureEnabled: input.digitalSignatureEnabled ?? current.digitalSignatureEnabled,
      digitalWaybillEnabled: input.digitalWaybillEnabled ?? current.digitalWaybillEnabled,
      brandAccentHex: input.brandAccentHex ?? current.brandAccentHex,
      welcomeHeadline: input.welcomeHeadline !== undefined ? input.welcomeHeadline : current.welcomeHeadline,
    },
    update: {
      visibleSectionsJson: nextSections,
      ...(input.onlinePaymentsEnabled !== undefined ? { onlinePaymentsEnabled: input.onlinePaymentsEnabled } : {}),
      ...(input.digitalSignatureEnabled !== undefined ? { digitalSignatureEnabled: input.digitalSignatureEnabled } : {}),
      ...(input.digitalWaybillEnabled !== undefined ? { digitalWaybillEnabled: input.digitalWaybillEnabled } : {}),
      ...(input.brandAccentHex !== undefined ? { brandAccentHex: input.brandAccentHex } : {}),
      ...(input.welcomeHeadline !== undefined ? { welcomeHeadline: input.welcomeHeadline } : {}),
    },
  });

  return {
    tenantId: tid,
    visibleSections: saved.visibleSectionsJson as VisibleSectionsMap,
    onlinePaymentsEnabled: saved.onlinePaymentsEnabled,
    digitalSignatureEnabled: saved.digitalSignatureEnabled,
    digitalWaybillEnabled: saved.digitalWaybillEnabled,
    brandAccentHex: saved.brandAccentHex,
    welcomeHeadline: saved.welcomeHeadline,
  };
}
