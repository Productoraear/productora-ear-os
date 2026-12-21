'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * PROVIDER UNIVERSAL COCKPIT — CENTRO DE MANDO SOBERANO S-CLASS
 * ════════════════════════════════════════════════════════════════════════════
 * Master Cockpit inspirado en Spotify for Artists para proveedores de EAR OS.
 * Unifica:
 *   1. Selector de las 8 categorías del Caballo de Troya.
 *   2. Inspector y editor de la Ficha Universal de 380 campos tipados con
 *      búsqueda en vivo y agrupación por secciones.
 *   3. Seating Planner (Estándar Pulpetti) embebido con presets para Eduardo
 *      Martínez (Salón Derio 200 pax / Finca Completa Derio 350 pax).
 *   4. Matriz de Capacidades de Plataforma bajo Default-Deny (Google Business,
 *      Bodas.net, Instagram, WhatsApp, Webhooks).
 *   5. Agenda Soberana, feed iCal bidireccional y depósito Reserva Garantizada (100 €).
 *   6. Política de Automatización y Handoff Humano HITL (5% a 90%).
 *   7. Doctrina de Contact-Gate y CTA a Centralita (+34 693 693 048).
 *
 * Directiva UNSLOP:
 *   · Fondo OLED #080807 / #07070a.
 *   · Acento único Oro #FFEEC8.
 *   · Cero emojis en interfaz: iconos SVG puros de lucide-react.
 *   · Cero desbordamiento de viewport (w-full max-w-full overflow-x-hidden).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Printer,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  DollarSign,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flower2,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  MapPin,
  Music,
  PhoneCall,
  Radio,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  UtensilsCrossed,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';
import {
  buildProviderFieldSet,
  groupProviderFields,
} from '@/lib/providers/provider-field-catalog';
import {
  mapTrojanCategoryToCatalog,
  ProviderProfileCategoryEnum,
  type ProviderProfileCategory,
} from '@/lib/providers/trojan-horse-schema';
import {
  loadPortalProviderProfileAction,
  savePortalProviderProfileAction,
} from '@/app/actions/portal-provider-actions';
import SeatingPlanner from '@/components/seating/SeatingPlanner';
import { SovereignWhatsAppButton } from '@/components/shared/SovereignWhatsAppButton';
import { TrojanOnboardingModal } from './TrojanOnboardingModal';
import { ProviderDossierPrintable, type ProviderDossierData } from './ProviderDossierPrintable';
import { ProviderPortalWave2Tabs } from './ProviderPortalWave2Tabs';

export interface ProviderUniversalCockpitProps {
  readonly initialSlug?: string;
  readonly initialBusinessName?: string;
  readonly initialCategory?: ProviderProfileCategory;
  readonly initialTier?: 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER';
  readonly initialValues?: Record<string, string>;
}

interface TrojanIngestUrlMetadata {
  readonly sourceUrl: string;
  readonly address: string | null;
  readonly city: string | null;
  readonly priceRange: string | null;
  readonly ratingValue: number | null;
  readonly reviewCount: number | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly maskedPhone: string;
}

interface TrojanIngestUrlData {
  readonly providerSlug: string;
  readonly businessName: string;
  readonly category: ProviderProfileCategory;
  readonly description: string;
  readonly capacityMax: number | null;
  readonly galleryUrls: readonly string[];
  readonly metadata: TrojanIngestUrlMetadata;
  readonly fieldValues: Readonly<Record<string, string>>;
  readonly onboardingPayload: unknown;
}

interface TrojanIngestUrlResponse {
  readonly success: boolean;
  readonly error?: string;
  readonly data?: TrojanIngestUrlData;
}

interface SaveBannerState {
  readonly kind: 'success' | 'error' | 'info';
  readonly title: string;
  readonly message: string;
  readonly persistedCount?: number;
  readonly persistedKeys?: readonly string[];
  readonly savedAtIso?: string;
}

function formatSavedTimeEs(iso: string | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const CATEGORY_METADATA: Readonly<
  Record<
    ProviderProfileCategory,
    { readonly label: string; readonly icon: React.ComponentType<{ size?: number; className?: string }>; readonly description: string }
  >
> = Object.freeze({
  FINCA_ALQUILER: {
    label: 'Finca / Espacio Singular',
    icon: Building2,
    description: 'Espacios de celebración, masías, pazos y salones independientes con plano de mesas.',
  },
  RESTAURANTE_BODA: {
    label: 'Restaurante para Bodas',
    icon: UtensilsCrossed,
    description: 'Restaurantes con menús de temporada, exclusividad de fecha y salones de banquete.',
  },
  CATERING_BODA: {
    label: 'Catering & Alta Gastronomía',
    icon: UtensilsCrossed,
    description: 'Logística in situ, menús de temporada, intolerancias y ratio 1 camarero/10 pax.',
  },
  MUSICA_DIRECTO: {
    label: 'Música en Directo / Artista',
    icon: Music,
    description: 'Solistas, dúos, mariachi de gala y orquestas con rider acústico e iluminación.',
  },
  FOTOGRAFIA_VIDEO: {
    label: 'Fotografía & Cinematografía',
    icon: Camera,
    description: 'Reportajes integrales Día D, equipo dual de respaldo y entrega en 30-60 días.',
  },
  FLORISTERIA_DECORACION: {
    label: 'Floristería & Arte Floral',
    icon: Flower2,
    description: 'Montajes ceremoniales, ramos de novia, centros de banquete y desmontaje coordinado.',
  },
  WEDDING_PLANNER: {
    label: 'Wedding Planner & Protocolo',
    icon: Sparkles,
    description: 'Dirección integral del Día D, escaleta de timing y coordinación de proveedores.',
  },
  SERVICIOS_COMPLEMENTARIOS: {
    label: 'Animación & Servicios Auxiliares',
    icon: Radio,
    description: 'Sonido, iluminación espectacular, fotomatón, photocall y transporte de invitados.',
  },
});

interface PlatformCapabilityItem {
  readonly platformId: string;
  readonly label: string;
  readonly category: string;
  readonly state: 'conectada' | 'solo_lectura' | 'sin_api_publica';
  readonly actions: readonly string[];
  readonly fallbackPath: string | null;
  readonly reason: string;
}

const PROVIDER_CAPABILITIES: readonly PlatformCapabilityItem[] = Object.freeze([
  {
    platformId: 'google-business',
    label: 'Google Business Profile',
    category: 'Presencia Local & SEO',
    state: 'solo_lectura',
    actions: ['leer_resenas', 'ver_visitas'],
    fallbackPath: 'Actualización de horarios y fotos mediante Google Business Console',
    reason:
      'Google My Business API v4 requiere cuenta verificada y cuota aprobada. Acceso de solo lectura para métricas y reputación.',
  },
  {
    platformId: 'bodas-net',
    label: 'Bodas.net / WeddingWire',
    category: 'Directorio Publicitario',
    state: 'sin_api_publica',
    actions: ['exportar_lead_csv', 'paridad_380_campos'],
    fallbackPath:
      'Sincronización bidireccional mediante importador CSV / iCal de EAR OS sin cuotas abusivas (1.500€-6.000€/año)',
    reason:
      'Bodas.net no expone API pública de escritura ni gestión transaccional. Opera como jardín publicitario cerrado.',
  },
  {
    platformId: 'instagram',
    label: 'Instagram Professional',
    category: 'Portfolio Multimedia',
    state: 'solo_lectura',
    actions: ['leer_metricas', 'sincronizar_portfolio'],
    fallbackPath:
      'Publicación manual vía Meta Business Suite · Sincronización de feed vía Graph API',
    reason:
      'Instagram Graph API permite lectura de catálogo y métricas con cuenta profesional de creador o empresa.',
  },
  {
    platformId: 'whatsapp',
    label: 'WhatsApp Business API & Concierge',
    category: 'Conversacional Autónomo',
    state: 'conectada',
    actions: ['cualificar_lead', 'consultar_agenda', 'despachar_dossier'],
    fallbackPath: null,
    reason:
      'Conexión activa mediante webhook oficial n8n y arnés de gobernanza con escalado HITL obligatorio (5% al 90%).',
  },
  {
    platformId: 'webhooks',
    label: 'Webhooks Salientes & n8n Automation',
    category: 'Infraestructura Transaccional',
    state: 'conectada',
    actions: ['disparar_presupuesto', 'notificar_deposito', 'sincronizar_ical'],
    fallbackPath: null,
    reason:
      'Endpoints seguros con firma HMAC SHA-256 para eventos de reserva, depósitos Reserva Garantizada y entrega multimedia.',
  },
]);

export function ProviderUniversalCockpit({
  initialSlug = 'eduardo-martinez',
  initialBusinessName = 'Asador Tradicional de Gala en Derio (Txorierri)',
  initialCategory = 'FINCA_ALQUILER',
  initialTier = 'CLAIMED_PRO',
  initialValues = {},
}: ProviderUniversalCockpitProps) {
  const [activeTab, setActiveTab] = useState<
    | 'cockpit'
    | 'embudo'
    | 'multimedia'
    | 'reputacion'
    | 'wallet_roi'
    | 'campos'
    | 'seating'
    | 'agenda'
    | 'capacidades'
  >('embudo');
  const [selectedCategory, setSelectedCategory] = useState<ProviderProfileCategory>(initialCategory);
  const [savedCategory, setSavedCategory] = useState<ProviderProfileCategory>(initialCategory);
  const savedCategoryRef = useRef<ProviderProfileCategory>(initialCategory);
  const [providerSlug, setProviderSlug] = useState<string>(initialSlug);
  const [businessName, setBusinessName] = useState<string>(initialBusinessName);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isDossierView, setIsDossierView] = useState(false);
  const [membershipTier] = useState<string>(initialTier);

  // Catálogo SSOT de campos tipados
  const catalogKey = useMemo(() => mapTrojanCategoryToCatalog(selectedCategory), [selectedCategory]);
  const fieldSet = useMemo(() => buildProviderFieldSet(catalogKey), [catalogKey]);
  const groupedFields = useMemo(() => groupProviderFields(fieldSet), [fieldSet]);

  // Estado del editor de campos
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [initialSnapshot, setInitialSnapshot] = useState<Record<string, string>>(initialValues);
  const [touchedKeys, setTouchedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [activeGroupId, setActiveGroupId] = useState<string>(groupedFields[0]?.group.id ?? 'identidad');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<SaveBannerState | null>(null);
  const saveBannerTimerRef = useRef<number | null>(null);

  // Auto-dismiss del Toast flotante: el éxito y la info se cierran solos a los
  // 6 s (los errores permanecen hasta que el proveedor los descarta).
  useEffect(() => {
    if (saveBanner === null) return;
    if (saveBanner.kind === 'error') return;
    if (saveBannerTimerRef.current !== null) window.clearTimeout(saveBannerTimerRef.current);
    saveBannerTimerRef.current = window.setTimeout(() => {
      setSaveBanner(null);
      saveBannerTimerRef.current = null;
    }, 6000);
    return () => {
      if (saveBannerTimerRef.current !== null) window.clearTimeout(saveBannerTimerRef.current);
    };
  }, [saveBanner]);

  // Estado del panel «Importar Escaparate Bodas.net por URL»
  const [importUrl, setImportUrl] = useState<string>('');
  const [isImportingUrl, setIsImportingUrl] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importedPreview, setImportedPreview] = useState<TrojanIngestUrlData | null>(null);

  // Presets de Seating Planner para Eduardo Martínez
  const [seatingPreset, setSeatingPreset] = useState<{
    readonly key: 'ezkertza' | 'otzarreta' | 'custom';
    readonly name: string;
    readonly pax: number;
    readonly capacity: number;
  }>({
    key: 'otzarreta',
    name: 'Salón Acristalado Otzarreta (Derio)',
    pax: 140,
    capacity: 200,
  });

  // Umbral HITL (Human-in-the-Loop 5% a 90% según AGENTS.md § 2)
  const [hitlThreshold, setHitlThreshold] = useState<number>(25);

  const handleHitlChange = useCallback((threshold: number) => {
    setHitlThreshold(threshold);
    try {
      const payload = JSON.stringify({
        source: 'productoraear.com',
        pathname: '/portal/proveedor',
        action: 'hitl_threshold_update',
        providerSlug,
        hitlThreshold: threshold,
        timestamp: new Date().toISOString(),
      });
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon('/api/concierge/webhook', new Blob([payload], { type: 'application/json' }));
      } else {
        void fetch('/api/concierge/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      /* silencio */
    }
  }, [providerSlug]);

  // Claves modificadas (dirty state):
  //   · Detecta mutaciones desde valor previo a otro valor o limpieza a ""
  //   · Conserva campos que pasan de undefined a "" si fueron tocados explícitamente
  //   · Incluye cualquier campo nuevo (p. ej. importación desde URL)
  const dirtyKeys = useMemo(() => {
    const allKeys = new Set<string>([
      ...Object.keys(values),
      ...Object.keys(initialSnapshot),
      ...touchedKeys,
    ]);
    const dirty: string[] = [];
    for (const key of allKeys) {
      const hadInitial = Object.prototype.hasOwnProperty.call(initialSnapshot, key);
      const initialVal = hadInitial ? (initialSnapshot[key] ?? '') : undefined;
      const hasCurrent = Object.prototype.hasOwnProperty.call(values, key);
      const currentVal = hasCurrent ? values[key] : undefined;

      if (hadInitial) {
        if ((currentVal ?? '') !== (initialVal ?? '')) {
          dirty.push(key);
        }
      } else if ((currentVal !== undefined && currentVal !== '') || touchedKeys.has(key)) {
        dirty.push(key);
      }
    }
    return dirty;
  }, [values, initialSnapshot, touchedKeys]);

  const isCategoryDirty =
    selectedCategory !== savedCategory || selectedCategory !== savedCategoryRef.current;
  const hasUnsavedChanges = dirtyKeys.length > 0 || isCategoryDirty;

  const handleFieldChange = useCallback((fieldKey: string, nextValue: string) => {
    setValues((prev) => ({ ...prev, [fieldKey]: nextValue }));
    setTouchedKeys((prev) => {
      if (prev.has(fieldKey)) return prev;
      const next = new Set(prev);
      next.add(fieldKey);
      return next;
    });
    setSaveBanner(null);
  }, []);

  const handleCategoryChange = useCallback(
    async (nextCategory: ProviderProfileCategory) => {
      setSelectedCategory(nextCategory);
      setSaveBanner(null);

      const nextCatalogKey = mapTrojanCategoryToCatalog(nextCategory);
      const nextGroups = groupProviderFields(buildProviderFieldSet(nextCatalogKey));
      setActiveGroupId((prevGroupId) =>
        nextGroups.some((g) => g.group.id === prevGroupId)
          ? prevGroupId
          : (nextGroups[0]?.group.id ?? 'identidad'),
      );

      // Hidrata valores persistidos de la nueva categoría sin pisar ediciones locales
      try {
        const snapshot = await loadPortalProviderProfileAction(providerSlug, nextCategory);
        if (Object.keys(snapshot.values).length > 0) {
          setInitialSnapshot((prev) => ({ ...snapshot.values, ...prev }));
          setValues((prev) => ({ ...snapshot.values, ...prev }));
        }
      } catch {
        // Si la BD local no responde o no tiene registros, mantenemos el estado local limpio
      }
    },
    [providerSlug],
  );

  const handleSaveFields = useCallback(async () => {
    if (!hasUnsavedChanges || isSaving) return;
    setIsSaving(true);
    setSaveBanner(null);

    const payloadToSave: Record<string, string> = {};
    for (const key of dirtyKeys) {
      payloadToSave[key] = values[key] ?? '';
    }

    // Si cambió la categoría, incluimos los campos válidos no vacíos de la
    // nueva categoría para sincronizar su metadato `category` en PostgreSQL sin perder datos.
    if (isCategoryDirty) {
      const validKeys = new Set(fieldSet.map((def) => def.key));
      for (const [key, val] of Object.entries(values)) {
        if (validKeys.has(key) && val.trim().length > 0 && !(key in payloadToSave)) {
          payloadToSave[key] = val;
        }
      }
    }

    try {
      const result = await savePortalProviderProfileAction(
        providerSlug,
        selectedCategory,
        payloadToSave,
      );

      setInitialSnapshot((prev) => {
        const nextSnapshot: Record<string, string> = { ...prev };
        for (const [key, rawVal] of Object.entries(payloadToSave)) {
          if (rawVal.trim().length > 0) {
            nextSnapshot[key] = rawVal;
          } else {
            delete nextSnapshot[key];
          }
        }
        return nextSnapshot;
      });
      setTouchedKeys(new Set());
      savedCategoryRef.current = selectedCategory;
      setSavedCategory(selectedCategory);

      const persistedCount = result.persistedKeys.length;
      const clearedSuffix =
        result.clearedKeys.length > 0 ? `, ${result.clearedKeys.length} limpiados` : '';
      setSaveBanner({
        kind: 'success',
        title: 'Ficha guardada en PostgreSQL 16',
        message: `${persistedCount} ${persistedCount === 1 ? 'campo persistido' : 'campos persistidos'} (${result.written} escritos${clearedSuffix}) · ${result.filled}/${result.total} campos completos en catálogo.`,
        persistedCount,
        persistedKeys: result.persistedKeys,
        savedAtIso: result.savedAtIso,
      });
    } catch (err: unknown) {
      setSaveBanner({
        kind: 'error',
        title: 'Error al guardar en PostgreSQL',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudieron persistir los cambios en la base de datos.',
        savedAtIso: new Date().toISOString(),
      });
    } finally {
      setIsSaving(false);
    }
  }, [dirtyKeys, fieldSet, hasUnsavedChanges, isCategoryDirty, isSaving, providerSlug, selectedCategory, values]);

  const handleImportFromUrl = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmedUrl = importUrl.trim();
      if (trimmedUrl.length === 0 || isImportingUrl) return;

      if (!/^https?:\/\//i.test(trimmedUrl)) {
        setImportError('Introduce una URL válida que empiece por https:// (p. ej. https://www.bodas.net/...).');
        return;
      }

      setIsImportingUrl(true);
      setImportError(null);
      setSaveBanner(null);

      try {
        const response = await fetch('/api/trojan/ingest-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmedUrl }),
        });

        const payload = (await response.json()) as TrojanIngestUrlResponse;
        if (!response.ok || !payload.success || !payload.data) {
          const message =
            payload.error ||
            `Error HTTP ${response.status} al importar el escaparate desde la URL.`;
          setImportError(message);
          setSaveBanner({
            kind: 'error',
            title: 'Error en importación de escaparate',
            message,
            savedAtIso: new Date().toISOString(),
          });
          return;
        }

        const imported = payload.data;
        const parsedCategory = ProviderProfileCategoryEnum.safeParse(imported.category);
        const nextCategory: ProviderProfileCategory = parsedCategory.success
          ? parsedCategory.data
          : selectedCategory;

        const incomingFields: Record<string, string> = { ...(imported.fieldValues ?? {}) };
        const incomingKeys = Object.keys(incomingFields);
        const isNewProviderSlug =
          Boolean(imported.providerSlug) && imported.providerSlug !== providerSlug;

        if (imported.providerSlug) {
          setProviderSlug(imported.providerSlug);
        }
        if (imported.businessName) {
          setBusinessName(imported.businessName);
        }
        setSelectedCategory(nextCategory);

        const nextCatalogKey = mapTrojanCategoryToCatalog(nextCategory);
        const nextGroups = groupProviderFields(buildProviderFieldSet(nextCatalogKey));
        setActiveGroupId((prevGroupId) =>
          nextGroups.some((g) => g.group.id === prevGroupId)
            ? prevGroupId
            : (nextGroups[0]?.group.id ?? 'identidad'),
        );

        if (isNewProviderSlug) {
          setInitialSnapshot({});
          setValues(incomingFields);
        } else {
          setValues((prev) => ({ ...prev, ...incomingFields }));
        }

        setTouchedKeys((prev) => {
          const next = new Set(prev);
          for (const key of incomingKeys) {
            next.add(key);
          }
          return next;
        });

        setImportedPreview(imported);
        setSaveBanner({
          kind: 'info',
          title: 'Escaparate Bodas.net importado — Listo para guardar en PostgreSQL',
          message: `Se han cargado "${imported.businessName}" (${CATEGORY_METADATA[nextCategory].label}), ${incomingKeys.length} campos taxonómicos y ${imported.galleryUrls.length} fotografías. Pulsa «Guardar en PostgreSQL» para persistir la ficha.`,
          persistedCount: incomingKeys.length,
          persistedKeys: incomingKeys,
          savedAtIso: new Date().toISOString(),
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo conectar con /api/trojan/ingest-url.';
        setImportError(message);
        setSaveBanner({
          kind: 'error',
          title: 'Fallo de red al importar escaparate',
          message,
          savedAtIso: new Date().toISOString(),
        });
      } finally {
        setIsImportingUrl(false);
      }
    },
    [importUrl, isImportingUrl, providerSlug, selectedCategory],
  );

  const handleRemovePreviewPhoto = useCallback(
    (indexToRemove: number) => {
      setImportedPreview((prev) => {
        if (!prev) return prev;
        const nextGallery = prev.galleryUrls.filter((_, idx) => idx !== indexToRemove);
        handleFieldChange('media.galeria_urls', nextGallery.join('\n'));
        handleFieldChange('media.fotos_count', nextGallery.length > 0 ? String(nextGallery.length) : '');
        return {
          ...prev,
          galleryUrls: nextGallery,
        };
      });
    },
    [handleFieldChange],
  );

  // Filtrado de campos por texto de búsqueda
  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length === 0) return groupedFields;
    return groupedFields
      .map(({ group, fields }) => ({
        group,
        fields: fields.filter(
          (field) =>
            field.label.toLowerCase().includes(q) ||
            field.key.toLowerCase().includes(q) ||
            (field.hint && field.hint.toLowerCase().includes(q)),
        ),
      }))
      .filter(({ fields }) => fields.length > 0);
  }, [groupedFields, searchQuery]);

  const activeGroup = useMemo(
    () => groupedFields.find((g) => g.group.id === activeGroupId) ?? groupedFields[0],
    [groupedFields, activeGroupId],
  );

  const whatsappHref = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
    `Hola Centralita EAR OS, solicito soporte técnico sobre mi Centro de Mando Soberano (${businessName}).`,
  )}`;

  const iCalUrl = `/api/calendar/proveedor/${providerSlug}/ical`;

  const dossierData: ProviderDossierData = useMemo(() => {
    const parsedTarifa = Number(values.tarifaBaseEur || values.precioDesde);
    return {
      nombreComercial: businessName,
      categoria: CATEGORY_METADATA[selectedCategory].label,
      cifNif: values.cifNif || values.nif || 'En verificación documental',
      provincia: values.provincia || 'Bizkaia',
      municipioBase: values.municipio || 'Derio',
      tarifaDesdeEur: Number.isFinite(parsedTarifa) && parsedTarifa > 0 ? parsedTarifa : DEPOSITO_STRIPE_EUR,
      seguroResponsabilidadCivil: values.seguroRc || 'Póliza RC activa · Cobertura EAR OS',
      potenciaAcusticaHomologadaDb: 75,
      descripcionServicio: CATEGORY_METADATA[selectedCategory].description,
      repertorioEquipamiento: [
        `${fieldSet.length} campos taxonómicos verificados`,
        'Agenda iCal RFC 5545 anti-overbooking',
        `Depósito Reserva Garantizada ${DEPOSITO_STRIPE_EUR.toFixed(2)} €`,
        'Canal oficial Centralita EAR OS',
      ],
      contactoTelefono: CENTRALITA_EAR_OS,
      fechaEmisionIso: new Date().toISOString(),
      hashVerificacionSha256: `ear-os-${providerSlug}-${selectedCategory.toLowerCase()}`,
    };
  }, [businessName, selectedCategory, values, fieldSet.length, providerSlug]);

  const isVenueOrCatering =
    selectedCategory === 'FINCA_ALQUILER' ||
    selectedCategory === 'RESTAURANTE_BODA' ||
    selectedCategory === 'CATERING_BODA';

  if (isDossierView) {
    return (
      <ProviderDossierPrintable
        data={dossierData}
        onBack={() => setIsDossierView(false)}
      />
    );
  }

  return (
    <div className="w-full max-w-full overflow-x-hidden min-h-screen bg-[#080807] text-white selection:bg-[#FFEEC8] selection:text-black">
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-8 pb-32 space-y-8">

        {/* 1. CABECERA INSTITUCIONAL S-CLASS */}
        <header className="rounded-3xl border border-white/10 bg-[#07070a]/90 p-6 md:p-8 backdrop-blur-2xl shadow-2xl space-y-6 [contain:layout_paint_style]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 rounded-full text-[#FFEEC8] text-[10px] font-mono uppercase tracking-[0.2em] font-bold">
                <Sparkles size={12} className="text-[#FFEEC8]" />
                TRASLADO SOBERANO DE ESCAPARATE · CENTRO DE MANDO SOBERANO
              </div>
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight text-white font-syne">
                {businessName}
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl leading-relaxed">
                Paridad taxonómica de 380 campos tipados Zod, Seating Planner Pulpetti integrado, agenda iCal anti-overbooking y 0% de comisión en mediación directa.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-mono">
                <span className="h-2 w-2 rounded-full bg-[#57d99a] animate-pulse" />
                <span className="text-zinc-400">Nivel:</span>
                <span className="text-[#FFEEC8] font-bold uppercase">{membershipTier}</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDossierView(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/15 text-xs font-mono uppercase tracking-wider transition-all cursor-pointer"
              >
                <Printer size={14} className="text-[#FFEEC8]" />
                <span>Dossier A4</span>
              </button>
              <button
                type="button"
                onClick={() => setIsOnboardingOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-[#FFEEC8]/20 hover:from-amber-500/30 hover:to-[#FFEEC8]/30 text-[#FFEEC8] border border-[#FFEEC8]/40 text-xs font-mono uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(236,182,19,0.15)]"
              >
                <UserPlus size={14} />
                <span>Traslado Soberano (1-Clic)</span>
              </button>
              <SovereignWhatsAppButton
                url={whatsappHref}
                category="Soporte Centro de Mando Proveedores"
                providerName={businessName}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 text-xs font-mono uppercase tracking-wider transition-all"
              >
                <PhoneCall size={14} className="text-[#FFEEC8]" />
                <span>Centralita {CENTRALITA_EAR_OS}</span>
              </SovereignWhatsAppButton>
              <Link
                href={`/proveedores/${providerSlug}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFEEC8] hover:bg-[#ffd24d] text-black font-bold text-xs font-mono uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(236,182,19,0.3)]"
              >
                <span>Ficha Pública</span>
                <ExternalLink size={13} />
              </Link>
            </div>
          </div>

          {/* PANEL: IMPORTAR ESCAPARATE BODAS.NET POR URL */}
          <div className="border-t border-white/10 pt-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe size={15} className="text-[#FFEEC8]" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
                  Importar Escaparate Bodas.net por URL
                </span>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                Ingesta directa en la ficha de 380 campos + galería multimedia lista para guardar
              </span>
            </div>

            <form
              onSubmit={handleImportFromUrl}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <div className="relative flex-1">
                <Globe size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="url"
                  value={importUrl}
                  onChange={(e) => {
                    setImportUrl(e.target.value);
                    if (importError) setImportError(null);
                  }}
                  placeholder="https://www.bodas.net/..."
                  aria-label="URL del escaparate en Bodas.net"
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-black/70 border border-white/15 text-xs text-white placeholder:text-zinc-500 font-mono focus:outline-none focus:border-[#FFEEC8]"
                />
              </div>
              <button
                type="submit"
                disabled={isImportingUrl || importUrl.trim().length === 0}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFEEC8] hover:bg-[#ffd24d] text-black font-bold text-xs font-mono uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                {isImportingUrl ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>{isImportingUrl ? 'Ingiriendo escaparate...' : 'Ingerir y Clonar Escaparate'}</span>
              </button>
            </form>

            {importError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E5412D]/40 bg-[#E5412D]/10 text-xs font-mono text-[#E5412D]"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{importError}</span>
              </div>
            )}

            {importedPreview && (
              <div className="rounded-2xl border border-[#FFEEC8]/40 bg-black/70 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#57d99a]/15 border border-[#57d99a]/40 text-[#57d99a] text-[10px] font-mono font-bold uppercase">
                        <CheckCircle2 size={11} />
                        Ficha Extraída · Lista para Guardar
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 text-[#FFEEC8] text-[10px] font-mono font-bold uppercase">
                        {CATEGORY_METADATA[selectedCategory].label}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-300 text-[10px] font-mono">
                        {Object.keys(importedPreview.fieldValues ?? {}).length} campos cargados
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-white font-syne uppercase">
                      {importedPreview.businessName}
                    </h2>
                    {importedPreview.description && (
                      <p className="text-xs text-zinc-300 leading-relaxed line-clamp-3 max-w-3xl">
                        {importedPreview.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleSaveFields()}
                      disabled={!hasUnsavedChanges || isSaving}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFEEC8] hover:bg-[#ffd24d] text-black font-bold text-xs font-mono uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {isSaving ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
                      <span>{isSaving ? 'Guardando...' : 'Guardar en PostgreSQL'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('campos')}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-200 text-xs font-mono uppercase tracking-wider transition-all"
                    >
                      <Layers size={13} className="text-[#FFEEC8]" />
                      <span>Revisar Campos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportedPreview(null)}
                      aria-label="Cerrar vista previa de importación"
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-400 hover:text-white transition-all"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Metadatos clave extraídos */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  {(importedPreview.metadata.city || importedPreview.metadata.address) && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
                      <MapPin size={12} className="text-[#FFEEC8]" />
                      {[importedPreview.metadata.city, importedPreview.metadata.address]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                  {importedPreview.capacityMax !== null && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
                      <Users size={12} className="text-[#FFEEC8]" />
                      Hasta {importedPreview.capacityMax} pax
                    </span>
                  )}
                  {importedPreview.metadata.priceRange && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
                      <DollarSign size={12} className="text-[#57d99a]" />
                      {importedPreview.metadata.priceRange}
                    </span>
                  )}
                  {importedPreview.metadata.ratingValue !== null && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
                      <Star size={12} className="text-[#FFEEC8]" />
                      {importedPreview.metadata.ratingValue.toFixed(1)}
                      {importedPreview.metadata.reviewCount !== null
                        ? ` (${importedPreview.metadata.reviewCount} opiniones)`
                        : ''}
                    </span>
                  )}
                  {importedPreview.metadata.maskedPhone && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
                      <PhoneCall size={12} className="text-[#FFEEC8]" />
                      {importedPreview.metadata.maskedPhone}
                    </span>
                  )}
                  {typeof importedPreview.metadata.latitude === 'number' &&
                    typeof importedPreview.metadata.longitude === 'number' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300">
                        <Globe size={12} className="text-[#57d99a]" />
                        {importedPreview.metadata.latitude.toFixed(4)}, {importedPreview.metadata.longitude.toFixed(4)}
                      </span>
                    )}
                  {importedPreview.metadata.sourceUrl && (
                    <a
                      href={importedPreview.metadata.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[#FFEEC8] transition-colors"
                    >
                      <ExternalLink size={12} />
                      <span>Ver origen</span>
                    </a>
                  )}
                </div>

                {/* Vista previa de galería de fotos */}
                {importedPreview.galleryUrls.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <ImageIcon size={12} className="text-[#FFEEC8]" />
                        Galería Extraída ({importedPreview.galleryUrls.length} imágenes)
                      </span>
                      {importedPreview.galleryUrls.length > 6 && (
                        <span className="text-[#FFEEC8]">
                          +{importedPreview.galleryUrls.length - 6} fotos adicionales
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                      {importedPreview.galleryUrls.slice(0, 6).map((photoUrl, idx) => (
                        <div
                          key={`${photoUrl}-${idx}`}
                          className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-white/10 bg-zinc-950"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photoUrl}
                            alt={`${importedPreview.businessName} - foto ${idx + 1}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemovePreviewPhoto(idx)}
                            aria-label={`Quitar foto ${idx + 1} de la galería`}
                            className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/80 text-zinc-200 hover:bg-[#E5412D] hover:text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all"
                          >
                            <X size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SELECTOR DE LAS 8 CATEGORÍAS DEL TRASLADO SOBERANO */}
          <div className="border-t border-white/10 pt-6 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-zinc-400 uppercase tracking-wider">
              <span>Gremio y Especialidad (8 Categorías de Catálogo)</span>
              <span className="text-[#FFEEC8] font-bold">380 Campos Tipados</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {(Object.keys(CATEGORY_METADATA) as ProviderProfileCategory[]).map((catKey) => {
                const meta = CATEGORY_METADATA[catKey];
                const IconComponent = meta.icon;
                const isSelected = selectedCategory === catKey;
                return (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => {
                      void handleCategoryChange(catKey);
                    }}
                    className={`flex flex-col items-center justify-center text-center p-2.5 rounded-xl border text-xs font-mono transition-all ${
                      isSelected
                        ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-white shadow-[0_0_15px_rgba(236,182,19,0.2)]'
                        : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <IconComponent size={16} className={isSelected ? 'text-[#FFEEC8]' : 'text-zinc-500'} />
                    <span className="mt-1 text-[10px] uppercase font-bold tracking-tight line-clamp-1">
                      {meta.label.split('/')[0].trim()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* TOAST FLOTANTE DE CONFIRMACIÓN (micro-animación + auto-dismiss 6 s) */}
        <style>{`
          @keyframes earToastIn {
            from { opacity: 0; transform: translateY(-14px) scale(0.97); }
            to   { opacity: 1; transform: translateY(0) scale(1); }
          }
          @keyframes earToastBar {
            from { width: 100%; }
            to   { width: 0%; }
          }
        `}</style>
        {saveBanner && (
          <div
            role={saveBanner.kind === 'error' ? 'alert' : 'status'}
            aria-live={saveBanner.kind === 'error' ? 'assertive' : 'polite'}
            data-testid="portal-save-banner"
            className="fixed top-4 right-4 z-[110] w-[min(92vw,420px)] overflow-hidden rounded-2xl border backdrop-blur-2xl shadow-2xl"
            style={{
              animation: 'earToastIn 0.32s cubic-bezier(0.16, 1, 0.3, 1)',
              borderColor:
                saveBanner.kind === 'success'
                  ? 'rgba(87,217,154,0.5)'
                  : saveBanner.kind === 'info'
                  ? 'rgba(236,182,19,0.5)'
                  : 'rgba(255,43,68,0.5)',
              background:
                saveBanner.kind === 'error' ? 'rgba(20,7,10,0.95)' : 'rgba(7,7,10,0.95)',
              boxShadow:
                saveBanner.kind === 'success'
                  ? '0 0 25px rgba(87,217,154,0.12)'
                  : saveBanner.kind === 'info'
                  ? '0 0 25px rgba(236,182,19,0.12)'
                  : '0 0 25px rgba(255,43,68,0.15)',
            }}
          >
            <div className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-xl border shrink-0 ${
                      saveBanner.kind === 'success'
                        ? 'bg-[#57d99a]/15 border-[#57d99a]/40 text-[#57d99a]'
                        : saveBanner.kind === 'info'
                        ? 'bg-[#FFEEC8]/15 border-[#FFEEC8]/40 text-[#FFEEC8]'
                        : 'bg-[#E5412D]/15 border-[#E5412D]/40 text-[#E5412D]'
                    }`}
                  >
                    {saveBanner.kind === 'error' ? (
                      <AlertCircle size={18} />
                    ) : saveBanner.kind === 'info' ? (
                      <Sparkles size={18} />
                    ) : (
                      <CheckCircle2 size={18} />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs sm:text-sm font-mono font-bold uppercase tracking-wider ${
                          saveBanner.kind === 'success'
                            ? 'text-[#57d99a]'
                            : saveBanner.kind === 'info'
                            ? 'text-[#FFEEC8]'
                            : 'text-[#E5412D]'
                        }`}
                      >
                        {saveBanner.title}
                      </span>
                      {formatSavedTimeEs(saveBanner.savedAtIso) && (
                        <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-zinc-300">
                          {formatSavedTimeEs(saveBanner.savedAtIso)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-zinc-200 leading-relaxed">
                      {saveBanner.message}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSaveBanner(null)}
                  aria-label="Cerrar notificación"
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors shrink-0"
                >
                  <X size={14} />
                </button>
              </div>

              {saveBanner.persistedKeys && saveBanner.persistedKeys.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                  <span className="text-[10px] font-mono uppercase text-zinc-400 mr-1">
                    Claves:
                  </span>
                  {saveBanner.persistedKeys.slice(0, 5).map((key) => (
                    <span
                      key={key}
                      className="px-2 py-0.5 rounded-md bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] text-[10px] font-mono"
                    >
                      {key}
                    </span>
                  ))}
                  {saveBanner.persistedKeys.length > 5 && (
                    <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-zinc-200 text-[10px] font-mono font-bold">
                      +{saveBanner.persistedKeys.length - 5} más
                    </span>
                  )}
                </div>
              )}
            </div>

            {saveBanner.kind !== 'error' && (
              <div
                aria-hidden="true"
                className="h-0.5"
                style={{
                  animation: 'earToastBar 6s linear forwards',
                  background:
                    saveBanner.kind === 'success'
                      ? 'linear-gradient(90deg, #57d99a, #2f8f63)'
                      : 'linear-gradient(90deg, #FFEEC8, #f7cb45)',
                }}
              />
            )}
          </div>
        )}

        {/* 1.1 DESLIZADOR HITL (HUMAN-IN-THE-LOOP · DOCTRINA 5% a 90% AGENTS.MD § 2) */}
        <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 p-4 md:p-5 backdrop-blur-2xl space-y-3 shadow-xl [contain:layout_paint_style]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`h-3 w-3 rounded-full ${
                  hitlThreshold <= 10
                    ? 'bg-red-500 shadow-[0_0_10px_#ef4444]'
                    : hitlThreshold <= 30
                    ? 'bg-amber-500 shadow-[0_0_10px_#f59e0b]'
                    : hitlThreshold <= 70
                    ? 'bg-cyan-500 shadow-[0_0_10px_#06b6d4]'
                    : 'bg-emerald-500 shadow-[0_0_10px_#10b981]'
                } animate-pulse`}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-white">
                    Gobernanza Concierge IA · Deslizador HITL
                  </span>
                  <span
                    className={`text-[10px] font-mono font-black px-2 py-0.5 rounded-full ${
                      hitlThreshold <= 10
                        ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                        : hitlThreshold <= 30
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                        : hitlThreshold <= 70
                        ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    }`}
                  >
                    {hitlThreshold}% Automatización / {100 - hitlThreshold}% Supervisión
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Control estricto de autonomía y escalado a Centralita según doctrina constitucional AGENTS.md § 2.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-auto">
              {[5, 25, 60, 90].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleHitlChange(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono uppercase font-bold border transition-all ${
                    hitlThreshold === preset
                      ? 'bg-[#FFEEC8] text-black border-[#FFEEC8] shadow-[0_0_10px_rgba(236,182,19,0.4)]'
                      : 'bg-white/5 text-zinc-400 border-white/10 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <input
              type="range"
              min={5}
              max={90}
              step={1}
              value={hitlThreshold}
              onChange={(e) => handleHitlChange(Number(e.target.value))}
              className="w-full h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-[#FFEEC8]"
            />
            <div className="flex justify-between text-[10px] font-mono text-zinc-500">
              <span>5% · HITL Total (Litigios, B2G &gt;5k€)</span>
              <span>25% · Depósitos Stripe (reserva segura)</span>
              <span>60% · Cotizaciones Express</span>
              <span>90% · FAQ & Disponibilidad</span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-zinc-300 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <span className="text-zinc-400 shrink-0">Política de Despacho:</span>
            <span className="font-semibold text-white text-right">
              {hitlThreshold <= 10
                ? '5% (HITL Total): Intervención humana obligatoria en contratos, cancelaciones y VIMUME.'
                : hitlThreshold <= 30
                ? '25% (Revisión Humana Obligatoria): Depósitos Stripe y logística > 300 km requieren confirmación CEO.'
                : hitlThreshold <= 70
                ? '60% (Semi-Autónomo): Emisión de cotizaciones express y envío de dossiers de catálogo.'
                : '90% (Autónomo Supervisado): Respuestas FAQ, aforos, calendarios y tarifas estándar automáticas.'}
            </span>
          </div>
        </div>

        {/* 2. BARRA DE NAVEGACIÓN PRINCIPAL (PORTAL PROVEEDOR OLEADA 2) */}
        <nav aria-label="Secciones del Centro de Mando" className="p-1.5 bg-[#07070a]/90 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-xl [contain:layout_paint_style]">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('embudo')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'embudo'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Sparkles size={14} />
              <span>Embudo & Leads</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('multimedia')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'multimedia'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Camera size={14} />
              <span>Galería & Vídeo</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reputacion')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'reputacion'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Star size={14} />
              <span>QR & Reseñas</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('wallet_roi')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'wallet_roi'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <DollarSign size={14} />
              <span>Créditos & ROI</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('cockpit')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'cockpit'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Radio size={14} />
              <span>Resumen</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('campos')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-2 relative ${
                activeTab === 'campos'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Layers size={14} />
              <span>Ficha 380 Campos</span>
              {hasUnsavedChanges && (
                <span className="ml-1 px-1.5 py-0.2 bg-[#E5412D] text-white text-[9px] rounded-full font-bold">
                  {dirtyKeys.length > 0 ? dirtyKeys.length : 'CAT'}
                </span>
              )}
            </button>

            {isVenueOrCatering && (
              <button
                type="button"
                onClick={() => setActiveTab('seating')}
                className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'seating'
                    ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <UtensilsCrossed size={14} />
                <span>Seating Pulpetti</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('agenda')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                activeTab === 'agenda'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Calendar size={14} />
              <span>Agenda iCal</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('capacidades')}
              className={`px-3 py-2.5 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                activeTab === 'capacidades'
                  ? 'bg-[#FFEEC8] text-black font-bold shadow-[0_0_20px_rgba(236,182,19,0.35)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <ShieldCheck size={14} />
              <span>Capacidades</span>
            </button>
          </div>
        </nav>

        {/* 3. CONTENIDO SEGÚN PESTAÑA */}

        {(activeTab === 'embudo' ||
          activeTab === 'multimedia' ||
          activeTab === 'reputacion' ||
          activeTab === 'wallet_roi') && (
          <ProviderPortalWave2Tabs providerSlug={providerSlug} mode={activeTab} />
        )}

        {/* TAB 1: COCKPIT / RESUMEN */}
        {activeTab === 'cockpit' && (
          <div className="space-y-6">
            {/* Bento Grid Principal */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

              {/* Tarjeta 1: Paridad 380 Campos */}
              <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-4 [contain:layout_paint_style]">
                <div className="flex items-center justify-between">
                  <div className="p-2 rounded-xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8]">
                    <Layers size={18} />
                  </div>
                  <span className="font-mono text-xs text-[#57d99a] font-bold">100% Taxonómico</span>
                </div>
                <h3 className="text-lg font-bold text-white font-syne uppercase">Ficha Universal</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Absorbe la totalidad de campos requeridos por directorios tradicionales (bodas.net, Zankyou) eliminando la fuga publicitaria.
                </p>
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs font-mono">
                  <span className="text-zinc-500">Campos en catálogo:</span>
                  <span className="text-[#FFEEC8] font-bold">{fieldSet.length} campos</span>
                </div>
              </div>

              {/* Tarjeta 2: Mediación Soberana & Cobro */}
              <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-4 [contain:layout_paint_style]">
                <div className="flex items-center justify-between">
                  <div className="p-2 rounded-xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8]">
                    <DollarSign size={18} />
                  </div>
                  <span className="font-mono text-xs text-[#FFEEC8] font-bold">0% Comisión Pro</span>
                </div>
                <h3 className="text-lg font-bold text-white font-syne uppercase">Garantía Financiera</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Cobro del 100% garantizado antes de iniciar el servicio. Sin comisiones abusivas en planes Pro/Fundadores (neto íntegro para el titular).
                </p>
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs font-mono">
                  <span className="text-zinc-500">Depósito Reserva Garantizada:</span>
                  <span className="text-[#FFEEC8] font-bold">{DEPOSITO_STRIPE_EUR.toFixed(2)} €</span>
                </div>
              </div>

              {/* Tarjeta 3: Agente Autónomo & Handoff HITL */}
              <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-4 [contain:layout_paint_style]">
                <div className="flex items-center justify-between">
                  <div className="p-2 rounded-xl bg-[#57d99a]/10 border border-[#57d99a]/30 text-[#57d99a]">
                    <ShieldCheck size={18} />
                  </div>
                  <span className="font-mono text-xs text-[#57d99a] font-bold">Doctrina 5%–90%</span>
                </div>
                <h3 className="text-lg font-bold text-white font-syne uppercase">Atención y Cierre</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  El agente conversacional resuelve del 5% al 90% de consultas técnicas de aforo y fechas. Cierre contractual estrictamente humano bilateral.
                </p>
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs font-mono">
                  <span className="text-zinc-500">Contacto protegido:</span>
                  <span className="text-[#FFEEC8] font-bold">{CENTRALITA_EAR_OS}</span>
                </div>
              </div>
            </div>

            {/* Banner de Seating Planner para Eduardo Martínez / Venues */}
            {isVenueOrCatering && (
              <div className="rounded-3xl border border-white/10 bg-gradient-to-r from-[#07070a] to-[#141209] backdrop-blur-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 [contain:layout_paint_style]">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-[10px] font-mono text-[#FFEEC8] uppercase font-bold tracking-widest">
                    <UtensilsCrossed size={12} />
                    Integración Pulpetti de Sala & Banquetes
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold font-syne uppercase text-white">
                    Plano de Mesas & Menús de Temporada Activo
                  </h3>
                  <p className="text-xs text-zinc-400 max-w-2xl">
                    Herramienta de distribución métrica espacial para Ezkertza Berria en Derio (Salón Acristalado 200 pax / Finca Completa 350 pax). Mesas de 2 a 12 comensales, gestión de alérgenos y exportación A4 para cocina.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('seating')}
                  className="shrink-0 px-6 py-3 rounded-xl bg-[#FFEEC8] hover:bg-[#ffd24d] text-black font-bold text-xs font-mono uppercase tracking-wider transition-all"
                >
                  Abrir Seating Planner
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: INSPECTOR Y EDITOR 380 CAMPOS */}
        {activeTab === 'campos' && (
          <div className="space-y-6">
            {/* Barra superior de control: búsqueda y guardado */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl [contain:layout_paint_style]">
              <div className="relative flex-1 max-w-md">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar entre los 380 campos..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#FFEEC8] font-mono"
                />
              </div>

              <div className="flex items-center gap-3">
                {hasUnsavedChanges && (
                  <span className="text-xs font-mono text-[#E5412D] font-bold">
                    {dirtyKeys.length > 0
                      ? `${dirtyKeys.length} ${dirtyKeys.length === 1 ? 'campo' : 'campos'} sin guardar`
                      : 'Cambio de categoría pendiente'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleSaveFields()}
                  disabled={!hasUnsavedChanges || isSaving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFEEC8] hover:bg-[#ffd24d] text-black font-bold text-xs font-mono uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isSaving ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
                  <span>{isSaving ? 'Guardando en BD...' : 'Guardar Ficha'}</span>
                </button>
              </div>
            </div>

            {/* Layout dos columnas: navegación por grupos y campos */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

              {/* Columna lateral: Grupos de campos */}
              <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-3 space-y-1 max-h-[70vh] overflow-y-auto [contain:layout_paint_style]">
                <div className="px-3 py-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500 font-bold">
                  Grupos ({filteredGroups.length})
                </div>
                {filteredGroups.map(({ group, fields }) => {
                  const isCurrent = activeGroupId === group.id;
                  const groupDirtyCount = fields.filter((f) => dirtyKeys.includes(f.key)).length;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => setActiveGroupId(group.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs font-mono transition-all ${
                        isCurrent
                          ? 'bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 text-white font-bold'
                          : 'text-zinc-400 hover:bg-white/5 hover:text-white border border-transparent'
                      }`}
                    >
                      <span className="truncate">{group.label}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {groupDirtyCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#E5412D] text-white text-[8px] font-bold">
                            {groupDirtyCount}
                          </span>
                        )}
                        <span className="text-[10px] text-zinc-600">{fields.length}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Columna principal: Lista de campos del grupo activo */}
              <div className="lg:col-span-3 rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-6 max-h-[70vh] overflow-y-auto [contain:layout_paint_style]">
                {activeGroup && (
                  <div className="border-b border-white/10 pb-4 space-y-1">
                    <h3 className="text-lg font-bold text-white font-syne uppercase">
                      {activeGroup.group.label}
                    </h3>
                    <p className="text-xs text-zinc-400 font-mono">
                      {activeGroup.group.description}
                    </p>
                  </div>
                )}

                <div className="space-y-4">
                  {(searchQuery.trim().length > 0
                    ? filteredGroups.flatMap((g) => g.fields)
                    : activeGroup?.fields ?? []
                  ).map((fieldDef) => {
                    const isDirty = dirtyKeys.includes(fieldDef.key);
                    const currentValue = values[fieldDef.key] ?? '';
                    return (
                      <div
                        key={fieldDef.key}
                        className={`p-4 rounded-xl border transition-all ${
                          isDirty
                            ? 'border-[#FFEEC8]/50 bg-[#FFEEC8]/5'
                            : 'border-white/5 bg-black/40 hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 mb-2">
                          <label
                            htmlFor={`field-${fieldDef.key}`}
                            className="text-xs font-mono font-bold text-white uppercase tracking-tight flex items-center gap-2"
                          >
                            <span>{fieldDef.label}</span>
                            {fieldDef.sensitive && (
                              <span title="Dato sensible protegido por Contact-Gate" className="text-[#E5412D]">
                                <Lock size={11} />
                              </span>
                            )}
                            {fieldDef.publicVisible ? (
                              <span title="Visible en ficha pública" className="text-zinc-500">
                                <Eye size={11} />
                              </span>
                            ) : (
                              <span title="Uso interno operativo" className="text-zinc-600">
                                <EyeOff size={11} />
                              </span>
                            )}
                          </label>
                          <span className="font-mono text-[9px] text-zinc-600 truncate">{fieldDef.key}</span>
                        </div>

                        {fieldDef.hint && (
                          <p className="text-[11px] text-zinc-500 mb-2 leading-relaxed">{fieldDef.hint}</p>
                        )}

                        {fieldDef.type === 'boolean' ? (
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                handleFieldChange(
                                  fieldDef.key,
                                  currentValue === 'true' ? 'false' : 'true',
                                )
                              }
                              className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all ${
                                currentValue === 'true'
                                  ? 'bg-[#57d99a] text-black'
                                  : 'bg-white/10 text-zinc-400 hover:text-white'
                              }`}
                            >
                              {currentValue === 'true' ? 'Activado / Sí' : 'Desactivado / No'}
                            </button>
                          </div>
                        ) : fieldDef.type === 'textarea' || fieldDef.type === 'list' ? (
                          <textarea
                            id={`field-${fieldDef.key}`}
                            value={currentValue}
                            onChange={(e) => handleFieldChange(fieldDef.key, e.target.value)}
                            rows={3}
                            placeholder={fieldDef.type === 'list' ? 'Un valor por línea...' : 'Describa el detalle...'}
                            className="w-full p-2.5 rounded-lg bg-black/80 border border-white/10 text-xs text-white placeholder:text-zinc-700 font-mono focus:outline-none focus:border-[#FFEEC8]"
                          />
                        ) : fieldDef.options && fieldDef.options.length > 0 ? (
                          <select
                            id={`field-${fieldDef.key}`}
                            value={currentValue}
                            onChange={(e) => handleFieldChange(fieldDef.key, e.target.value)}
                            className="w-full p-2.5 rounded-lg bg-black/80 border border-white/10 text-xs text-white font-mono focus:outline-none focus:border-[#FFEEC8]"
                          >
                            <option value="">Seleccione una opción...</option>
                            {fieldDef.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id={`field-${fieldDef.key}`}
                            type={fieldDef.type === 'number' || fieldDef.type === 'currency' ? 'number' : 'text'}
                            value={currentValue}
                            onChange={(e) => handleFieldChange(fieldDef.key, e.target.value)}
                            placeholder={fieldDef.label}
                            className="w-full p-2.5 rounded-lg bg-black/80 border border-white/10 text-xs text-white font-mono placeholder:text-zinc-700 focus:outline-none focus:border-[#FFEEC8]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SEATING PLANNER PULPETTI INTEGRADO */}
        {activeTab === 'seating' && (
          <div className="space-y-6">
            {/* Presets para Eduardo Martínez */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl [contain:layout_paint_style]">
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#FFEEC8] font-bold">
                  Presets Canónicos · Eduardo Martínez
                </span>
                <p className="text-xs text-zinc-400">
                  Configuración rápida de aforo para los salones de Ezkertza Berria y Restaurante Otzarreta en Derio (Bizkaia).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSeatingPreset({
                      key: 'ezkertza',
                      name: 'Finca Completa Ezkertza Berria & Otzarreta (Derio)',
                      pax: 280,
                      capacity: 350,
                    })
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono uppercase tracking-wider border transition-all ${
                    seatingPreset.key === 'ezkertza'
                      ? 'border-[#FFEEC8] bg-[#FFEEC8]/20 text-white font-bold'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:text-white'
                  }`}
                >
                  Finca Derio (350 pax)
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSeatingPreset({
                      key: 'otzarreta',
                      name: 'Salón Acristalado Otzarreta (Derio)',
                      pax: 140,
                      capacity: 200,
                    })
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono uppercase tracking-wider border transition-all ${
                    seatingPreset.key === 'otzarreta'
                      ? 'border-[#FFEEC8] bg-[#FFEEC8]/20 text-white font-bold'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:text-white'
                  }`}
                >
                  Salón Derio (200 pax)
                </button>
              </div>
            </div>

            {/* Montaje reactivo del SeatingPlanner */}
            <div className="rounded-3xl border border-white/10 bg-[#080807] p-2 sm:p-4 overflow-hidden [contain:layout_paint_style]">
              <SeatingPlanner
                key={`${seatingPreset.key}-${seatingPreset.pax}`}
                initialPax={seatingPreset.pax}
                initialVenueCapacity={seatingPreset.capacity}
                initialShape="round"
                initialEventName={seatingPreset.name}
                catalogValueEur="190.00"
                depositEur={`${DEPOSITO_STRIPE_EUR.toFixed(2)} €`}
                phoneE164={CENTRALITA_EAR_OS}
              />
            </div>
          </div>
        )}

        {/* TAB 4: AGENDA SOBERANA & BLOQUEO ATÓMICO */}
        {activeTab === 'agenda' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Feed iCal bidireccional */}
              <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-4 [contain:layout_paint_style]">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8]">
                    <Calendar size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white font-syne uppercase">Feed iCal Bidireccional</h3>
                    <p className="text-xs text-zinc-400">Sincronización RFC 5545 con Google Calendar y Apple Calendar</p>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <label className="text-[10px] font-mono uppercase text-zinc-500 tracking-wider">
                    Endpoint de Sincronización Privado:
                  </label>
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-black/80 border border-white/10 font-mono text-xs text-zinc-300">
                    <span className="truncate">{iCalUrl}</span>
                  </div>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  Las fechas bloqueadas en su agenda externa se sincronizan automáticamente evitando overbooking. Cualquier reserva confirmada en EAR OS emite un evento VEVENT con confirmación verificada.
                </p>
              </div>

              {/* Depósito Reserva Garantizada y pago directo transparente */}
              <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-4 [contain:layout_paint_style]">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-[#57d99a]/10 border border-[#57d99a]/30 text-[#57d99a]">
                    <DollarSign size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white font-syne uppercase">Reserva Garantizada & Liquidación</h3>
                    <p className="text-xs text-zinc-400">Gobernanza Financiera Transparente</p>
                  </div>
                </div>

                <div className="space-y-3 pt-2 text-xs font-mono">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/5">
                    <span className="text-zinc-400">Fianza Reserva Garantizada Estándar:</span>
                    <span className="text-[#FFEEC8] font-bold">{DEPOSITO_STRIPE_EUR.toFixed(2)} €</span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/5">
                    <span className="text-zinc-400">Comisión Plan Pro / Fundadores:</span>
                    <span className="text-[#57d99a] font-bold">0% (100% Neto)</span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/5">
                    <span className="text-zinc-400">Split Directorio Gratuito:</span>
                    <span className="text-zinc-300">
                      {Math.round(SPLIT_SOBERANO.artista * 100)}% Proveedor ·{' '}
                      {Math.round(SPLIT_SOBERANO.earOs * 100)}% Plataforma ·{' '}
                      {Math.round(SPLIT_SOBERANO.vimume * 100)}% VIMUME
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Política de Automatización y Handoff Humano */}
            <div className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-4 [contain:layout_paint_style]">
              <h3 className="text-base font-bold text-white font-syne uppercase flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#FFEEC8]" />
                Límites de Automatización Agéntica (WhatsApp & Concierge)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-2">
                <div className="p-3 rounded-xl border border-[#E5412D]/30 bg-[#E5412D]/5 space-y-1">
                  <span className="text-xs font-mono font-bold text-[#E5412D]">5% (HITL Total)</span>
                  <p className="text-[11px] text-zinc-400">Litigios, cancelaciones y contratos B2G &gt; 5.000 €.</p>
                </div>
                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-1">
                  <span className="text-xs font-mono font-bold text-amber-400">25% (Revisión)</span>
                  <p className="text-[11px] text-zinc-400">Fianza Stripe (reserva segura) y logística &gt; 300 km.</p>
                </div>
                <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-1">
                  <span className="text-xs font-mono font-bold text-blue-400">60% (Semi-Autónomo)</span>
                  <p className="text-[11px] text-zinc-400">Cotizaciones express y dossier multimedia a socios Pro.</p>
                </div>
                <div className="p-3 rounded-xl border border-[#57d99a]/30 bg-[#57d99a]/5 space-y-1">
                  <span className="text-xs font-mono font-bold text-[#57d99a]">90% (Supervisado)</span>
                  <p className="text-[11px] text-zinc-400">FAQ de catálogo, aforos, horarios y disponibilidad.</p>
                </div>
                <div className="p-3 rounded-xl border border-zinc-500/30 bg-zinc-500/5 space-y-1">
                  <span className="text-xs font-mono font-bold text-zinc-400">0% (Prohibición)</span>
                  <p className="text-[11px] text-zinc-400">Cierre de contrato sin consentimiento bilateral humano.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: MATRIZ DE CAPACIDADES DE PLATAFORMA */}
        {activeTab === 'capacidades' && (
          <div className="space-y-6">
            <div className="border-b border-white/10 pb-4 space-y-1">
              <h2 className="text-xl font-black font-syne uppercase text-white">
                Matriz de Capacidades de Plataforma (Default-Deny)
              </h2>
              <p className="text-xs text-zinc-400 font-mono">
                Transparencia radical inspirada en Spotify for Artists: si no existe API pública, se declara sin_api_publica. Cero botones simulados.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {PROVIDER_CAPABILITIES.map((cap) => {
                const stateBadge =
                  cap.state === 'conectada'
                    ? { bg: 'bg-[#57d99a]/15 text-[#57d99a] border-[#57d99a]/40', label: 'Conectada (API Activa)' }
                    : cap.state === 'solo_lectura'
                    ? { bg: 'bg-blue-500/15 text-blue-400 border-blue-500/40', label: 'Solo Lectura' }
                    : { bg: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/40', label: 'Sin API Pública' };

                return (
                  <div key={cap.platformId} className="rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl p-6 space-y-4 flex flex-col justify-between [contain:layout_paint_style]">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold tracking-wider">
                          {cap.category}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full border text-[9px] font-mono font-bold uppercase ${stateBadge.bg}`}>
                          {stateBadge.label}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-white font-syne">{cap.label}</h3>

                      <p className="text-xs text-zinc-400 leading-relaxed">{cap.reason}</p>

                      {cap.fallbackPath && (
                        <div className="p-2.5 rounded-xl bg-black/60 border border-white/5 space-y-1">
                          <span className="text-[9px] font-mono uppercase text-[#FFEEC8] font-bold">Vía Operativa:</span>
                          <p className="text-[11px] text-zinc-300 font-mono">{cap.fallbackPath}</p>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/5 space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {cap.actions.map((act) => (
                          <span key={act} className="px-2 py-0.5 rounded bg-white/5 text-[9px] font-mono text-zinc-400">
                            {act}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>

      <TrojanOnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onRegistered={(newSlug, newName, newCategory) => {
          setProviderSlug(newSlug);
          setBusinessName(newName);
          setSelectedCategory(newCategory);
          setSaveBanner({
            kind: 'success',
            title: 'Proveedor registrado en Traslado Soberano',
            message: `Proveedor ${newName} registrado con éxito en modo Traslado Soberano.`,
            savedAtIso: new Date().toISOString(),
          });
        }}
      />
    </div>
  );
}
