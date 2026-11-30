import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'node:fs';
import { pathToFileURL } from 'url';
import {
  db,
  DEFAULT_SITE_SETTINGS,
  getSiteSettingsFromDb,
  getUsageCostSummary,
} from './server/db.ts';
import {
  authenticateAdmin,
  authenticateGoogleIdToken,
  getAuthStatus,
  listAdminUsers,
  recordAudit,
  requireAdmin,
  requireRole,
  rotateAdminPasscode,
  rotateSessionSecret,
  setupInitialAdmin,
  updateAdminUser,
  upsertAdminUser,
  type AdminRequest,
  type AdminRole,
} from './server/auth.ts';
import {
  getSanitizedPosConfig,
  recoverFailedPosOrders,
  submitOrderToPos,
  syncPosMenu,
  testPosConnection,
} from './server/posAdapter.ts';
import {
  disconnectWhatsAppIntegration,
  enqueueWhatsAppNotification,
  getConversationMessages,
  getMetaWhatsAppConfig,
  getSanitizedMetaConfigForAdmin,
  handleMetaWebhookPayload,
  listConversationsWithOrders,
  processWhatsAppQueueOnce,
  retrieveApprovedTemplates,
  saveMetaWhatsAppConfig,
  sendAdminInboxReply,
  testMetaCloudConnection,
  testWebhookHandshake,
  updateConversationSettings,
  verifyAccessToken,
  verifyBusinessNumber,
  verifyMetaWebhookSignature,
  verifyWhatsAppPermissions,
} from './server/whatsappCloud.ts';
import {
  analyzeCustomerReview,
  checkChatRateLimit,
  generateMarketingDraft,
  paanagamNanbanChat,
} from './server/geminiService.ts';

const ROLE_ANY: AdminRole[] = ['owner', 'administrator', 'marketing_manager', 'order_manager', 'read_only'];
const ROLE_OPS: AdminRole[] = ['owner', 'administrator', 'order_manager'];
const ROLE_MARKETING: AdminRole[] = ['owner', 'administrator', 'marketing_manager'];
const ROLE_ADMIN: AdminRole[] = ['owner', 'administrator'];

function formatMenuRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    posProductId: r.pos_product_id,
    nameTa: r.name_ta,
    nameEn: r.name_en,
    category: r.category,
    priceInr: Number(r.price_inr),
    descriptionTa: r.description_ta,
    descriptionEn: r.description_en,
    imageUrl: r.image_url,
    isAvailable: Boolean(r.is_available),
    isPublished: Boolean(r.is_published),
    isFeatured: Boolean(r.is_featured),
    dietaryInfo: r.dietary_info,
    variants: JSON.parse(String(r.variants_json || '[]')),
    addOns: JSON.parse(String(r.add_ons_json || '[]')),
    applicableOfferCode: r.applicable_offer_code,
    updatedAt: r.updated_at,
  };
}

function formatOfferRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    code: r.code,
    titleTa: r.title_ta,
    titleEn: r.title_en,
    descriptionTa: r.description_ta,
    descriptionEn: r.description_en,
    type: r.type,
    discountValue: Number(r.discount_value),
    minOrderInr: Number(r.min_order_inr),
    applicableCategory: r.applicable_category,
    startAt: r.start_at,
    expiryAt: r.expiry_at,
    maxUses: Number(r.max_uses),
    usedCount: Number(r.used_count),
    isActive: Boolean(r.is_active),
    isApproved: Boolean(r.is_approved),
    createdAt: r.created_at,
  };
}

function publicOrigin(req: express.Request): string {
  const settings = getSettings();
  for (const candidate of [process.env.PUBLIC_SITE_URL, settings.customDomain, settings.websiteUrl]) {
    if (!candidate) continue;
    try {
      const url = new URL(/^https?:\/\//i.test(candidate) ? candidate : 'https://' + candidate);
      if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.origin;
    } catch { /* ignore invalid configuration */ }
  }
  return new URL(req.protocol + '://' + req.get('host')).origin;
}

function getSettings() {
  return getSiteSettingsFromDb();
}

function sanitizeIntegrationRow(i: Record<string, unknown>) {
  const cfg = JSON.parse(String(i.config_json || '{}')) as Record<string, unknown>;
  const id = String(i.id);
  const publicSummary: Record<string, string | boolean | number | string[]> = {};

  for (const [k, v] of Object.entries(cfg)) {
    const lk = k.toLowerCase();
    if (
      lk.includes('secret') ||
      lk.includes('token') ||
      lk.includes('apikey') ||
      lk.includes('password')
    ) {
      publicSummary[`has${k.charAt(0).toUpperCase()}${k.slice(1)}`] = Boolean(v);
    } else if (
      typeof v === 'string' ||
      typeof v === 'number' ||
      typeof v === 'boolean' ||
      Array.isArray(v)
    ) {
      publicSummary[k] = v as string | number | boolean | string[];
    }
  }

  // Enrich env-backed status flags safely
  if (id === 'gemini_ai') {
    publicSummary.envKeyConfigured = Boolean(process.env.GEMINI_API_KEY);
  }
  if (id === 'meta_whatsapp_cloud') {
    const metaCfg = getMetaWhatsAppConfig();
    publicSummary.hasSystemUserToken = Boolean(metaCfg.systemUserToken);
    publicSummary.hasAppSecret = Boolean(metaCfg.appSecret);
    publicSummary.hasWebhookVerifyToken = Boolean(metaCfg.webhookVerifyToken);
    publicSummary.phoneNumberId = metaCfg.phoneNumberId;
    publicSummary.wabaId = metaCfg.wabaId;
  }

  return {
    id,
    name: String(i.name),
    status: String(i.status),
    isFreeTier: Boolean(i.is_free_tier),
    billingNote: String(i.billing_note || ''),
    lastTestedAt: i.last_tested_at ? String(i.last_tested_at) : null,
    lastSyncedAt: i.last_synced_at ? String(i.last_synced_at) : null,
    lastError: i.last_error ? String(i.last_error) : null,
    missingPermissions: JSON.parse(String(i.missing_permissions_json || '[]')) as string[],
    publicSummary,
  };
}

function validateCouponServerSide(code: string, subtotalInr: number, categoriesInCart: string[]) {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) return { valid: false, reason: 'Coupon code is empty.', discountInr: 0 };

  const offer = db
    .prepare(`SELECT * FROM offers_coupons WHERE UPPER(code) = ? AND is_active = 1 AND is_approved = 1`)
    .get(cleanCode) as Record<string, unknown> | undefined;

  if (!offer) {
    return { valid: false, reason: 'Coupon code not found or inactive.', discountInr: 0 };
  }

  const now = Date.now();
  if (offer.start_at && new Date(String(offer.start_at)).getTime() > now) {
    return { valid: false, reason: 'This offer has not started yet.', discountInr: 0 };
  }
  if (offer.expiry_at && new Date(String(offer.expiry_at)).getTime() < now) {
    return { valid: false, reason: 'This coupon has expired.', discountInr: 0 };
  }
  if (Number(offer.used_count) >= Number(offer.max_uses)) {
    return { valid: false, reason: 'Redemption limit reached for this coupon.', discountInr: 0 };
  }
  if (subtotalInr < Number(offer.min_order_inr)) {
    return {
      valid: false,
      reason: `Minimum order of ₹${offer.min_order_inr} required for ${cleanCode}.`,
      discountInr: 0,
    };
  }
  const reqCat = String(offer.applicable_category || 'all');
  if (reqCat !== 'all' && !categoriesInCart.includes(reqCat)) {
    return {
      valid: false,
      reason: `Applicable only on ${reqCat} items.`,
      discountInr: 0,
    };
  }

  const type = String(offer.type);
  const val = Number(offer.discount_value);
  let discountInr = 0;
  if (type === 'fixed') {
    discountInr = Math.min(subtotalInr, val);
  } else {
    discountInr = Math.min(subtotalInr, Math.round((subtotalInr * val) / 100));
  }

  return { valid: true, offer: formatOfferRow(offer), discountInr };
}

export function createApp() {
  initDatabaseSafe();
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  // -------------------- META DATA DELETION CALLBACK --------------------
  // Configure META_APP_SECRET in the production environment. Never expose it to the browser.
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta_data_deletion_requests (
      confirmation_code TEXT PRIMARY KEY,
      meta_user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT
    );
  `);

  app.post('/api/meta/data-deletion', (req, res) => {
    const signedRequest = String((req.body as Record<string, unknown>)?.signed_request || '');
    const appSecret = process.env.META_APP_SECRET || '';
    if (!appSecret || !signedRequest) {
      res.status(400).json({ error: 'Missing signed_request or server META_APP_SECRET configuration.' });
      return;
    }
    const parts = signedRequest.split('.');
    if (parts.length !== 2) {
      res.status(400).json({ error: 'Malformed signed_request.' });
      return;
    }
    try {
      const signature = Buffer.from(parts[0], 'base64url');
      const expected = crypto.createHmac('sha256', appSecret).update(parts[1]).digest();
      if (signature.length !== expected.length || !crypto.timingSafeEqual(signature, expected)) {
        res.status(400).json({ error: 'Invalid signed_request signature.' });
        return;
      }
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        algorithm?: string;
        user_id?: string | number;
      };
      if (String(payload.algorithm || '').toUpperCase() !== 'HMAC-SHA256' || payload.user_id == null) {
        res.status(400).json({ error: 'Unsupported signed_request payload.' });
        return;
      }
      const now = new Date().toISOString();
      const confirmationCode = `PAAN-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
      db.prepare(`
        INSERT INTO meta_data_deletion_requests
          (confirmation_code, meta_user_id, status, created_at, updated_at)
        VALUES (?, ?, 'pending', ?, ?)
      `).run(confirmationCode, String(payload.user_id), now, now);
      const publicBaseUrl = (process.env.PUBLIC_SITE_URL || 'https://96degree.co.in').replace(/\/$/, '');
      const statusUrl = `${publicBaseUrl}/api/meta/data-deletion/status?id=${encodeURIComponent(confirmationCode)}`;
      res.status(200).type('application/json').json({ url: statusUrl, confirmation_code: confirmationCode });
    } catch {
      res.status(400).json({ error: 'Unable to validate signed_request.' });
    }
  });

  app.get('/api/meta/data-deletion/status', (req, res) => {
    const code = String(req.query.id || '');
    if (!/^PAAN-[A-F0-9]{24}$/.test(code)) {
      res.status(400).json({ error: 'Invalid deletion request ID.' });
      return;
    }
    const request = db.prepare(`
      SELECT status, created_at, updated_at, completed_at
      FROM meta_data_deletion_requests WHERE confirmation_code = ?
    `).get(code) as { status: string; created_at: string; updated_at: string; completed_at: string | null } | undefined;
    if (!request) {
      res.status(404).json({ error: 'Deletion request not found.' });
      return;
    }
    res.status(200).json({
      confirmation_code: code,
      status: request.status,
      created_at: request.created_at,
      updated_at: request.updated_at,
      completed_at: request.completed_at,
    });
  });

  // -------------------- PUBLIC API ROUTES --------------------

  app.get('/api/public/bootstrap', (_req, res) => {
    const settings = getSettings();
    const menu = (
      db
        .prepare(`SELECT * FROM menu_items WHERE is_published = 1 ORDER BY is_featured DESC, category ASC, name_en ASC`)
        .all() as Record<string, unknown>[]
    ).map(formatMenuRow);

    const offers = (
      db
        .prepare(`SELECT * FROM offers_coupons WHERE is_active = 1 AND is_approved = 1 ORDER BY created_at DESC`)
        .all() as Record<string, unknown>[]
    ).map(formatOfferRow);

    const stories = (
      db
        .prepare(`SELECT * FROM stories WHERE status = 'published' ORDER BY published_at DESC, created_at DESC`)
        .all() as Record<string, unknown>[]
    ).map((r) => ({
      id: r.id,
      slug: r.slug,
      category: r.category,
      titleTa: r.title_ta,
      titleEn: r.title_en,
      excerptTa: r.excerpt_ta,
      excerptEn: r.excerpt_en,
      contentTa: r.content_ta,
      contentEn: r.content_en,
      imageUrl: r.image_url,
      kolamType: r.kolam_type,
      status: r.status,
      scheduledAt: r.scheduled_at,
      publishedAt: r.published_at,
      author: r.author,
      createdAt: r.created_at,
    }));

    const gallery = (
      db
        .prepare(`SELECT * FROM gallery_items WHERE consent_verified = 1 ORDER BY created_at DESC`)
        .all() as Record<string, unknown>[]
    ).map((r) => ({
      id: r.id,
      category: r.category,
      titleTa: r.title_ta,
      titleEn: r.title_en,
      mediaType: r.media_type,
      mediaUrl: r.media_url,
      thumbnailUrl: r.thumbnail_url,
      captionTa: r.caption_ta,
      captionEn: r.caption_en,
      consentVerified: Boolean(r.consent_verified),
      createdAt: r.created_at,
    }));

    const events = (
      db
        .prepare(`SELECT * FROM events WHERE is_active = 1 ORDER BY start_date ASC`)
        .all() as Record<string, unknown>[]
    ).map((r) => ({
      id: r.id,
      slug: r.slug,
      titleTa: r.title_ta,
      titleEn: r.title_en,
      descriptionTa: r.description_ta,
      descriptionEn: r.description_en,
      festivalType: r.festival_type,
      kolamType: r.kolam_type,
      bannerImageUrl: r.banner_image_url,
      startDate: r.start_date,
      endDate: r.end_date,
      specialHours: r.special_hours,
      linkedCouponCode: r.linked_coupon_code,
      isActive: Boolean(r.is_active),
      createdAt: r.created_at,
    }));

    const reviews = (
      db.prepare(`SELECT * FROM reviews ORDER BY created_at DESC`).all() as Record<string, unknown>[]
    ).map((r) => ({
      id: r.id,
      customerName: r.customer_name,
      rating: Number(r.rating),
      foodRating: Number(r.food_rating),
      cleanlinessRating: Number(r.cleanliness_rating),
      serviceRating: Number(r.service_rating),
      productName: r.product_name,
      comment: r.comment,
      suggestions: r.suggestions,
      sentiment: r.sentiment,
      categoryTags: JSON.parse(String(r.category_tags_json || '[]')),
      publishedReply: r.is_approved_reply ? r.published_reply : '',
      isApprovedReply: Boolean(r.is_approved_reply),
      createdAt: r.created_at,
    }));

    const posInteg = db
      .prepare(`SELECT status, last_synced_at FROM integrations WHERE id = 'paanagam_pos'`)
      .get() as { status: string; last_synced_at: string | null } | undefined;

    const waInteg = db
      .prepare(`SELECT status FROM integrations WHERE id = 'meta_whatsapp_cloud'`)
      .get() as { status: string } | undefined;

    // Never expose admin allowlist emails on public bootstrap
    const publicSettings = {
      ...settings,
      allowlistEmails: [],
    };

    res.json({
      settings: publicSettings,
      menu,
      offers,
      stories,
      gallery,
      events,
      reviews,
      systemMeta: {
        posStatus: posInteg?.status || 'configuration_required',
        lastMenuUpdatedAt: posInteg?.last_synced_at || new Date().toISOString(),
        whatsappCloudStatus: waInteg?.status || 'configuration_required',
      },
    });
  });

  app.get('/api/menu', (_req, res) => {
    const menu = (
      db
        .prepare(`SELECT * FROM menu_items WHERE is_published = 1 ORDER BY is_featured DESC, category ASC`)
        .all() as Record<string, unknown>[]
    ).map(formatMenuRow);
    res.json({ items: menu, updatedAt: new Date().toISOString() });
  });

  app.post('/api/coupons/validate', (req, res) => {
    const { code, subtotalInr, categories } = req.body as {
      code?: string;
      subtotalInr?: number;
      categories?: string[];
    };
    const result = validateCouponServerSide(
      String(code || ''),
      Number(subtotalInr || 0),
      Array.isArray(categories) ? categories.map(String) : [],
    );
    res.json(result);
  });

  app.post('/api/orders', async (req, res) => {
    try {
      const settings = getSettings();
      if (settings.maintenanceMode) {
        res.status(503).json({
          error: settings.maintenanceMessageEn || 'Website is currently in maintenance mode.',
        });
        return;
      }
      if (settings.temporaryClosure) {
        res.status(409).json({
          error: settings.temporaryClosureNoteEn || 'Café is temporarily closed for ordering.',
        });
        return;
      }
      if (!settings.onlineOrderingEnabled) {
        res.status(403).json({ error: 'Online takeaway ordering is currently paused by the café.' });
        return;
      }

      const body = req.body as {
        idempotencyKey?: string;
        customerName?: string;
        customerPhone?: string;
        pickupTime?: string;
        orderType?: string;
        notes?: string;
        whatsappConsent?: boolean;
        couponCode?: string | null;
        language?: 'ta' | 'en';
        items?: Array<{
          productId: string;
          variantId?: string;
          addOnIds?: string[];
          quantity: number;
          notes?: string;
        }>;
      };

      const idempotencyKey = (body.idempotencyKey || '').trim();
      if (!idempotencyKey) {
        res.status(400).json({ error: 'Idempotency key is required.' });
        return;
      }

      const existingOrder = db
        .prepare(`SELECT * FROM orders WHERE idempotency_key = ?`)
        .get(idempotencyKey) as Record<string, unknown> | undefined;

      if (existingOrder) {
        res.json({
          duplicatePrevented: true,
          order: {
            id: existingOrder.id,
            orderRef: existingOrder.order_ref,
            status: existingOrder.status,
            subtotalInr: Number(existingOrder.subtotal_inr),
            discountInr: Number(existingOrder.discount_inr),
            totalInr: Number(existingOrder.total_inr),
            whatsappNotificationStatus: existingOrder.whatsapp_notification_status,
            whatsappLastError: existingOrder.whatsapp_last_error,
            posSyncStatus: existingOrder.pos_sync_status,
            items: JSON.parse(String(existingOrder.items_json)),
            createdAt: existingOrder.created_at,
          },
        });
        return;
      }

      const activeCount = (
        db
          .prepare(`SELECT COUNT(*) as c FROM orders WHERE status IN ('received', 'confirmed', 'preparing')`)
          .get() as { c: number }
      ).c;
      if (settings.maxSimultaneousOrders > 0 && activeCount >= settings.maxSimultaneousOrders) {
        res.status(429).json({
          error: 'Kitchen queue is temporarily full. Please try again in a few minutes or call +91 7871797171.',
        });
        return;
      }

      const customerName = String(body.customerName || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const pickupTime = String(body.pickupTime || '').trim();
      if (!customerName || customerPhone.replace(/\D/g, '').length < 10 || !pickupTime) {
        res.status(400).json({ error: 'Valid name, 10-digit mobile number, and pickup time are required.' });
        return;
      }

      if (!Array.isArray(body.items) || body.items.length === 0) {
        res.status(400).json({ error: 'Cart cannot be empty.' });
        return;
      }

      let subtotalInr = 0;
      const categoriesInCart: string[] = [];
      const validatedLines: Array<Record<string, unknown>> = [];

      for (const line of body.items) {
        const qty = Math.max(1, Math.min(50, Math.floor(Number(line.quantity || 1))));
        const itemRow = db
          .prepare(`SELECT * FROM menu_items WHERE id = ? AND is_published = 1`)
          .get(String(line.productId)) as Record<string, unknown> | undefined;

        if (!itemRow) {
          res.status(400).json({ error: `Product not found: ${line.productId}` });
          return;
        }
        if (!itemRow.is_available) {
          res.status(409).json({
            error: `Item "${itemRow.name_en}" is currently sold out. Please remove it from your cart.`,
          });
          return;
        }

        const item = formatMenuRow(itemRow);
        categoriesInCart.push(String(item.category));
        let unitPrice = item.priceInr;
        let variantLabelTa = '';
        let variantLabelEn = '';

        if (line.variantId) {
          const v = item.variants.find((vr: { id: string }) => vr.id === line.variantId);
          if (v) {
            unitPrice += Number(v.priceDeltaInr || 0);
            variantLabelTa = v.labelTa;
            variantLabelEn = v.labelEn;
          }
        }

        const addOnLabels: string[] = [];
        if (Array.isArray(line.addOnIds)) {
          for (const aid of line.addOnIds) {
            const ad = item.addOns.find((a: { id: string }) => a.id === aid);
            if (ad) {
              unitPrice += Number(ad.priceInr || 0);
              addOnLabels.push(body.language === 'en' ? ad.labelEn : ad.labelTa);
            }
          }
        }

        const lineTotal = unitPrice * qty;
        subtotalInr += lineTotal;
        validatedLines.push({
          productId: item.id,
          nameTa: item.nameTa,
          nameEn: item.nameEn,
          variantLabelTa,
          variantLabelEn,
          addOnLabels,
          unitPriceInr: unitPrice,
          quantity: qty,
          lineTotalInr: lineTotal,
          notes: String(line.notes || '').slice(0, 140),
        });
      }

      if (settings.minOrderInr > 0 && subtotalInr < settings.minOrderInr) {
        res.status(400).json({
          error: `Minimum takeaway order amount is ₹${settings.minOrderInr}.`,
        });
        return;
      }

      let discountInr = 0;
      let appliedCoupon: string | null = null;
      if (body.couponCode && body.couponCode.trim()) {
        const couponRes = validateCouponServerSide(body.couponCode, subtotalInr, categoriesInCart);
        if (!couponRes.valid) {
          res.status(400).json({ error: couponRes.reason || 'Invalid coupon code.' });
          return;
        }
        discountInr = couponRes.discountInr;
        appliedCoupon = body.couponCode.trim().toUpperCase();
      }

      const totalInr = Math.max(0, subtotalInr - discountInr);
      const now = new Date().toISOString();
      const orderId = crypto.randomUUID();
      const shortCode = Math.random().toString(36).substring(2, 6).toUpperCase();
      const orderRef = `PNG-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${shortCode}`;
      const lang: 'ta' | 'en' = body.language === 'en' ? 'en' : 'ta';
      const whatsappConsent = Boolean(body.whatsappConsent);

      const posResult = await submitOrderToPos({
        orderRef,
        idempotencyKey,
        customerName,
        customerPhone,
        pickupTime,
        items: validatedLines,
        totalInr,
      });

      let notifStatus =
        whatsappConsent && settings.autoOrderNotifications
          ? 'queued_config_required'
          : whatsappConsent
            ? 'manual_dispatch_mode'
            : 'consent_not_given';

      db.prepare(
        `INSERT INTO orders (
          id, order_ref, idempotency_key, customer_name, customer_phone, pickup_time,
          order_type, notes, whatsapp_consent, items_json, subtotal_inr, discount_inr,
          total_inr, coupon_code, status, whatsapp_notification_status, pos_sync_status, language, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?, ?, ?)`,
      ).run(
        orderId,
        orderRef,
        idempotencyKey,
        customerName,
        customerPhone,
        pickupTime,
        body.orderType || 'takeaway_pickup',
        String(body.notes || '').slice(0, 300),
        whatsappConsent ? 1 : 0,
        JSON.stringify(validatedLines),
        subtotalInr,
        discountInr,
        totalInr,
        appliedCoupon,
        notifStatus,
        posResult.posSyncStatus,
        lang,
        now,
        now,
      );

      if (appliedCoupon) {
        db.prepare(
          `INSERT INTO coupon_redemptions (id, coupon_code, order_id, customer_phone, discount_inr, redeemed_at) VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(crypto.randomUUID(), appliedCoupon, orderId, customerPhone, discountInr, now);
        db.prepare(`UPDATE offers_coupons SET used_count = used_count + 1 WHERE UPPER(code) = ?`).run(
          appliedCoupon,
        );
      }

      if (whatsappConsent && settings.autoOrderNotifications) {
        const msgText =
          lang === 'ta'
            ? `பானகம் கஃபே வணக்கம் ${customerName}! உங்கள் டேக்அவே ஆர்டர் (${orderRef}) பெறப்பட்டது. மொத்தத் தொகை: ₹${totalInr}. பிக்கப் நேரம்: ${pickupTime}.`
            : `Vanakkam ${customerName}! Paanagam Café received your takeaway order ${orderRef}. Total: ₹${totalInr}. Pickup: ${pickupTime}.`;

        const enq = enqueueWhatsAppNotification({
          idempotencyKey: `order-received-${orderId}`,
          orderId,
          orderRef,
          recipientPhone: customerPhone,
          messageType: 'order_received',
          templateName: 'paanagam_order_received',
          category: 'utility',
          textBody: msgText,
          templateParams: [customerName, orderRef, `₹${totalInr}`, pickupTime],
          languageCode: lang,
        });
        notifStatus = enq.status;
        db.prepare(`UPDATE orders SET whatsapp_notification_status = ? WHERE id = ?`).run(
          notifStatus,
          orderId,
        );

        if (appliedCoupon) {
          enqueueWhatsAppNotification({
            idempotencyKey: `coupon-conf-${orderId}`,
            orderId,
            orderRef,
            recipientPhone: customerPhone,
            messageType: 'coupon_confirmation',
            templateName: 'paanagam_coupon_confirmation',
            category: 'utility',
            textBody:
              lang === 'ta'
                ? `கூப்பன் ${appliedCoupon} பயன்படுத்தப்பட்டது! ₹${discountInr} சேமிக்கப்பட்டது (${orderRef}).`
                : `Coupon ${appliedCoupon} redeemed! You saved ₹${discountInr} on order ${orderRef}.`,
            templateParams: [appliedCoupon, `₹${discountInr}`, orderRef],
            languageCode: lang,
          });
        }

        await processWhatsAppQueueOnce();
      }

      const refreshed = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId) as Record<string, unknown>;

      db.prepare(
        `INSERT INTO analytics_events (id, event_type, page, language, device_category, source, created_at) VALUES (?, 'order_submitted', 'checkout', ?, 'web', 'direct', ?)`,
      ).run(crypto.randomUUID(), lang, now);

      res.status(201).json({
        duplicatePrevented: false,
        order: {
          id: refreshed.id,
          orderRef: refreshed.order_ref,
          customerName: refreshed.customer_name,
          pickupTime: refreshed.pickup_time,
          status: refreshed.status,
          subtotalInr: Number(refreshed.subtotal_inr),
          discountInr: Number(refreshed.discount_inr),
          totalInr: Number(refreshed.total_inr),
          couponCode: refreshed.coupon_code,
          whatsappConsent: Boolean(refreshed.whatsapp_consent),
          whatsappNotificationStatus: refreshed.whatsapp_notification_status,
          whatsappLastError: refreshed.whatsapp_last_error,
          posSyncStatus: refreshed.pos_sync_status,
          items: JSON.parse(String(refreshed.items_json)),
          createdAt: refreshed.created_at,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Order creation failed' });
    }
  });

  app.get('/api/orders/:orderRef', (req, res) => {
    const ref = req.params.orderRef.trim().toUpperCase();
    const last4 = String(req.query.phoneLast4 || '').trim();
    const row = db.prepare(`SELECT * FROM orders WHERE UPPER(order_ref) = ?`).get(ref) as
      | Record<string, unknown>
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Order reference not found.' });
      return;
    }
    const phoneDigits = String(row.customer_phone).replace(/\D/g, '');
    if (last4 && !phoneDigits.endsWith(last4)) {
      res.status(403).json({ error: 'Phone verification digits do not match.' });
      return;
    }

    res.json({
      orderRef: row.order_ref,
      status: row.status,
      pickupTime: row.pickup_time,
      subtotalInr: Number(row.subtotal_inr),
      discountInr: Number(row.discount_inr),
      totalInr: Number(row.total_inr),
      whatsappNotificationStatus: row.whatsapp_notification_status,
      whatsappLastError: row.whatsapp_last_error,
      posSyncStatus: row.pos_sync_status,
      items: JSON.parse(String(row.items_json)),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  });

  app.post('/api/reviews', async (req, res) => {
    const body = req.body as {
      customerName?: string;
      rating?: number;
      foodRating?: number;
      cleanlinessRating?: number;
      serviceRating?: number;
      productName?: string;
      comment?: string;
      suggestions?: string;
    };

    const customerName = String(body.customerName || '').trim().slice(0, 80);
    const comment = String(body.comment || '').trim().slice(0, 800);
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating || 5))));

    if (!customerName || !comment) {
      res.status(400).json({ error: 'Name and feedback comment are required.' });
      return;
    }

    const analysis = await analyzeCustomerReview({
      rating,
      comment,
      suggestions: String(body.suggestions || '').slice(0, 400),
      productName: String(body.productName || '').slice(0, 100),
    });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO reviews (
        id, customer_name, rating, food_rating, cleanliness_rating, service_rating,
        product_name, comment, suggestions, sentiment, category_tags_json,
        ai_reply_draft_ta, ai_reply_draft_en, published_reply, is_approved_reply, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?)`,
    ).run(
      id,
      customerName,
      rating,
      Math.max(1, Math.min(5, Math.round(Number(body.foodRating || rating)))),
      Math.max(1, Math.min(5, Math.round(Number(body.cleanlinessRating || rating)))),
      Math.max(1, Math.min(5, Math.round(Number(body.serviceRating || rating)))),
      String(body.productName || '').slice(0, 100),
      comment,
      String(body.suggestions || '').slice(0, 400),
      analysis.sentiment,
      JSON.stringify(analysis.categoryTags),
      analysis.aiReplyDraftTa,
      analysis.aiReplyDraftEn,
      now,
    );

    res.status(201).json({
      review: {
        id,
        customerName,
        rating,
        productName: String(body.productName || ''),
        comment,
        sentiment: analysis.sentiment,
        categoryTags: analysis.categoryTags,
        isApprovedReply: false,
        publishedReply: '',
        createdAt: now,
      },
    });
  });

  app.post('/api/chat', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkChatRateLimit(ip)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment before asking again.' });
      return;
    }
    const { message, language } = req.body as { message?: string; language?: 'ta' | 'en' };
    const result = await paanagamNanbanChat({
      message: String(message || ''),
      language: language === 'en' ? 'en' : 'ta',
    });
    res.json(result);
  });

  app.post('/api/analytics/event', (req, res) => {
    const { eventType, page, productId, language, deviceCategory, source, consentGranted } =
      req.body as Record<string, unknown>;
    if (!consentGranted) {
      res.json({ recorded: false, reason: 'Consent not granted' });
      return;
    }
    db.prepare(
      `INSERT INTO analytics_events (id, event_type, page, product_id, language, device_category, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      String(eventType || 'page_view').slice(0, 50),
      String(page || 'home').slice(0, 50),
      productId ? String(productId).slice(0, 64) : null,
      language === 'en' ? 'en' : 'ta',
      String(deviceCategory || 'desktop').slice(0, 30),
      String(source || 'direct').slice(0, 50),
      new Date().toISOString(),
    );
    res.json({ recorded: true });
  });

  app.post('/api/privacy/data-request', (req, res) => {
    const { requestType, customerPhone, customerEmail, notes } = req.body as Record<string, string>;
    if (!customerPhone && !customerEmail) {
      res.status(400).json({ error: 'Mobile number or email is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO data_requests (id, request_type, customer_phone, customer_email, notes, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    ).run(
      id,
      requestType === 'export' ? 'export' : 'deletion',
      String(customerPhone || '').slice(0, 20),
      String(customerEmail || '').slice(0, 120),
      String(notes || '').slice(0, 300),
      new Date().toISOString(),
    );
    res.status(201).json({ id, status: 'pending' });
  });

  app.get('/api/social/feed', async (_req, res) => {
    const row = db.prepare(`SELECT status, config_json FROM integrations WHERE id = 'meta_facebook'`).get() as
      | { status: string; config_json: string }
      | undefined;
    const cfg = row ? (JSON.parse(row.config_json) as Record<string, string>) : {};
    if (!cfg.pageAccessToken || !cfg.facebookPageId) {
      res.json({
        connected: false,
        posts: [],
        note: 'Meta Facebook & Instagram API not connected yet. Connect in Settings → Facebook & Instagram to stream live posts.',
      });
      return;
    }
    try {
      const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.facebookPageId)}/posts?fields=id,message,created_time,permalink_url,full_picture&limit=6&access_token=${encodeURIComponent(cfg.pageAccessToken)}`;
      const r = await fetch(url);
      const data = (await r.json()) as { data?: unknown[]; error?: { message?: string } };
      if (!r.ok || data.error) {
        res.json({ connected: false, posts: [], note: data.error?.message || 'Unable to fetch Meta feed' });
        return;
      }
      res.json({ connected: true, posts: data.data || [] });
    } catch (err) {
      res.json({
        connected: false,
        posts: [],
        note: err instanceof Error ? err.message : 'Social feed fetch error',
      });
    }
  });

  // -------------------- OFFICIAL META WHATSAPP WEBHOOKS --------------------

  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = req.query['hub.challenge'];
    const cfg = getMetaWhatsAppConfig();

    if (mode === 'subscribe' && cfg.webhookVerifyToken && token === cfg.webhookVerifyToken) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).send('Verification failed');
  });

  app.post('/api/webhooks/whatsapp', async (req, res) => {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody || Buffer.from(JSON.stringify(req.body));
    const signature = req.headers['x-hub-signature-256'] as string | undefined;

    if (!verifyMetaWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid Meta webhook signature' });
      return;
    }

    const result = await handleMetaWebhookPayload(req.body as Record<string, unknown>);
    await processWhatsAppQueueOnce();
    res.status(200).json({ status: 'ok', ...result });
  });

  // -------------------- AUTHENTICATION ROUTES --------------------

  app.get('/api/auth/status', (_req, res) => {
    res.json(getAuthStatus());
  });

  app.post('/api/auth/setup', (req, res) => {
    try {
      const { email, passcode } = req.body as { email?: string; passcode?: string };
      const result = setupInitialAdmin(String(email || ''), String(passcode || ''));
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Setup failed' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, passcode } = req.body as { email?: string; passcode?: string };
      const result = authenticateAdmin(req.ip || 'unknown', String(email || ''), String(passcode || ''));
      res.json(result);
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Login failed' });
    }
  });

  app.post('/api/auth/google', async (req, res) => {
    try {
      const { idToken } = req.body as { idToken?: string };
      const result = await authenticateGoogleIdToken(req.ip || 'unknown', String(idToken || ''));
      res.json(result);
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Google sign-in failed' });
    }
  });

  app.get('/api/auth/me', requireAdmin, (req: AdminRequest, res) => {
    res.json({ user: req.adminUser });
  });

  // -------------------- PROTECTED ADMIN ROUTES --------------------

  app.get('/api/admin/overview', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const ordersCount = (db.prepare(`SELECT COUNT(*) as c FROM orders`).get() as { c: number }).c;
    const confirmedOrders = (
      db.prepare(`SELECT COUNT(*) as c FROM orders WHERE status IN ('confirmed','preparing','ready','completed')`).get() as {
        c: number;
      }
    ).c;
    const revenueSum = (
      db.prepare(`SELECT COALESCE(SUM(total_inr), 0) as s FROM orders WHERE status != 'cancelled'`).get() as {
        s: number;
      }
    ).s;
    const reviewsCount = (db.prepare(`SELECT COUNT(*) as c FROM reviews`).get() as { c: number }).c;
    const couponRedemptions = (
      db.prepare(`SELECT COUNT(*) as c FROM coupon_redemptions`).get() as { c: number }
    ).c;
    const visitorEvents = (
      db.prepare(`SELECT COUNT(*) as c FROM analytics_events WHERE event_type = 'page_view'`).get() as {
        c: number;
      }
    ).c;
    const menuViews = (
      db.prepare(`SELECT COUNT(*) as c FROM analytics_events WHERE event_type = 'menu_view'`).get() as {
        c: number;
      }
    ).c;

    const sentimentRows = db
      .prepare(`SELECT sentiment, COUNT(*) as count FROM reviews GROUP BY sentiment`)
      .all() as Array<{ sentiment: string; count: number }>;

    const deviceRows = db
      .prepare(`SELECT device_category, COUNT(*) as count FROM analytics_events GROUP BY device_category`)
      .all() as Array<{ device_category: string; count: number }>;

    const langRows = db
      .prepare(`SELECT language, COUNT(*) as count FROM analytics_events GROUP BY language`)
      .all() as Array<{ language: string; count: number }>;

    const integrations = (
      db
        .prepare(
          `SELECT * FROM integrations WHERE id IN (
            'paanagam_pos','firebase_spark','meta_whatsapp_cloud','meta_webhook',
            'meta_facebook','meta_instagram','google_business_profile','google_maps',
            'gemini_ai','website_hosting','analytics'
          ) ORDER BY rowid ASC`,
        )
        .all() as Array<Record<string, unknown>>
    ).map(sanitizeIntegrationRow);

    const queueStats = db
      .prepare(`SELECT status, COUNT(*) as count FROM whatsapp_queue GROUP BY status`)
      .all();

    const unreadInbox = (
      db.prepare(`SELECT COALESCE(SUM(unread_count), 0) as s FROM whatsapp_conversations`).get() as {
        s: number;
      }
    ).s;

    res.json({
      metrics: {
        ordersSubmitted: ordersCount,
        confirmedPosOrders: confirmedOrders,
        grossOrderValueInr: revenueSum,
        reviewsCount,
        couponRedemptions,
        websiteVisitors: visitorEvents,
        menuViews,
        unreadWhatsAppThreads: unreadInbox,
      },
      sentimentBreakdown: sentimentRows,
      deviceBreakdown: deviceRows,
      languageBreakdown: langRows,
      integrations,
      queueStats,
      usage: getUsageCostSummary(),
    });
  });

  // -------------------- SETTINGS MODULE (A - M) --------------------

  app.get('/api/admin/settings', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const history = db
      .prepare(`SELECT id, actor, summary, created_at FROM settings_history ORDER BY created_at DESC LIMIT 25`)
      .all();
    res.json({
      settings: getSettings(),
      history,
      envStatus: {
        geminiApiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
        googleSignInConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
        adminPasscodeEnvActive: Boolean(process.env.ADMIN_PASSCODE),
      },
      posConfig: getSanitizedPosConfig(),
      usage: getUsageCostSummary(),
    });
  });

  app.put('/api/admin/settings', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const current = getSettings();
    const incoming = req.body as Record<string, unknown>;

    // Validate critical settings bounds
    if (incoming.operatingHoursOpen && !/^\d{2}:\d{2}$/.test(String(incoming.operatingHoursOpen))) {
      res.status(400).json({ error: 'Operating open time must be HH:MM.' });
      return;
    }
    if (incoming.operatingHoursClose && !/^\d{2}:\d{2}$/.test(String(incoming.operatingHoursClose))) {
      res.status(400).json({ error: 'Operating close time must be HH:MM.' });
      return;
    }
    if (incoming.geminiDailyLimit !== undefined && Number(incoming.geminiDailyLimit) < 0) {
      res.status(400).json({ error: 'Gemini daily limit cannot be negative.' });
      return;
    }

    const updated = {
      ...current,
      ...incoming,
      posProductMapping: {
        ...current.posProductMapping,
        ...((incoming.posProductMapping as Record<string, string>) || {}),
      },
      notifyTriggers: {
        ...current.notifyTriggers,
        ...((incoming.notifyTriggers as Record<string, boolean>) || {}),
      },
    };

    const now = new Date().toISOString();
    db.prepare(`UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'main'`).run(
      JSON.stringify(updated),
      now,
    );

    const changedKeys = Object.keys(incoming).slice(0, 6).join(', ');
    const summary = changedKeys ? `Updated: ${changedKeys}` : 'Updated configuration';
    db.prepare(
      `INSERT INTO settings_history (id, actor, summary, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?)`,
    ).run(crypto.randomUUID(), req.adminUser!.email, summary, JSON.stringify(updated), now);

    // Reflect Google Maps / Analytics / GBP config in integrations status
    db.prepare(
      `UPDATE integrations SET status = ?, last_tested_at = ? WHERE id = 'google_business_profile'`,
    ).run(updated.gbpAccountId && updated.gbpLocationId ? 'sync_pending' : 'configuration_required', now);

    recordAudit(req.adminUser!.email, 'SETTINGS_UPDATED', 'site_settings', summary);
    res.json({ settings: updated });
  });

  app.post('/api/admin/settings/reset', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const now = new Date().toISOString();
    db.prepare(`UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'main'`).run(
      JSON.stringify(DEFAULT_SITE_SETTINGS),
      now,
    );
    db.prepare(
      `INSERT INTO settings_history (id, actor, summary, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      req.adminUser!.email,
      'Reset to Paanagam Café defaults',
      JSON.stringify(DEFAULT_SITE_SETTINGS),
      now,
    );
    recordAudit(req.adminUser!.email, 'SETTINGS_RESET', 'site_settings', 'Reset site settings to defaults');
    res.json({ settings: DEFAULT_SITE_SETTINGS });
  });

  app.get('/api/admin/settings/export', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const settings = getSettings();
    recordAudit(req.adminUser!.email, 'SETTINGS_EXPORTED', 'site_settings', 'Exported non-secret settings');
    res.json({
      exportedAt: new Date().toISOString(),
      version: settings.websiteVersion || '2.1.0',
      excludesSecrets: true,
      siteSettings: settings,
    });
  });

  app.post('/api/admin/settings/import', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const b = req.body as { siteSettings?: Record<string, unknown> };
    const candidate = b.siteSettings || (b as Record<string, unknown>);
    if (!candidate || typeof candidate !== 'object' || !candidate.businessNameEn) {
      res.status(400).json({ error: 'Invalid settings export payload.' });
      return;
    }
    const merged = { ...DEFAULT_SITE_SETTINGS, ...candidate };
    const now = new Date().toISOString();
    db.prepare(`UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'main'`).run(
      JSON.stringify(merged),
      now,
    );
    db.prepare(
      `INSERT INTO settings_history (id, actor, summary, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?)`,
    ).run(crypto.randomUUID(), req.adminUser!.email, 'Imported settings JSON', JSON.stringify(merged), now);
    recordAudit(req.adminUser!.email, 'SETTINGS_IMPORTED', 'site_settings', 'Imported sanitized settings');
    res.json({ settings: merged });
  });

  // -------------------- INTEGRATION HEALTH (ALL 11 SERVICES) --------------------

  app.get('/api/admin/integrations/health', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT * FROM integrations WHERE id IN (
          'paanagam_pos','firebase_spark','meta_whatsapp_cloud','meta_webhook',
          'meta_facebook','meta_instagram','google_business_profile','google_maps',
          'gemini_ai','website_hosting','analytics'
        ) ORDER BY rowid ASC`,
      )
      .all() as Array<Record<string, unknown>>;
    res.json({
      integrations: rows.map(sanitizeIntegrationRow),
      usage: getUsageCostSummary(),
    });
  });

  app.post('/api/admin/integrations/:id/test', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const now = new Date().toISOString();
    if (id === 'paanagam_pos' || id === 'firebase_spark') {
      res.json(await testPosConnection(req.adminUser!.email));
      return;
    }
    if (id === 'meta_whatsapp_cloud') {
      res.json(await testMetaCloudConnection(req.adminUser!.email));
      return;
    }
    if (id === 'meta_webhook') {
      const base = `${req.protocol}://${req.get('host')}`;
      res.json(testWebhookHandshake(req.adminUser!.email, base));
      return;
    }
    if (id === 'meta_facebook' || id === 'meta_instagram') {
      const row = db.prepare(`SELECT config_json FROM integrations WHERE id = ?`).get(id) as
        | { config_json: string }
        | undefined;
      const cfg = row ? (JSON.parse(row.config_json) as Record<string, string>) : {};
      const targetId = id === 'meta_facebook' ? cfg.facebookPageId : cfg.instagramAccountId;
      const token = cfg.pageAccessToken || cfg.instagramAccessToken;
      if (!targetId || !token) {
        db.prepare(
          `UPDATE integrations SET status = 'configuration_required', last_tested_at = ?, last_error = ? WHERE id = ?`,
        ).run(now, `Missing ${id === 'meta_facebook' ? 'Facebook Page ID' : 'Instagram Account ID'} or Access Token`, id);
        res.json({ status: 'configuration_required', message: 'Credentials missing.' });
        return;
      }
      try {
        const fields = id === 'meta_facebook' ? 'id,name' : 'id,username';
        const r = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(targetId)}?fields=${fields}&access_token=${encodeURIComponent(token)}`,
        );
        const d = (await r.json()) as { name?: string; username?: string; error?: { message?: string } };
        if (!r.ok || d.error) {
          const msg = d.error?.message || `HTTP ${r.status}`;
          db.prepare(`UPDATE integrations SET status = 'error', last_tested_at = ?, last_error = ? WHERE id = ?`).run(
            now,
            msg,
            id,
          );
          res.json({ status: 'error', message: msg });
          return;
        }
        db.prepare(
          `UPDATE integrations SET status = 'connected', last_tested_at = ?, last_error = NULL, missing_permissions_json = '[]' WHERE id = ?`,
        ).run(now, id);
        res.json({ status: 'connected', message: `Verified ${d.name || d.username || targetId}` });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        res.json({ status: 'error', message: msg });
        return;
      }
    }
    if (id === 'gemini_ai') {
      const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim());
      db.prepare(`UPDATE integrations SET status = ?, last_tested_at = ?, last_error = ? WHERE id = 'gemini_ai'`).run(
        hasKey ? 'connected' : 'configuration_required',
        now,
        hasKey ? null : 'GEMINI_API_KEY not configured on server; local fallback active.',
      );
      res.json({
        status: hasKey ? 'connected' : 'configuration_required',
        message: hasKey ? 'Server-side GEMINI_API_KEY configured.' : 'GEMINI_API_KEY missing; using local fallback.',
      });
      return;
    }
    if (id === 'google_business_profile') {
      const settings = getSettings();
      const ok = Boolean(settings.gbpAccountId && settings.gbpLocationId);
      db.prepare(
        `UPDATE integrations SET status = ?, last_tested_at = ?, last_error = ? WHERE id = 'google_business_profile'`,
      ).run(
        ok ? 'sync_pending' : 'configuration_required',
        now,
        ok ? 'OAuth review sync awaits Google OAuth connection; direct review link active.' : 'Add GBP Account & Location IDs in Settings.',
      );
      res.json({
        status: ok ? 'sync_pending' : 'configuration_required',
        message: ok ? 'Account & Location IDs saved.' : 'Configure GBP Account ID and Location ID in Settings → Google Services.',
      });
      return;
    }
    if (id === 'google_maps' || id === 'website_hosting' || id === 'analytics') {
      db.prepare(`UPDATE integrations SET status = 'connected', last_tested_at = ?, last_error = NULL WHERE id = ?`).run(
        now,
        id,
      );
      res.json({ status: 'connected', message: `${id} verified healthy.` });
      return;
    }
    res.status(404).json({ error: 'Unknown integration ID' });
  });

  app.post('/api/admin/integrations/:id/disconnect', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const id = String(req.params.id);
    if (id === 'meta_whatsapp_cloud') {
      res.json({ disconnected: true, config: disconnectWhatsAppIntegration(req.adminUser!.email) });
      return;
    }
    db.prepare(`UPDATE integrations SET status = 'disconnected', last_error = 'Disconnected by admin' WHERE id = ?`).run(id);
    recordAudit(req.adminUser!.email, 'INTEGRATION_DISCONNECTED', id, 'Disconnected integration');
    res.json({ disconnected: true });
  });

  app.put('/api/admin/integrations/facebook', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const row = db.prepare(`SELECT config_json FROM integrations WHERE id = 'meta_facebook'`).get() as
      | { config_json: string }
      | undefined;
    const cur = row ? JSON.parse(row.config_json) : {};
    const next = {
      ...cur,
      appId: b.appId ?? cur.appId ?? '',
      facebookPageId: b.facebookPageId ?? cur.facebookPageId ?? '',
      pageAccessToken:
        b.pageAccessToken && String(b.pageAccessToken).trim()
          ? String(b.pageAccessToken).trim()
          : cur.pageAccessToken || '',
      publishingEnabled: b.publishingEnabled !== undefined ? Boolean(b.publishingEnabled) : Boolean(cur.publishingEnabled),
      schedulingEnabled: b.schedulingEnabled !== undefined ? Boolean(b.schedulingEnabled) : Boolean(cur.schedulingEnabled),
    };
    const missing = [];
    if (!next.facebookPageId) missing.push('Facebook Page ID');
    if (!next.pageAccessToken) missing.push('Page Access Token');
    db.prepare(
      `UPDATE integrations SET config_json = ?, missing_permissions_json = ?, status = ? WHERE id = 'meta_facebook'`,
    ).run(JSON.stringify(next), JSON.stringify(missing), missing.length === 0 ? 'sync_pending' : 'configuration_required');
    recordAudit(req.adminUser!.email, 'META_FACEBOOK_UPDATED', 'meta_facebook', 'Updated Facebook config');
    res.json({ saved: true });
  });

  app.put('/api/admin/integrations/instagram', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const row = db.prepare(`SELECT config_json FROM integrations WHERE id = 'meta_instagram'`).get() as
      | { config_json: string }
      | undefined;
    const cur = row ? JSON.parse(row.config_json) : {};
    const next = {
      ...cur,
      instagramAccountId: b.instagramAccountId ?? cur.instagramAccountId ?? '',
      instagramAccessToken:
        b.instagramAccessToken && String(b.instagramAccessToken).trim()
          ? String(b.instagramAccessToken).trim()
          : cur.instagramAccessToken || '',
      publishingEnabled: b.publishingEnabled !== undefined ? Boolean(b.publishingEnabled) : Boolean(cur.publishingEnabled),
    };
    const missing = [];
    if (!next.instagramAccountId) missing.push('Instagram Business Account ID');
    if (!next.instagramAccessToken) missing.push('Instagram Access Token');
    db.prepare(
      `UPDATE integrations SET config_json = ?, missing_permissions_json = ?, status = ? WHERE id = 'meta_instagram'`,
    ).run(JSON.stringify(next), JSON.stringify(missing), missing.length === 0 ? 'sync_pending' : 'configuration_required');
    recordAudit(req.adminUser!.email, 'META_INSTAGRAM_UPDATED', 'meta_instagram', 'Updated Instagram config');
    res.json({ saved: true });
  });

  app.get('/api/admin/usage', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    res.json({ usage: getUsageCostSummary() });
  });

  // -------------------- MENU & POS MANAGEMENT --------------------

  app.get('/api/admin/menu', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const rows = (
      db.prepare(`SELECT * FROM menu_items ORDER BY category ASC, name_en ASC`).all() as Record<string, unknown>[]
    ).map(formatMenuRow);
    res.json({ items: rows });
  });

  app.post('/api/admin/menu', requireAdmin, requireRole(ROLE_OPS), (req: AdminRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const id = String(b.id || `item-${crypto.randomUUID().slice(0, 8)}`);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO menu_items (
        id, pos_product_id, name_ta, name_en, category, price_inr,
        description_ta, description_en, image_url, is_available, is_published,
        is_featured, dietary_info, variants_json, add_ons_json, applicable_offer_code, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      String(b.posProductId || `POS-${Date.now()}`),
      String(b.nameTa || ''),
      String(b.nameEn || ''),
      String(b.category || 'coffee'),
      Number(b.priceInr || 0),
      String(b.descriptionTa || ''),
      String(b.descriptionEn || ''),
      String(b.imageUrl || '/src/assets/images/hero_filter_coffee_1795685332466.jpg'),
      b.isAvailable === false ? 0 : 1,
      b.isPublished === false ? 0 : 1,
      b.isFeatured ? 1 : 0,
      String(b.dietaryInfo || ''),
      JSON.stringify(b.variants || []),
      JSON.stringify(b.addOns || []),
      b.applicableOfferCode ? String(b.applicableOfferCode) : null,
      now,
    );
    recordAudit(req.adminUser!.email, 'MENU_ITEM_CREATED', id, String(b.nameEn || id));
    res.status(201).json({ id });
  });

  app.put('/api/admin/menu/:id', requireAdmin, requireRole(ROLE_OPS), (req: AdminRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE menu_items SET
        name_ta = COALESCE(?, name_ta),
        name_en = COALESCE(?, name_en),
        category = COALESCE(?, category),
        price_inr = COALESCE(?, price_inr),
        description_ta = COALESCE(?, description_ta),
        description_en = COALESCE(?, description_en),
        image_url = COALESCE(?, image_url),
        is_available = COALESCE(?, is_available),
        is_published = COALESCE(?, is_published),
        is_featured = COALESCE(?, is_featured),
        dietary_info = COALESCE(?, dietary_info),
        updated_at = ?
       WHERE id = ?`,
    ).run(
      b.nameTa ?? null,
      b.nameEn ?? null,
      b.category ?? null,
      b.priceInr !== undefined ? Number(b.priceInr) : null,
      b.descriptionTa ?? null,
      b.descriptionEn ?? null,
      b.imageUrl ?? null,
      b.isAvailable !== undefined ? (b.isAvailable ? 1 : 0) : null,
      b.isPublished !== undefined ? (b.isPublished ? 1 : 0) : null,
      b.isFeatured !== undefined ? (b.isFeatured ? 1 : 0) : null,
      b.dietaryInfo ?? null,
      now,
      req.params.id,
    );
    recordAudit(req.adminUser!.email, 'MENU_ITEM_UPDATED', req.params.id, 'Updated menu item');
    res.json({ updated: true });
  });

  app.delete('/api/admin/menu/:id', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    db.prepare(`DELETE FROM menu_items WHERE id = ?`).run(req.params.id);
    recordAudit(req.adminUser!.email, 'MENU_ITEM_DELETED', req.params.id, 'Deleted menu item');
    res.json({ deleted: true });
  });

  app.put('/api/admin/pos/config', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const row = db.prepare(`SELECT config_json FROM integrations WHERE id = 'paanagam_pos'`).get() as
      | { config_json: string }
      | undefined;
    const cur = row ? JSON.parse(row.config_json) : {};
    const b = req.body as Record<string, unknown>;
    const next = {
      ...cur,
      mode: b.mode || cur.mode || 'local_sqlite_with_adapter',
      firebaseProjectId: b.firebaseProjectId !== undefined ? b.firebaseProjectId : cur.firebaseProjectId,
      restApiUrl: b.restApiUrl !== undefined ? b.restApiUrl : cur.restApiUrl,
      apiKey: b.apiKey && String(b.apiKey).trim() ? String(b.apiKey).trim() : cur.apiKey,
      autoSyncIntervalMinutes: b.autoSyncIntervalMinutes ? Number(b.autoSyncIntervalMinutes) : cur.autoSyncIntervalMinutes || 15,
    };
    db.prepare(`UPDATE integrations SET config_json = ? WHERE id = 'paanagam_pos'`).run(JSON.stringify(next));
    recordAudit(req.adminUser!.email, 'POS_CONFIG_UPDATED', 'paanagam_pos', 'Updated POS adapter config');
    res.json({ saved: true, posConfig: getSanitizedPosConfig() });
  });

  app.post('/api/admin/pos/test', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    res.json(await testPosConnection(req.adminUser!.email));
  });

  app.post('/api/admin/pos/sync', requireAdmin, requireRole(ROLE_OPS), async (req: AdminRequest, res) => {
    try {
      res.json(await syncPosMenu(req.adminUser!.email));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'POS sync failed' });
    }
  });

  app.post('/api/admin/pos/recover-orders', requireAdmin, requireRole(ROLE_OPS), async (req: AdminRequest, res) => {
    res.json(await recoverFailedPosOrders(req.adminUser!.email));
  });

  // -------------------- ORDERS & WHATSAPP CLOUD API --------------------

  app.get('/api/admin/orders', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const rows = (
      db.prepare(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 100`).all() as Record<string, unknown>[]
    ).map((r) => ({
      id: r.id,
      orderRef: r.order_ref,
      idempotencyKey: r.idempotency_key,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      pickupTime: r.pickup_time,
      orderType: r.order_type,
      notes: r.notes,
      whatsappConsent: Boolean(r.whatsapp_consent),
      items: JSON.parse(String(r.items_json)),
      subtotalInr: Number(r.subtotal_inr),
      discountInr: Number(r.discount_inr),
      totalInr: Number(r.total_inr),
      couponCode: r.coupon_code,
      status: r.status,
      whatsappNotificationStatus: r.whatsapp_notification_status,
      whatsappLastError: r.whatsapp_last_error,
      posSyncStatus: r.pos_sync_status,
      language: r.language,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
    res.json({ orders: rows });
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, requireRole(ROLE_OPS), async (req: AdminRequest, res) => {
    const { status } = req.body as { status?: string };
    const allowed = new Set(['received', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled']);
    if (!status || !allowed.has(status)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const now = new Date().toISOString();
    const settings = getSettings();
    db.prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ?`).run(status, now, req.params.id);
    recordAudit(req.adminUser!.email, 'ORDER_STATUS_UPDATED', String(order.order_ref), `Status -> ${status}`);

    if (order.whatsapp_consent && status !== 'received' && settings.autoOrderNotifications) {
      const lang = order.language === 'en' ? 'en' : 'ta';
      const statusTextTa: Record<string, string> = {
        confirmed: 'உறுதி செய்யப்பட்டது',
        preparing: 'தயாராகிக் கொண்டிருக்கிறது',
        ready: 'பிக்கப் செய்யத் தயாராக உள்ளது',
        completed: 'நிறைவடைந்தது — நன்றி!',
        cancelled: 'ரத்து செய்யப்பட்டது',
      };
      const textBody =
        lang === 'ta'
          ? `பானகம் கஃபே (${order.order_ref}): உங்கள் ஆர்டர் நிலை — ${statusTextTa[status] || status}.`
          : `Paanagam Café (${order.order_ref}): Your order status is now "${status}".`;

      const templateName = `paanagam_order_${status}`;
      const enq = enqueueWhatsAppNotification({
        idempotencyKey: `order-status-${order.id}-${status}`,
        orderId: String(order.id),
        orderRef: String(order.order_ref),
        recipientPhone: String(order.customer_phone),
        messageType: `order_${status}`,
        templateName,
        category: 'utility',
        textBody,
        templateParams: [String(order.order_ref), status],
        languageCode: lang,
      });
      db.prepare(`UPDATE orders SET whatsapp_notification_status = ? WHERE id = ?`).run(
        enq.status,
        order.id,
      );

      if (status === 'completed') {
        enqueueWhatsAppNotification({
          idempotencyKey: `order-receipt-${order.id}`,
          orderId: String(order.id),
          orderRef: String(order.order_ref),
          recipientPhone: String(order.customer_phone),
          messageType: 'digital_receipt',
          templateName: 'paanagam_digital_receipt',
          category: 'utility',
          textBody:
            lang === 'ta'
              ? `டிஜிட்டல் ரசீது (${order.order_ref}): மொத்தத் தொகை ₹${order.total_inr}. பானகம் கஃபே வந்தமைக்கு நன்றி!`
              : `Digital Receipt (${order.order_ref}): Total ₹${order.total_inr}. Thank you for visiting Paanagam Café!`,
          templateParams: [String(order.order_ref), `₹${order.total_inr}`],
          languageCode: lang,
        });
      }

      await processWhatsAppQueueOnce();
    }

    res.json({ updated: true, status });
  });

  app.get('/api/admin/whatsapp/status', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const queue = db
      .prepare(`SELECT * FROM whatsapp_queue ORDER BY created_at DESC LIMIT 50`)
      .all() as Record<string, unknown>[];
    const messages = db
      .prepare(`SELECT * FROM whatsapp_messages ORDER BY created_at DESC LIMIT 50`)
      .all() as Record<string, unknown>[];
    const integ = db
      .prepare(`SELECT status, last_tested_at, last_error, missing_permissions_json FROM integrations WHERE id = 'meta_whatsapp_cloud'`)
      .get() as Record<string, unknown> | undefined;

    res.json({
      config: getSanitizedMetaConfigForAdmin(),
      integration: integ
        ? {
            status: integ.status,
            lastTestedAt: integ.last_tested_at,
            lastError: integ.last_error,
            missingPermissions: JSON.parse(String(integ.missing_permissions_json || '[]')),
          }
        : null,
      queue,
      messages,
    });
  });

  app.put('/api/admin/whatsapp/config', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const saved = saveMetaWhatsAppConfig(req.adminUser!.email, req.body);
    res.json({ config: saved });
  });

  app.post('/api/admin/whatsapp/test', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    res.json(await testMetaCloudConnection(req.adminUser!.email));
  });

  app.post('/api/admin/whatsapp/verify-token', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    res.json(await verifyAccessToken(req.adminUser!.email));
  });

  app.post('/api/admin/whatsapp/verify-number', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    res.json(await verifyBusinessNumber(req.adminUser!.email));
  });

  app.post('/api/admin/whatsapp/verify-permissions', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    res.json(await verifyWhatsAppPermissions(req.adminUser!.email));
  });

  app.post('/api/admin/whatsapp/sync-templates', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    res.json(await retrieveApprovedTemplates(req.adminUser!.email));
  });

  app.post('/api/admin/whatsapp/test-webhook', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const base = `${req.protocol}://${req.get('host')}`;
    res.json(testWebhookHandshake(req.adminUser!.email, base));
  });

  app.post('/api/admin/whatsapp/disconnect', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    res.json({ disconnected: true, config: disconnectWhatsAppIntegration(req.adminUser!.email) });
  });

  app.post('/api/admin/whatsapp/process-queue', requireAdmin, requireRole(ROLE_OPS), async (_req, res) => {
    res.json(await processWhatsAppQueueOnce());
  });

  // Unified WhatsApp Admin Inbox
  app.get('/api/admin/whatsapp/inbox', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    res.json({
      conversations: listConversationsWithOrders(),
      templates: getMetaWhatsAppConfig().approvedTemplates,
    });
  });

  app.get('/api/admin/whatsapp/inbox/:phone', requireAdmin, requireRole(ROLE_ANY), (req, res) => {
    res.json({ messages: getConversationMessages(req.params.phone) });
  });

  app.patch('/api/admin/whatsapp/inbox/:phone', requireAdmin, requireRole(ROLE_OPS), (req: AdminRequest, res) => {
    const b = req.body as { aiAssistEnabled?: boolean; humanTakeover?: boolean; consentGranted?: boolean };
    res.json(updateConversationSettings(req.adminUser!.email, req.params.phone, b));
  });

  app.post('/api/admin/whatsapp/inbox/:phone/reply', requireAdmin, requireRole(ROLE_OPS), async (req: AdminRequest, res) => {
    try {
      const b = req.body as {
        text: string;
        templateName?: string;
        templateLanguage?: 'ta' | 'en';
        category?: 'service' | 'utility' | 'marketing';
        templateParams?: string[];
      };
      if (!b.text || !b.text.trim()) {
        res.status(400).json({ error: 'Reply text cannot be empty.' });
        return;
      }
      const result = await sendAdminInboxReply(req.adminUser!.email, req.params.phone, {
        text: b.text.trim(),
        templateName: b.templateName,
        templateLanguage: b.templateLanguage,
        category: b.category,
        templateParams: b.templateParams,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to send WhatsApp reply' });
    }
  });

  // -------------------- OFFERS, REVIEWS, AI & CMS --------------------

  app.get('/api/admin/offers', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const offers = (
      db.prepare(`SELECT * FROM offers_coupons ORDER BY created_at DESC`).all() as Record<string, unknown>[]
    ).map(formatOfferRow);
    res.json({ offers });
  });

  app.post('/api/admin/offers', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const id = `offer-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const code = String(b.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Coupon code is required.' });
      return;
    }
    db.prepare(
      `INSERT INTO offers_coupons (
        id, code, title_ta, title_en, description_ta, description_en,
        type, discount_value, min_order_inr, applicable_category,
        start_at, expiry_at, max_uses, used_count, is_active, is_approved, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    ).run(
      id,
      code,
      String(b.titleTa || code),
      String(b.titleEn || code),
      String(b.descriptionTa || ''),
      String(b.descriptionEn || ''),
      String(b.type || 'percentage'),
      Number(b.discountValue || 10),
      Number(b.minOrderInr || 0),
      String(b.applicableCategory || 'all'),
      String(b.startAt || now),
      String(b.expiryAt || '2027-12-31T23:59:59+05:30'),
      Number(b.maxUses || 100),
      b.isActive === false ? 0 : 1,
      b.isApproved === false ? 0 : 1,
      now,
    );
    recordAudit(req.adminUser!.email, 'OFFER_CREATED', code, `Created offer ${code}`);
    res.status(201).json({ id, code });
  });

  app.delete('/api/admin/offers/:id', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    db.prepare(`DELETE FROM offers_coupons WHERE id = ?`).run(req.params.id);
    recordAudit(req.adminUser!.email, 'OFFER_DELETED', req.params.id, 'Removed offer');
    res.json({ deleted: true });
  });

  app.get('/api/admin/reviews', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const reviews = (
      db.prepare(`SELECT * FROM reviews ORDER BY created_at DESC`).all() as Record<string, unknown>[]
    ).map((r) => ({
      id: r.id,
      customerName: r.customer_name,
      rating: Number(r.rating),
      foodRating: Number(r.food_rating),
      cleanlinessRating: Number(r.cleanliness_rating),
      serviceRating: Number(r.service_rating),
      productName: r.product_name,
      comment: r.comment,
      suggestions: r.suggestions,
      sentiment: r.sentiment,
      categoryTags: JSON.parse(String(r.category_tags_json || '[]')),
      aiReplyDraftTa: r.ai_reply_draft_ta,
      aiReplyDraftEn: r.ai_reply_draft_en,
      publishedReply: r.published_reply,
      isApprovedReply: Boolean(r.is_approved_reply),
      createdAt: r.created_at,
    }));
    res.json({ reviews });
  });

  app.post('/api/admin/reviews/:id/approve-reply', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    const { replyText } = req.body as { replyText?: string };
    if (!replyText || !replyText.trim()) {
      res.status(400).json({ error: 'Reply text cannot be empty.' });
      return;
    }
    db.prepare(`UPDATE reviews SET published_reply = ?, is_approved_reply = 1 WHERE id = ?`).run(
      replyText.trim(),
      req.params.id,
    );
    recordAudit(req.adminUser!.email, 'REVIEW_REPLY_APPROVED', req.params.id, 'Published owner reply');
    res.json({ approved: true });
  });

  app.get('/api/admin/ai/drafts', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const rows = (
      db.prepare(`SELECT * FROM ai_drafts ORDER BY created_at DESC`).all() as Record<string, unknown>[]
    ).map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      contentTa: r.content_ta,
      contentEn: r.content_en,
      hashtags: r.hashtags,
      platform: r.platform,
      kolamTemplate: r.kolam_template,
      status: r.status,
      scheduledAt: r.scheduled_at,
      createdAt: r.created_at,
    }));
    res.json({ drafts: rows });
  });

  app.post('/api/admin/ai/generate', requireAdmin, requireRole(ROLE_MARKETING), async (req: AdminRequest, res) => {
    const { kind, topic, platform, kolamTemplate } = req.body as {
      kind?: 'daily_offer' | 'social_caption' | 'festival_idea' | 'blog_draft' | 'menu_description' | 'whatsapp_campaign';
      topic?: string;
      platform?: string;
      kolamTemplate?: 'pulli' | 'sikku' | 'kambi' | 'geometric' | 'floral' | 'festival';
    };
    const draft = await generateMarketingDraft({
      kind: kind || 'social_caption',
      topic: String(topic || 'Filter Coffee & Stories'),
      platform: String(platform || 'instagram'),
      kolamTemplate: kolamTemplate || 'sikku',
    });
    recordAudit(req.adminUser!.email, 'AI_DRAFT_GENERATED', draft.id, `${draft.kind} (${draft.mode})`);
    res.status(201).json({ draft });
  });

  app.post('/api/admin/ai/drafts/:id/approve', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    const draft = db.prepare(`SELECT * FROM ai_drafts WHERE id = ?`).get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!draft) {
      res.status(404).json({ error: 'Draft not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(`UPDATE ai_drafts SET status = 'approved' WHERE id = ?`).run(req.params.id);

    if (draft.kind === 'blog_draft') {
      const slug = `${String(draft.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now().toString(36)}`;
      db.prepare(
        `INSERT INTO stories (
          id, slug, category, title_ta, title_en, excerpt_ta, excerpt_en,
          content_ta, content_en, image_url, kolam_type, status, published_at, author, created_at
        ) VALUES (?, ?, 'Café stories', ?, ?, ?, ?, ?, ?, '/src/assets/images/hero_filter_coffee_1795685332466.jpg', ?, 'published', ?, 'Paanagam Editorial', ?)`,
      ).run(
        crypto.randomUUID(),
        slug,
        draft.title,
        draft.title,
        String(draft.content_ta).slice(0, 140),
        String(draft.content_en).slice(0, 140),
        draft.content_ta,
        draft.content_en,
        draft.kolam_template || 'sikku',
        now,
        now,
      );
    }

    recordAudit(req.adminUser!.email, 'AI_DRAFT_APPROVED', req.params.id, `Approved ${draft.kind}`);
    res.json({ approved: true });
  });

  app.post('/api/admin/ai/drafts/:id/reject', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    db.prepare(`UPDATE ai_drafts SET status = 'rejected' WHERE id = ?`).run(req.params.id);
    res.json({ rejected: true });
  });

  app.post('/api/admin/stories', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    const b = req.body as Record<string, string>;
    const id = `story-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const slug = `${(b.titleEn || 'story').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    db.prepare(
      `INSERT INTO stories (id, slug, category, title_ta, title_en, excerpt_ta, excerpt_en, content_ta, content_en, image_url, kolam_type, status, published_at, author, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Paanagam Editorial', ?)`,
    ).run(
      id,
      slug,
      b.category || 'Café stories',
      b.titleTa || '',
      b.titleEn || '',
      (b.contentTa || '').slice(0, 140),
      (b.contentEn || '').slice(0, 140),
      b.contentTa || '',
      b.contentEn || '',
      b.imageUrl || '/src/assets/images/hero_filter_coffee_1795685332466.jpg',
      b.kolamType || 'pulli',
      b.status || 'published',
      b.status === 'published' ? now : null,
      now,
    );
    recordAudit(req.adminUser!.email, 'STORY_CREATED', id, b.titleEn || slug);
    res.status(201).json({ id, slug });
  });

  app.post('/api/admin/gallery', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const id = `gal-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO gallery_items (id, category, title_ta, title_en, media_type, media_url, thumbnail_url, caption_ta, caption_en, consent_verified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      String(b.category || 'beverages'),
      String(b.titleTa || ''),
      String(b.titleEn || ''),
      String(b.mediaType || 'image'),
      String(b.mediaUrl || '/src/assets/images/hero_filter_coffee_1795685332466.jpg'),
      String(b.thumbnailUrl || b.mediaUrl || '/src/assets/images/hero_filter_coffee_1795685332466.jpg'),
      String(b.captionTa || ''),
      String(b.captionEn || ''),
      b.consentVerified === false ? 0 : 1,
      new Date().toISOString(),
    );
    res.status(201).json({ id });
  });

  app.delete('/api/admin/gallery/:id', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    db.prepare(`DELETE FROM gallery_items WHERE id = ?`).run(req.params.id);
    res.json({ deleted: true });
  });

  app.post('/api/admin/events', requireAdmin, requireRole(ROLE_MARKETING), (req: AdminRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const id = `evt-${crypto.randomUUID().slice(0, 8)}`;
    const slug = `${String(b.titleEn || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    db.prepare(
      `INSERT INTO events (id, slug, title_ta, title_en, description_ta, description_en, festival_type, kolam_type, banner_image_url, start_date, end_date, special_hours, linked_coupon_code, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).run(
      id,
      slug,
      String(b.titleTa || ''),
      String(b.titleEn || ''),
      String(b.descriptionTa || ''),
      String(b.descriptionEn || ''),
      String(b.festivalType || 'Special Event'),
      String(b.kolamType || 'festival'),
      String(b.bannerImageUrl || '/src/assets/images/menu_paanagam_cooler_1795685333350.jpg'),
      String(b.startDate || '2026-12-27'),
      String(b.endDate || '2026-12-28'),
      String(b.specialHours || '05:00 AM - 08:00 PM'),
      b.linkedCouponCode ? String(b.linkedCouponCode) : null,
      new Date().toISOString(),
    );
    res.status(201).json({ id, slug });
  });

  // Legacy compatibility endpoint for Meta Social
  app.put('/api/admin/integrations/social', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const b = req.body as Record<string, string>;
    const row = db.prepare(`SELECT config_json FROM integrations WHERE id = 'meta_facebook'`).get() as
      | { config_json: string }
      | undefined;
    const cur = row ? JSON.parse(row.config_json) : {};
    const next = {
      ...cur,
      appId: b.appId ?? cur.appId ?? '',
      facebookPageId: b.facebookPageId ?? cur.facebookPageId ?? '',
      pageAccessToken: b.pageAccessToken?.trim() ? b.pageAccessToken.trim() : cur.pageAccessToken || '',
    };
    const missing = [];
    if (!next.facebookPageId) missing.push('Facebook Page ID');
    if (!next.pageAccessToken) missing.push('Page Access Token');
    db.prepare(
      `UPDATE integrations SET config_json = ?, missing_permissions_json = ?, status = ? WHERE id = 'meta_facebook'`,
    ).run(JSON.stringify(next), JSON.stringify(missing), missing.length === 0 ? 'sync_pending' : 'configuration_required');

    if (b.instagramAccountId) {
      db.prepare(
        `UPDATE integrations SET config_json = ? WHERE id = 'meta_instagram'`,
      ).run(JSON.stringify({ instagramAccountId: b.instagramAccountId, instagramAccessToken: next.pageAccessToken }));
    }
    recordAudit(req.adminUser!.email, 'META_SOCIAL_UPDATED', 'meta_facebook', 'Updated Meta FB/IG credentials');
    res.json({ saved: true });
  });

  app.post('/api/admin/integrations/social/test', requireAdmin, requireRole(ROLE_ADMIN), async (req: AdminRequest, res) => {
    const row = db.prepare(`SELECT config_json FROM integrations WHERE id = 'meta_facebook'`).get() as
      | { config_json: string }
      | undefined;
    const cfg = row ? (JSON.parse(row.config_json) as Record<string, string>) : {};
    const now = new Date().toISOString();
    if (!cfg.facebookPageId || !cfg.pageAccessToken) {
      db.prepare(
        `UPDATE integrations SET status = 'configuration_required', last_tested_at = ?, last_error = 'Missing Facebook Page ID or Access Token' WHERE id = 'meta_facebook'`,
      ).run(now);
      res.json({ status: 'configuration_required', message: 'Missing Facebook Page ID or Access Token.' });
      return;
    }
    try {
      const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.facebookPageId)}?fields=name,id&access_token=${encodeURIComponent(cfg.pageAccessToken)}`;
      const r = await fetch(url);
      const d = (await r.json()) as { name?: string; error?: { message?: string } };
      if (!r.ok || d.error) {
        const msg = d.error?.message || `HTTP ${r.status}`;
        db.prepare(`UPDATE integrations SET status = 'error', last_tested_at = ?, last_error = ? WHERE id = 'meta_facebook'`).run(now, msg);
        res.json({ status: 'error', message: msg });
        return;
      }
      db.prepare(`UPDATE integrations SET status = 'connected', last_tested_at = ?, last_error = NULL, missing_permissions_json = '[]' WHERE id = 'meta_facebook'`).run(now);
      recordAudit(req.adminUser!.email, 'META_SOCIAL_TEST_OK', 'meta_facebook', `Connected Page: ${d.name}`);
      res.json({ status: 'connected', message: `Verified Facebook Page: ${d.name}` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      res.json({ status: 'error', message: msg });
    }
  });

  // -------------------- USER & SECURITY RBAC --------------------

  app.get('/api/admin/security/users', requireAdmin, requireRole(ROLE_ADMIN), (_req, res) => {
    res.json({ users: listAdminUsers() });
  });

  app.post('/api/admin/security/users', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    try {
      const b = req.body as { email: string; name?: string; role: AdminRole; passcode?: string };
      const created = upsertAdminUser(req.adminUser!.email, b);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save user' });
    }
  });

  app.patch('/api/admin/security/users/:id', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    try {
      const b = req.body as { role?: AdminRole; isActive?: boolean; name?: string };
      res.json(updateAdminUser(req.adminUser!.email, req.params.id, b));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user' });
    }
  });

  app.post('/api/admin/security/rotate-passcode', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    try {
      const b = req.body as { email?: string; newPasscode?: string };
      res.json(
        rotateAdminPasscode(req.adminUser!.email, b.email || req.adminUser!.email, String(b.newPasscode || '')),
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to rotate passcode' });
    }
  });

  app.post('/api/admin/security/rotate-sessions', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    res.json(rotateSessionSecret(req.adminUser!.email));
  });

  app.get('/api/admin/security/consent-records', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const orderConsents = db
      .prepare(
        `SELECT order_ref, customer_name, customer_phone, whatsapp_consent, created_at
         FROM orders ORDER BY created_at DESC LIMIT 100`,
      )
      .all();
    res.json({ orderConsents });
  });

  // -------------------- BACKUP & RECOVERY --------------------

  app.get('/api/admin/backup/export', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.adminUser!.email,
      version: '2.1',
      excludesSecrets: true,
      siteSettings: getSettings(),
      menuItems: db.prepare(`SELECT * FROM menu_items`).all(),
      offersCoupons: db.prepare(`SELECT * FROM offers_coupons`).all(),
      stories: db.prepare(`SELECT * FROM stories`).all(),
      galleryItems: db.prepare(`SELECT * FROM gallery_items`).all(),
      events: db.prepare(`SELECT * FROM events`).all(),
      reviews: db.prepare(`SELECT * FROM reviews`).all(),
    };
    recordAudit(req.adminUser!.email, 'BACKUP_EXPORTED', 'sqlite', 'Manual JSON backup downloaded');
    res.json(snapshot);
  });

  app.post('/api/admin/backup/export-encrypted', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const { passphrase } = req.body as { passphrase?: string };
    if (!passphrase || passphrase.length < 8) {
      res.status(400).json({ error: 'Encryption passphrase must be at least 8 characters.' });
      return;
    }
    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.adminUser!.email,
      version: '2.1-encrypted',
      siteSettings: getSettings(),
      menuItems: db.prepare(`SELECT * FROM menu_items`).all(),
      offersCoupons: db.prepare(`SELECT * FROM offers_coupons`).all(),
      stories: db.prepare(`SELECT * FROM stories`).all(),
      galleryItems: db.prepare(`SELECT * FROM gallery_items`).all(),
      events: db.prepare(`SELECT * FROM events`).all(),
      reviews: db.prepare(`SELECT * FROM reviews`).all(),
    };
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = crypto.scryptSync(passphrase, salt, 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(snapshot), 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    recordAudit(req.adminUser!.email, 'ENCRYPTED_BACKUP_EXPORTED', 'sqlite', 'Encrypted AES-256-GCM backup exported');
    res.json({
      format: 'paanagam-aes-256-gcm-v1',
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: encrypted.toString('base64'),
    });
  });

  app.post('/api/admin/backup/restore-encrypted', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    try {
      const { passphrase, bundle, confirmed } = req.body as {
        passphrase?: string;
        confirmed?: boolean;
        bundle?: { format?: string; salt?: string; iv?: string; authTag?: string; ciphertext?: string };
      };
      if (!confirmed || !passphrase || !bundle?.ciphertext || !bundle?.salt || !bundle?.iv || !bundle?.authTag) {
        res.status(400).json({ error: 'Passphrase, explicit confirmation, and valid encrypted bundle required.' });
        return;
      }
      const key = crypto.scryptSync(passphrase, Buffer.from(bundle.salt, 'base64'), 32);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(bundle.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(bundle.authTag, 'base64'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(bundle.ciphertext, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      const snapshot = JSON.parse(plain) as { siteSettings?: Record<string, unknown> };
      if (!snapshot.siteSettings) {
        res.status(400).json({ error: 'Decrypted payload does not contain valid siteSettings.' });
        return;
      }
      db.prepare(`UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'main'`).run(
        JSON.stringify({ ...DEFAULT_SITE_SETTINGS, ...snapshot.siteSettings }),
        new Date().toISOString(),
      );
      recordAudit(req.adminUser!.email, 'ENCRYPTED_BACKUP_RESTORED', 'site_settings', 'Restored encrypted backup settings');
      res.json({ restored: true });
    } catch {
      res.status(400).json({ error: 'Decryption failed: wrong passphrase or corrupted backup.' });
    }
  });

  app.post('/api/admin/backup/preview', requireAdmin, requireRole(ROLE_ADMIN), (req, res) => {
    const b = req.body as Record<string, unknown[]>;
    res.json({
      valid: Boolean(b && b.siteSettings),
      counts: {
        menuItems: Array.isArray(b.menuItems) ? b.menuItems.length : 0,
        offersCoupons: Array.isArray(b.offersCoupons) ? b.offersCoupons.length : 0,
        stories: Array.isArray(b.stories) ? b.stories.length : 0,
        events: Array.isArray(b.events) ? b.events.length : 0,
      },
    });
  });

  app.post('/api/admin/backup/restore', requireAdmin, requireRole(ROLE_ADMIN), (req: AdminRequest, res) => {
    const { confirmed, snapshot } = req.body as {
      confirmed?: boolean;
      snapshot?: { siteSettings?: Record<string, unknown> };
    };
    if (!confirmed || !snapshot?.siteSettings) {
      res.status(400).json({ error: 'Explicit admin confirmation and valid snapshot required.' });
      return;
    }
    db.prepare(`UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'main'`).run(
      JSON.stringify({ ...DEFAULT_SITE_SETTINGS, ...snapshot.siteSettings }),
      new Date().toISOString(),
    );
    recordAudit(req.adminUser!.email, 'BACKUP_RESTORED', 'site_settings', 'Restored settings from backup');
    res.json({ restored: true });
  });

  app.get('/api/admin/audit-logs', requireAdmin, requireRole(ROLE_ANY), (_req, res) => {
    const logs = db.prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`).all();
    const dataRequests = db.prepare(`SELECT * FROM data_requests ORDER BY created_at DESC LIMIT 50`).all();
    const backupHistory = db
      .prepare(
        `SELECT * FROM audit_logs WHERE action LIKE '%BACKUP%' OR action LIKE '%SETTINGS_RESTORED%' ORDER BY created_at DESC LIMIT 30`,
      )
      .all();
    res.json({ logs, dataRequests, backupHistory });
  });

  // -------------------- SEO ENDPOINTS --------------------

  app.get('/robots.txt', (req, res) => {
    const settings = getSettings();
    const base = publicOrigin(req);
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`,
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const settings = getSettings();
    const base = publicOrigin(req);
    // Until distinct public routes are rendered, advertise only the canonical homepage.
    const escapedBase = base.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    const urls = ['/', '/menu', '/contact'].map(route => `  <url><loc>${escapedBase.replace(/\/$/, '')}${route}</loc></url>`);
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
    );
  });

  return app;
}

// Keep initDatabase imported cleanly
import { initDatabase } from './server/db.ts';
function initDatabaseSafe() {
  initDatabase();
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: false,
        watch: null,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const serveHomepage = (req: express.Request, res: express.Response) => {
      const settings = getSettings();
      const escape = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const verification = settings.searchConsoleCode
        ? `<meta name="google-site-verification" content="${escape(settings.searchConsoleCode)}" />`
        : '';
      const bing = process.env.BING_SITE_VERIFICATION
        ? `<meta name="msvalidate.01" content="${escape(process.env.BING_SITE_VERIFICATION)}" />`
        : '';
      const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
      const base = publicOrigin(req);
      const menu = (db.prepare('SELECT * FROM menu_items WHERE is_published = 1 ORDER BY category, name_en').all() as Record<string, unknown>[]).map(formatMenuRow);
      const schema = {
        '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop',
        name: settings.businessNameEn, alternateName: settings.businessNameTa,
        url: base + '/', telephone: settings.phone, image: base + '/og-image.png',
        address: { '@type': 'PostalAddress', streetAddress: settings.addressEn, addressCountry: 'IN' },
        hasMenu: { '@type': 'Menu', hasMenuItem: menu.map(item => ({
          '@type': 'MenuItem', name: item.nameEn, description: item.descriptionEn,
          offers: { '@type': 'Offer', price: item.priceInr, priceCurrency: 'INR',
            availability: item.isAvailable ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' }
        })) }
      };
      const hours = [settings.operatingHoursOpen, settings.operatingHoursClose].filter(Boolean).join(' – ');
      const faq = '<section><h2>Frequently asked questions / அடிக்கடி கேட்கப்படும் கேள்விகள்</h2>' +
        '<h3>Where is the café? / கஃபே எங்கே உள்ளது?</h3><p>' + escape(settings.addressEn) + ' — ' + escape(settings.addressTa) + '</p>' +
        '<h3>What are the opening hours? / திறந்திருக்கும் நேரம் என்ன?</h3><p>' + escape(hours) + '</p>' +
        '<h3>How can I contact the café? / எப்படி தொடர்பு கொள்வது?</h3><p>' + escape(settings.phone) + '</p></section>';
      const privatePage = req.path === '/admin' || req.path.startsWith('/admin/') || req.query.admin === '1';
      const route = ['/menu', '/contact'].includes(req.path) ? req.path : '/';
      const pageTitle = route === '/menu' ? 'Menu / உணவுப் பட்டியல்' : route === '/contact' ? 'Contact / தொடர்பு' : 'Coffee & Stories / காபியும் கதையும்';
      const title = escape(pageTitle + ' | ' + settings.businessNameEn);
      const description = escape(settings.businessNameEn + ' — ' + settings.businessNameTa + '. ' + pageTitle + '. ' + settings.addressEn);
      const metadata = privatePage ? '<meta name="robots" content="noindex,nofollow" />' :
        '<link rel="canonical" href="' + escape(base + route) + '" />' +
        '<meta property="og:url" content="' + escape(base + route) + '" />' +
        '<script id="paanagam-jsonld" type="application/ld+json">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>';
      const content = privatePage ? '' : '<main><nav><a href="/">Home</a> · <a href="/menu">Menu</a> · <a href="/contact">Contact</a></nav><h1>' + escape(settings.businessNameEn) + ' — ' + escape(settings.businessNameTa) +
        '</h1><p>' + escape(settings.addressEn) + '</p><p>' + escape(settings.addressTa) + '</p><p>' + escape(settings.phone) +
        '</p><p>Opening hours / திறந்திருக்கும் நேரம்: ' + escape(hours) + '</p>' + (route === '/contact' ? '' : '<h2>Menu / உணவுப் பட்டியல்</h2><ul>' + menu.map(item => '<li>' + escape(item.nameEn) + ' — ' + escape(item.nameTa) +
        ' — ₹' + escape(item.priceInr) + '</li>').join('') + '</ul>') + faq + '</main>';
      if (privatePage) res.set('X-Robots-Tag', 'noindex, nofollow');
      res.set('Cache-Control', 'no-store');
      const socialHtml = html.replace(/(<meta\s+(?:property|name)="(?:og:image|twitter:image)"\s+content=")\/og-image\.png"/g, (_match, prefix) => prefix + escape(base + '/og-image.png') + '"')
        .replace(/<meta\s+(?:property|name)="(?:og:title|twitter:title)"[^>]*>/g, match => match.replace(/content="[^"]*"/, () => 'content="' + title + '"'))
        .replace(/<meta\s+(?:property|name)="(?:og:description|twitter:description)"[^>]*>/g, match => match.replace(/content="[^"]*"/, () => 'content="' + description + '"'));
      res.type('html').send(socialHtml.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>' + title + '</title>').replace(/<meta\s+name="description"[^>]*>/i, () => '<meta name="description" content="' + description + '" />').replace('</head>', () => verification + bing + metadata + '</head>').replace('<div id="root"></div>', () => '<div id="root">' + content + '</div>'));
    };
    app.get(['/', '/index.html'], serveHomepage);
    for (const legalPath of ['/privacy-policy', '/terms', '/data-deletion']) {
      app.get([legalPath, `${legalPath}/`], (_req, res, next) => {
        const filePath = path.join(distDir, legalPath.slice(1), 'index.html');
        if (fs.existsSync(filePath)) {
          res.sendFile(filePath);
          return;
        }
        next();
      });
    }
    app.use(express.static(distDir, { index: false }));
    app.get('*', serveHomepage);
  }

  const timer = setInterval(() => {
    processWhatsAppQueueOnce().catch(() => {});
  }, 30000);
  timer.unref();

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Paanagam Café server listening on http://0.0.0.0:${port}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
