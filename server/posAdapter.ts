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

export function derivePosInStock(raw: Record<string, unknown>, stockField: string): boolean {
  return ![stockField, 'isAvailable', 'is_available', 'inStock', 'in_stock', 'available', 'stockQuantity', 'stock_quantity', 'inventoryCount', 'stock'].some(key => {
    const v = raw[key];
    if (v === false || (typeof v === 'number' && v <= 0)) return true;
    if (typeof v !== 'string') return false;
    const value = v.trim().toLowerCase();
    return ['false', 'no', 'out_of_stock', 'sold out', 'unavailable'].includes(value) ||
      (value !== '' && Number.isFinite(Number(value)) && Number(value) <= 0);
  });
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
    isAvailable: derivePosInStock(raw, mapping.stockField) ? 1 : 0,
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

export async function syncPosMenu(actor: string, opts: { audit?: boolean } = {}) {
  const cfg = getPosConfig();
  const settings = getSiteSettingsFromDb();
  const now = new Date().toISOString();

  if (!settings.posSyncMenu) {
    return {
      mode: 'sync_paused',
      syncedCount: 0, hiddenCount: 0,
      lastSyncedAt: now,
      note: 'Menu synchronization is disabled in Settings → POS Integration.',
    };
  }

  if (!cfg.restApiUrl || !isSafeExternalUrl(cfg.restApiUrl)) {
    db.prepare(`UPDATE integrations SET last_synced_at = ? WHERE id = 'paanagam_pos'`).run(now);
    const localCount = (db.prepare(`SELECT COUNT(*) as c FROM menu_items`).get() as { c: number }).c;
    return {
      mode: 'local_sqlite',
      syncedCount: localCount, hiddenCount: 0,
      lastSyncedAt: now,
      note: 'Local SQLite catalog verified. Configure external POS URL to pull remote updates.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
  let payload: { items?: Record<string, unknown>[] } | Record<string, unknown>[];
  try {
  const res = await fetch(cfg.restApiUrl, { method: 'GET', headers, signal: controller.signal });
  if (!res.ok) {
    throw new Error(`POS sync failed with HTTP ${res.status}`);
  }

  payload = await res.json();
  } finally { clearTimeout(timer); }
  const rawList = Array.isArray(payload) ? payload : payload.items || [];
  let count = 0;
  let hiddenCount = 0;
  const seen = new Set<string>();
  db.transaction(() => {

  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const clean = sanitizePublicPosItem(raw);
    if (!clean.posProductId || !Number.isFinite(clean.priceInr) || clean.priceInr <= 0) continue;
    seen.add(clean.posProductId);

    const existing = db
      .prepare(`SELECT id, price_inr, image_url, is_available, is_published FROM menu_items WHERE pos_product_id = ?`)
      .get(clean.posProductId) as
      | { id: string; price_inr: number; image_url: string; is_available: number; is_published: number }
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
        clean.isAvailable,
        clean.isPublished === 0 ? 0 : existing.is_published,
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
  if (seen.size) {
    const rows = db.prepare("SELECT id, pos_product_id FROM menu_items WHERE is_available = 1 AND pos_product_id IS NOT NULL AND pos_product_id <> ''").all() as { id: string; pos_product_id: string }[];
    const hide = db.prepare('UPDATE menu_items SET is_available = 0, updated_at = ? WHERE id = ?');
    for (const row of rows) if (!seen.has(row.pos_product_id)) hiddenCount += hide.run(now, row.id).changes;
  }
  })();
  if (opts.audit !== false) recordAudit(actor, 'POS_MENU_SYNC', 'paanagam_pos', `Synchronized ${count} public menu items`);
  return { mode: 'external_pos', syncedCount: count, hiddenCount, lastSyncedAt: now };
}

let autoSyncStarted = false;
export function startPosAutoSync() {
  if (autoSyncStarted) return;
  autoSyncStarted = true;
  const schedule = () => {
    const interval = Number(getPosConfig().autoSyncIntervalMinutes);
    const timer = setTimeout(async () => {
      try {
        if (getPosConfig().restApiUrl && getSiteSettingsFromDb().posSyncMenu) {
          await syncPosMenu('system', { audit: false });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('POS automatic sync failed:', message);
        db.prepare("UPDATE integrations SET last_error = ? WHERE id = 'paanagam_pos'").run(message);
      } finally { schedule(); }
    }, Math.max(1, Number.isFinite(interval) ? interval : 15) * 60000);
    timer.unref();
  };
  schedule();
}
