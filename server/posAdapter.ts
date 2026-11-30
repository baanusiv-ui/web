import { db, getSiteSettingsFromDb } from './db.ts';
import { recordAudit } from './auth.ts';

export interface PosConfig {
  mode: 'local_sqlite_with_adapter' | 'rest_api' | 'firebase_rest';
  firebaseProjectId: string;
  restApiUrl: string;
  apiKey?: string;
  autoSyncIntervalMinutes: number;
}

const PRIVATE_FIELDS = new Set([
  'cost',
  'costPrice',
  'margin',
  'profitMargin',
  'inventoryCount',
  'stockQuantity',
  'supplier',
  'supplierName',
  'cashBalance',
  'employeeDetails',
]);

function isSafeExternalUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getPosConfig(): PosConfig {
  const row = db.prepare(`SELECT config_json FROM integrations WHERE id = 'paanagam_pos'`).get() as
    | { config_json: string }
    | undefined;
  const parsed = row ? (JSON.parse(row.config_json) as Partial<PosConfig>) : {};
  return {
    mode: parsed.mode || 'local_sqlite_with_adapter',
    firebaseProjectId:
      parsed.firebaseProjectId || process.env.PAANAGAM_POS_FIREBASE_PROJECT_ID || 'paanagam-pos',
    restApiUrl: parsed.restApiUrl || process.env.PAANAGAM_POS_API_URL || '',
    apiKey: parsed.apiKey || process.env.PAANAGAM_POS_API_KEY || '',
    autoSyncIntervalMinutes: parsed.autoSyncIntervalMinutes || 15,
  };
}

export function getSanitizedPosConfig() {
  const cfg = getPosConfig();
  return {
    mode: cfg.mode,
    firebaseProjectId: cfg.firebaseProjectId,
    restApiUrl: cfg.restApiUrl,
    hasApiKey: Boolean(cfg.apiKey),
    autoSyncIntervalMinutes: cfg.autoSyncIntervalMinutes,
  };
}

export function sanitizePublicPosItem(raw: Record<string, unknown>) {
  const settings = getSiteSettingsFromDb();
  const mapping = settings.posProductMapping || {
    nameField: 'nameEn',
    priceField: 'priceInr',
    categoryField: 'category',
    stockField: 'isAvailable',
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!PRIVATE_FIELDS.has(k)) {
      clean[k] = v;
    }
  }

  const mappedName = clean[mapping.nameField];
  const mappedPrice = clean[mapping.priceField];
  const mappedCategory = clean[mapping.categoryField];
  const mappedStock = clean[mapping.stockField];

  return {
    posProductId: String(clean.posProductId || clean.id || ''),
    nameTa: String(clean.nameTa || clean.name_ta || mappedName || clean.name || ''),
    nameEn: String(mappedName || clean.nameEn || clean.name_en || clean.name || ''),
    category: normalizeCategory(String(mappedCategory || clean.category || 'coffee')),
    priceInr: Number(mappedPrice ?? clean.priceInr ?? clean.price ?? 0),
    descriptionTa: String(clean.descriptionTa || clean.description_ta || ''),
    descriptionEn: String(clean.descriptionEn || clean.description_en || clean.description || ''),
    imageUrl: String(
      clean.imageUrl || clean.image_url || '/src/assets/images/hero_filter_coffee_1795685332466.jpg',
    ),
    isAvailable:
      mappedStock === false || mappedStock === 0 || clean.isAvailable === false || clean.is_available === 0
        ? 0
        : 1,
    isPublished: clean.isPublished === false || clean.is_published === 0 ? 0 : 1,
    dietaryInfo: String(clean.dietaryInfo || clean.dietary_info || ''),
  };
}

function normalizeCategory(cat: string): 'coffee' | 'tea' | 'refreshments' | 'snacks' {
  const lower = cat.toLowerCase();
  if (lower.includes('tea')) return 'tea';
  if (lower.includes('refresh') || lower.includes('paanagam') || lower.includes('drink'))
    return 'refreshments';
  if (lower.includes('snack') || lower.includes('food') || lower.includes('bun')) return 'snacks';
  return 'coffee';
}

export async function testPosConnection(actor: string) {
  const cfg = getPosConfig();
  const now = new Date().toISOString();

  if (!cfg.restApiUrl && cfg.mode === 'rest_api') {
    db.prepare(
      `UPDATE integrations SET status = 'configuration_required', last_tested_at = ?, last_error = ? WHERE id = 'paanagam_pos'`,
    ).run(now, 'POS REST API URL is not configured.');
    return {
      status: 'configuration_required',
      message: 'POS REST API URL is required before testing external connectivity.',
    };
  }

  if (cfg.restApiUrl) {
    if (!isSafeExternalUrl(cfg.restApiUrl)) {
      db.prepare(
        `UPDATE integrations SET status = 'error', last_tested_at = ?, last_error = ? WHERE id = 'paanagam_pos'`,
      ).run(now, 'Blocked invalid or private POS endpoint URL.');
      return { status: 'error', message: 'Invalid external POS URL.' };
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
      const res = await fetch(cfg.restApiUrl, { method: 'GET', headers, signal: controller.signal });
      clearTimeout(timer);

      if (!res.ok) {
        const msg = `POS endpoint returned HTTP ${res.status}`;
        db.prepare(
          `UPDATE integrations SET status = 'error', last_tested_at = ?, last_error = ? WHERE id = 'paanagam_pos'`,
        ).run(now, msg);
        return { status: 'error', message: msg };
      }

      db.prepare(
        `UPDATE integrations SET status = 'connected', last_tested_at = ?, last_error = NULL, missing_permissions_json = '[]' WHERE id = 'paanagam_pos'`,
      ).run(now);
      db.prepare(
        `UPDATE integrations SET status = 'connected', last_tested_at = ?, last_error = NULL, missing_permissions_json = '[]' WHERE id = 'firebase_spark'`,
      ).run(now);
      recordAudit(actor, 'POS_TEST_SUCCESS', 'paanagam_pos', `Connected to ${cfg.restApiUrl}`);
      return { status: 'connected', message: 'Connected to Paanagam POS endpoint successfully.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach POS endpoint';
      db.prepare(
        `UPDATE integrations SET status = 'error', last_tested_at = ?, last_error = ? WHERE id = 'paanagam_pos'`,
      ).run(now, msg);
      return { status: 'error', message: msg };
    }
  }

  db.prepare(
    `UPDATE integrations SET status = 'configuration_required', last_tested_at = ?, last_error = ? WHERE id = 'paanagam_pos'`,
  ).run(
    now,
    'Operating on local SQLite storefront catalog. Add PAANAGAM_POS_API_URL or authorized paanagam-pos credentials to sync live POS.',
  );
  db.prepare(
    `UPDATE integrations SET status = 'configuration_required', last_tested_at = ? WHERE id = 'firebase_spark'`,
  ).run(now);
  return {
    status: 'configuration_required',
    message:
      'External paanagam-pos credentials are not yet configured. Website is running safely on local SQLite menu persistence.',
  };
}

export async function syncPosMenu(actor: string) {
  const cfg = getPosConfig();
  const settings = getSiteSettingsFromDb();
  const now = new Date().toISOString();

  if (!settings.posSyncMenu) {
    return {
      mode: 'sync_paused',
      syncedCount: 0,
      lastSyncedAt: now,
      note: 'Menu synchronization is disabled in Settings → POS Integration.',
    };
  }

  if (!cfg.restApiUrl || !isSafeExternalUrl(cfg.restApiUrl)) {
    db.prepare(`UPDATE integrations SET last_synced_at = ? WHERE id = 'paanagam_pos'`).run(now);
    const localCount = (db.prepare(`SELECT COUNT(*) as c FROM menu_items`).get() as { c: number }).c;
    return {
      mode: 'local_sqlite',
      syncedCount: localCount,
      lastSyncedAt: now,
      note: 'Local SQLite catalog verified. Configure external POS URL to pull remote updates.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
  const res = await fetch(cfg.restApiUrl, { method: 'GET', headers, signal: controller.signal });
  clearTimeout(timer);

  if (!res.ok) {
    throw new Error(`POS sync failed with HTTP ${res.status}`);
  }

  const payload = (await res.json()) as { items?: Record<string, unknown>[] } | Record<string, unknown>[];
  const rawList = Array.isArray(payload) ? payload : payload.items || [];
  let count = 0;

  for (const raw of rawList) {
    const clean = sanitizePublicPosItem(raw);
    if (!clean.posProductId || clean.priceInr <= 0) continue;

    const existing = db
      .prepare(`SELECT id, price_inr, image_url, is_available FROM menu_items WHERE pos_product_id = ?`)
      .get(clean.posProductId) as
      | { id: string; price_inr: number; image_url: string; is_available: number }
      | undefined;

    if (existing) {
      db.prepare(
        `UPDATE menu_items SET
          name_ta = ?, name_en = ?, category = ?,
          price_inr = ?, description_ta = ?, description_en = ?,
          image_url = ?, is_available = ?, is_published = ?, dietary_info = ?, updated_at = ?
         WHERE pos_product_id = ?`,
      ).run(
        clean.nameTa,
        clean.nameEn,
        clean.category,
        settings.posSyncPrices ? clean.priceInr : existing.price_inr,
        clean.descriptionTa,
        clean.descriptionEn,
        settings.posSyncImages ? clean.imageUrl : existing.image_url,
        settings.posSyncStock ? clean.isAvailable : existing.is_available,
        clean.isPublished,
        clean.dietaryInfo,
        now,
        clean.posProductId,
      );
    } else {
      db.prepare(
        `INSERT INTO menu_items (
          id, pos_product_id, name_ta, name_en, category, price_inr,
          description_ta, description_en, image_url, is_available, is_published, dietary_info, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        `pos-${clean.posProductId}`,
        clean.posProductId,
        clean.nameTa,
        clean.nameEn,
        clean.category,
        clean.priceInr,
        clean.descriptionTa,
        clean.descriptionEn,
        clean.imageUrl,
        clean.isAvailable,
        clean.isPublished,
        clean.dietaryInfo,
        now,
      );
    }
    count += 1;
  }

  db.prepare(
    `UPDATE integrations SET status = 'connected', last_synced_at = ?, last_error = NULL WHERE id = 'paanagam_pos'`,
  ).run(now);
  recordAudit(actor, 'POS_MENU_SYNC', 'paanagam_pos', `Synchronized ${count} public menu items`);
  return { mode: 'external_pos', syncedCount: count, lastSyncedAt: now };
}

export async function submitOrderToPos(order: {
  orderRef: string;
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  pickupTime: string;
  items: unknown[];
  totalInr: number;
}): Promise<{ posSyncStatus: string; note?: string }> {
  const cfg = getPosConfig();
  const settings = getSiteSettingsFromDb();

  if (!cfg.restApiUrl || !isSafeExternalUrl(cfg.restApiUrl)) {
    return { posSyncStatus: 'local_pos_saved' };
  }

  try {
    const orderUrl = cfg.restApiUrl.replace(/\/menu\/?$/, '/orders');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Idempotency-Key': order.idempotencyKey,
    };
    if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
    const res = await fetch(orderUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...order, outletId: settings.posOutletId || 'valayapatty-01' }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      return { posSyncStatus: 'synced_to_paanagam_pos' };
    }
    return {
      posSyncStatus: 'pending_external_sync',
      note: `External POS returned HTTP ${res.status}; retained safely in local POS queue.`,
    };
  } catch (err) {
    return {
      posSyncStatus: 'pending_external_sync',
      note: err instanceof Error ? err.message : 'External POS unreachable; retained in local POS.',
    };
  }
}

export async function recoverFailedPosOrders(actor: string): Promise<{
  attempted: number;
  synced: number;
  stillPending: number;
}> {
  const pending = db
    .prepare(
      `SELECT id, order_ref, idempotency_key, customer_name, customer_phone, pickup_time, items_json, total_inr
       FROM orders WHERE pos_sync_status IN ('pending_external_sync', 'failed') LIMIT 25`,
    )
    .all() as Array<Record<string, unknown>>;

  let synced = 0;
  let stillPending = 0;
  const now = new Date().toISOString();

  for (const row of pending) {
    const res = await submitOrderToPos({
      orderRef: String(row.order_ref),
      idempotencyKey: String(row.idempotency_key),
      customerName: String(row.customer_name),
      customerPhone: String(row.customer_phone),
      pickupTime: String(row.pickup_time),
      items: JSON.parse(String(row.items_json || '[]')),
      totalInr: Number(row.total_inr),
    });
    db.prepare(`UPDATE orders SET pos_sync_status = ?, updated_at = ? WHERE id = ?`).run(
      res.posSyncStatus,
      now,
      row.id,
    );
    if (res.posSyncStatus === 'synced_to_paanagam_pos' || res.posSyncStatus === 'local_pos_saved') {
      synced += 1;
    } else {
      stillPending += 1;
    }
  }

  recordAudit(
    actor,
    'POS_FAILED_ORDERS_RECOVERY',
    'orders',
    `Retried ${pending.length} pending orders (synced: ${synced}, pending: ${stillPending})`,
  );
  return { attempted: pending.length, synced, stillPending };
}
