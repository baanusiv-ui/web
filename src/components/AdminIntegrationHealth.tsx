import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PowerOff,
  RefreshCw,
  Settings,
  Wrench,
} from 'lucide-react';
import type { IntegrationInfo, UsageCostSummary } from '../types';

interface AdminIntegrationHealthProps {
  token: string;
  integrations: IntegrationInfo[];
  usage?: UsageCostSummary;
  onRefresh: () => Promise<void>;
  onNavigateSettingsSection: (sectionId: string) => void;
}

const SETTINGS_SECTION_MAP: Record<string, string> = {
  paanagam_pos: 'C',
  firebase_spark: 'C',
  meta_whatsapp_cloud: 'D',
  meta_webhook: 'D',
  meta_facebook: 'E',
  meta_instagram: 'E',
  google_business_profile: 'F',
  google_maps: 'F',
  gemini_ai: 'G',
  website_hosting: 'K',
  analytics: 'F',
};

export const AdminIntegrationHealth: React.FC<AdminIntegrationHealthProps> = ({
  token,
  integrations,
  usage,
  onRefresh,
  onNavigateSettingsSection,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const runTest = async (id: string, name: string) => {
    setBusyId(id);
    setNotice('');
    try {
      const res = await fetch(`/api/admin/integrations/${encodeURIComponent(id)}/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = (await res.json()) as { status?: string; message?: string; error?: string };
      setNotice(`${name}: ${d.message || d.error || d.status || 'Checked'}`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const runDisconnect = async (id: string, name: string) => {
    setBusyId(id);
    setNotice('');
    try {
      const res = await fetch(`/api/admin/integrations/${encodeURIComponent(id)}/disconnect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setNotice(d.error || `Unable to disconnect ${name}`);
      } else {
        setNotice(`${name} disconnected cleanly.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const connectedCount = integrations.filter((i) => i.status === 'connected').length;
  const configReqCount = integrations.filter((i) => i.status === 'configuration_required').length;
  const errorCount = integrations.filter((i) => i.status === 'error' || i.status === 'disconnected').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#792509]">
            Integration Health & Service Diagnostics ({integrations.length})
          </h2>
          <p className="text-xs text-[#302019]/75">
            Live verification status for every connected service. Integrations only show “connected” after real server-side verification succeeds.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE]"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh All Statuses
        </button>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#792509]/15 bg-white p-4">
          <p className="text-xs text-[#302019]/65">Connected & Verified</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {connectedCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#792509]/15 bg-white p-4">
          <p className="text-xs text-[#302019]/65">Configuration Required</p>
          <p className="font-mono text-2xl font-bold text-[#C3440C] tabular-nums mt-1">
            {configReqCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#792509]/15 bg-white p-4">
          <p className="text-xs text-[#302019]/65">Errors / Disconnected</p>
          <p className="font-mono text-2xl font-bold text-[#792509] tabular-nums mt-1">
            {errorCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#792509]/15 bg-white p-4">
          <p className="text-xs text-[#302019]/65">Est. Monthly Spend</p>
          <p className="font-mono text-2xl font-bold text-[#792509] tabular-nums mt-1">
            ₹{usage?.estimatedMonthCostInr ?? 0}
          </p>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#792509]/25 bg-[#FDF2DE] px-4 py-3 text-xs font-medium text-[#792509]">
          {notice}
        </div>
      )}

      {/* 11 Services Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {integrations.map((integ) => {
          const isConnected = integ.status === 'connected';
          const isError = integ.status === 'error';
          const sectionId = SETTINGS_SECTION_MAP[integ.id] || 'A';

          return (
            <div
              key={integ.id}
              className="rounded-2xl border border-[#792509]/15 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#792509]">{integ.name}</h3>
                    <p className="text-[11px] font-mono text-[#302019]/60">{integ.id}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-mono font-semibold ${
                      isConnected
                        ? 'text-emerald-700'
                        : isError
                          ? 'text-red-700'
                          : 'text-[#C3440C]'
                    }`}
                  >
                    {isConnected ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {integ.status}
                  </span>
                </div>

                <p className="text-xs text-[#302019]/80 leading-relaxed">{integ.billingNote}</p>

                {integ.lastError && (
                  <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] text-amber-900">
                    {integ.lastError}
                  </p>
                )}

                {integ.missingPermissions.length > 0 && (
                  <p className="text-[11px] text-[#302019]/75">
                    <strong className="text-[#792509]">Missing:</strong>{' '}
                    {integ.missingPermissions.join(', ')}
                  </p>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-[#302019]/60">
                  <span>
                    Last tested:{' '}
                    {integ.lastTestedAt ? new Date(integ.lastTestedAt).toLocaleString() : 'Never'}
                  </span>
                  {integ.lastSyncedAt && (
                    <span>Last sync: {new Date(integ.lastSyncedAt).toLocaleString()}</span>
                  )}
                  <span>Tier: {integ.isFreeTier ? 'Free-Tier Safe' : 'Paid'}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#792509]/10">
                <button
                  type="button"
                  disabled={busyId === integ.id}
                  onClick={() => runTest(integ.id, integ.name)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#C3440C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#792509] disabled:opacity-50"
                >
                  <Wrench className="w-3 h-3" />
                  <span>{busyId === integ.id ? 'Testing...' : 'Test'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateSettingsSection(sectionId)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#792509]/25 px-3 py-1.5 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE]"
                >
                  <Settings className="w-3 h-3" />
                  <span>Configure</span>
                </button>

                {(integ.id === 'meta_whatsapp_cloud' ||
                  integ.id === 'meta_facebook' ||
                  integ.id === 'meta_instagram' ||
                  integ.id === 'paanagam_pos') && (
                  <button
                    type="button"
                    disabled={busyId === integ.id}
                    onClick={() => runDisconnect(integ.id, integ.name)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 ml-auto"
                  >
                    <PowerOff className="w-3 h-3" />
                    <span>Disconnect</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
