import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Upload,
} from 'lucide-react';
import type {
  AdminRole,
  AdminUserRecord,
  SiteSettings,
  UsageCostSummary,
} from '../types';
import { OfficialLogo } from './OfficialLogo';
import { WhatsAppSettings } from './admin/WhatsAppSettings';

interface AdminSettingsModuleProps {
  token: string;
  initialSection?: string;
  onRefreshAll: () => Promise<void>;
}

const SECTIONS = [
  { id: 'A', label: 'A. General Business', keywords: 'name address phone opening hours closure language' },
  { id: 'B', label: 'B. Branding & Appearance', keywords: 'logo color kolam font theme dark light mobile' },
  { id: 'C', label: 'C. POS Integration', keywords: 'pos firebase sqlite mapping sync outlet recovery' },
  { id: 'D', label: 'D. WhatsApp Cloud API', keywords: 'whatsapp meta waba token webhook templates number' },
  { id: 'E', label: 'E. Facebook & Instagram', keywords: 'facebook instagram meta social page publishing' },
  { id: 'F', label: 'F. Google Services', keywords: 'google maps business profile reviews analytics search console' },
  { id: 'G', label: 'G. Gemini AI', keywords: 'gemini model quota fallback chatbot marketing sentiment' },
  { id: 'H', label: 'H. Ordering Rules', keywords: 'ordering takeaway slots min order prep time coupon payment' },
  { id: 'I', label: 'I. Notifications', keywords: 'alerts triggers orders failures quota token backup' },
  { id: 'J', label: 'J. User & Security (RBAC)', keywords: 'users roles owner security passcode session allowlist consent' },
  { id: 'K', label: 'K. Hosting & Domain', keywords: 'domain ssl sitemap robots seo pwa maintenance version' },
  { id: 'L', label: 'L. Backup & Recovery', keywords: 'backup export import encrypted restore audit history recovery' },
  { id: 'M', label: 'M. Free-Tier & Cost Control', keywords: 'cost budget free tier billing spark gemini whatsapp limit' },
];

export const AdminSettingsModule: React.FC<AdminSettingsModuleProps> = ({
  token,
  initialSection = 'A',
  onRefreshAll,
}) => {
  const [activeSection, setActiveSection] = useState(initialSection);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState<SiteSettings | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [history, setHistory] = useState<Array<{ id: string; actor: string; summary: string; created_at: string }>>([]);
  const [envStatus, setEnvStatus] = useState<{
    geminiApiKeyConfigured: boolean;
    googleSignInConfigured: boolean;
    adminPasscodeEnvActive: boolean;
  }>({ geminiApiKeyConfigured: false, googleSignInConfigured: false, adminPasscodeEnvActive: false });
  const [usage, setUsage] = useState<UsageCostSummary | null>(null);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // POS Config State (Section C)
  const [posMode, setPosMode] = useState<'local_sqlite_with_adapter' | 'rest_api' | 'firebase_rest'>('local_sqlite_with_adapter');
  const [posFbId, setPosFbId] = useState('paanagam-pos');
  const [posRestUrl, setPosRestUrl] = useState('');
  const [posApiKey, setPosApiKey] = useState('');

  // Facebook & Instagram State (Section E)
  const [fbPageId, setFbPageId] = useState('');
  const [fbToken, setFbToken] = useState('');
  const [fbPublish, setFbPublish] = useState(false);
  const [igAccountId, setIgAccountId] = useState('');
  const [igToken, setIgToken] = useState('');
  const [igPublish, setIgPublish] = useState(false);

  // RBAC Users & Security State (Section J)
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<AdminRole>('order_manager');
  const [newUserPass, setNewUserPass] = useState('');
  const [rotatePass, setRotatePass] = useState('');
  const [consentRecords, setConsentRecords] = useState<Array<Record<string, unknown>>>([]);

  // Import & Encrypted Backup State (Section L)
  const [importSettingsJson, setImportSettingsJson] = useState('');
  const [encPassphrase, setEncPassphrase] = useState('');
  const [encBundleText, setEncBundleText] = useState('');

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const loadSettingsData = useCallback(async () => {
    const [setRes, usrRes, conRes] = await Promise.all([
      fetch('/api/admin/settings', { headers: { Authorization: `Bearer ${token}` } }),
      fetch('/api/admin/security/users', { headers: { Authorization: `Bearer ${token}` } }),
      fetch('/api/admin/security/consent-records', { headers: { Authorization: `Bearer ${token}` } }),
    ]);

    if (setRes.ok) {
      const d = (await setRes.json()) as {
        settings: SiteSettings;
        history: Array<{ id: string; actor: string; summary: string; created_at: string }>;
        envStatus: typeof envStatus;
        posConfig: {
          mode: 'local_sqlite_with_adapter' | 'rest_api' | 'firebase_rest';
          firebaseProjectId: string;
          restApiUrl: string;
        };
        usage: UsageCostSummary;
      };
      setDraft(d.settings);
      setSavedSnapshot(JSON.stringify(d.settings));
      setHistory(d.history || []);
      setEnvStatus(d.envStatus);
      setUsage(d.usage);
      if (d.posConfig) {
        setPosMode(d.posConfig.mode);
        setPosFbId(d.posConfig.firebaseProjectId || 'paanagam-pos');
        setPosRestUrl(d.posConfig.restApiUrl || '');
      }
    }

    if (usrRes.ok) {
      const ud = (await usrRes.json()) as { users: AdminUserRecord[] };
      setUsers(ud.users || []);
    }
    if (conRes.ok) {
      const cd = (await conRes.json()) as { orderConsents: Array<Record<string, unknown>> };
      setConsentRecords(cd.orderConsents || []);
    }
  }, [token]);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  const isDirty = Boolean(draft && JSON.stringify(draft) !== savedSnapshot);

  const handleSaveSettings = async () => {
    if (!draft) return;
    setSaving(true);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(draft),
      });
      const data = (await res.json()) as { settings?: SiteSettings; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to save settings.');
      } else {
        setNotice('Settings validated, saved, and published.');
        await loadSettingsData();
        await onRefreshAll();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCancelChanges = () => {
    if (!savedSnapshot) return;
    setDraft(JSON.parse(savedSnapshot) as SiteSettings);
    setNotice('Unsaved changes discarded.');
  };

  const handleResetDefaults = async () => {
    setNotice('');
    setErrorMsg('');
    const res = await fetch('/api/admin/settings/reset', {
      method: 'POST',
      headers: authHeaders,
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Unable to reset settings.');
      return;
    }
    setNotice('Settings reset to official Paanagam Café defaults.');
    await loadSettingsData();
    await onRefreshAll();
  };

  const runWaAction = async (
    endpoint: string,
    label: string,
    method: 'POST' | 'PUT' | 'PATCH' = 'POST',
    body?: Record<string, unknown>,
  ) => {
    setNotice('');
    setErrorMsg('');
    const res = await fetch(endpoint, {
      method,
      headers: authHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = (await res.json()) as { message?: string; error?: string; status?: string };
    if (!res.ok) {
      setErrorMsg(d.error || `${label} failed`);
    } else {
      setNotice(`${label}: ${d.message || d.status || 'Completed'}`);
      await loadSettingsData();
      await onRefreshAll();
    }
  };

  const visibleSections = SECTIONS.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return s.label.toLowerCase().includes(q) || s.keywords.includes(q);
  });

  if (!draft) {
    return <p className="text-xs text-[#792509]">Loading settings workspace...</p>;
  }

  return (
    <div className="space-y-5">
      {/* Header + Search + Save/Cancel Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#792509]">Central Configuration & Settings (A – M)</h2>
          <p className="text-xs text-[#302019]/75">
            Searchable, role-protected settings across business profile, WhatsApp Cloud API, POS, Gemini AI, security, and cost guardrails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#792509]/60" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings..."
              className="rounded-lg border border-[#792509]/25 bg-white pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1 rounded-lg border border-[#792509]/25 bg-white px-3 py-1.5 text-xs font-medium text-[#792509] hover:bg-[#FDF2DE]"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>

          <button
            type="button"
            disabled={!isDirty || saving}
            onClick={handleSaveSettings}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C3440C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#792509] disabled:opacity-45"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Unsaved Changes Warning Banner */}
      {isDirty && (
        <div className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
          <span className="inline-flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            You have unsaved configuration changes in your current draft.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCancelChanges}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1 font-semibold hover:bg-amber-100"
            >
              Cancel / Revert
            </button>
            <button
              type="button"
              onClick={handleSaveSettings}
              className="rounded-lg bg-[#792509] px-3 py-1 font-semibold text-white"
            >
              Save Now
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Category Index */}
        <nav className="lg:col-span-3 rounded-2xl border border-[#792509]/15 bg-white p-2.5 space-y-1">
          {visibleSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeSection === sec.id
                  ? 'bg-[#792509] text-white'
                  : 'text-[#302019]/85 hover:bg-[#FDF2DE]'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </nav>

        {/* Active Section Body */}
        <div className="lg:col-span-9 rounded-2xl border border-[#792509]/15 bg-white p-5 sm:p-6 space-y-5 text-xs">
          {/* A. GENERAL BUSINESS */}
          {activeSection === 'A' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">A. General Business Settings</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Business Name (English)</span>
                  <input
                    type="text"
                    value={draft.businessNameEn}
                    onChange={(e) => setDraft({ ...draft, businessNameEn: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Business Name (Tamil)</span>
                  <input
                    type="text"
                    value={draft.businessNameTa}
                    onChange={(e) => setDraft({ ...draft, businessNameTa: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Tagline (Tamil)</span>
                  <input
                    type="text"
                    value={draft.taglineTa}
                    onChange={(e) => setDraft({ ...draft, taglineTa: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Tagline (English)</span>
                  <input
                    type="text"
                    value={draft.taglineEn}
                    onChange={(e) => setDraft({ ...draft, taglineEn: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Phone Number</span>
                  <input
                    type="text"
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">WhatsApp Number</span>
                  <input
                    type="text"
                    value={draft.whatsappNumber}
                    onChange={(e) => setDraft({ ...draft, whatsappNumber: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Business Email</span>
                  <input
                    type="email"
                    value={draft.businessEmail}
                    onChange={(e) => setDraft({ ...draft, businessEmail: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Grand Opening ISO Date (IST)</span>
                  <input
                    type="text"
                    value={draft.openingDateIso}
                    onChange={(e) => setDraft({ ...draft, openingDateIso: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Opening Time (HH:MM)</span>
                  <input
                    type="text"
                    value={draft.operatingHoursOpen}
                    onChange={(e) => setDraft({ ...draft, operatingHoursOpen: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Closing Time (HH:MM)</span>
                  <input
                    type="text"
                    value={draft.operatingHoursClose}
                    onChange={(e) => setDraft({ ...draft, operatingHoursClose: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Default Website Language</span>
                  <select
                    value={draft.defaultLanguage}
                    onChange={(e) =>
                      setDraft({ ...draft, defaultLanguage: e.target.value as 'ta' | 'en' })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  >
                    <option value="ta">Tamil (தமிழ் Default)</option>
                    <option value="en">English (en)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Launch Override Mode</span>
                  <select
                    value={draft.launchOverrideMode}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        launchOverrideMode: e.target.value as SiteSettings['launchOverrideMode'],
                      })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  >
                    <option value="auto">Auto (Countdown until Opening Day)</option>
                    <option value="countdown">Force Countdown Banner</option>
                    <option value="live">Force Live Café Mode</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Address (Tamil)</span>
                  <textarea
                    rows={2}
                    value={draft.addressTa}
                    onChange={(e) => setDraft({ ...draft, addressTa: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] p-2.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Address (English)</span>
                  <textarea
                    rows={2}
                    value={draft.addressEn}
                    onChange={(e) => setDraft({ ...draft, addressEn: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] p-2.5"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold">Holiday Schedules</span>
                <input
                  type="text"
                  value={draft.holidaySchedules}
                  onChange={(e) => setDraft({ ...draft, holidaySchedules: e.target.value })}
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
              </label>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                <label className="flex items-center gap-2 font-semibold text-[#792509]">
                  <input
                    type="checkbox"
                    checked={draft.temporaryClosure}
                    onChange={(e) => setDraft({ ...draft, temporaryClosure: e.target.checked })}
                    className="accent-[#C3440C]"
                  />
                  <span>Enable Temporary Store Closure (blocks checkout orders cleanly)</span>
                </label>
                {draft.temporaryClosure && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={draft.temporaryClosureNoteTa}
                      onChange={(e) =>
                        setDraft({ ...draft, temporaryClosureNoteTa: e.target.value })
                      }
                      placeholder="Tamil closure banner message"
                      className="rounded-lg border border-[#792509]/20 bg-white px-3 py-1.5"
                    />
                    <input
                      type="text"
                      value={draft.temporaryClosureNoteEn}
                      onChange={(e) =>
                        setDraft({ ...draft, temporaryClosureNoteEn: e.target.value })
                      }
                      placeholder="English closure banner message"
                      className="rounded-lg border border-[#792509]/20 bg-white px-3 py-1.5"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* B. BRANDING & APPEARANCE */}
          {activeSection === 'B' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">B. Branding & Appearance</h3>
              <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-4 flex flex-wrap items-center justify-between gap-4">
                <OfficialLogo heightClass="h-14" withFrame />
                <p className="max-w-md text-[11px] text-[#302019]/75">
                  Official Paanagam Café brand logo (`llogo_d890f730.jpg`), orange ornamental knot favicon, and Tamil பானகம் lettering are strictly preserved and cannot be replaced or distorted.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Primary Brown Color</span>
                  <input
                    type="text"
                    value={draft.brandColorPrimary}
                    onChange={(e) => setDraft({ ...draft, brandColorPrimary: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Accent Burnt Orange</span>
                  <input
                    type="text"
                    value={draft.brandColorAccent}
                    onChange={(e) => setDraft({ ...draft, brandColorAccent: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Warm Ivory Surface</span>
                  <input
                    type="text"
                    value={draft.brandColorBg}
                    onChange={(e) => setDraft({ ...draft, brandColorBg: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Default Kolam Motif</span>
                  <select
                    value={draft.kolamPatternDefault}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        kolamPatternDefault: e.target.value as SiteSettings['kolamPatternDefault'],
                      })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  >
                    <option value="pulli">Pulli Kolam</option>
                    <option value="sikku">Sikku Kolam</option>
                    <option value="kambi">Kambi Kolam</option>
                    <option value="geometric">Geometric Kolam</option>
                    <option value="floral">Floral Kolam</option>
                    <option value="festival">Festival Lotus Kolam</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Kolam Opacity ({draft.kolamOpacity})</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.02"
                    max="0.2"
                    value={draft.kolamOpacity}
                    onChange={(e) =>
                      setDraft({ ...draft, kolamOpacity: Number(e.target.value || 0.075) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Website Theme Mode</span>
                  <select
                    value={draft.themeMode}
                    onChange={(e) =>
                      setDraft({ ...draft, themeMode: e.target.value as SiteSettings['themeMode'] })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  >
                    <option value="light">Warm Ivory Light</option>
                    <option value="dark">Evening Espresso Dark</option>
                    <option value="auto">System Auto</option>
                  </select>
                </label>
              </div>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={draft.mobileBottomNavEnabled}
                  onChange={(e) => setDraft({ ...draft, mobileBottomNavEnabled: e.target.checked })}
                  className="accent-[#C3440C]"
                />
                <span>Show mobile thumb-zone bottom navigation bar</span>
              </label>
            </div>
          )}

          {/* C. POS INTEGRATION */}
          {activeSection === 'C' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">C. Paanagam POS Integration (`paanagam-pos`)</h3>
              <p className="rounded-lg bg-[#FDF2DE] p-3 text-[#792509]">
                Security Policy: Only public product catalog fields sync to the storefront. Internal cost prices, profit margins, stock quantities, cash balances, and staff records remain isolated inside POS.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">POS Adapter Mode</span>
                  <select
                    value={posMode}
                    onChange={(e) => setPosMode(e.target.value as typeof posMode)}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  >
                    <option value="local_sqlite_with_adapter">Local SQLite + POS Adapter (Free Default)</option>
                    <option value="rest_api">External paanagam-pos REST API</option>
                    <option value="firebase_rest">Firebase Spark / REST Read-Only</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Outlet ID</span>
                  <input
                    type="text"
                    value={draft.posOutletId}
                    onChange={(e) => setDraft({ ...draft, posOutletId: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Firebase Project ID</span>
                  <input
                    type="text"
                    value={posFbId}
                    onChange={(e) => setPosFbId(e.target.value)}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">POS Endpoint URL</span>
                  <input
                    type="url"
                    value={posRestUrl}
                    onChange={(e) => setPosRestUrl(e.target.value)}
                    placeholder="https://pos.example.com/api/public/menu"
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold">POS Bearer API Key (stored server-side only)</span>
                  <input
                    type="password"
                    value={posApiKey}
                    onChange={(e) => setPosApiKey(e.target.value)}
                    placeholder="Leave blank to keep existing key"
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {[
                  { key: 'posSyncMenu', label: 'Sync Menu' },
                  { key: 'posSyncPrices', label: 'Sync Prices' },
                  { key: 'posSyncImages', label: 'Sync Images' },
                  { key: 'posSyncStock', label: 'Sync Stock' },
                ].map((f) => (
                  <label key={f.key} className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(draft[f.key as keyof SiteSettings])}
                      onChange={(e) => setDraft({ ...draft, [f.key]: e.target.checked })}
                      className="accent-[#C3440C]"
                    />
                    <span>{f.label}</span>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    runWaAction('/api/admin/pos/config', 'Save POS Config', 'PUT', {
                      mode: posMode,
                      firebaseProjectId: posFbId,
                      restApiUrl: posRestUrl,
                      apiKey: posApiKey,
                    })
                  }
                  className="rounded-lg bg-[#792509] px-3.5 py-2 font-semibold text-white"
                >
                  Save POS Credentials
                </button>
                <button
                  type="button"
                  onClick={() => runWaAction('/api/admin/pos/test', 'POS Connection Test', 'POST')}
                  className="rounded-lg border border-[#792509]/25 px-3.5 py-2 font-semibold text-[#792509]"
                >
                  Test Connection
                </button>
                <button
                  type="button"
                  onClick={() => runWaAction('/api/admin/pos/sync', 'POS Menu Sync', 'POST')}
                  className="rounded-lg border border-[#792509]/25 px-3.5 py-2 font-semibold text-[#792509]"
                >
                  Sync Menu Now
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runWaAction('/api/admin/pos/recover-orders', 'POS Failed Order Recovery', 'POST')
                  }
                  className="rounded-lg bg-[#C3440C] px-3.5 py-2 font-semibold text-white"
                >
                  Recover Pending POS Orders
                </button>
              </div>
            </div>
          )}

          {/* D. DEDICATED WHATSAPP CLOUD API SETTINGS */}
          {activeSection === 'D' && (
            <WhatsAppSettings
              token={token}
              onRefreshAll={async () => {
                await loadSettingsData();
                await onRefreshAll();
              }}
            />
          )}

          {/* E. FACEBOOK & INSTAGRAM */}
          {activeSection === 'E' && (
            <div className="space-y-5">
              <h3 className="text-base font-bold text-[#792509]">E. Facebook & Instagram Graph API</h3>

              <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-4 space-y-3">
                <h4 className="font-bold text-[#792509]">Facebook Page Configuration</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={fbPageId}
                    onChange={(e) => setFbPageId(e.target.value)}
                    placeholder="Facebook Page ID"
                    className="rounded-lg border border-[#792509]/20 bg-white px-3 py-2 font-mono"
                  />
                  <input
                    type="password"
                    value={fbToken}
                    onChange={(e) => setFbToken(e.target.value)}
                    placeholder="Page Access Token (stored server-side)"
                    className="rounded-lg border border-[#792509]/20 bg-white px-3 py-2"
                  />
                </div>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={fbPublish}
                    onChange={(e) => setFbPublish(e.target.checked)}
                    className="accent-[#C3440C]"
                  />
                  <span>Enable Facebook post publishing after admin draft approval</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runWaAction('/api/admin/integrations/facebook', 'Save Facebook', 'PUT', {
                        facebookPageId: fbPageId,
                        pageAccessToken: fbToken,
                        publishingEnabled: fbPublish,
                      })
                    }
                    className="rounded-lg bg-[#792509] px-3 py-1.5 font-semibold text-white"
                  >
                    Save Facebook
                  </button>
                  <button
                    type="button"
                    onClick={() => runWaAction('/api/admin/integrations/meta_facebook/test', 'Test Facebook')}
                    className="rounded-lg border border-[#792509]/25 px-3 py-1.5 font-semibold text-[#792509]"
                  >
                    Test Facebook
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-4 space-y-3">
                <h4 className="font-bold text-[#792509]">Instagram Business Configuration</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={igAccountId}
                    onChange={(e) => setIgAccountId(e.target.value)}
                    placeholder="Instagram Business Account ID"
                    className="rounded-lg border border-[#792509]/20 bg-white px-3 py-2 font-mono"
                  />
                  <input
                    type="password"
                    value={igToken}
                    onChange={(e) => setIgToken(e.target.value)}
                    placeholder="Instagram Graph Access Token"
                    className="rounded-lg border border-[#792509]/20 bg-white px-3 py-2"
                  />
                </div>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={igPublish}
                    onChange={(e) => setIgPublish(e.target.checked)}
                    className="accent-[#C3440C]"
                  />
                  <span>Enable Instagram publishing after admin approval</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runWaAction('/api/admin/integrations/instagram', 'Save Instagram', 'PUT', {
                        instagramAccountId: igAccountId,
                        instagramAccessToken: igToken,
                        publishingEnabled: igPublish,
                      })
                    }
                    className="rounded-lg bg-[#792509] px-3 py-1.5 font-semibold text-white"
                  >
                    Save Instagram
                  </button>
                  <button
                    type="button"
                    onClick={() => runWaAction('/api/admin/integrations/meta_instagram/test', 'Test Instagram')}
                    className="rounded-lg border border-[#792509]/25 px-3 py-1.5 font-semibold text-[#792509]"
                  >
                    Test Instagram
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* F. GOOGLE SERVICES */}
          {activeSection === 'F' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">F. Google Business Profile, Maps & Analytics</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Google Maps Pin URL</span>
                  <input
                    type="url"
                    value={draft.googleMapsUrl}
                    onChange={(e) => setDraft({ ...draft, googleMapsUrl: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Google Review Link</span>
                  <input
                    type="url"
                    value={draft.googleReviewUrl}
                    onChange={(e) => setDraft({ ...draft, googleReviewUrl: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">GBP Account ID</span>
                  <input
                    type="text"
                    value={draft.gbpAccountId}
                    onChange={(e) => setDraft({ ...draft, gbpAccountId: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">GBP Location ID</span>
                  <input
                    type="text"
                    value={draft.gbpLocationId}
                    onChange={(e) => setDraft({ ...draft, gbpLocationId: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Google Search Console Meta Content</span>
                  <input
                    type="text"
                    value={draft.searchConsoleCode}
                    onChange={(e) => setDraft({ ...draft, searchConsoleCode: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">GA4 Measurement ID (G-XXXX)</span>
                  <input
                    type="text"
                    value={draft.gaMeasurementId}
                    onChange={(e) => setDraft({ ...draft, gaMeasurementId: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={draft.gbpReviewSyncEnabled}
                  onChange={(e) => setDraft({ ...draft, gbpReviewSyncEnabled: e.target.checked })}
                  className="accent-[#C3440C]"
                />
                <span>Enable Google Business Profile review sync when Google OAuth is active</span>
              </label>
            </div>
          )}

          {/* G. GEMINI AI (NO API KEY INPUT!) */}
          {activeSection === 'G' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">G. Gemini AI & Usage Guardrails</h3>
              <div className="rounded-xl border border-[#792509]/15 bg-[#FDF2DE] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#792509]">Server-Side Gemini API Key Status</p>
                  <p className="text-[11px] text-[#302019]/75">
                    API credentials are managed strictly via server environment secrets (`GEMINI_API_KEY`) and are never entered or stored in browser fields.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#792509]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  {envStatus.geminiApiKeyConfigured ? 'Secret Configured on Server' : 'Fallback Mode (No Key Set)'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Gemini Model</span>
                  <select
                    value={draft.geminiModel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        geminiModel: e.target.value as SiteSettings['geminiModel'],
                      })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  >
                    <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recommended Free-Tier)</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                    <option value="gemini-4-neon">gemini-4-neon</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Daily Gemini Call Limit</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.geminiDailyLimit}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiDailyLimit: Number(e.target.value || 0) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Quota Exhausted Fallback</span>
                  <select
                    value={draft.geminiFallbackBehavior}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        geminiFallbackBehavior: e.target.value as SiteSettings['geminiFallbackBehavior'],
                      })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  >
                    <option value="local_faq_menu">Local Bilingual FAQ & Live Menu Search</option>
                    <option value="contact_number_only">Direct Café Phone Support (+91 7871797171)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {[
                  { key: 'geminiFreeQuotaOnly', label: 'Enforce free-tier-only quota protection' },
                  { key: 'geminiChatbotEnabled', label: 'Enable Paanagam Nanban public assistant' },
                  { key: 'geminiMarketingEnabled', label: 'Enable AI Marketing & Story draft studio' },
                  { key: 'geminiSentimentEnabled', label: 'Enable AI customer review sentiment analysis' },
                  { key: 'geminiBilingualReplyEnabled', label: 'Generate bilingual Tamil/English WhatsApp suggestions' },
                  { key: 'geminiRequireApproval', label: 'Require explicit admin approval before publishing AI drafts' },
                ].map((f) => (
                  <label key={f.key} className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(draft[f.key as keyof SiteSettings])}
                      onChange={(e) => setDraft({ ...draft, [f.key]: e.target.checked })}
                      className="accent-[#C3440C]"
                    />
                    <span>{f.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* H. ORDERING RULES */}
          {activeSection === 'H' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">H. Takeaway Ordering & Checkout Rules</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Minimum Order Amount (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.minOrderInr}
                    onChange={(e) => setDraft({ ...draft, minOrderInr: Number(e.target.value || 0) })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Standard Prep Time (Minutes)</span>
                  <input
                    type="number"
                    min={5}
                    value={draft.prepTimeMinutes}
                    onChange={(e) =>
                      setDraft({ ...draft, prepTimeMinutes: Number(e.target.value || 15) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Max Simultaneous Open Orders</span>
                  <input
                    type="number"
                    min={1}
                    value={draft.maxSimultaneousOrders}
                    onChange={(e) =>
                      setDraft({ ...draft, maxSimultaneousOrders: Number(e.target.value || 25) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Collection Slots (comma-separated)</span>
                  <input
                    type="text"
                    value={draft.collectionSlots.join(', ')}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        collectionSlots: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={draft.onlineOrderingEnabled}
                    onChange={(e) =>
                      setDraft({ ...draft, onlineOrderingEnabled: e.target.checked })
                    }
                    className="accent-[#C3440C]"
                  />
                  <span>Enable direct website ordering</span>
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={draft.autoOrderNotifications}
                    onChange={(e) =>
                      setDraft({ ...draft, autoOrderNotifications: e.target.checked })
                    }
                    className="accent-[#C3440C]"
                  />
                  <span>Auto-send WhatsApp Cloud API order status notifications</span>
                </label>
              </div>
            </div>
          )}

          {/* I. NOTIFICATIONS */}
          {activeSection === 'I' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">I. Admin Operational Alerts & Triggers</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { key: 'newOrders', label: 'New customer takeaway orders' },
                  { key: 'orderCancellations', label: 'Order cancellations' },
                  { key: 'failedWhatsApp', label: 'Failed WhatsApp Cloud API deliveries' },
                  { key: 'posFailures', label: 'POS order synchronization failures' },
                  { key: 'negativeReviews', label: 'Negative or urgent customer reviews' },
                  { key: 'lowApiQuota', label: 'Low Gemini / free-tier quota warnings' },
                  { key: 'tokenExpiry', label: 'Meta / OAuth token expiry or revocation' },
                  { key: 'websiteErrors', label: 'Critical website server errors' },
                  { key: 'backupFailures', label: 'Backup / export failures' },
                ].map((t) => (
                  <label key={t.key} className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(
                        draft.notifyTriggers[t.key as keyof SiteSettings['notifyTriggers']],
                      )}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notifyTriggers: {
                            ...draft.notifyTriggers,
                            [t.key]: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#C3440C]"
                    />
                    <span>{t.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* J. USER & SECURITY (RBAC) */}
          {activeSection === 'J' && (
            <div className="space-y-5">
              <h3 className="text-base font-bold text-[#792509]">
                J. Users, Role-Based Access Control (RBAC) & Security
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Session Timeout (Minutes)</span>
                  <input
                    type="number"
                    min={15}
                    max={1440}
                    value={draft.sessionTimeoutMinutes}
                    onChange={(e) =>
                      setDraft({ ...draft, sessionTimeoutMinutes: Number(e.target.value || 720) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Data Retention (Days)</span>
                  <input
                    type="number"
                    min={30}
                    value={draft.dataRetentionDays}
                    onChange={(e) =>
                      setDraft({ ...draft, dataRetentionDays: Number(e.target.value || 365) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Allowlisted Admin Emails</span>
                  <input
                    type="text"
                    value={draft.allowlistEmails.join(', ')}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        allowlistEmails: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="owner@paanagam.cafe, manager@..."
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </label>
              </div>

              {/* Add / Update RBAC User */}
              <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-4 space-y-3">
                <h4 className="font-bold text-[#792509] flex items-center gap-1.5">
                  <Shield className="w-4 h-4" /> Add / Update Staff Role Account
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="email"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="staff@paanagam.cafe"
                    className="rounded-lg border border-[#792509]/20 bg-white px-2.5 py-2"
                  />
                  <input
                    type="text"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Full Name"
                    className="rounded-lg border border-[#792509]/20 bg-white px-2.5 py-2"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as AdminRole)}
                    className="rounded-lg border border-[#792509]/20 bg-white px-2.5 py-2"
                  >
                    <option value="owner">Owner (Full Access)</option>
                    <option value="administrator">Administrator</option>
                    <option value="marketing_manager">Marketing Manager</option>
                    <option value="order_manager">Order Manager</option>
                    <option value="read_only">Read Only</option>
                  </select>
                  <input
                    type="password"
                    value={newUserPass}
                    onChange={(e) => setNewUserPass(e.target.value)}
                    placeholder="Passcode (min 8 chars)"
                    className="rounded-lg border border-[#792509]/20 bg-white px-2.5 py-2"
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await runWaAction('/api/admin/security/users', 'Save Admin User', 'POST', {
                      email: newUserEmail,
                      name: newUserName,
                      role: newUserRole,
                      passcode: newUserPass,
                    });
                    setNewUserEmail('');
                    setNewUserName('');
                    setNewUserPass('');
                  }}
                  className="rounded-lg bg-[#792509] px-3.5 py-1.5 font-semibold text-white"
                >
                  Save User Role
                </button>
              </div>

              {/* Active Users Table */}
              <div className="overflow-x-auto rounded-xl border border-[#792509]/15">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#FDF2DE] text-[#792509]">
                    <tr>
                      <th className="p-2.5">Email</th>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Role</th>
                      <th className="p-2.5">Last Login</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#792509]/10">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="p-2.5 font-mono font-semibold text-[#792509]">{u.email}</td>
                        <td className="p-2.5">{u.name}</td>
                        <td className="p-2.5 font-mono uppercase">{u.role}</td>
                        <td className="p-2.5 font-mono">
                          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                        </td>
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              runWaAction(
                                `/api/admin/security/users/${u.id}`,
                                'Toggle User Status',
                                'PATCH',
                                { isActive: !u.isActive },
                              )
                            }
                            className="rounded border border-[#792509]/25 px-2 py-0.5 font-semibold"
                          >
                            {u.isActive ? 'Active' : 'Suspended'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Credential & Session Rotation */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#792509]/10">
                <input
                  type="password"
                  value={rotatePass}
                  onChange={(e) => setRotatePass(e.target.value)}
                  placeholder="New Owner Passcode (min 8 chars)"
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await runWaAction('/api/admin/security/rotate-passcode', 'Rotate Passcode', 'POST', {
                      newPasscode: rotatePass,
                    });
                    setRotatePass('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#792509]/25 px-3 py-1.5 font-semibold text-[#792509]"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Rotate My Passcode
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runWaAction('/api/admin/security/rotate-sessions', 'Invalidate Sessions', 'POST')
                  }
                  className="rounded-lg border border-red-200 px-3 py-1.5 font-semibold text-red-700"
                >
                  Invalidate All Sessions
                </button>
              </div>

              <div className="text-[11px] text-[#302019]/75">
                Recent Customer Messaging Consent Records tracked: <strong>{consentRecords.length}</strong>
              </div>
            </div>
          )}

          {/* K. HOSTING & DOMAIN */}
          {activeSection === 'K' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">K. Hosting, Domain & SEO</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Custom Domain</span>
                  <input
                    type="text"
                    value={draft.customDomain}
                    onChange={(e) => setDraft({ ...draft, customDomain: e.target.value })}
                    placeholder="paanagamcafe.in"
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Website Version</span>
                  <input
                    type="text"
                    value={draft.websiteVersion}
                    readOnly
                    className="w-full rounded-lg border border-[#792509]/15 bg-[#FDF2DE] px-3 py-2 font-mono"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 font-semibold text-[#792509]">
                <input
                  type="checkbox"
                  checked={draft.maintenanceMode}
                  onChange={(e) => setDraft({ ...draft, maintenanceMode: e.target.checked })}
                  className="accent-[#C3440C]"
                />
                <span>Enable Maintenance Mode (pauses customer checkout cleanly)</span>
              </label>
              <div className="flex gap-3 text-[11px] font-mono">
                <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-[#C3440C] underline">
                  Inspect /robots.txt
                </a>
                <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-[#C3440C] underline">
                  Inspect /sitemap.xml
                </a>
              </div>
            </div>
          )}

          {/* L. BACKUP & RECOVERY */}
          {activeSection === 'L' && (
            <div className="space-y-5">
              <h3 className="text-base font-bold text-[#792509]">
                L. Backup, Export/Import Without Secrets & Encrypted Recovery
              </h3>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/settings/export', {
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    const d = await res.json();
                    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `paanagam-settings-no-secrets-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#792509] px-3.5 py-2 font-semibold text-white"
                >
                  <Download className="w-3.5 h-3.5" /> Export Settings (No Secrets)
                </button>
              </div>

              {/* Import Sanitized Settings */}
              <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-4 space-y-2">
                <h4 className="font-bold text-[#792509] flex items-center gap-1.5">
                  <Upload className="w-4 h-4" /> Import Settings JSON
                </h4>
                <textarea
                  rows={3}
                  value={importSettingsJson}
                  onChange={(e) => setImportSettingsJson(e.target.value)}
                  placeholder="Paste exported Paanagam settings JSON..."
                  className="w-full rounded-lg border border-[#792509]/20 bg-white p-2.5 font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(importSettingsJson);
                      runWaAction('/api/admin/settings/import', 'Import Settings', 'POST', parsed);
                    } catch {
                      setErrorMsg('Invalid JSON syntax.');
                    }
                  }}
                  className="rounded-lg bg-[#C3440C] px-3.5 py-1.5 font-semibold text-white"
                >
                  Import & Apply Settings
                </button>
              </div>

              {/* AES-256-GCM Encrypted Backup Export / Restore */}
              <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-4 space-y-2.5">
                <h4 className="font-bold text-[#792509]">AES-256-GCM Encrypted Full Backup</h4>
                <input
                  type="password"
                  value={encPassphrase}
                  onChange={(e) => setEncPassphrase(e.target.value)}
                  placeholder="Encryption passphrase (min 8 chars)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-white px-3 py-2"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/backup/export-encrypted', {
                        method: 'POST',
                        headers: authHeaders,
                        body: JSON.stringify({ passphrase: encPassphrase }),
                      });
                      const d = await res.json();
                      if (!res.ok) {
                        setErrorMsg((d as { error?: string }).error || 'Export failed');
                      } else {
                        setEncBundleText(JSON.stringify(d, null, 2));
                        setNotice('Encrypted backup generated below.');
                      }
                    }}
                    className="rounded-lg bg-[#792509] px-3.5 py-1.5 font-semibold text-white"
                  >
                    Generate Encrypted Backup
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        runWaAction('/api/admin/backup/restore-encrypted', 'Restore Encrypted Backup', 'POST', {
                          passphrase: encPassphrase,
                          confirmed: true,
                          bundle: JSON.parse(encBundleText),
                        });
                      } catch {
                        setErrorMsg('Invalid encrypted bundle JSON.');
                      }
                    }}
                    className="rounded-lg border border-[#792509]/25 bg-white px-3.5 py-1.5 font-semibold text-[#792509]"
                  >
                    Decrypt & Restore Settings
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={encBundleText}
                  onChange={(e) => setEncBundleText(e.target.value)}
                  placeholder="Encrypted AES-256-GCM bundle appears here..."
                  className="w-full rounded-lg border border-[#792509]/20 bg-white p-2.5 font-mono text-[11px]"
                />
              </div>

              {/* Settings Change History */}
              <div className="space-y-2">
                <h4 className="font-bold text-[#792509] flex items-center gap-1.5">
                  <History className="w-4 h-4" /> Settings Change History ({history.length})
                </h4>
                <div className="max-h-44 overflow-y-auto divide-y divide-[#792509]/10 rounded-xl border border-[#792509]/15 px-3">
                  {history.map((h) => (
                    <div key={h.id} className="py-2 flex justify-between gap-3 text-[11px]">
                      <span>
                        <strong>{h.actor}</strong> — {h.summary}
                      </span>
                      <span className="font-mono text-[#302019]/60 shrink-0">
                        {new Date(h.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* M. FREE-TIER & COST CONTROL DASHBOARD */}
          {activeSection === 'M' && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-[#792509]">M. Free-Tier & Cost Control Dashboard</h3>

              {usage && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-3.5">
                    <p className="text-[11px] text-[#302019]/70">Gemini Calls Today</p>
                    <p className="font-mono text-lg font-bold text-[#792509] tabular-nums">
                      {usage.geminiTodayCount} / {usage.geminiDailyLimit}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-3.5">
                    <p className="text-[11px] text-[#302019]/70">WA Messages Today</p>
                    <p className="font-mono text-lg font-bold text-[#792509] tabular-nums">
                      {usage.whatsappTodayCount} / {usage.whatsappDailyLimit}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-3.5">
                    <p className="text-[11px] text-[#302019]/70">Month Est. Cost (INR)</p>
                    <p className="font-mono text-lg font-bold text-[#C3440C] tabular-nums">
                      ₹{usage.estimatedMonthCostInr}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-3.5">
                    <p className="text-[11px] text-[#302019]/70">Optional AI / WA Guard</p>
                    <p className="font-mono text-sm font-bold text-emerald-700 mt-1">
                      {usage.optionalFeaturesSuspended ? 'SUSPENDED AT CAP' : 'WITHIN FREE/CAP'}
                    </p>
                  </div>
                </div>
              )}

              {usage && (
                <div className="rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-3.5 text-[11px] space-y-1 font-mono">
                  <p className="font-sans font-bold text-[#792509] text-xs">
                    Monthly WhatsApp Breakdown by Meta Category ({usage.monthKey})
                  </p>
                  <p>
                    UTILITY: {usage.whatsappByCategoryMonth.utility || 0} · MARKETING:{' '}
                    {usage.whatsappByCategoryMonth.marketing || 0} · FREE 24h SERVICE:{' '}
                    {usage.whatsappByCategoryMonth.service || 0}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Daily WhatsApp Message Safety Limit</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.waDailyMessageLimit}
                    onChange={(e) =>
                      setDraft({ ...draft, waDailyMessageLimit: Number(e.target.value || 0) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Monthly WhatsApp Spend Cap (₹ INR, 0 = Free/Service focus)</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.waMonthlyBudgetInr}
                    onChange={(e) =>
                      setDraft({ ...draft, waMonthlyBudgetInr: Number(e.target.value || 0) })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 font-mono"
                  />
                </label>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={draft.autoSuspendOptionalOnLimit}
                    onChange={(e) =>
                      setDraft({ ...draft, autoSuspendOptionalOnLimit: e.target.checked })
                    }
                    className="accent-[#C3440C]"
                  />
                  <span>Auto-suspend optional AI / promotional sends when daily or monthly limits are reached</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[#792509]">
                  <input
                    type="checkbox"
                    checked={draft.paidFeaturesApproved}
                    onChange={(e) => setDraft({ ...draft, paidFeaturesApproved: e.target.checked })}
                    className="accent-[#C3440C]"
                  />
                  <span>Explicitly approve paid Meta Marketing template dispatches (Owner approval required)</span>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
