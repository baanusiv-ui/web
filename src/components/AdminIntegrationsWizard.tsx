import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import type { IntegrationInfo, SiteSettings } from '../types';
import { OfficialLogo } from './OfficialLogo';

interface WizardProps {
  token: string;
  settings: SiteSettings;
  integrations: IntegrationInfo[];
  onSaveSettings: (patch: Partial<SiteSettings>) => Promise<void>;
  onRefresh: () => Promise<void>;
}

const STEPS = [
  { id: 1, title: '1. Business Details', free: true },
  { id: 2, title: '2. Official Logo', free: true },
  { id: 3, title: '3. Language', free: true },
  { id: 4, title: '4. POS Detection', free: true },
  { id: 5, title: '5. Firebase Config', free: true },
  { id: 6, title: '6. Gemini AI', free: true },
  { id: 7, title: '7. Meta Facebook', free: true },
  { id: 8, title: '8. Instagram', free: true },
  { id: 9, title: '9. WhatsApp Cloud API', free: true },
  { id: 10, title: '10. Google Business', free: true },
  { id: 11, title: '11. Google Maps', free: true },
  { id: 12, title: '12. Analytics', free: true },
  { id: 13, title: '13. Domain & Hosting', free: true },
];

export const AdminIntegrationsWizard: React.FC<WizardProps> = ({
  token,
  settings,
  integrations,
  onSaveSettings,
  onRefresh,
}) => {
  const [step, setStep] = useState(1);
  const [feedback, setFeedback] = useState('');

  // POS fields
  const [posUrl, setPosUrl] = useState('');
  const [posKey, setPosKey] = useState('');
  const [posFbId, setPosFbId] = useState('paanagam-pos');

  // Meta WhatsApp Cloud API fields
  const [waAppId, setWaAppId] = useState('');
  const [waAppSecret, setWaAppSecret] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [phoneNumId, setPhoneNumId] = useState('');
  const [sysToken, setSysToken] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [graphVersion, setGraphVersion] = useState('v21.0');
  const [paidApproved, setPaidApproved] = useState(false);

  // Meta Social fields
  const [fbPageId, setFbPageId] = useState('');
  const [igAccountId, setIgAccountId] = useState('');
  const [pageToken, setPageToken] = useState('');

  // Settings quick fields
  const [mapsUrl, setMapsUrl] = useState(settings.googleMapsUrl);
  const [reviewUrl, setReviewUrl] = useState(settings.googleReviewUrl);
  const [domain, setDomain] = useState(settings.customDomain);
  const [gscCode, setGscCode] = useState(settings.searchConsoleCode);
  const [gaId, setGaId] = useState(settings.gaMeasurementId);
  const [pixelId, setPixelId] = useState(settings.metaPixelId);

  useEffect(() => {
    fetch('/api/admin/whatsapp/status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d: { config?: Record<string, unknown> }) => {
        if (d.config) {
          setWaAppId(String(d.config.appId || ''));
          setWabaId(String(d.config.wabaId || ''));
          setPhoneNumId(String(d.config.phoneNumberId || ''));
          setGraphVersion(String(d.config.graphApiVersion || 'v21.0'));
          setPaidApproved(Boolean(d.config.paidCampaignsApproved));
        }
      })
      .catch(() => {});
  }, [token]);

  const statusBadge = (integId: string) => {
    const item = integrations.find((i) => i.id === integId);
    if (!item) return 'configuration_required';
    return item.status;
  };

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const saveAndTestPos = async () => {
    setFeedback('');
    await fetch('/api/admin/pos/config', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ restApiUrl: posUrl, apiKey: posKey, firebaseProjectId: posFbId }),
    });
    const res = await fetch('/api/admin/pos/test', { method: 'POST', headers: authHeaders });
    const d = (await res.json()) as { status: string; message: string };
    setFeedback(`${d.status.toUpperCase()}: ${d.message}`);
    await onRefresh();
  };

  const saveAndTestWhatsApp = async () => {
    setFeedback('');
    await fetch('/api/admin/whatsapp/config', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        appId: waAppId,
        appSecret: waAppSecret,
        wabaId,
        phoneNumberId: phoneNumId,
        systemUserToken: sysToken,
        webhookVerifyToken: verifyToken,
        graphApiVersion: graphVersion,
        paidCampaignsApproved: paidApproved,
      }),
    });
    const res = await fetch('/api/admin/whatsapp/test', { method: 'POST', headers: authHeaders });
    const d = (await res.json()) as { status: string; message: string };
    setFeedback(`${d.status.toUpperCase()}: ${d.message}`);
    await onRefresh();
  };

  const saveAndTestSocial = async () => {
    setFeedback('');
    await fetch('/api/admin/integrations/social', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        appId: waAppId,
        facebookPageId: fbPageId,
        instagramAccountId: igAccountId,
        pageAccessToken: pageToken,
      }),
    });
    const res = await fetch('/api/admin/integrations/social/test', {
      method: 'POST',
      headers: authHeaders,
    });
    const d = (await res.json()) as { status: string; message: string };
    setFeedback(`${d.status.toUpperCase()}: ${d.message}`);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#792509]">
            13-Step Integration & Free-Tier Setup Wizard
          </h2>
          <p className="text-xs text-[#302019]/75">
            Connections only display “Connected” after a live server-side verification succeeds.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 px-3 py-1.5 text-xs font-medium text-[#792509] hover:bg-[#FDF2DE]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Status</span>
        </button>
      </div>

      {/* Step Pills Selector */}
      <div className="flex gap-1.5 overflow-x-auto pb-2">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setStep(s.id);
              setFeedback('');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              step === s.id
                ? 'bg-[#792509] text-white'
                : 'bg-white border border-[#792509]/15 text-[#302019]/80 hover:bg-[#FDF2DE]'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl border border-[#792509]/25 bg-[#FDF2DE] px-4 py-3 text-xs font-medium text-[#792509]">
          {feedback}
        </div>
      )}

      <div className="rounded-2xl border border-[#792509]/20 bg-white p-6 space-y-4">
        {step === 1 && (
          <div className="space-y-3 text-sm">
            <h3 className="font-bold text-[#792509]">1. Business Details (Free Core)</h3>
            <p className="text-xs text-[#302019]/75">
              Configured: Paanagam Café (பானகம் — காபியும் கதையும்) · 3/15, Trichy Road, Valayapatty,
              Namakkal · +91 7871797171 · Opening 27 Dec 2026 (05:00 AM – 08:00 PM IST).
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" /> Active & Verified
            </span>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 text-sm">
            <h3 className="font-bold text-[#792509]">2. Official Logo & Favicon System</h3>
            <OfficialLogo heightClass="h-16" withFrame />
            <p className="text-xs text-[#302019]/75">
              Official uploaded brand artwork (`llogo_d890f730.jpg`) is preserved across headers,
              digital coupons, Open Graph (`og-image.png`), favicons, and PWA icons.
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 text-sm">
            <h3 className="font-bold text-[#792509]">3. Bilingual Website Language</h3>
            <p className="text-xs text-[#302019]/75">
              Default language is Tamil (`ta`) with persistent client-side English (`en`) switching,
              Noto Serif Tamil / Noto Sans Tamil fonts, and `hreflang` metadata.
            </p>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#792509]">4. Paanagam POS Backend Detection (`paanagam-pos`)</h3>
              <span className="text-xs font-mono font-semibold text-[#C3440C]">
                Status: {statusBadge('paanagam_pos')}
              </span>
            </div>
            <p className="text-xs text-[#302019]/75">
              Currently powered by persistent local SQLite storage with public-field-only mapping.
              Enter your secure `paanagam-pos` REST endpoint below to test and enable live remote sync.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={posFbId}
                onChange={(e) => setPosFbId(e.target.value)}
                placeholder="Firebase Project ID (paanagam-pos)"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="url"
                value={posUrl}
                onChange={(e) => setPosUrl(e.target.value)}
                placeholder="https://your-pos-endpoint.example.com/api/public/menu"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
            </div>
            <input
              type="password"
              value={posKey}
              onChange={(e) => setPosKey(e.target.value)}
              placeholder="POS Bearer API Key (stored server-side only)"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={saveAndTestPos}
              className="rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#792509]"
            >
              Save & Test POS Connection
            </button>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-3 text-sm">
            <h3 className="font-bold text-[#792509]">5. Firebase Configuration (Free Spark Tier Policy)</h3>
            <p className="text-xs text-[#302019]/80 leading-relaxed">
              Target POS Firebase project: <span className="font-mono font-semibold">paanagam-pos</span>.
              To honor the Free-Tier-First requirement, Firebase Blaze billing is NEVER enabled
              automatically. Local SQLite stores archived orders and CMS data without recurring cost.
            </p>
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Billing Notice: Cloud Functions or outbound external networking on Firebase requires
                Blaze (~pay-as-you-go). Free alternative: Keep Express + SQLite active on Node/Cloud
                Run or Firebase Spark Firestore client rules.
              </span>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#792509]">6. Gemini AI Integration (`gemini-4-hydrogen`)</h3>
              <span className="text-xs font-mono font-semibold text-[#C3440C]">
                Status: {statusBadge('gemini_ai')}
              </span>
            </div>
            <p className="text-xs text-[#302019]/80">
              Gemini AI runs strictly server-side using the environment secret configured in your
              hosting Secrets panel. When free quota is reached, Paanagam Nanban automatically
              switches to local Tamil/English FAQ & menu search without interrupting guests.
            </p>
          </div>
        )}

        {(step === 7 || step === 8) && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#792509]">
                {step === 7 ? '7. Meta Facebook Page Integration' : '8. Instagram Business Integration'}
              </h3>
              <span className="text-xs font-mono font-semibold text-[#C3440C]">
                Status: {statusBadge('meta_social')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={fbPageId}
                onChange={(e) => setFbPageId(e.target.value)}
                placeholder="Facebook Page ID"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={igAccountId}
                onChange={(e) => setIgAccountId(e.target.value)}
                placeholder="Instagram Business Account ID"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
            </div>
            <input
              type="password"
              value={pageToken}
              onChange={(e) => setPageToken(e.target.value)}
              placeholder="Meta Page Access Token (stored server-side)"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={saveAndTestSocial}
              className="rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#792509]"
            >
              Save & Test Meta Social Connection
            </button>
          </div>
        )}

        {step === 9 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#792509]">
                9. Official Meta WhatsApp Business Cloud API (+91 7871797171)
              </h3>
              <span className="text-xs font-mono font-semibold text-[#C3440C]">
                Status: {statusBadge('meta_whatsapp_cloud')}
              </span>
            </div>

            <div className="rounded-lg bg-[#FDF2DE] p-3 text-xs text-[#302019]/85 space-y-1">
              <p className="font-semibold text-[#792509]">Webhook Callback URL:</p>
              <p className="font-mono break-all">
                {typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/whatsapp` : '/api/webhooks/whatsapp'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={waAppId}
                onChange={(e) => setWaAppId(e.target.value)}
                placeholder="Meta App ID"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="password"
                value={waAppSecret}
                onChange={(e) => setWaAppSecret(e.target.value)}
                placeholder="Meta App Secret (HMAC webhook signature)"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="WhatsApp Business Account ID (WABA ID)"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={phoneNumId}
                onChange={(e) => setPhoneNumId(e.target.value)}
                placeholder="WhatsApp Phone Number ID"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="password"
                value={sysToken}
                onChange={(e) => setSysToken(e.target.value)}
                placeholder="Long-lived System User Access Token"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                placeholder="Webhook Verify Token"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <select
                value={graphVersion}
                onChange={(e) => setGraphVersion(e.target.value)}
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              >
                <option value="v21.0">Graph API v21.0</option>
                <option value="v20.0">Graph API v20.0</option>
              </select>

              <label className="flex items-center gap-2 text-xs font-medium text-[#792509]">
                <input
                  type="checkbox"
                  checked={paidApproved}
                  onChange={(e) => setPaidApproved(e.target.checked)}
                  className="accent-[#C3440C]"
                />
                <span>Approve chargeable Marketing Template broadcasts (requires Meta billing)</span>
              </label>
            </div>

            <button
              type="button"
              onClick={saveAndTestWhatsApp}
              className="rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#792509]"
            >
              Save & Test Meta Cloud API Connection
            </button>
          </div>
        )}

        {(step === 10 || step === 11) && (
          <div className="space-y-3">
            <h3 className="font-bold text-[#792509]">
              {step === 10 ? '10. Google Business Profile Review Link' : '11. Google Maps Pin & Directions'}
            </h3>
            <input
              type="url"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="Google Maps Pin / Directions URL"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
            />
            <input
              type="url"
              value={reviewUrl}
              onChange={(e) => setReviewUrl(e.target.value)}
              placeholder="Google Business Review URL"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                await onSaveSettings({ googleMapsUrl: mapsUrl, googleReviewUrl: reviewUrl });
                setFeedback('Saved Google Maps & Business Profile links.');
              }}
              className="rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Location & Review Links
            </button>
          </div>
        )}

        {step === 12 && (
          <div className="space-y-3">
            <h3 className="font-bold text-[#792509]">12. Optional Google Analytics & Meta Pixel</h3>
            <p className="text-xs text-[#302019]/75">
              Non-essential tracking respects the visitor cookie consent preference.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={gaId}
                onChange={(e) => setGaId(e.target.value)}
                placeholder="GA4 Measurement ID (G-XXXX)"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={pixelId}
                onChange={(e) => setPixelId(e.target.value)}
                placeholder="Meta Pixel ID (optional)"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={async () => {
                await onSaveSettings({ gaMeasurementId: gaId, metaPixelId: pixelId });
                setFeedback('Saved analytics configuration.');
              }}
              className="rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Analytics IDs
            </button>
          </div>
        )}

        {step === 13 && (
          <div className="space-y-3">
            <h3 className="font-bold text-[#792509]">13. Custom Domain, SEO & Search Console</h3>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="e.g. paanagamcafe.in"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={gscCode}
              onChange={(e) => setGscCode(e.target.value)}
              placeholder="Google Search Console Verification Meta Content"
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                await onSaveSettings({ customDomain: domain, searchConsoleCode: gscCode });
                setFeedback('Saved custom domain & SEO verification settings.');
              }}
              className="rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Domain & SEO
            </button>
          </div>
        )}

        <div className="flex justify-between pt-4 border-t border-[#792509]/10">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#792509] disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>
          <button
            type="button"
            disabled={step === 13}
            onClick={() => setStep((s) => Math.min(13, s + 1))}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#C3440C] disabled:opacity-40"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
