import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  Inbox,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AdminRole,
  AiDraftItem,
  CouponOffer,
  IntegrationInfo,
  MenuItem,
  OrderRecord,
  OrderStatus,
  ReviewItem,
  SiteSettings,
  UsageCostSummary,
  WhatsAppQueueItem,
} from '../types';
import { KolamPattern } from './KolamPattern';
import { OfficialLogo } from './OfficialLogo';
import { AdminIntegrationsWizard } from './AdminIntegrationsWizard';
import { AdminWhatsAppInbox } from './AdminWhatsAppInbox';
import { AdminIntegrationHealth } from './AdminIntegrationHealth';
import { AdminSettingsModule } from './AdminSettingsModule';
import { WhatsAppSettings } from './admin/WhatsAppSettings';

interface AdminDashboardProps {
  onExitAdmin: () => void;
  onDataMutated: () => Promise<void>;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'inbox'
  | 'whatsapp'
  | 'menu'
  | 'offers'
  | 'ai'
  | 'reviews'
  | 'cms'
  | 'health'
  | 'settings'
  | 'wizard'
  | 'backup';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onExitAdmin,
  onDataMutated,
}) => {
  // In-memory session Bearer token (never persisted in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminRole, setAdminRole] = useState<AdminRole>('owner');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState<AdminTab>('overview');
  const [settingsSection, setSettingsSection] = useState<string>('A');
  const [overview, setOverview] = useState<{
    metrics: Record<string, number>;
    sentimentBreakdown: Array<{ sentiment: string; count: number }>;
    deviceBreakdown: Array<{ device_category: string; count: number }>;
    languageBreakdown: Array<{ language: string; count: number }>;
    integrations: IntegrationInfo[];
    queueStats: Array<{ status: string; count: number }>;
    usage?: UsageCostSummary;
  } | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [waQueue, setWaQueue] = useState<WhatsAppQueueItem[]>([]);
  const [waMessages, setWaMessages] = useState<Array<Record<string, unknown>>>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [offers, setOffers] = useState<CouponOffer[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [drafts, setDrafts] = useState<AiDraftItem[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, string>>>([]);
  const [statusNotice, setStatusNotice] = useState('');

  // Menu creation state
  const [newItemNameTa, setNewItemNameTa] = useState('');
  const [newItemNameEn, setNewItemNameEn] = useState('');
  const [newItemCat, setNewItemCat] = useState<'coffee' | 'tea' | 'refreshments' | 'snacks'>('coffee');
  const [newItemPrice, setNewItemPrice] = useState('40');

  // Offer creation state
  const [newOfferCode, setNewOfferCode] = useState('');
  const [newOfferTitleTa, setNewOfferTitleTa] = useState('');
  const [newOfferTitleEn, setNewOfferTitleEn] = useState('');
  const [newOfferVal, setNewOfferVal] = useState('15');

  // AI studio state
  const [aiKind, setAiKind] = useState<
    'daily_offer' | 'social_caption' | 'festival_idea' | 'blog_draft' | 'menu_description' | 'whatsapp_campaign'
  >('social_caption');
  const [aiTopic, setAiTopic] = useState('Pongal Filter Coffee & Traditional Paanagam');
  const [aiPlatform, setAiPlatform] = useState('instagram');
  const [aiLoading, setAiLoading] = useState(false);

  // Backup restore state
  const [restoreJson, setRestoreJson] = useState('');
  const [restorePreview, setRestorePreview] = useState<{ valid: boolean; counts: Record<string, number> } | null>(null);
  const [restoreConfirm, setRestoreConfirm] = useState(false);

  // Review reply draft editor
  const [replyEdits, setReplyEdits] = useState<Record<string, string>>({});

  // Free Canvas Kolam Promo Poster Generator
  const [posterTitleTa, setPosterTitleTa] = useState('பாரம்பரிய பில்டர் காபி');
  const [posterTitleEn, setPosterTitleEn] = useState('Paanagam Filter Coffee');
  const [posterOfferText, setPosterOfferText] = useState('Use Code: PAANAGAM27');
  const [posterImg, setPosterImg] = useState('/src/assets/images/hero_filter_coffee_1795685332466.jpg');
  const [posterPreviewUrl, setPosterPreviewUrl] = useState('');

  // CMS Quick Creators (Stories, Gallery, Events)
  const [storyTitleTa, setStoryTitleTa] = useState('');
  const [storyTitleEn, setStoryTitleEn] = useState('');
  const [storyBodyTa, setStoryBodyTa] = useState('');
  const [storyBodyEn, setStoryBodyEn] = useState('');
  const [galTitleTa, setGalTitleTa] = useState('');
  const [galTitleEn, setGalTitleEn] = useState('');
  const [galUrl, setGalUrl] = useState('/src/assets/images/menu_karupatti_coffee_1795685331508.jpg');
  const [evtTitleTa, setEvtTitleTa] = useState('');
  const [evtTitleEn, setEvtTitleEn] = useState('');
  const [evtDate, setEvtDate] = useState('2026-12-27');

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((d: { needsInitialSetup: boolean; configuredAdminEmail?: string | null }) => {
        setNeedsSetup(d.needsInitialSetup);
        if (d.configuredAdminEmail) setLoginEmail(d.configuredAdminEmail);
      })
      .finally(() => setAuthLoading(false));
  }, []);

  const loadAdminData = useCallback(async (authToken: string) => {
    const headers = { Authorization: `Bearer ${authToken}` };
    const [ovRes, ordRes, waRes, menuRes, offRes, revRes, aiRes, pubRes, audRes] = await Promise.all([
      fetch('/api/admin/overview', { headers }),
      fetch('/api/admin/orders', { headers }),
      fetch('/api/admin/whatsapp/status', { headers }),
      fetch('/api/admin/menu', { headers }),
      fetch('/api/admin/offers', { headers }),
      fetch('/api/admin/reviews', { headers }),
      fetch('/api/admin/ai/drafts', { headers }),
      fetch('/api/public/bootstrap'),
      fetch('/api/admin/audit-logs', { headers }),
    ]);

    if (ovRes.ok) setOverview(await ovRes.json());
    if (ordRes.ok) setOrders(((await ordRes.json()) as { orders: OrderRecord[] }).orders);
    if (waRes.ok) {
      const waData = (await waRes.json()) as {
        queue: WhatsAppQueueItem[];
        messages: Array<Record<string, unknown>>;
      };
      setWaQueue(waData.queue || []);
      setWaMessages(waData.messages || []);
    }
    if (menuRes.ok) setMenuItems(((await menuRes.json()) as { items: MenuItem[] }).items);
    if (offRes.ok) setOffers(((await offRes.json()) as { offers: CouponOffer[] }).offers);
    if (revRes.ok) {
      const rList = ((await revRes.json()) as { reviews: ReviewItem[] }).reviews;
      setReviews(rList);
      const map: Record<string, string> = {};
      rList.forEach((rv) => {
        map[rv.id] = rv.publishedReply || rv.aiReplyDraftTa || rv.aiReplyDraftEn;
      });
      setReplyEdits(map);
    }
    if (aiRes.ok) setDrafts(((await aiRes.json()) as { drafts: AiDraftItem[] }).drafts);
    if (pubRes.ok) setSettings(((await pubRes.json()) as { settings: SiteSettings }).settings);
    if (audRes.ok) setAuditLogs(((await audRes.json()) as { logs: Array<Record<string, string>> }).logs);
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: loginEmail, passcode: loginPass }),
    });
    const data = (await res.json()) as {
      token?: string;
      email?: string;
      role?: AdminRole;
      error?: string;
    };
    if (!res.ok || !data.token) {
      setAuthError(data.error || 'Authentication failed');
      return;
    }
    setToken(data.token);
    setAdminEmail(data.email || loginEmail);
    setAdminRole(data.role || 'owner');
    setLoginPass('');
    await loadAdminData(data.token);
  };

  const authHeaders: Record<string, string> = token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!token) return;
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setStatusNotice(data.error || 'Permission denied or update failed.');
      return;
    }
    setStatusNotice(`Updated order status to ${status} and queued Cloud API notification.`);
    await loadAdminData(token);
  };

  const toggleMenuField = async (item: MenuItem, patch: Partial<MenuItem>) => {
    if (!token) return;
    await fetch(`/api/admin/menu/${item.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify(patch),
    });
    await loadAdminData(token);
    await onDataMutated();
  };

  const createMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    await fetch('/api/admin/menu', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        nameTa: newItemNameTa,
        nameEn: newItemNameEn,
        category: newItemCat,
        priceInr: Number(newItemPrice),
      }),
    });
    setNewItemNameTa('');
    setNewItemNameEn('');
    await loadAdminData(token);
    await onDataMutated();
  };

  const createOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    await fetch('/api/admin/offers', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        code: newOfferCode,
        titleTa: newOfferTitleTa || newOfferCode,
        titleEn: newOfferTitleEn || newOfferCode,
        type: 'percentage',
        discountValue: Number(newOfferVal),
      }),
    });
    setNewOfferCode('');
    setNewOfferTitleTa('');
    setNewOfferTitleEn('');
    await loadAdminData(token);
    await onDataMutated();
  };

  const generateAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setAiLoading(true);
    try {
      await fetch('/api/admin/ai/generate', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          kind: aiKind,
          topic: aiTopic,
          platform: aiPlatform,
          kolamTemplate: 'sikku',
        }),
      });
      await loadAdminData(token);
    } finally {
      setAiLoading(false);
    }
  };

  const saveSettingsPatch = async (patch: Partial<SiteSettings>) => {
    if (!token) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setStatusNotice(data.error || 'Permission denied while updating settings.');
      return;
    }
    setStatusNotice('Website settings saved and published.');
    await loadAdminData(token);
    await onDataMutated();
  };

  // -------------------- LOGIN / FIRST-RUN SETUP SCREEN --------------------
  if (!token) {
    return (
      <div className="relative min-h-screen bg-[#FFF8EB] flex flex-col items-center justify-center p-4 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <KolamPattern patternType="festival" color="#792509" opacity={0.08} size={104} />
        </div>

        <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#792509]/25 bg-white p-7 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <OfficialLogo heightClass="h-12" />
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#792509] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Storefront
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#792509]">
              {needsSetup ? 'Initial Admin Setup' : 'Paanagam Admin Console'}
            </h1>
            <p className="text-xs text-[#302019]/75">
              {needsSetup
                ? 'Set your primary admin email and passcode once to secure the dashboard.'
                : 'Sign in to manage menu sync, WhatsApp Cloud API orders, AI drafts, and site content.'}
            </p>
          </div>

          {authLoading ? (
            <p className="text-xs text-[#792509]">Checking authentication status...</p>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="owner@paanagam.cafe"
                  className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {needsSetup ? 'Create Admin Passcode (min 8 chars)' : 'Admin Passcode'}
                </label>
                <input
                  type="password"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm"
                />
              </div>

              {authError && (
                <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-[#C3440C] py-3 text-sm font-semibold text-white hover:bg-[#792509] transition-colors"
              >
                {needsSetup ? 'Claim Admin Access' : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // -------------------- AUTHENTICATED ADMIN WORKSPACE --------------------
  const unreadThreads = overview?.metrics.unreadWhatsAppThreads || 0;
  const navTabs: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: 'overview', label: 'Overview & Analytics' },
    { id: 'orders', label: 'Orders & Queue' },
    { id: 'inbox', label: 'WhatsApp Inbox', badge: unreadThreads },
    { id: 'whatsapp', label: 'WhatsApp Settings' },
    { id: 'menu', label: 'Menu & POS Sync' },
    { id: 'offers', label: 'Offers & Coupons' },
    { id: 'ai', label: 'Gemini AI Studio' },
    { id: 'reviews', label: 'Reviews & Sentiment' },
    { id: 'cms', label: 'Content & Policies CMS' },
    { id: 'health', label: 'Integration Health (11)' },
    { id: 'settings', label: 'Settings (A–M)' },
    { id: 'wizard', label: 'Setup Wizard' },
    { id: 'backup', label: 'Backup & Audit Logs' },
  ];

  return (
    <div className="min-h-screen bg-[#FFF8EB] text-[#302019] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#792509]/15 bg-[#FDF2DE] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <OfficialLogo heightClass="h-10" withFrame />
        </div>
        <div className="text-xs text-[#302019]/75 space-y-0.5">
          <div className="truncate font-medium">
            <Shield className="w-3.5 h-3.5 inline mr-1 text-[#C3440C]" />
            {adminEmail}
          </div>
          <div className="font-mono text-[10px] uppercase text-[#792509] pl-4">
            Role: {adminRole}
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1">
          {navTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 rounded-lg text-left text-xs font-semibold whitespace-nowrap transition-colors flex items-center justify-between gap-2 ${
                tab === t.id ? 'bg-[#792509] text-white' : 'text-[#302019] hover:bg-white/70'
              }`}
            >
              <span>{t.label}</span>
              {t.badge ? (
                <span className="rounded-full bg-[#C3440C] px-1.5 py-0.5 text-[10px] font-mono text-white">
                  {t.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="pt-2 border-t border-[#792509]/15 flex lg:flex-col gap-2">
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#792509] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> View Public Website
          </button>
          <button
            type="button"
            onClick={() => setToken(null)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#302019]/75 hover:text-red-700"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 max-w-6xl space-y-6">
        {statusNotice && (
          <div className="rounded-xl border border-[#792509]/25 bg-white px-4 py-3 text-xs font-medium text-[#792509] flex justify-between items-center">
            <span>{statusNotice}</span>
            <button type="button" onClick={() => setStatusNotice('')} className="text-[#C3440C] font-bold">
              ×
            </button>
          </div>
        )}

        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold text-[#792509]">Business Overview & System Health</h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTab('inbox')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE]"
                >
                  <Inbox className="w-3.5 h-3.5" /> WhatsApp Inbox ({unreadThreads})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSection('D');
                    setTab('settings');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C3440C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#792509]"
                >
                  <Settings className="w-3.5 h-3.5" /> WhatsApp Cloud API Settings
                </button>
                <button
                  type="button"
                  onClick={() => setTab('health')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE]"
                >
                  <Activity className="w-3.5 h-3.5" /> 11-Service Health
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              {[
                { label: 'Website Visitors', val: overview.metrics.websiteVisitors },
                { label: 'Menu Views', val: overview.metrics.menuViews },
                { label: 'Orders Submitted', val: overview.metrics.ordersSubmitted },
                { label: 'Confirmed POS Orders', val: overview.metrics.confirmedPosOrders },
                { label: 'Gross Order Value', val: `₹${overview.metrics.grossOrderValueInr}` },
                { label: 'Coupon Redemptions', val: overview.metrics.couponRedemptions },
                { label: 'Unread WA Threads', val: unreadThreads },
                {
                  label: 'Gemini Today / Cap',
                  val: overview.usage
                    ? `${overview.usage.geminiTodayCount}/${overview.usage.geminiDailyLimit}`
                    : '0',
                },
                {
                  label: 'Est. Monthly Cost',
                  val: overview.usage ? `₹${overview.usage.estimatedMonthCostInr}` : '₹0',
                },
                {
                  label: 'Active Integrations',
                  val: `${overview.integrations.filter((i) => i.status === 'connected').length}/${overview.integrations.length}`,
                },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-[#792509]/15 bg-white p-4">
                  <p className="text-xs text-[#302019]/65">{kpi.label}</p>
                  <p className="font-mono text-xl font-bold text-[#792509] mt-1 tabular-nums">
                    {kpi.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-[#792509]/15 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#792509]">
                  Free-Tier Quota & Integration Status ({overview.integrations.length} Services)
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('health')}
                  className="text-xs font-semibold text-[#C3440C] hover:underline"
                >
                  Open Integration Health Console →
                </button>
              </div>
              <div className="divide-y divide-[#792509]/10">
                {overview.integrations.map((integ) => (
                  <div key={integ.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#302019]">{integ.name}</p>
                      <p className="text-[#302019]/70">{integ.billingNote}</p>
                      {integ.lastError && <p className="text-amber-800 mt-0.5">{integ.lastError}</p>}
                    </div>
                    <span className="font-mono font-semibold text-[#C3440C] shrink-0">
                      {integ.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2 text-xs">
                <h3 className="font-bold text-[#792509]">Language Split</h3>
                {overview.languageBreakdown.length === 0 ? (
                  <p className="text-[#302019]/60">No consented visitor events recorded yet.</p>
                ) : (
                  overview.languageBreakdown.map((l) => (
                    <div key={l.language} className="flex justify-between">
                      <span>{l.language === 'ta' ? 'Tamil (தமிழ்)' : 'English'}</span>
                      <span className="font-mono font-semibold tabular-nums">{l.count}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2 text-xs">
                <h3 className="font-bold text-[#792509]">Device Split</h3>
                {overview.deviceBreakdown.length === 0 ? (
                  <p className="text-[#302019]/60">No device analytics recorded yet.</p>
                ) : (
                  overview.deviceBreakdown.map((d) => (
                    <div key={d.device_category} className="flex justify-between">
                      <span className="capitalize">{d.device_category}</span>
                      <span className="font-mono font-semibold tabular-nums">{d.count}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2 text-xs">
                <h3 className="font-bold text-[#792509]">Review Sentiment</h3>
                {overview.sentimentBreakdown.length === 0 ? (
                  <p className="text-[#302019]/60">No customer reviews submitted yet.</p>
                ) : (
                  overview.sentimentBreakdown.map((s) => (
                    <div key={s.sentiment} className="flex justify-between">
                      <span className="capitalize">{s.sentiment}</span>
                      <span className="font-mono font-semibold tabular-nums">{s.count}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold text-[#792509]">
                Orders & Official WhatsApp Cloud API Queue
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/pos/recover-orders', {
                      method: 'POST',
                      headers: authHeaders,
                    });
                    const d = (await res.json()) as {
                      recovered?: number;
                      attempted?: number;
                      error?: string;
                    };
                    if (!res.ok) {
                      setStatusNotice(d.error || 'Could not recover POS orders.');
                    } else {
                      setStatusNotice(
                        `POS recovery checked ${d.attempted ?? 0} pending order(s); synced ${d.recovered ?? 0}.`,
                      );
                    }
                    if (token) await loadAdminData(token);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE]"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Recover Pending POS Orders
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/whatsapp/process-queue', {
                      method: 'POST',
                      headers: authHeaders,
                    });
                    const d = (await res.json()) as {
                      processed?: number;
                      sent?: number;
                      failed?: number;
                      error?: string;
                    };
                    if (!res.ok) {
                      setStatusNotice(d.error || 'Queue processing denied.');
                    } else {
                      setStatusNotice(
                        `Processed ${d.processed ?? 0} queued messages (Sent: ${d.sent ?? 0}, Failed: ${d.failed ?? 0}).`,
                      );
                    }
                    if (token) await loadAdminData(token);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Process WhatsApp Queue
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSection('D');
                    setTab('settings');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-white px-3 py-2 text-xs font-semibold text-[#792509]"
                >
                  <Settings className="w-3.5 h-3.5" /> WhatsApp Settings
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#792509]/15 bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FDF2DE] text-[#792509]">
                  <tr>
                    <th className="p-3">Order Ref</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Pickup</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">POS</th>
                    <th className="p-3">WhatsApp Cloud API</th>
                    <th className="p-3">Update Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#792509]/10">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-[#302019]/65">
                        No takeaway orders submitted yet.
                      </td>
                    </tr>
                  ) : (
                    orders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="p-3 font-mono font-bold text-[#792509]">{ord.orderRef}</td>
                        <td className="p-3">
                          {ord.customerName}
                          <div className="font-mono text-[11px] text-[#302019]/65">{ord.customerPhone}</div>
                        </td>
                        <td className="p-3">{ord.pickupTime}</td>
                        <td className="p-3 font-mono tabular-nums">₹{ord.totalInr}</td>
                        <td className="p-3 font-mono">{ord.posSyncStatus}</td>
                        <td className="p-3 font-mono">{ord.whatsappNotificationStatus}</td>
                        <td className="p-3">
                          <select
                            value={ord.status}
                            onChange={(e) => updateOrderStatus(ord.id, e.target.value as OrderStatus)}
                            className="rounded border border-[#792509]/25 bg-[#FFF8EB] px-2 py-1 text-xs"
                          >
                            {['received', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'].map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2">
                <h3 className="text-sm font-bold text-[#792509]">Durable Outbound Queue ({waQueue.length})</h3>
                {waQueue.length === 0 ? (
                  <p className="text-xs text-[#302019]/65">Queue is empty.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {waQueue.map((q) => (
                      <div key={q.id} className="rounded-lg bg-[#FFF8EB] p-2.5 text-xs space-y-0.5">
                        <div className="flex justify-between font-mono font-semibold">
                          <span>{q.orderRef || q.recipientPhone}</span>
                          <span className="text-[#C3440C]">{q.status}</span>
                        </div>
                        <p className="text-[#302019]/70">
                          {q.messageType} · Attempts: {q.attempts}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2">
                <h3 className="text-sm font-bold text-[#792509]">Inbound & Outbound WhatsApp Log ({waMessages.length})</h3>
                {waMessages.length === 0 ? (
                  <p className="text-xs text-[#302019]/65">No WhatsApp webhook messages logged yet.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {waMessages.map((m) => (
                      <div key={String(m.id)} className="rounded-lg bg-[#FFF8EB] p-2.5 text-xs">
                        <div className="flex justify-between font-mono">
                          <span>{String(m.direction).toUpperCase()} · {String(m.from_phone)}</span>
                          <span>{String(m.gemini_intent || m.status)}</span>
                        </div>
                        <p className="mt-1">{String(m.body)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'menu' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold text-[#792509]">Menu & Paanagam POS Sync</h2>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/admin/pos/sync', { method: 'POST', headers: authHeaders });
                  const d = (await res.json()) as { syncedCount?: number; note?: string; error?: string };
                  setStatusNotice(d.note || d.error || `Synced ${d.syncedCount} items.`);
                  if (token) await loadAdminData(token);
                  await onDataMutated();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Sync POS Menu
              </button>
            </div>

            <form onSubmit={createMenuItem} className="rounded-xl border border-[#792509]/15 bg-white p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={newItemNameTa}
                onChange={(e) => setNewItemNameTa(e.target.value)}
                placeholder="Tamil Name"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={newItemNameEn}
                onChange={(e) => setNewItemNameEn(e.target.value)}
                placeholder="English Name"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <select
                value={newItemCat}
                onChange={(e) => setNewItemCat(e.target.value as typeof newItemCat)}
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              >
                <option value="coffee">Coffee</option>
                <option value="tea">Tea</option>
                <option value="refreshments">Refreshments</option>
                <option value="snacks">Snacks</option>
              </select>
              <input
                type="number"
                required
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(e.target.value)}
                placeholder="Price INR"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs font-mono"
              />
              <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#792509] text-white text-xs font-semibold py-2">
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </form>

            <div className="rounded-2xl border border-[#792509]/15 bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FDF2DE] text-[#792509]">
                  <tr>
                    <th className="p-3">POS ID</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Availability</th>
                    <th className="p-3">Published</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#792509]/10">
                  {menuItems.map((m) => (
                    <tr key={m.id}>
                      <td className="p-3 font-mono">{m.posProductId}</td>
                      <td className="p-3">
                        <span className="font-semibold text-[#792509]">{m.nameTa}</span>
                        <div className="text-[#302019]/70">{m.nameEn}</div>
                      </td>
                      <td className="p-3">{m.category}</td>
                      <td className="p-3 font-mono tabular-nums">₹{m.priceInr}</td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => toggleMenuField(m, { isAvailable: !m.isAvailable })}
                          className={`px-2.5 py-1 rounded text-xs font-semibold ${
                            m.isAvailable ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'
                          }`}
                        >
                          {m.isAvailable ? 'In Stock' : 'Sold Out'}
                        </button>
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => toggleMenuField(m, { isPublished: !m.isPublished })}
                          className="px-2.5 py-1 rounded border border-[#792509]/20 text-xs"
                        >
                          {m.isPublished ? 'Published' : 'Hidden'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'offers' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-[#792509]">Offers & Digital QR Coupons</h2>
            <form onSubmit={createOffer} className="rounded-xl border border-[#792509]/15 bg-white p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={newOfferCode}
                onChange={(e) => setNewOfferCode(e.target.value.toUpperCase())}
                placeholder="CODE (e.g. KAAPI15)"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                value={newOfferTitleTa}
                onChange={(e) => setNewOfferTitleTa(e.target.value)}
                placeholder="Tamil Title"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={newOfferTitleEn}
                onChange={(e) => setNewOfferTitleEn(e.target.value)}
                placeholder="English Title"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
              />
              <input
                type="number"
                required
                value={newOfferVal}
                onChange={(e) => setNewOfferVal(e.target.value)}
                placeholder="% Off"
                className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs font-mono"
              />
              <button type="submit" className="rounded-lg bg-[#C3440C] text-white text-xs font-semibold py-2">
                Create Coupon
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {offers.map((o) => (
                <div key={o.id} className="rounded-xl border border-[#792509]/15 bg-white p-4 flex justify-between items-start gap-3">
                  <div className="space-y-1 text-xs">
                    <p className="font-mono font-bold text-sm text-[#792509]">{o.code}</p>
                    <p className="font-semibold">{o.titleTa} · {o.titleEn}</p>
                    <p className="text-[#302019]/70 tabular-nums">
                      Redeemed: {o.usedCount} / {o.maxUses}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!token) return;
                      await fetch(`/api/admin/offers/${o.id}`, { method: 'DELETE', headers: authHeaders });
                      await loadAdminData(token);
                      await onDataMutated();
                    }}
                    className="p-2 text-[#302019]/50 hover:text-red-700"
                    aria-label="Delete coupon"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'ai' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[#792509]">Gemini AI Marketing & Story Studio</h2>
              <p className="text-xs text-[#302019]/75">
                All AI-generated captions, offers, and Coffee & Stories blogs are saved as drafts for explicit admin approval.
              </p>
            </div>

            <form onSubmit={generateAi} className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={aiKind}
                  onChange={(e) => setAiKind(e.target.value as typeof aiKind)}
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
                >
                  <option value="social_caption">Instagram / Facebook Caption</option>
                  <option value="daily_offer">Daily Special Offer Idea</option>
                  <option value="festival_idea">Tamil Festival Campaign</option>
                  <option value="blog_draft">Coffee & Stories Blog Draft</option>
                  <option value="menu_description">Menu Item Description</option>
                  <option value="whatsapp_campaign">WhatsApp Campaign Draft (Approval Gate)</option>
                </select>
                <select
                  value={aiPlatform}
                  onChange={(e) => setAiPlatform(e.target.value)}
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
                >
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                  <option value="blog">Coffee & Stories Blog</option>
                  <option value="whatsapp">WhatsApp Cloud API</option>
                </select>
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Topic or Tamil festival"
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={aiLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#792509]"
              >
                <Sparkles className="w-4 h-4" />
                <span>{aiLoading ? 'Generating Draft...' : 'Generate Bilingual Draft'}</span>
              </button>
            </form>

            <div className="space-y-4">
              {drafts.map((d) => (
                <div key={d.id} className="rounded-xl border border-[#792509]/15 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-semibold text-[#C3440C]">
                      {d.kind} · {d.platform} · STATUS: {d.status.toUpperCase()}
                    </span>
                    <span className="text-[11px] text-[#302019]/60">
                      {new Date(d.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="font-bold text-[#792509]">{d.title}</h3>
                  <p className="text-xs leading-relaxed bg-[#FFF8EB] p-3 rounded-lg">{d.contentTa}</p>
                  <p className="text-xs leading-relaxed bg-[#FDF2DE]/60 p-3 rounded-lg">{d.contentEn}</p>
                  <p className="text-xs font-mono text-[#792509]">{d.hashtags}</p>

                  {d.status === 'draft' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!token) return;
                          await fetch(`/api/admin/ai/drafts/${d.id}/approve`, {
                            method: 'POST',
                            headers: authHeaders,
                          });
                          await loadAdminData(token);
                          await onDataMutated();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve {d.kind === 'blog_draft' ? '& Publish Story' : ''}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!token) return;
                          await fetch(`/api/admin/ai/drafts/${d.id}/reject`, {
                            method: 'POST',
                            headers: authHeaders,
                          });
                          await loadAdminData(token);
                        }}
                        className="rounded-lg border border-[#792509]/25 px-3 py-1.5 text-xs font-medium"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Free Canvas Kolam Poster Generator (Uses Official Logo + Existing Product Photos) */}
            <div className="rounded-2xl border border-[#792509]/20 bg-white p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#792509]">
                  Free Kolam Social Promo Poster Generator (HTML5 Canvas)
                </h3>
                <p className="text-xs text-[#302019]/75">
                  Renders a branded 1080×1080 Tamil/English poster using the official Paanagam logo and café photography with zero paid image API cost.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <input
                  type="text"
                  value={posterTitleTa}
                  onChange={(e) => setPosterTitleTa(e.target.value)}
                  placeholder="Tamil Headline"
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <input
                  type="text"
                  value={posterTitleEn}
                  onChange={(e) => setPosterTitleEn(e.target.value)}
                  placeholder="English Headline"
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <input
                  type="text"
                  value={posterOfferText}
                  onChange={(e) => setPosterOfferText(e.target.value)}
                  placeholder="Promo / Coupon Line"
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <select
                  value={posterImg}
                  onChange={(e) => setPosterImg(e.target.value)}
                  className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                >
                  <option value="/src/assets/images/hero_filter_coffee_1795685332466.jpg">Filter Coffee</option>
                  <option value="/src/assets/images/menu_karupatti_coffee_1795685331508.jpg">Karupatti Coffee</option>
                  <option value="/src/assets/images/menu_paanagam_cooler_1795685333350.jpg">Traditional Paanagam</option>
                  <option value="/src/assets/images/menu_herbal_teas_1795685332472.jpg">Herbal Teas</option>
                  <option value="/src/assets/images/menu_cafe_snacks_1795685332979.jpg">Café Snacks</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    const canvas = document.createElement('canvas');
                    canvas.width = 1080;
                    canvas.height = 1080;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return;
                    ctx.fillStyle = '#FFF8EB';
                    ctx.fillRect(0, 0, 1080, 1080);

                    ctx.strokeStyle = '#792509';
                    ctx.lineWidth = 10;
                    ctx.strokeRect(28, 28, 1024, 1024);
                    ctx.strokeStyle = '#C3440C';
                    ctx.lineWidth = 3;
                    ctx.strokeRect(46, 46, 988, 988);

                    const loadImg = (src: string) =>
                      new Promise<HTMLImageElement>((resolve, reject) => {
                        const img = new Image();
                        img.crossOrigin = 'anonymous';
                        img.onload = () => resolve(img);
                        img.onerror = reject;
                        img.src = src;
                      });

                    try {
                      const [logo, photo] = await Promise.all([
                        loadImg('/assets/aistudio/llogo_d890f730.jpg'),
                        loadImg(posterImg),
                      ]);
                      ctx.drawImage(logo, 0, 0, logo.width - 8, logo.height, 340, 72, 400, 174);
                      ctx.drawImage(photo, 120, 275, 840, 500);
                    } catch {
                      // fallback cleanly if an image fails to load
                    }

                    ctx.fillStyle = '#792509';
                    ctx.font = 'bold 42px "Noto Sans Tamil", sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(posterTitleTa, 540, 850);

                    ctx.fillStyle = '#302019';
                    ctx.font = 'bold 30px "Plus Jakarta Sans", sans-serif';
                    ctx.fillText(posterTitleEn, 540, 905);

                    ctx.fillStyle = '#C3440C';
                    ctx.font = 'bold 28px monospace';
                    ctx.fillText(posterOfferText, 540, 960);

                    ctx.fillStyle = '#792509';
                    ctx.font = '20px sans-serif';
                    ctx.fillText('3/15 Trichy Road, Valayapatty, Namakkal · +91 7871797171', 540, 1005);

                    setPosterPreviewUrl(canvas.toDataURL('image/png'));
                  }}
                  className="rounded-lg bg-[#792509] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C3440C]"
                >
                  Render Kolam Poster Preview
                </button>
                {posterPreviewUrl && (
                  <a
                    href={posterPreviewUrl}
                    download="paanagam-kolam-poster.png"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 px-4 py-2 text-xs font-semibold text-[#792509]"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PNG
                  </a>
                )}
              </div>
              {posterPreviewUrl && (
                <img
                  src={posterPreviewUrl}
                  alt="Generated Kolam Promo Poster"
                  className="w-64 rounded-xl border border-[#792509]/20"
                />
              )}
            </div>
          </div>
        )}

        {tab === 'reviews' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-[#792509]">Customer Feedback & AI Sentiment</h2>
            {reviews.length === 0 ? (
              <div className="rounded-xl border border-[#792509]/15 bg-white p-8 text-center text-xs text-[#302019]/70">
                No customer reviews submitted yet.
              </div>
            ) : (
              reviews.map((rv) => (
                <div key={rv.id} className="rounded-xl border border-[#792509]/15 bg-white p-5 space-y-3">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-[#792509]">{rv.customerName} · {rv.rating}/5 ★</span>
                    <span className="font-mono font-semibold text-[#C3440C]">
                      AI Sentiment: {rv.sentiment.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm">{rv.comment}</p>
                  <textarea
                    rows={2}
                    value={replyEdits[rv.id] || ''}
                    onChange={(e) => setReplyEdits((p) => ({ ...p, [rv.id]: e.target.value }))}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] p-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!token) return;
                      await fetch(`/api/admin/reviews/${rv.id}/approve-reply`, {
                        method: 'POST',
                        headers: authHeaders,
                        body: JSON.stringify({ replyText: replyEdits[rv.id] }),
                      });
                      setStatusNotice('Approved and published owner reply.');
                      await loadAdminData(token);
                      await onDataMutated();
                    }}
                    className="rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white"
                  >
                    {rv.isApprovedReply ? 'Update Approved Reply' : 'Approve & Publish Reply'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'cms' && settings && (
          <div className="space-y-5">
            <h2 className="text-2xl font-bold text-[#792509]">Website Content, Launch Override & Policies CMS</h2>
            <div className="rounded-2xl border border-[#792509]/15 bg-white p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Hero Headline (Tamil)</label>
                  <input
                    type="text"
                    value={settings.heroHeadlineTa}
                    onChange={(e) => setSettings({ ...settings, heroHeadlineTa: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Hero Headline (English)</label>
                  <input
                    type="text"
                    value={settings.heroHeadlineEn}
                    onChange={(e) => setSettings({ ...settings, heroHeadlineEn: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Launch Mode Override</label>
                  <select
                    value={settings.launchOverrideMode}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        launchOverrideMode: e.target.value as SiteSettings['launchOverrideMode'],
                      })
                    }
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  >
                    <option value="auto">Auto (Countdown until 27 Dec 2026)</option>
                    <option value="countdown">Force Pre-Launch Countdown</option>
                    <option value="live">Override: Live Café Mode</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Opening Announcement (TA)</label>
                  <input
                    type="text"
                    value={settings.openingAnnouncementTa}
                    onChange={(e) => setSettings({ ...settings, openingAnnouncementTa: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Opening Announcement (EN)</label>
                  <input
                    type="text"
                    value={settings.openingAnnouncementEn}
                    onChange={(e) => setSettings({ ...settings, openingAnnouncementEn: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Founder / Heritage Notes (TA)</label>
                  <textarea
                    rows={2}
                    value={settings.founderNotesTa}
                    onChange={(e) => setSettings({ ...settings, founderNotesTa: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Founder / Heritage Notes (EN)</label>
                  <textarea
                    rows={2}
                    value={settings.founderNotesEn}
                    onChange={(e) => setSettings({ ...settings, founderNotesEn: e.target.value })}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => saveSettingsPatch(settings)}
                className="rounded-lg bg-[#C3440C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#792509]"
              >
                Save & Publish Website Content
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!token) return;
                  await fetch('/api/admin/stories', {
                    method: 'POST',
                    headers: authHeaders,
                    body: JSON.stringify({
                      titleTa: storyTitleTa,
                      titleEn: storyTitleEn,
                      contentTa: storyBodyTa,
                      contentEn: storyBodyEn,
                      status: 'published',
                    }),
                  });
                  setStoryTitleTa('');
                  setStoryTitleEn('');
                  setStoryBodyTa('');
                  setStoryBodyEn('');
                  setStatusNotice('Published new Coffee & Stories article.');
                  await onDataMutated();
                }}
                className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2.5"
              >
                <h3 className="font-bold text-[#792509]">Publish Coffee & Stories Article</h3>
                <input
                  type="text"
                  required
                  value={storyTitleTa}
                  onChange={(e) => setStoryTitleTa(e.target.value)}
                  placeholder="Title (Tamil)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={storyTitleEn}
                  onChange={(e) => setStoryTitleEn(e.target.value)}
                  placeholder="Title (English)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <textarea
                  rows={2}
                  required
                  value={storyBodyTa}
                  onChange={(e) => setStoryBodyTa(e.target.value)}
                  placeholder="Story content (Tamil)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <textarea
                  rows={2}
                  required
                  value={storyBodyEn}
                  onChange={(e) => setStoryBodyEn(e.target.value)}
                  placeholder="Story content (English)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <button type="submit" className="w-full rounded-lg bg-[#792509] py-2 font-semibold text-white">
                  Publish Story
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!token) return;
                  await fetch('/api/admin/gallery', {
                    method: 'POST',
                    headers: authHeaders,
                    body: JSON.stringify({
                      category: 'beverages',
                      titleTa: galTitleTa,
                      titleEn: galTitleEn,
                      mediaUrl: galUrl,
                      thumbnailUrl: galUrl,
                      consentVerified: true,
                    }),
                  });
                  setGalTitleTa('');
                  setGalTitleEn('');
                  setStatusNotice('Added new gallery item.');
                  await onDataMutated();
                }}
                className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2.5"
              >
                <h3 className="font-bold text-[#792509]">Add Gallery Photo</h3>
                <input
                  type="text"
                  required
                  value={galTitleTa}
                  onChange={(e) => setGalTitleTa(e.target.value)}
                  placeholder="Title (Tamil)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={galTitleEn}
                  onChange={(e) => setGalTitleEn(e.target.value)}
                  placeholder="Title (English)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={galUrl}
                  onChange={(e) => setGalUrl(e.target.value)}
                  placeholder="Image URL"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <button type="submit" className="w-full rounded-lg bg-[#792509] py-2 font-semibold text-white">
                  Add to Gallery
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!token) return;
                  await fetch('/api/admin/events', {
                    method: 'POST',
                    headers: authHeaders,
                    body: JSON.stringify({
                      titleTa: evtTitleTa,
                      titleEn: evtTitleEn,
                      startDate: evtDate,
                      endDate: evtDate,
                    }),
                  });
                  setEvtTitleTa('');
                  setEvtTitleEn('');
                  setStatusNotice('Published new festival / event.');
                  await onDataMutated();
                }}
                className="rounded-xl border border-[#792509]/15 bg-white p-4 space-y-2.5"
              >
                <h3 className="font-bold text-[#792509]">Create Café Event</h3>
                <input
                  type="text"
                  required
                  value={evtTitleTa}
                  onChange={(e) => setEvtTitleTa(e.target.value)}
                  placeholder="Event Title (Tamil)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={evtTitleEn}
                  onChange={(e) => setEvtTitleEn(e.target.value)}
                  placeholder="Event Title (English)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <input
                  type="date"
                  required
                  value={evtDate}
                  onChange={(e) => setEvtDate(e.target.value)}
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2"
                />
                <button type="submit" className="w-full rounded-lg bg-[#792509] py-2 font-semibold text-white">
                  Publish Event
                </button>
              </form>
            </div>
          </div>
        )}

        {tab === 'inbox' && (
          <AdminWhatsAppInbox
            token={token}
            onRefreshGlobal={async () => {
              if (token) await loadAdminData(token);
            }}
          />
        )}

        {tab === 'whatsapp' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-[#792509]">WhatsApp Cloud API Settings</h2>
            <div className="rounded-2xl border border-[#792509]/15 bg-white p-5">
              <WhatsAppSettings
                token={token}
                onRefreshAll={async () => {
                  if (token) await loadAdminData(token);
                }}
              />
            </div>
          </div>
        )}

        {tab === 'health' && overview && (
          <AdminIntegrationHealth
            token={token}
            integrations={overview.integrations}
            usage={overview.usage}
            onRefresh={async () => {
              if (token) await loadAdminData(token);
            }}
            onNavigateSettingsSection={(sec) => {
              setSettingsSection(sec);
              setTab('settings');
            }}
          />
        )}

        {tab === 'settings' && (
          <AdminSettingsModule
            token={token}
            initialSection={settingsSection}
            onRefreshAll={async () => {
              if (token) await loadAdminData(token);
              await onDataMutated();
            }}
          />
        )}

        {tab === 'wizard' && settings && overview && (
          <AdminIntegrationsWizard
            token={token}
            settings={settings}
            integrations={overview.integrations}
            onSaveSettings={saveSettingsPatch}
            onRefresh={async () => {
              if (token) await loadAdminData(token);
            }}
          />
        )}

        {tab === 'backup' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-[#792509]">Backup, Recovery & Audit Logs</h2>

            <div className="rounded-xl border border-[#792509]/15 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-[#792509] text-sm">Manual JSON Snapshot Export</h3>
                  <p className="text-xs text-[#302019]/75">
                    Free local export of settings, menu catalog, offers, stories, gallery, and events.
                    Never overwrites external POS records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/backup/export', { headers: authHeaders });
                    const data = await res.json();
                    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `paanagam-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#792509] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Download className="w-3.5 h-3.5" /> Export Backup
                </button>
              </div>

              <div className="border-t border-[#792509]/10 pt-4 space-y-3">
                <h3 className="font-bold text-[#792509] text-sm flex items-center gap-1.5">
                  <Database className="w-4 h-4" /> Preview & Restore Settings Snapshot
                </h3>
                <textarea
                  rows={4}
                  value={restoreJson}
                  onChange={(e) => setRestoreJson(e.target.value)}
                  placeholder="Paste exported Paanagam backup JSON here to preview before restoring..."
                  className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] p-3 text-xs font-mono"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const parsed = JSON.parse(restoreJson);
                        const res = await fetch('/api/admin/backup/preview', {
                          method: 'POST',
                          headers: authHeaders,
                          body: JSON.stringify(parsed),
                        });
                        setRestorePreview(await res.json());
                      } catch {
                        setStatusNotice('Invalid JSON backup payload.');
                      }
                    }}
                    className="rounded-lg border border-[#792509]/25 px-3 py-1.5 text-xs font-semibold"
                  >
                    Preview Backup
                  </button>

                  {restorePreview?.valid && (
                    <>
                      <label className="flex items-center gap-1.5 text-xs">
                        <input
                          type="checkbox"
                          checked={restoreConfirm}
                          onChange={(e) => setRestoreConfirm(e.target.checked)}
                        />
                        Confirm restore settings (Menu: {restorePreview.counts.menuItems}, Offers:{' '}
                        {restorePreview.counts.offersCoupons})
                      </label>
                      <button
                        type="button"
                        disabled={!restoreConfirm}
                        onClick={async () => {
                          await fetch('/api/admin/backup/restore', {
                            method: 'POST',
                            headers: authHeaders,
                            body: JSON.stringify({ confirmed: true, snapshot: JSON.parse(restoreJson) }),
                          });
                          setStatusNotice('Settings restored cleanly.');
                          if (token) await loadAdminData(token);
                          await onDataMutated();
                        }}
                        className="rounded-lg bg-[#C3440C] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                      >
                        Restore Settings
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#792509]/15 bg-white p-5 space-y-2">
              <h3 className="font-bold text-[#792509] text-sm">Recent Security & Admin Audit Logs</h3>
              <div className="max-h-64 overflow-y-auto divide-y divide-[#792509]/10 text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2 flex justify-between gap-4">
                    <span>
                      <strong className="text-[#792509]">{log.action}</strong> · {log.details} ({log.actor})
                    </span>
                    <span className="font-mono text-[11px] text-[#302019]/60 shrink-0">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
