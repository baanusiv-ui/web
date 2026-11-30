import crypto from 'crypto';
import { db, getSiteSettingsFromDb, getUsageCostSummary, incrementUsageCounter } from './db.ts';
import { recordAudit } from './auth.ts';
import { analyzeInboundWhatsAppMessage } from './geminiService.ts';

export interface MetaWhatsAppTemplateDef {
  name: string;
  purpose: string;
  language: 'ta' | 'en' | 'en_US';
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  status: string;
}

export interface MetaWhatsAppConfig {
  appId: string;
  appSecret: string;
  wabaId: string;
  phoneNumberId: string;
  systemUserToken: string;
  webhookVerifyToken: string;
  graphApiVersion: string;
  businessDisplayName: string;
  businessNumber: string;
  defaultLanguage: 'ta' | 'en';
  messagingEnabled: boolean;
  paidCampaignsApproved: boolean;
  approvedTemplates: MetaWhatsAppTemplateDef[];
  tokenExpiresAt: string | null;
  lastTokenCheck?: string | null;
  lastPermissionCheck?: string | null;
}

export const DEFAULT_TEMPLATES: MetaWhatsAppTemplateDef[] = [
  {
    name: 'paanagam_order_received',
    purpose: 'Order Received Confirmation',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_order_confirmed',
    purpose: 'Order Confirmed by Counter',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_order_preparing',
    purpose: 'Order Preparing Notification',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_order_ready',
    purpose: 'Order Ready for Pickup',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_order_completed',
    purpose: 'Order Completed Thank You',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_order_cancelled',
    purpose: 'Order Cancelled Notice',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_digital_receipt',
    purpose: 'Digital Order Receipt Summary',
    language: 'en',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_coupon_confirmation',
    purpose: 'Coupon Redemption Confirmation',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_feedback_request',
    purpose: 'Post-Order Customer Feedback Request',
    language: 'ta',
    category: 'UTILITY',
    status: 'configured_template',
  },
  {
    name: 'paanagam_opening_invitation',
    purpose: '27 Dec 2026 Grand Opening Invitation (Marketing Opt-In Only)',
    language: 'ta',
    category: 'MARKETING',
    status: 'requires_meta_approval',
  },
  {
    name: 'paanagam_festival_offers',
    purpose: 'Tamil Festival Offers Broadcast (Marketing Opt-In Only)',
    language: 'ta',
    category: 'MARKETING',
    status: 'requires_meta_approval',
  },
];

function syncWebhookIntegrationRow(cfg: MetaWhatsAppConfig) {
  const missingWebhook: string[] = [];
  if (!cfg.appSecret) missingWebhook.push('META_APP_SECRET');
  if (!cfg.webhookVerifyToken) missingWebhook.push('META_WEBHOOK_VERIFY_TOKEN');
  const webhookStatus = missingWebhook.length === 0 ? 'connected' : 'configuration_required';
  db.prepare(
    `UPDATE integrations SET status = ?, missing_permissions_json = ?, config_json = ? WHERE id = 'meta_webhook'`,
  ).run(
    webhookStatus,
    JSON.stringify(missingWebhook),
    JSON.stringify({
      callbackPath: '/api/webhooks/whatsapp',
      signatureEnforced: Boolean(cfg.appSecret),
      verifyTokenConfigured: Boolean(cfg.webhookVerifyToken),
    }),
  );
}

export function getMetaWhatsAppConfig(): MetaWhatsAppConfig {
  const row = db
    .prepare(`SELECT config_json FROM integrations WHERE id = 'meta_whatsapp_cloud'`)
    .get() as { config_json: string } | undefined;
  const saved = row ? (JSON.parse(row.config_json) as Record<string, unknown>) : {};

  return {
    appId: String(saved.appId || process.env.META_APP_ID || ''),
    appSecret: String(saved.appSecret || process.env.META_APP_SECRET || ''),
    wabaId: String(saved.wabaId || process.env.META_WABA_ID || ''),
    phoneNumberId: String(saved.phoneNumberId || process.env.META_PHONE_NUMBER_ID || ''),
    systemUserToken: String(saved.systemUserToken || process.env.META_SYSTEM_USER_TOKEN || ''),
    webhookVerifyToken: String(saved.webhookVerifyToken || process.env.META_WEBHOOK_VERIFY_TOKEN || ''),
    graphApiVersion: String(saved.graphApiVersion || 'v21.0'),
    businessDisplayName: String(saved.businessDisplayName || 'Paanagam Café'),
    businessNumber: String(saved.businessNumber || '+91 7871797171'),
    defaultLanguage: saved.defaultLanguage === 'en' ? 'en' : 'ta',
    messagingEnabled: saved.messagingEnabled !== undefined ? Boolean(saved.messagingEnabled) : true,
    paidCampaignsApproved: Boolean(saved.paidCampaignsApproved),
    approvedTemplates: (() => {
      const savedList = Array.isArray(saved.approvedTemplates)
        ? (saved.approvedTemplates as MetaWhatsAppTemplateDef[])
        : [];
      if (savedList.length === 0) return DEFAULT_TEMPLATES;
      const byName = new Map(savedList.map((t) => [t.name, t]));
      const merged = DEFAULT_TEMPLATES.map((def) => byName.get(def.name) || def);
      for (const extra of savedList) {
        if (!merged.some((m) => m.name === extra.name)) merged.push(extra);
      }
      return merged;
    })(),
    tokenExpiresAt: saved.tokenExpiresAt ? String(saved.tokenExpiresAt) : null,
    lastTokenCheck: saved.lastTokenCheck ? String(saved.lastTokenCheck) : null,
    lastPermissionCheck: saved.lastPermissionCheck ? String(saved.lastPermissionCheck) : null,
  };
}

export function getSanitizedMetaConfigForAdmin() {
  const cfg = getMetaWhatsAppConfig();
  return {
    appId: cfg.appId,
    hasAppSecret: Boolean(cfg.appSecret),
    wabaId: cfg.wabaId,
    phoneNumberId: cfg.phoneNumberId,
    hasSystemUserToken: Boolean(cfg.systemUserToken),
    hasWebhookVerifyToken: Boolean(cfg.webhookVerifyToken),
    graphApiVersion: cfg.graphApiVersion,
    businessDisplayName: cfg.businessDisplayName,
    businessNumber: cfg.businessNumber,
    defaultLanguage: cfg.defaultLanguage,
    messagingEnabled: cfg.messagingEnabled,
    paidCampaignsApproved: cfg.paidCampaignsApproved,
    approvedTemplates: cfg.approvedTemplates,
    tokenExpiresAt: cfg.tokenExpiresAt,
    lastTokenCheck: cfg.lastTokenCheck || null,
    lastPermissionCheck: cfg.lastPermissionCheck || null,
    webhookCallbackPath: '/api/webhooks/whatsapp',
  };
}

export function isCloudApiReady(cfg: MetaWhatsAppConfig): boolean {
  return Boolean(cfg.messagingEnabled && cfg.phoneNumberId && cfg.systemUserToken && cfg.wabaId);
}

export function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function saveMetaWhatsAppConfig(actor: string, input: Partial<MetaWhatsAppConfig>) {
  const cur = getMetaWhatsAppConfig();
  const next: MetaWhatsAppConfig = {
    appId: input.appId !== undefined ? input.appId.trim() : cur.appId,
    appSecret:
      input.appSecret && input.appSecret.trim().length > 0 ? input.appSecret.trim() : cur.appSecret,
    wabaId: input.wabaId !== undefined ? input.wabaId.trim() : cur.wabaId,
    phoneNumberId: input.phoneNumberId !== undefined ? input.phoneNumberId.trim() : cur.phoneNumberId,
    systemUserToken:
      input.systemUserToken && input.systemUserToken.trim().length > 0
        ? input.systemUserToken.trim()
        : cur.systemUserToken,
    webhookVerifyToken:
      input.webhookVerifyToken && input.webhookVerifyToken.trim().length > 0
        ? input.webhookVerifyToken.trim()
        : cur.webhookVerifyToken,
    graphApiVersion: input.graphApiVersion || cur.graphApiVersion || 'v21.0',
    businessDisplayName:
      input.businessDisplayName !== undefined
        ? input.businessDisplayName.trim() || 'Paanagam Café'
        : cur.businessDisplayName,
    businessNumber:
      input.businessNumber !== undefined ? input.businessNumber.trim() || '+91 7871797171' : cur.businessNumber,
    defaultLanguage: input.defaultLanguage === 'en' ? 'en' : input.defaultLanguage === 'ta' ? 'ta' : cur.defaultLanguage,
    messagingEnabled:
      input.messagingEnabled !== undefined ? Boolean(input.messagingEnabled) : cur.messagingEnabled,
    paidCampaignsApproved:
      input.paidCampaignsApproved !== undefined
        ? Boolean(input.paidCampaignsApproved)
        : cur.paidCampaignsApproved,
    approvedTemplates: input.approvedTemplates || cur.approvedTemplates,
    tokenExpiresAt: input.tokenExpiresAt !== undefined ? input.tokenExpiresAt : cur.tokenExpiresAt,
    lastTokenCheck: cur.lastTokenCheck,
    lastPermissionCheck: cur.lastPermissionCheck,
  };

  const missing: string[] = [];
  if (!next.wabaId) missing.push('META_WABA_ID');
  if (!next.phoneNumberId) missing.push('META_PHONE_NUMBER_ID');
  if (!next.systemUserToken) missing.push('META_SYSTEM_USER_TOKEN');
  if (!next.appSecret) missing.push('META_APP_SECRET');
  if (!next.webhookVerifyToken) missing.push('META_WEBHOOK_VERIFY_TOKEN');

  const status = !next.messagingEnabled
    ? 'disconnected'
    : missing.length === 0
      ? 'sync_pending'
      : 'configuration_required';

  db.prepare(
    `UPDATE integrations SET config_json = ?, missing_permissions_json = ?, status = ? WHERE id = 'meta_whatsapp_cloud'`,
  ).run(JSON.stringify(next), JSON.stringify(missing), status);

  syncWebhookIntegrationRow(next);
  recordAudit(actor, 'META_WA_CONFIG_UPDATED', 'meta_whatsapp_cloud', 'Updated Meta Cloud API settings');
  return getSanitizedMetaConfigForAdmin();
}

export async function testMetaCloudConnection(actor: string) {
  const cfg = getMetaWhatsAppConfig();
  const now = new Date().toISOString();

  if (!cfg.messagingEnabled) {
    db.prepare(
      `UPDATE integrations SET status = 'disconnected', last_tested_at = ?, last_error = ? WHERE id = 'meta_whatsapp_cloud'`,
    ).run(now, 'WhatsApp Cloud API messaging is paused in Admin → Settings → WhatsApp.');
    return {
      status: 'disconnected',
      message: 'WhatsApp Cloud API messaging is currently disabled in Settings.',
    };
  }

  if (!isCloudApiReady(cfg)) {
    const missing: string[] = [];
    if (!cfg.wabaId) missing.push('META_WABA_ID');
    if (!cfg.phoneNumberId) missing.push('META_PHONE_NUMBER_ID');
    if (!cfg.systemUserToken) missing.push('META_SYSTEM_USER_TOKEN');
    if (!cfg.appSecret) missing.push('META_APP_SECRET');
    if (!cfg.webhookVerifyToken) missing.push('META_WEBHOOK_VERIFY_TOKEN');

    db.prepare(
      `UPDATE integrations SET status = 'configuration_required', last_tested_at = ?, last_error = ?, missing_permissions_json = ? WHERE id = 'meta_whatsapp_cloud'`,
    ).run(now, 'Missing Meta WhatsApp Cloud API credentials.', JSON.stringify(missing));

    return {
      status: 'configuration_required',
      message: 'Meta WhatsApp Cloud API credentials are incomplete. Orders are safely queued locally.',
      missingPermissions: missing,
    };
  }

  try {
    const endpoint = `https://graph.facebook.com/${encodeURIComponent(cfg.graphApiVersion)}/${encodeURIComponent(cfg.phoneNumberId)}?fields=display_phone_number,verified_name,quality_rating`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${cfg.systemUserToken}` },
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = (await res.json()) as {
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
      error?: { message?: string; code?: number };
    };

    if (!res.ok || data.error) {
      const errMsg = data.error?.message || `Graph API HTTP ${res.status}`;
      const isAuthErr = data.error?.code === 190 || res.status === 401;
      db.prepare(
        `UPDATE integrations SET status = 'error', last_tested_at = ?, last_error = ?, missing_permissions_json = ? WHERE id = 'meta_whatsapp_cloud'`,
      ).run(
        now,
        isAuthErr ? `Token expired or revoked: ${errMsg}` : errMsg,
        isAuthErr ? JSON.stringify(['Valid System User Access Token']) : '[]',
      );
      return { status: 'error', message: errMsg, tokenInvalid: isAuthErr };
    }

    db.prepare(
      `UPDATE integrations SET status = 'connected', last_tested_at = ?, last_error = NULL, missing_permissions_json = '[]' WHERE id = 'meta_whatsapp_cloud'`,
    ).run(now);
    recordAudit(
      actor,
      'META_WA_TEST_SUCCESS',
      'meta_whatsapp_cloud',
      `Verified ${data.display_phone_number || cfg.phoneNumberId}`,
    );

    return {
      status: 'connected',
      message: `Verified ${data.verified_name || cfg.businessDisplayName} (${data.display_phone_number || cfg.businessNumber})`,
      displayPhoneNumber: data.display_phone_number,
      verifiedName: data.verified_name,
      qualityRating: data.quality_rating || 'UNKNOWN',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to connect to Graph API';
    db.prepare(
      `UPDATE integrations SET status = 'error', last_tested_at = ?, last_error = ? WHERE id = 'meta_whatsapp_cloud'`,
    ).run(now, msg);
    return { status: 'error', message: msg };
  }
}

export async function verifyBusinessNumber(actor: string) {
  const res = await testMetaCloudConnection(actor);
  if (res.status !== 'connected') {
    return { verified: false, ...res };
  }
  const expectedDigits = normalizeIndianPhone(getMetaWhatsAppConfig().businessNumber);
  const actualDigits = normalizeIndianPhone(res.displayPhoneNumber || '');
  const matched = Boolean(actualDigits && actualDigits === expectedDigits);
  return {
    verified: matched,
    status: matched ? 'connected' : 'warning',
    message: matched
      ? `Registered number matches ${getMetaWhatsAppConfig().businessNumber} (${res.verifiedName || 'Paanagam Café'}).`
      : `Connected number (${res.displayPhoneNumber}) differs from expected ${getMetaWhatsAppConfig().businessNumber}.`,
  };
}

export async function verifyAccessToken(actor: string) {
  const cfg = getMetaWhatsAppConfig();
  const now = new Date().toISOString();
  if (!cfg.systemUserToken) {
    return { valid: false, status: 'configuration_required', message: 'System User Access Token is not configured.' };
  }
  try {
    const endpoint =
      cfg.appId && cfg.appSecret
        ? `https://graph.facebook.com/${encodeURIComponent(cfg.graphApiVersion)}/debug_token?input_token=${encodeURIComponent(cfg.systemUserToken)}&access_token=${encodeURIComponent(`${cfg.appId}|${cfg.appSecret}`)}`
        : `https://graph.facebook.com/${encodeURIComponent(cfg.graphApiVersion)}/me?access_token=${encodeURIComponent(cfg.systemUserToken)}`;
    const res = await fetch(endpoint);
    const data = (await res.json()) as {
      data?: { is_valid?: boolean; expires_at?: number; scopes?: string[]; error?: { message?: string } };
      id?: string;
      error?: { message?: string; code?: number };
    };

    if (!res.ok || data.error || data.data?.is_valid === false) {
      const msg = data.data?.error?.message || data.error?.message || 'Access token invalid or revoked';
      db.prepare(
        `UPDATE integrations SET status = 'error', last_error = ?, last_tested_at = ? WHERE id = 'meta_whatsapp_cloud'`,
      ).run(msg, now);
      return { valid: false, status: 'error', message: msg };
    }

    const expiresIso =
      data.data?.expires_at && data.data.expires_at > 0
        ? new Date(data.data.expires_at * 1000).toISOString()
        : null;
    saveMetaWhatsAppConfig(actor, { tokenExpiresAt: expiresIso, lastTokenCheck: now });
    recordAudit(actor, 'META_WA_TOKEN_VERIFIED', 'meta_whatsapp_cloud', expiresIso ? `Expires ${expiresIso}` : 'Non-expiring System User Token verified');
    return {
      valid: true,
      status: 'connected',
      expiresAt: expiresIso,
      scopes: data.data?.scopes || [],
      message: expiresIso
        ? `Token valid until ${new Date(expiresIso).toLocaleDateString()}`
        : 'Long-lived / Non-expiring System User token verified.',
    };
  } catch (err) {
    return { valid: false, status: 'error', message: err instanceof Error ? err.message : 'Token check failed' };
  }
}

export async function verifyWhatsAppPermissions(actor: string) {
  const cfg = getMetaWhatsAppConfig();
  if (!cfg.systemUserToken) {
    return {
      ok: false,
      missingPermissions: ['whatsapp_business_messaging', 'whatsapp_business_management'],
      message: 'System User Access Token required to inspect Meta permissions.',
    };
  }
  try {
    const res = await fetch(
      `https://graph.facebook.com/${encodeURIComponent(cfg.graphApiVersion)}/me/permissions`,
      { headers: { Authorization: `Bearer ${cfg.systemUserToken}` } },
    );
    const data = (await res.json()) as {
      data?: Array<{ permission: string; status: string }>;
      error?: { message?: string };
    };
    if (!res.ok || data.error) {
      return {
        ok: false,
        missingPermissions: ['whatsapp_business_messaging', 'whatsapp_business_management'],
        message: data.error?.message || `HTTP ${res.status}`,
      };
    }
    const granted = new Set(
      (data.data || []).filter((p) => p.status === 'granted').map((p) => p.permission),
    );
    const required = ['whatsapp_business_messaging', 'whatsapp_business_management'];
    const missing = required.filter((r) => !granted.has(r));
    db.prepare(
      `UPDATE integrations SET missing_permissions_json = ?, last_tested_at = ? WHERE id = 'meta_whatsapp_cloud'`,
    ).run(JSON.stringify(missing), new Date().toISOString());
    recordAudit(actor, 'META_WA_PERMISSIONS_CHECKED', 'meta_whatsapp_cloud', missing.length === 0 ? 'All required scopes granted' : `Missing: ${missing.join(', ')}`);
    return {
      ok: missing.length === 0,
      granted: Array.from(granted),
      missingPermissions: missing,
      message:
        missing.length === 0
          ? 'All required WhatsApp permissions (whatsapp_business_messaging, whatsapp_business_management) granted.'
          : `Missing permissions: ${missing.join(', ')}`,
    };
  } catch (err) {
    return {
      ok: false,
      missingPermissions: ['whatsapp_business_messaging', 'whatsapp_business_management'],
      message: err instanceof Error ? err.message : 'Permission check error',
    };
  }
}

export async function retrieveApprovedTemplates(actor: string) {
  const cfg = getMetaWhatsAppConfig();
  if (!cfg.wabaId || !cfg.systemUserToken) {
    return {
      synced: false,
      templates: cfg.approvedTemplates,
      message: 'WABA ID and System User Token are required to retrieve templates from Meta. Showing default Paanagam templates.',
    };
  }
  try {
    const res = await fetch(
      `https://graph.facebook.com/${encodeURIComponent(cfg.graphApiVersion)}/${encodeURIComponent(cfg.wabaId)}/message_templates?fields=name,language,category,status&limit=50`,
      { headers: { Authorization: `Bearer ${cfg.systemUserToken}` } },
    );
    const data = (await res.json()) as {
      data?: Array<{ name: string; language: string; category: string; status: string }>;
      error?: { message?: string };
    };
    if (!res.ok || data.error) {
      return {
        synced: false,
        templates: cfg.approvedTemplates,
        message: data.error?.message || `HTTP ${res.status}`,
      };
    }
    const merged: MetaWhatsAppTemplateDef[] = (data.data || []).map((t) => ({
      name: t.name,
      purpose:
        DEFAULT_TEMPLATES.find((d) => d.name === t.name)?.purpose ||
        t.name.replace(/_/g, ' '),
      language: (t.language === 'en_US' || t.language === 'en' ? t.language : 'ta') as
        | 'ta'
        | 'en'
        | 'en_US',
      category: (t.category === 'MARKETING' || t.category === 'AUTHENTICATION'
        ? t.category
        : 'UTILITY') as 'UTILITY' | 'MARKETING' | 'AUTHENTICATION',
      status: t.status,
    }));

    // Keep local Paanagam definitions if Meta list is empty
    const nextList = merged.length > 0 ? merged : cfg.approvedTemplates;
    saveMetaWhatsAppConfig(actor, { approvedTemplates: nextList });
    db.prepare(`UPDATE integrations SET last_synced_at = ? WHERE id = 'meta_whatsapp_cloud'`).run(
      new Date().toISOString(),
    );
    recordAudit(actor, 'META_WA_TEMPLATES_SYNCED', 'meta_whatsapp_cloud', `Retrieved ${nextList.length} templates`);
    return {
      synced: true,
      templates: nextList,
      message: `Synchronized ${nextList.length} message templates from Meta WABA.`,
    };
  } catch (err) {
    return {
      synced: false,
      templates: cfg.approvedTemplates,
      message: err instanceof Error ? err.message : 'Unable to retrieve templates from Meta',
    };
  }
}

export function testWebhookHandshake(actor: string, baseUrl: string) {
  const cfg = getMetaWhatsAppConfig();
  const now = new Date().toISOString();
  syncWebhookIntegrationRow(cfg);

  if (!cfg.webhookVerifyToken || !cfg.appSecret) {
    db.prepare(
      `UPDATE integrations SET status = 'configuration_required', last_tested_at = ?, last_error = ? WHERE id = 'meta_webhook'`,
    ).run(now, 'Webhook Verify Token and Meta App Secret are required.');
    return {
      status: 'configuration_required',
      message: 'Configure both Webhook Verify Token and Meta App Secret before verifying webhook handshake.',
    };
  }

  // Test HMAC signature routine & verify token readiness locally
  const probePayload = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account', probe: true }));
  const sig = `sha256=${crypto.createHmac('sha256', cfg.appSecret).update(probePayload).digest('hex')}`;
  const sigValid = verifyMetaWebhookSignature(probePayload, sig);

  db.prepare(
    `UPDATE integrations SET status = ?, last_tested_at = ?, last_error = NULL, missing_permissions_json = '[]' WHERE id = 'meta_webhook'`,
  ).run(sigValid ? 'connected' : 'error', now);

  recordAudit(actor, 'META_WEBHOOK_TESTED', 'meta_webhook', `Webhook HMAC + Verify Token check (${sigValid ? 'OK' : 'FAIL'})`);
  return {
    status: sigValid ? 'connected' : 'error',
    callbackUrl: `${baseUrl}/api/webhooks/whatsapp`,
    message: sigValid
      ? `Webhook verification token & X-Hub-Signature-256 HMAC validation ready at ${baseUrl}/api/webhooks/whatsapp`
      : 'Webhook HMAC verification check failed.',
  };
}

export function disconnectWhatsAppIntegration(actor: string) {
  const cur = getMetaWhatsAppConfig();
  const cleared: MetaWhatsAppConfig = {
    ...cur,
    appSecret: '',
    systemUserToken: '',
    webhookVerifyToken: '',
    messagingEnabled: false,
    paidCampaignsApproved: false,
    tokenExpiresAt: null,
  };
  db.prepare(
    `UPDATE integrations SET status = 'disconnected', config_json = ?, missing_permissions_json = ?, last_error = ? WHERE id = 'meta_whatsapp_cloud'`,
  ).run(
    JSON.stringify(cleared),
    JSON.stringify(['META_SYSTEM_USER_TOKEN', 'META_APP_SECRET', 'META_WEBHOOK_VERIFY_TOKEN']),
    'Disconnected by administrator',
  );
  syncWebhookIntegrationRow(cleared);
  recordAudit(actor, 'META_WA_DISCONNECTED', 'meta_whatsapp_cloud', 'Cleared runtime Cloud API tokens and paused messaging');
  return getSanitizedMetaConfigForAdmin();
}

export function enqueueWhatsAppNotification(params: {
  idempotencyKey: string;
  orderId?: string | null;
  orderRef?: string | null;
  recipientPhone: string;
  messageType: string;
  templateName?: string | null;
  category: 'utility' | 'marketing' | 'service';
  textBody: string;
  templateParams?: string[];
  languageCode?: 'ta' | 'en';
}) {
  const existing = db
    .prepare(`SELECT id, status FROM whatsapp_queue WHERE idempotency_key = ?`)
    .get(params.idempotencyKey) as { id: string; status: string } | undefined;

  if (existing) {
    return existing;
  }

  const cfg = getMetaWhatsAppConfig();
  const ready = isCloudApiReady(cfg);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const initialStatus = !cfg.messagingEnabled
    ? 'queued_config_required'
    : ready
      ? 'queued'
      : 'queued_config_required';

  db.prepare(
    `INSERT INTO whatsapp_queue (
      id, idempotency_key, order_id, order_ref, recipient_phone,
      message_type, template_name, category, payload_json, status, attempts, next_retry_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
  ).run(
    id,
    params.idempotencyKey,
    params.orderId || null,
    params.orderRef || null,
    normalizeIndianPhone(params.recipientPhone),
    params.messageType,
    params.templateName || null,
    params.category,
    JSON.stringify({
      textBody: params.textBody,
      templateParams: params.templateParams || [],
      languageCode: params.languageCode || cfg.defaultLanguage || 'ta',
    }),
    initialStatus,
    ready ? now : null,
    now,
    now,
  );

  return { id, status: initialStatus };
}

export async function processWhatsAppQueueOnce(): Promise<{ processed: number; sent: number; failed: number }> {
  const cfg = getMetaWhatsAppConfig();
  if (!isCloudApiReady(cfg)) {
    return { processed: 0, sent: 0, failed: 0 };
  }

  const now = new Date().toISOString();
  const dueRows = db
    .prepare(
      `SELECT * FROM whatsapp_queue
       WHERE status IN ('queued', 'failed')
       AND attempts < 5
       AND (next_retry_at IS NULL OR next_retry_at <= ?)
       ORDER BY created_at ASC LIMIT 10`,
    )
    .all(now) as Array<{
    id: string;
    order_id: string | null;
    order_ref: string | null;
    recipient_phone: string;
    message_type: string;
    template_name: string | null;
    category: 'utility' | 'marketing' | 'service';
    payload_json: string;
    attempts: number;
  }>;

  let sent = 0;
  let failed = 0;
  const settings = getSiteSettingsFromDb();

  for (const job of dueRows) {
    const usage = getUsageCostSummary();

    if (usage.whatsappTodayCount >= Number(settings.waDailyMessageLimit || 150)) {
      db.prepare(
        `UPDATE whatsapp_queue SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?`,
      ).run('Daily WhatsApp message safety limit reached.', now, job.id);
      failed += 1;
      continue;
    }

    if (job.category === 'marketing' && (!cfg.paidCampaignsApproved || !settings.paidFeaturesApproved)) {
      db.prepare(
        `UPDATE whatsapp_queue SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?`,
      ).run('Marketing campaign dispatch requires explicit admin billing approval.', now, job.id);
      failed += 1;
      continue;
    }

    const payload = JSON.parse(job.payload_json) as {
      textBody: string;
      templateParams: string[];
      languageCode: string;
    };

    const body =
      job.template_name && job.category !== 'service'
        ? {
            messaging_product: 'whatsapp',
            to: job.recipient_phone,
            type: 'template',
            template: {
              name: job.template_name,
              language: { code: payload.languageCode === 'en' ? 'en_US' : 'ta' },
              components:
                payload.templateParams.length > 0
                  ? [
                      {
                        type: 'body',
                        parameters: payload.templateParams.map((txt) => ({ type: 'text', text: txt })),
                      },
                    ]
                  : undefined,
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: job.recipient_phone,
            type: 'text',
            text: { preview_url: false, body: payload.textBody },
          };

    try {
      const url = `https://graph.facebook.com/${encodeURIComponent(cfg.graphApiVersion)}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.systemUserToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      const respJson = (await res.json()) as {
        messages?: Array<{ id: string }>;
        error?: { message?: string };
      };

      if (!res.ok || !respJson.messages?.[0]?.id) {
        const errMsg = respJson.error?.message || `Graph API HTTP ${res.status}`;
        const nextAttempts = job.attempts + 1;
        const backoffMinutes = Math.min(30, Math.pow(2, nextAttempts));
        const nextRetry = new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();

        db.prepare(
          `UPDATE whatsapp_queue SET status = 'failed', attempts = ?, next_retry_at = ?, error_message = ?, updated_at = ? WHERE id = ?`,
        ).run(nextAttempts, nextRetry, errMsg, now, job.id);

        if (job.order_id) {
          db.prepare(
            `UPDATE orders SET whatsapp_notification_status = 'delivery_failed_retrying', whatsapp_last_error = ?, updated_at = ? WHERE id = ?`,
          ).run(errMsg, now, job.order_id);
        }
        failed += 1;
        continue;
      }

      const wamid = respJson.messages[0].id;
      db.prepare(
        `UPDATE whatsapp_queue SET status = 'sent', wamid = ?, attempts = ?, error_message = NULL, updated_at = ? WHERE id = ?`,
      ).run(wamid, job.attempts + 1, now, job.id);

      db.prepare(
        `INSERT OR IGNORE INTO whatsapp_messages (id, wamid, direction, from_phone, to_phone, message_type, body, linked_order_ref, status, raw_json, is_read_by_admin, created_at)
         VALUES (?, ?, 'outbound', ?, ?, ?, ?, ?, 'sent', ?, 1, ?)`,
      ).run(
        crypto.randomUUID(),
        wamid,
        cfg.businessNumber,
        job.recipient_phone,
        job.message_type,
        payload.textBody,
        job.order_ref || null,
        JSON.stringify(respJson),
        now,
      );

      db.prepare(
        `INSERT INTO whatsapp_conversations (phone, last_message_at, last_message_preview)
         VALUES (?, ?, ?)
         ON CONFLICT(phone) DO UPDATE SET
           last_message_at = excluded.last_message_at,
           last_message_preview = excluded.last_message_preview`,
      ).run(job.recipient_phone, now, payload.textBody.slice(0, 120));

      const estInr =
        job.category === 'marketing' ? 0.88 : job.category === 'utility' ? 0.13 : 0;
      incrementUsageCounter(
        job.category === 'marketing'
          ? 'whatsapp_marketing'
          : job.category === 'utility'
            ? 'whatsapp_utility'
            : 'whatsapp_service',
        estInr,
      );

      if (job.order_id) {
        db.prepare(
          `UPDATE orders SET whatsapp_notification_status = 'sent', whatsapp_last_error = NULL, updated_at = ? WHERE id = ?`,
        ).run(now, job.order_id);
      }
      sent += 1;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Network error sending Cloud API message';
      const nextAttempts = job.attempts + 1;
      const nextRetry = new Date(Date.now() + nextAttempts * 2 * 60 * 1000).toISOString();
      db.prepare(
        `UPDATE whatsapp_queue SET status = 'failed', attempts = ?, next_retry_at = ?, error_message = ?, updated_at = ? WHERE id = ?`,
      ).run(nextAttempts, nextRetry, errMsg, now, job.id);
      failed += 1;
    }
  }

  return { processed: dueRows.length, sent, failed };
}

export function verifyMetaWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  const cfg = getMetaWhatsAppConfig();
  if (!cfg.appSecret) {
    return false;
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const providedSig = signatureHeader.slice(7);
  const expectedSig = crypto.createHmac('sha256', cfg.appSecret).update(rawBody).digest('hex');
  try {
    const bufA = Buffer.from(providedSig, 'hex');
    const bufB = Buffer.from(expectedSig, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export async function handleMetaWebhookPayload(payload: Record<string, unknown>) {
  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  const now = new Date().toISOString();
  const cfg = getMetaWhatsAppConfig();
  let processedEvents = 0;

  for (const entry of entries as Array<Record<string, unknown>>) {
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const change of changes as Array<Record<string, unknown>>) {
      const value = (change.value || {}) as Record<string, unknown>;

      // Optional contact profile names from Meta payload
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const contactNames = new Map<string, string>();
      for (const c of contacts as Array<{ wa_id?: string; profile?: { name?: string } }>) {
        if (c.wa_id && c.profile?.name) {
          contactNames.set(normalizeIndianPhone(c.wa_id), c.profile.name);
        }
      }

      // 1. Handle delivery & read statuses
      const statuses = Array.isArray(value.statuses) ? value.statuses : [];
      for (const st of statuses as Array<{ id?: string; status?: string; errors?: Array<{ message?: string }> }>) {
        if (!st.id || !st.status) continue;
        const mapped =
          st.status === 'delivered' || st.status === 'read' || st.status === 'sent'
            ? st.status
            : 'failed';
        const errText = st.errors?.[0]?.message || null;

        db.prepare(
          `UPDATE whatsapp_queue SET status = ?, error_message = COALESCE(?, error_message), updated_at = ? WHERE wamid = ?`,
        ).run(mapped, errText, now, st.id);

        db.prepare(
          `UPDATE whatsapp_messages SET status = ? WHERE wamid = ?`,
        ).run(mapped, st.id);

        const queueRow = db
          .prepare(`SELECT order_id FROM whatsapp_queue WHERE wamid = ?`)
          .get(st.id) as { order_id: string | null } | undefined;

        if (queueRow?.order_id) {
          db.prepare(
            `UPDATE orders SET whatsapp_notification_status = ?, whatsapp_last_error = ?, updated_at = ? WHERE id = ?`,
          ).run(mapped, errText, now, queueRow.order_id);
        }
        processedEvents += 1;
      }

      // 2. Handle incoming customer messages (text, interactive, media)
      const messages = Array.isArray(value.messages) ? value.messages : [];
      for (const msg of messages as Array<{
        id?: string;
        from?: string;
        type?: string;
        text?: { body?: string };
        interactive?: {
          type?: string;
          button_reply?: { id?: string; title?: string };
          list_reply?: { id?: string; title?: string; description?: string };
        };
        image?: { id?: string; caption?: string };
        audio?: { id?: string };
        video?: { id?: string; caption?: string };
        document?: { id?: string; filename?: string; caption?: string };
      }>) {
        if (!msg.id || !msg.from) continue;

        const exists = db.prepare(`SELECT id FROM whatsapp_messages WHERE wamid = ?`).get(msg.id);
        if (exists) continue;

        const cleanPhone = normalizeIndianPhone(msg.from);
        let bodyText = '';
        let mediaUrl: string | null = null;
        let interactivePayload: string | null = null;

        if (msg.type === 'interactive' && msg.interactive) {
          const btn = msg.interactive.button_reply;
          const lst = msg.interactive.list_reply;
          bodyText = btn?.title || lst?.title || '[Interactive Selection]';
          interactivePayload = JSON.stringify(msg.interactive);
        } else if (msg.image) {
          bodyText = msg.image.caption || '[Image Attachment]';
          mediaUrl = msg.image.id ? `meta-media://${msg.image.id}` : null;
        } else if (msg.audio) {
          bodyText = '[Voice / Audio Message]';
          mediaUrl = msg.audio.id ? `meta-media://${msg.audio.id}` : null;
        } else if (msg.video) {
          bodyText = msg.video.caption || '[Video Attachment]';
          mediaUrl = msg.video.id ? `meta-media://${msg.video.id}` : null;
        } else if (msg.document) {
          bodyText = msg.document.caption || msg.document.filename || '[Document Attachment]';
          mediaUrl = msg.document.id ? `meta-media://${msg.document.id}` : null;
        } else {
          bodyText = msg.text?.body || `[${msg.type || 'message'}]`;
        }

        const analysis = await analyzeInboundWhatsAppMessage(bodyText, cleanPhone);

        // Link POS customer / recent order if phone matches
        const latestOrder = db
          .prepare(
            `SELECT order_ref, customer_name, whatsapp_consent FROM orders
             WHERE REPLACE(REPLACE(customer_phone, '+', ''), ' ', '') LIKE ?
             ORDER BY created_at DESC LIMIT 1`,
          )
          .get(`%${cleanPhone.slice(-10)}`) as
          | { order_ref: string; customer_name: string; whatsapp_consent: number }
          | undefined;

        const linkedRef = analysis.orderRef || latestOrder?.order_ref || null;
        const customerName = contactNames.get(cleanPhone) || latestOrder?.customer_name || '';

        db.prepare(
          `INSERT INTO whatsapp_messages (
            id, wamid, direction, from_phone, to_phone, message_type, body,
            detected_language, gemini_intent, sentiment, linked_order_ref, status,
            raw_json, ai_suggested_reply_ta, ai_suggested_reply_en, media_url, interactive_payload, is_read_by_admin, created_at
          ) VALUES (?, ?, 'inbound', ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?, ?, ?, 0, ?)`,
        ).run(
          crypto.randomUUID(),
          msg.id,
          cleanPhone,
          cfg.businessNumber,
          msg.type || 'text',
          bodyText,
          analysis.language,
          analysis.intent,
          analysis.sentiment,
          linkedRef,
          JSON.stringify(msg),
          analysis.replyTa,
          analysis.replyEn,
          mediaUrl,
          interactivePayload,
          now,
        );

        // Upsert conversation with AI assist defaulting OFF (0)
        db.prepare(
          `INSERT INTO whatsapp_conversations (
            phone, customer_name, unread_count, ai_assist_enabled, human_takeover,
            consent_granted, last_message_at, last_message_preview, last_inbound_at, linked_order_ref
          ) VALUES (?, ?, 1, 0, 0, ?, ?, ?, ?, ?)
          ON CONFLICT(phone) DO UPDATE SET
            customer_name = CASE WHEN excluded.customer_name != '' THEN excluded.customer_name ELSE whatsapp_conversations.customer_name END,
            unread_count = whatsapp_conversations.unread_count + 1,
            last_message_at = excluded.last_message_at,
            last_message_preview = excluded.last_message_preview,
            last_inbound_at = excluded.last_inbound_at,
            linked_order_ref = COALESCE(excluded.linked_order_ref, whatsapp_conversations.linked_order_ref)`,
        ).run(
          cleanPhone,
          customerName,
          latestOrder ? latestOrder.whatsapp_consent : 1,
          now,
          bodyText.slice(0, 120),
          now,
          linkedRef,
        );

        // Check conversation toggle: DO NOT auto-reply by default unless admin explicitly enabled AI assist for this thread and human takeover is OFF
        const conv = db
          .prepare(`SELECT ai_assist_enabled, human_takeover FROM whatsapp_conversations WHERE phone = ?`)
          .get(cleanPhone) as { ai_assist_enabled: number; human_takeover: number } | undefined;
        const usage = getUsageCostSummary();

        if (
          conv?.ai_assist_enabled === 1 &&
          conv.human_takeover === 0 &&
          cfg.messagingEnabled &&
          !usage.optionalFeaturesSuspended
        ) {
          enqueueWhatsAppNotification({
            idempotencyKey: `reply-${msg.id}`,
            orderRef: linkedRef,
            recipientPhone: cleanPhone,
            messageType: 'customer_service_reply',
            category: 'service',
            textBody: analysis.replyText,
            languageCode: analysis.language,
          });
        }

        processedEvents += 1;
      }
    }
  }

  return { processedEvents };
}

export function listConversationsWithOrders() {
  const rows = db
    .prepare(`SELECT * FROM whatsapp_conversations ORDER BY last_message_at DESC LIMIT 100`)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const phone = String(r.phone);
    const tail10 = phone.replace(/\D/g, '').slice(-10);
    const orders = tail10
      ? (db
          .prepare(
            `SELECT order_ref, status, total_inr, pickup_time, created_at
             FROM orders
             WHERE REPLACE(REPLACE(customer_phone, '+', ''), ' ', '') LIKE ?
             ORDER BY created_at DESC LIMIT 5`,
          )
          .all(`%${tail10}`) as Array<Record<string, unknown>>)
      : [];

    return {
      phone,
      customerName: String(r.customer_name || ''),
      unreadCount: Number(r.unread_count || 0),
      aiAssistEnabled: Boolean(r.ai_assist_enabled),
      humanTakeover: Boolean(r.human_takeover),
      consentGranted: Boolean(r.consent_granted),
      lastMessageAt: String(r.last_message_at),
      lastMessagePreview: String(r.last_message_preview || ''),
      lastInboundAt: r.last_inbound_at ? String(r.last_inbound_at) : null,
      linkedOrderRef: r.linked_order_ref ? String(r.linked_order_ref) : null,
      associatedOrders: orders.map((o) => ({
        orderRef: String(o.order_ref),
        status: String(o.status),
        totalInr: Number(o.total_inr),
        pickupTime: String(o.pickup_time),
        createdAt: String(o.created_at),
      })),
    };
  });
}

export function getConversationMessages(rawPhone: string) {
  const phone = normalizeIndianPhone(rawPhone);
  const tail10 = phone.slice(-10);

  db.prepare(`UPDATE whatsapp_conversations SET unread_count = 0 WHERE phone = ?`).run(phone);
  db.prepare(
    `UPDATE whatsapp_messages SET is_read_by_admin = 1 WHERE from_phone = ? OR to_phone = ?`,
  ).run(phone, phone);

  const msgs = db
    .prepare(
      `SELECT * FROM whatsapp_messages
       WHERE from_phone LIKE ? OR to_phone LIKE ?
       ORDER BY created_at ASC LIMIT 200`,
    )
    .all(`%${tail10}`, `%${tail10}`) as Array<Record<string, unknown>>;

  return msgs.map((m) => ({
    id: String(m.id),
    wamid: String(m.wamid),
    direction: (m.direction === 'outbound' ? 'outbound' : 'inbound') as 'inbound' | 'outbound',
    fromPhone: String(m.from_phone),
    toPhone: String(m.to_phone),
    messageType: String(m.message_type),
    body: String(m.body),
    detectedLanguage: m.detected_language ? String(m.detected_language) : null,
    geminiIntent: m.gemini_intent ? String(m.gemini_intent) : null,
    sentiment: m.sentiment ? String(m.sentiment) : null,
    linkedOrderRef: m.linked_order_ref ? String(m.linked_order_ref) : null,
    status: String(m.status),
    aiSuggestedReplyTa: m.ai_suggested_reply_ta ? String(m.ai_suggested_reply_ta) : null,
    aiSuggestedReplyEn: m.ai_suggested_reply_en ? String(m.ai_suggested_reply_en) : null,
    senderActor: m.sender_actor ? String(m.sender_actor) : null,
    createdAt: String(m.created_at),
  }));
}

export function updateConversationSettings(
  actor: string,
  rawPhone: string,
  patch: { aiAssistEnabled?: boolean; humanTakeover?: boolean; consentGranted?: boolean },
) {
  const phone = normalizeIndianPhone(rawPhone);
  db.prepare(
    `UPDATE whatsapp_conversations SET
      ai_assist_enabled = COALESCE(?, ai_assist_enabled),
      human_takeover = COALESCE(?, human_takeover),
      consent_granted = COALESCE(?, consent_granted)
     WHERE phone = ?`,
  ).run(
    patch.aiAssistEnabled !== undefined ? (patch.aiAssistEnabled ? 1 : 0) : null,
    patch.humanTakeover !== undefined ? (patch.humanTakeover ? 1 : 0) : null,
    patch.consentGranted !== undefined ? (patch.consentGranted ? 1 : 0) : null,
    phone,
  );
  recordAudit(actor, 'WA_CONVERSATION_UPDATED', phone, JSON.stringify(patch));
  return { updated: true };
}

export async function sendAdminInboxReply(
  actor: string,
  rawPhone: string,
  params: {
    text: string;
    templateName?: string;
    templateLanguage?: 'ta' | 'en';
    category?: 'service' | 'utility' | 'marketing';
    templateParams?: string[];
  },
) {
  const phone = normalizeIndianPhone(rawPhone);
  const cfg = getMetaWhatsAppConfig();
  const settings = getSiteSettingsFromDb();

  if (!cfg.messagingEnabled) {
    throw new Error('WhatsApp messaging is currently disabled in Settings.');
  }

  const conv = db
    .prepare(`SELECT last_inbound_at, consent_granted, linked_order_ref FROM whatsapp_conversations WHERE phone = ?`)
    .get(phone) as
    | { last_inbound_at: string | null; consent_granted: number; linked_order_ref: string | null }
    | undefined;

  const within24h =
    conv?.last_inbound_at && Date.now() - new Date(conv.last_inbound_at).getTime() <= 24 * 60 * 60 * 1000;

  const category = params.category || (params.templateName ? 'utility' : 'service');

  if (!within24h && !params.templateName) {
    throw new Error(
      '24-hour customer service window has closed. Please select an approved Meta WhatsApp template to initiate outreach.',
    );
  }

  if (category === 'marketing') {
    if (!conv?.consent_granted) {
      throw new Error('Customer has not opted in to WhatsApp marketing messages.');
    }
    if (!cfg.paidCampaignsApproved || !settings.paidFeaturesApproved) {
      throw new Error('Marketing templates require explicit admin billing approval in Settings.');
    }
  }

  const idempKey = `admin-reply-${phone}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const enq = enqueueWhatsAppNotification({
    idempotencyKey: idempKey,
    orderRef: conv?.linked_order_ref || null,
    recipientPhone: phone,
    messageType: params.templateName ? `template_${params.templateName}` : 'admin_manual_reply',
    templateName: params.templateName || null,
    category,
    textBody: params.text,
    templateParams: params.templateParams || [],
    languageCode: params.templateLanguage || cfg.defaultLanguage,
  });

  // Also log local preview in messages if Cloud API credentials are not yet active so Inbox stays responsive
  if (enq.status === 'queued_config_required') {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO whatsapp_messages (
        id, wamid, direction, from_phone, to_phone, message_type, body,
        linked_order_ref, status, raw_json, sender_actor, is_read_by_admin, created_at
      ) VALUES (?, ?, 'outbound', ?, ?, ?, ?, ?, 'queued_config_required', '{}', ?, 1, ?)`,
    ).run(
      crypto.randomUUID(),
      `local-${idempKey}`,
      cfg.businessNumber,
      phone,
      params.templateName ? 'template' : 'text',
      params.text,
      conv?.linked_order_ref || null,
      actor,
      now,
    );
    db.prepare(
      `UPDATE whatsapp_conversations SET last_message_at = ?, last_message_preview = ? WHERE phone = ?`,
    ).run(now, params.text.slice(0, 120), phone);
  } else {
    await processWhatsAppQueueOnce();
  }

  recordAudit(actor, 'WA_INBOX_REPLY', phone, `${category}: ${params.templateName || 'manual text'}`);
  return enq;
}
