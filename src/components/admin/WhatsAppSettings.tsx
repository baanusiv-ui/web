import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  PowerOff,
  RefreshCw,
  Save,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import type { WhatsAppTemplate } from '../../types';

export interface WhatsAppSettingsProps {
  token: string;
  onRefreshAll?: () => Promise<void>;
}

interface SanitizedWhatsAppConfig {
  appId: string;
  hasAppSecret: boolean;
  wabaId: string;
  phoneNumberId: string;
  hasSystemUserToken: boolean;
  hasWebhookVerifyToken: boolean;
  graphApiVersion: string;
  businessDisplayName: string;
  businessNumber: string;
  defaultLanguage: 'ta' | 'en';
  messagingEnabled: boolean;
  paidCampaignsApproved: boolean;
  approvedTemplates: WhatsAppTemplate[];
  tokenExpiresAt: string | null;
  lastTokenCheck: string | null;
  lastPermissionCheck: string | null;
  webhookCallbackPath: string;
}

interface IntegrationHealthSnapshot {
  status: string;
  lastTestedAt: string | null;
  lastError: string | null;
  missingPermissions: string[];
}

export const WhatsAppSettings: React.FC<WhatsAppSettingsProps> = ({
  token,
  onRefreshAll,
}) => {
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [configMeta, setConfigMeta] = useState<SanitizedWhatsAppConfig | null>(null);
  const [health, setHealth] = useState<IntegrationHealthSnapshot | null>(null);

  // Non-secret persisted configuration fields
  const [appId, setAppId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [businessDisplayName, setBusinessDisplayName] = useState('Paanagam Café');
  const [businessNumber, setBusinessNumber] = useState('+91 7871797171');
  const [graphApiVersion, setGraphApiVersion] = useState('v21.0');
  const [defaultLanguage, setDefaultLanguage] = useState<'ta' | 'en'>('ta');
  const [messagingEnabled, setMessagingEnabled] = useState(true);
  const [paidCampaignsApproved, setPaidCampaignsApproved] = useState(false);

  // Write-only secret buffers (never populated from server responses or stored in browser storage)
  const [appSecret, setAppSecret] = useState('');
  const [systemUserToken, setSystemUserToken] = useState('');
  const [webhookVerifyToken, setWebhookVerifyToken] = useState('');
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/whatsapp/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(d.error || 'Unable to load WhatsApp Cloud API status.');
        return;
      }
      const data = (await res.json()) as {
        config?: SanitizedWhatsAppConfig;
        integration?: IntegrationHealthSnapshot | null;
      };
      if (data.config) {
        setConfigMeta(data.config);
        setAppId(data.config.appId || '');
        setWabaId(data.config.wabaId || '');
        setPhoneNumberId(data.config.phoneNumberId || '');
        setBusinessDisplayName(data.config.businessDisplayName || 'Paanagam Café');
        setBusinessNumber(data.config.businessNumber || '+91 7871797171');
        setGraphApiVersion(data.config.graphApiVersion || 'v21.0');
        setDefaultLanguage(data.config.defaultLanguage === 'en' ? 'en' : 'ta');
        setMessagingEnabled(Boolean(data.config.messagingEnabled));
        setPaidCampaignsApproved(Boolean(data.config.paidCampaignsApproved));
      }
      if (data.integration !== undefined) {
        setHealth(data.integration);
      }
    } catch {
      setErrorMsg('Network error loading WhatsApp Cloud API configuration.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const runAction = async (
    endpoint: string,
    label: string,
    method: 'POST' | 'PUT' = 'POST',
    body?: Record<string, unknown>,
  ) => {
    setBusyAction(label);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        status?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || `${label} failed`);
      } else {
        setNotice(`${label}: ${data.message || data.status || 'Completed'}`);
        await loadStatus();
        if (onRefreshAll) await onRefreshAll();
      }
    } catch {
      setErrorMsg(`${label}: Network error while contacting server.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      appId: appId.trim(),
      wabaId: wabaId.trim(),
      phoneNumberId: phoneNumberId.trim(),
      businessDisplayName: businessDisplayName.trim() || 'Paanagam Café',
      businessNumber: businessNumber.trim() || '+91 7871797171',
      graphApiVersion,
      defaultLanguage,
      messagingEnabled,
      paidCampaignsApproved,
    };

    // Only transmit sensitive credentials when explicitly entered by the admin
    if (appSecret.trim().length > 0) {
      payload.appSecret = appSecret.trim();
    }
    if (systemUserToken.trim().length > 0) {
      payload.systemUserToken = systemUserToken.trim();
    }
    if (webhookVerifyToken.trim().length > 0) {
      payload.webhookVerifyToken = webhookVerifyToken.trim();
    }

    await runAction('/api/admin/whatsapp/config', 'Save Configuration', 'PUT', payload);
    setAppSecret('');
    setSystemUserToken('');
    setWebhookVerifyToken('');
    setShowSecretInput(false);
    setShowTokenInput(false);
  };

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${configMeta?.webhookCallbackPath || '/api/webhooks/whatsapp'}`
      : '/api/webhooks/whatsapp';

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe contexts
    }
  };

  const statusLabel = health?.status || 'configuration_required';
  const statusColor =
    statusLabel === 'connected'
      ? 'text-emerald-800'
      : statusLabel === 'error'
        ? 'text-red-700'
        : 'text-amber-800';

  if (loading && !configMeta) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true">
        <div className="h-7 w-72 rounded bg-[#FDF2DE]" />
        <div className="h-20 rounded-xl bg-[#FDF2DE]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="h-14 rounded-lg bg-[#FDF2DE]" />
          <div className="h-14 rounded-lg bg-[#FDF2DE]" />
          <div className="h-14 rounded-lg bg-[#FDF2DE]" />
          <div className="h-14 rounded-lg bg-[#FDF2DE]" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs text-[#302019]">
      {/* Header & Honest Status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[#792509]">
            Official Meta WhatsApp Business Cloud API
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#302019]/75">
            <span className={`inline-flex items-center gap-1 font-mono font-semibold ${statusColor}`}>
              {statusLabel === 'connected' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              {statusLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>Direct Graph API for {businessNumber}</span>
            {health?.lastTestedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Tested {new Date(health.lastTestedAt).toLocaleString()}
                </span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={loadStatus}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-white px-3 py-1.5 font-semibold text-[#792509] hover:bg-[#FDF2DE] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Connection Status</span>
        </button>
      </div>

      {/* Feedback & Missing Permissions */}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {(errorMsg || health?.lastError) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {errorMsg && <p className="font-medium">{errorMsg}</p>}
            {health?.lastError && <p>{health.lastError}</p>}
            {health?.missingPermissions && health.missingPermissions.length > 0 && (
              <p className="font-mono text-[11px]">
                Missing: {health.missingPermissions.join(' · ')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Webhook Callback & Server-Side Secret Summary */}
      <div className="rounded-xl border border-[#792509]/15 bg-[#FDF2DE] p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#792509]">Meta Webhook Callback URL</span>
          <button
            type="button"
            onClick={copyWebhookUrl}
            className="inline-flex items-center gap-1 rounded border border-[#792509]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#792509] hover:bg-[#FFF8EB] whitespace-nowrap shrink-0"
          >
            <Copy className="w-3 h-3" />
            <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
          </button>
        </div>
        <p className="font-mono break-all select-all text-[11px] text-[#302019]">{webhookUrl}</p>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#302019]/75 pt-1 border-t border-[#792509]/10">
          <ShieldCheck className="w-3.5 h-3.5 text-[#792509] shrink-0" />
          <span>App Secret: {configMeta?.hasAppSecret ? 'Stored on server' : 'Not set'}</span>
          <span aria-hidden="true">·</span>
          <span>
            System User Token: {configMeta?.hasSystemUserToken ? 'Stored on server' : 'Not set'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Verify Token: {configMeta?.hasWebhookVerifyToken ? 'Stored on server' : 'Not set'}
          </span>
          {configMeta?.tokenExpiresAt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Expires {new Date(configMeta.tokenExpiresAt).toLocaleDateString()}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Credential Form */}
      <form onSubmit={handleSaveConfig} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="space-y-1">
            <span className="font-semibold text-[#792509]">Meta App ID</span>
            <input
              type="text"
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
              placeholder="e.g. 123456789012345"
              autoComplete="off"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono focus-visible:outline-2 focus-visible:outline-[#C3440C]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#792509]">
              Meta App Secret (HMAC Webhook Verification)
            </span>
            <div className="relative">
              <input
                type={showSecretInput ? 'text' : 'password'}
                value={appSecret}
                onChange={(e) => setAppSecret(e.target.value)}
                placeholder={
                  configMeta?.hasAppSecret
                    ? 'Stored securely on server — enter new value to rotate'
                    : 'Enter Meta App Secret'
                }
                autoComplete="new-password"
                className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] pl-3 pr-9 py-2 font-mono focus-visible:outline-2 focus-visible:outline-[#C3440C]"
              />
              <button
                type="button"
                onClick={() => setShowSecretInput((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#792509]/70 hover:text-[#792509]"
                aria-label={showSecretInput ? 'Hide App Secret input' : 'Show App Secret input'}
              >
                {showSecretInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#792509]">
              WhatsApp Business Account ID (WABA ID)
            </span>
            <input
              type="text"
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="e.g. 109876543210987"
              autoComplete="off"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono focus-visible:outline-2 focus-visible:outline-[#C3440C]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#792509]">Phone Number ID</span>
            <input
              type="text"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="e.g. 102938475610293"
              autoComplete="off"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono focus-visible:outline-2 focus-visible:outline-[#C3440C]"
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-[#792509] inline-flex items-center gap-1">
              <KeyRound className="w-3.5 h-3.5 text-[#C3440C]" />
              <span>System User Access Token (stored server-side only)</span>
            </span>
            <div className="relative">
              <input
                type={showTokenInput ? 'text' : 'password'}
                value={systemUserToken}
                onChange={(e) => setSystemUserToken(e.target.value)}
                placeholder={
                  configMeta?.hasSystemUserToken
                    ? 'Stored securely on server — paste a new token only to replace'
                    : 'Paste long-lived Meta System User Access Token'
                }
                autoComplete="new-password"
                className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] pl-3 pr-9 py-2 font-mono focus-visible:outline-2 focus-visible:outline-[#C3440C]"
              />
              <button
                type="button"
                onClick={() => setShowTokenInput((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#792509]/70 hover:text-[#792509]"
                aria-label={showTokenInput ? 'Hide System Token input' : 'Show System Token input'}
              >
                {showTokenInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#792509]">Business Display Name</span>
            <input
              type="text"
              value={businessDisplayName}
              onChange={(e) => setBusinessDisplayName(e.target.value)}
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 focus-visible:outline-2 focus-visible:outline-[#C3440C]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#792509]">Registered WhatsApp Number</span>
            <input
              type="text"
              value={businessNumber}
              onChange={(e) => setBusinessNumber(e.target.value)}
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono focus-visible:outline-2 focus-visible:outline-[#C3440C]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#792509]">Webhook Verification Token</span>
            <input
              type="password"
              value={webhookVerifyToken}
              onChange={(e) => setWebhookVerifyToken(e.target.value)}
              placeholder={
                configMeta?.hasWebhookVerifyToken
                  ? 'Stored securely on server — enter new token to change'
                  : 'Set custom Meta webhook verify token'
              }
              autoComplete="new-password"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono focus-visible:outline-2 focus-visible:outline-[#C3440C]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-[#792509]">Graph API Version</span>
              <select
                value={graphApiVersion}
                onChange={(e) => setGraphApiVersion(e.target.value)}
                className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
              >
                <option value="v22.0">v22.0</option>
                <option value="v21.0">v21.0</option>
                <option value="v20.0">v20.0</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[#792509]">Default Language</span>
              <select
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as 'ta' | 'en')}
                className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
              >
                <option value="ta">Tamil (தமிழ்)</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>
        </div>

        {/* Toggles */}
        <div className="flex flex-wrap gap-5 pt-1">
          <label className="flex items-center gap-2 font-semibold text-[#792509] cursor-pointer">
            <input
              type="checkbox"
              checked={messagingEnabled}
              onChange={(e) => setMessagingEnabled(e.target.checked)}
              className="accent-[#C3440C]"
            />
            <span>Enable WhatsApp Cloud API Messaging</span>
          </label>

          <label className="flex items-center gap-2 font-medium text-[#792509] cursor-pointer">
            <input
              type="checkbox"
              checked={paidCampaignsApproved}
              onChange={(e) => setPaidCampaignsApproved(e.target.checked)}
              className="accent-[#C3440C]"
            />
            <span>Approve chargeable Marketing Template broadcasts (requires Meta billing)</span>
          </label>
        </div>

        {/* Primary Persistence & Verification Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#792509]/10">
          <button
            type="submit"
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C3440C] px-4 py-2 font-semibold text-white hover:bg-[#792509] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {busyAction === 'Save Configuration' ? 'Saving...' : 'Save Configuration'}
            </span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction('/api/admin/whatsapp/test', 'Test Connection')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#792509] px-4 py-2 font-semibold text-white hover:bg-[#5c1b06] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{busyAction === 'Test Connection' ? 'Testing...' : 'Test Connection'}</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction('/api/admin/whatsapp/verify-number', 'Verify Business Number')}
            className="rounded-lg border border-[#792509]/25 bg-white px-3 py-2 font-semibold text-[#792509] hover:bg-[#FDF2DE] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Verify Business Number
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              runAction('/api/admin/whatsapp/verify-permissions', 'Verify Permissions')
            }
            className="rounded-lg border border-[#792509]/25 bg-white px-3 py-2 font-semibold text-[#792509] hover:bg-[#FDF2DE] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Verify Permissions
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction('/api/admin/whatsapp/verify-token', 'Verify Access Token')}
            className="rounded-lg border border-[#792509]/25 bg-white px-3 py-2 font-semibold text-[#792509] hover:bg-[#FDF2DE] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Verify Access Token
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              runAction('/api/admin/whatsapp/sync-templates', 'Retrieve Approved Templates')
            }
            className="rounded-lg border border-[#792509]/25 bg-white px-3 py-2 font-semibold text-[#792509] hover:bg-[#FDF2DE] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Retrieve Approved Templates
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction('/api/admin/whatsapp/test-webhook', 'Test Webhook')}
            className="rounded-lg border border-[#792509]/25 bg-white px-3 py-2 font-semibold text-[#792509] hover:bg-[#FDF2DE] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Test Webhook
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction('/api/admin/whatsapp/disconnect', 'Disconnect Integration')}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <PowerOff className="w-3.5 h-3.5" />
            <span>Disconnect Integration</span>
          </button>
        </div>
      </form>

      {/* Configured Message Templates Table */}
      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-[#792509]">
            Approved Message Templates ({configMeta?.approvedTemplates?.length || 0})
          </h4>
          {configMeta?.lastPermissionCheck && (
            <span className="font-mono text-[11px] text-[#302019]/65 tabular-nums">
              Permissions checked {new Date(configMeta.lastPermissionCheck).toLocaleDateString()}
            </span>
          )}
        </div>

        {!configMeta?.approvedTemplates || configMeta.approvedTemplates.length === 0 ? (
          <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-5 text-center space-y-2">
            <p className="text-[#302019]/75">
              No WhatsApp templates retrieved yet. Save your WABA ID and click Retrieve Approved
              Templates.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#792509]/15 bg-white">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#FDF2DE] text-[#792509]">
                <tr>
                  <th className="p-2.5">Template Name</th>
                  <th className="p-2.5">Purpose</th>
                  <th className="p-2.5">Category</th>
                  <th className="p-2.5">Language</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#792509]/10">
                {configMeta.approvedTemplates.map((tpl) => (
                  <tr key={`${tpl.name}-${tpl.language}`} className="hover:bg-[#FFF8EB]/60">
                    <td className="p-2.5 font-mono font-semibold text-[#792509]">{tpl.name}</td>
                    <td className="p-2.5">{tpl.purpose || tpl.name}</td>
                    <td className="p-2.5 font-mono">{tpl.category}</td>
                    <td className="p-2.5 font-mono">{tpl.language}</td>
                    <td className="p-2.5 font-mono">{tpl.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default WhatsAppSettings;
