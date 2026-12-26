'use client';

import React, { useCallback, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { CaseStudiesPanel } from './CaseStudiesPanel';
import { TeamSpecialistsPanel } from './TeamSpecialistsPanel';
import { MetricsAuditablePanel } from './MetricsAuditablePanel';
import { NewsletterSubscribersPanel } from './NewsletterSubscribersPanel';
import type { AdminEditorialOverviewSnapshot, EditorialNotice } from './types';

type EditorialTabId = 'cases' | 'team' | 'metrics' | 'newsletter';

interface EditorialCeoConsoleProps {
  initial: AdminEditorialOverviewSnapshot;
}

const TABS: ReadonlyArray<{ id: EditorialTabId; label: string }> = [
  { id: 'cases', label: 'Casos de Éxito' },
  { id: 'team', label: 'Especialistas' },
  { id: 'metrics', label: 'Métricas Auditables' },
  { id: 'newsletter', label: 'Suscriptores Newsletter' },
];

export function EditorialCeoConsole({
  initial,
}: EditorialCeoConsoleProps): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<AdminEditorialOverviewSnapshot>(initial);
  const [activeTab, setActiveTab] = useState<EditorialTabId>('cases');
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<EditorialNotice | null>(null);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/admin/editorial', { cache: 'no-store' });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminEditorialOverviewSnapshot;
        errorCode?: string;
        traceId?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        setNotice({
          kind: 'error',
          text: `No se pudo sincronizar con PostgreSQL (${body.errorCode ?? res.status}) · traceId: ${body.traceId ?? 'n/a'}`,
        });
        return;
      }
      setSnapshot(body.data);
    } finally {
      setRefreshing(false);
    }
  }, []);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFEEC8]/80">
            Consola CEO Editorial · Spector Pro
          </p>
          <h1 className="text-2xl font-semibold text-white mt-1">
            Casos, Especialistas y Métricas Auditables
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Validación estricta Zod v1 en cliente y servidor. Las métricas en modo COMPUTED_DB provienen en vivo de PostgreSQL.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border border-zinc-700 bg-zinc-900 hover:border-[#FFEEC8] text-zinc-100 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Sincronizar BD
        </button>
      </header>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 border text-xs ${
            notice.kind === 'success'
              ? 'bg-emerald-950/50 border-emerald-800/70 text-emerald-200'
              : 'bg-red-950/50 border-red-800/70 text-red-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {notice.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-mono uppercase underline opacity-80 hover:opacity-100"
          >
            Cerrar
          </button>
        </div>
      )}

      <nav
        aria-label="Secciones editoriales"
        className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors ${
                isActive
                  ? 'bg-[#FFEEC8] text-[#080807] border-[#FFEEC8] font-semibold'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-600'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === 'cases' && (
        <CaseStudiesPanel
          items={snapshot.caseStudies}
          onRefresh={handleRefresh}
          onNotice={setNotice}
        />
      )}

      {activeTab === 'team' && (
        <TeamSpecialistsPanel
          items={snapshot.teamMembers}
          onRefresh={handleRefresh}
          onNotice={setNotice}
        />
      )}

      {activeTab === 'metrics' && (
        <MetricsAuditablePanel
          computedDbMetrics={snapshot.computedDbMetrics}
          items={snapshot.metricBindings}
          onRefresh={handleRefresh}
          onNotice={setNotice}
        />
      )}

      {activeTab === 'newsletter' && (
        <NewsletterSubscribersPanel items={snapshot.subscribers} />
      )}
    </div>
  );
}
