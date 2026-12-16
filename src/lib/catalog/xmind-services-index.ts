import catalogData from '@/data/xmind_services_catalog.json';

export interface XmindServiceItem {
  readonly slug: string;
  readonly label: string;
  readonly parent: string;
}

export interface XmindServiceDivision {
  readonly id: string;
  readonly label: string;
  readonly directoryCategory: string;
  readonly presupuestoCategory: string;
  readonly items: readonly XmindServiceItem[];
}

export interface XmindCatalogRoot {
  readonly version: string;
  readonly generatedOffline: boolean;
  readonly sources: readonly string[];
  readonly divisions: readonly XmindServiceDivision[];
}

const CATALOG: XmindCatalogRoot = catalogData as XmindCatalogRoot;

export function getXmindServicesCatalog(): XmindCatalogRoot {
  return CATALOG;
}

export function listXmindServicesForPresupuesto(category?: string): readonly XmindServiceItem[] {
  if (!category) {
    return CATALOG.divisions.flatMap((d) => d.items);
  }
  const normalized = category.trim().toLowerCase();
  return CATALOG.divisions
    .filter(
      (d) =>
        d.presupuestoCategory.toLowerCase() === normalized ||
        d.directoryCategory.toLowerCase() === normalized ||
        d.id.toLowerCase() === normalized
    )
    .flatMap((d) => d.items);
}
