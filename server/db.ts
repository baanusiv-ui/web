import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'paanagam.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function addColumnIfMissing(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export const DEFAULT_SITE_SETTINGS = {
  // A. General business
  businessNameEn: 'Paanagam Café',
  businessNameTa: 'பானகம்',
  taglineTa: 'காபியும் கதையும்',
  taglineEn: 'Coffee & Conversations',
  heroHeadlineTa: 'ஒரு காபி... ஓராயிரம் கதைகள்!',
  heroHeadlineEn: 'A Cup of Coffee. A Thousand Stories.',
  heroSubtitleTa:
    'நம் மண்ணின் மணமும், பாரம்பரியத்தின் சுவையும், அன்பான உரையாடல்களும் ஒன்றாகும் இடம் — பானகம்.',
  heroSubtitleEn:
    'Where the aroma of our soil, timeless Tamil flavours, and heartfelt conversations come together — Paanagam.',
  addressTa: '3/15, திருச்சி சாலை, வளையப்பட்டி, நாமக்கல், தமிழ்நாடு, இந்தியா.',
  addressEn: '3/15, Trichy Road, Valayapatty, Namakkal, Tamil Nadu, India.',
  phone: '+91 7871797171',
  whatsappNumber: '+91 7871797171',
  businessEmail: 'hello@paanagam.cafe',
  websiteUrl: '',
  openingDateIso: '2026-12-27T05:00:00+05:30',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  operatingHoursOpen: '05:00',
  operatingHoursClose: '20:00',
  holidaySchedules: 'Open on Tamil festivals with special festive hours.',
  temporaryClosure: false,
  temporaryClosureNoteTa: 'தற்காலிகமாகக் கடை மூடப்பட்டுள்ளது. விரைவில் திறப்போம்.',
  temporaryClosureNoteEn: 'Temporarily closed for maintenance. We will reopen shortly.',
  defaultLanguage: 'ta',
  launchOverrideMode: 'auto',
  openingAnnouncementTa:
    'டிசம்பர் 27, 2026 அன்று வளையப்பட்டியில் பிரம்மாண்ட திறப்பு விழா! திறப்பு நாள் சிறப்பு சலுகை கூப்பன்களை இப்போதே பெறுங்கள்.',
  openingAnnouncementEn:
    'Grand Opening on 27 December 2026 in Valayapatty! Claim your opening-day digital kolam coupon now.',
  storyPhilosophyTa:
    'பானகம் என்பது வெறும் காபி கடையல்ல; வளையப்பட்டி மக்களின் காலை நேர உற்சாகமும், மாலை நேர இளைப்பாறலும், தலைமுறைகள் கடக்கும் உரையாடல்களின் சங்கமமும் ஆகும்.',
  storyPhilosophyEn:
    'Paanagam is more than a neighbourhood café; it is Valayapatty’s morning spark, evening pause, and gathering courtyard for stories passed across generations.',
  storyHospitalityTa:
    'வாசலில் வரவேற்கும் கோலமும், பித்தளை டவரா டம்ளரில் ஆவி பறக்கும் பில்டர் காபியும், மண் குவளையில் பரிமாறப்படும் பாரம்பரிய பானகமும் நம் தமிழ் விருந்தோம்பலின் அடையாளம்.',
  storyHospitalityEn:
    'From the welcoming kolam at our threshold to steaming filter coffee in gleaming brass davara tumblers and herbal Paanagam in clay cups, Tamil hospitality guides every pour.',
  storyIngredientsTa:
    'பனை கருப்பட்டி, நாட்டு சுக்கு, ஏலக்காய், எலுமிச்சை, தேன் மற்றும் அரைத்த காபி கொட்டைகள் — செயற்கை சுவையூட்டிகள் இல்லாத தூய பொருட்கள்.',
  storyIngredientsEn:
    'Pure palm karupatti, sun-dried sukku ginger, cardamom, wild honey, fresh lime, and freshly roasted coffee beans — rooted in honest, traditional ingredients.',
  storyVisionTa:
    'வளையப்பட்டி மற்றும் நாமக்கல் பகுதி குடும்பங்கள், மாணவர்கள் மற்றும் பயணிகள் அனைவரும் அன்புடன் கூடும் பாரம்பரிய தமிழ் காபி மற்றும் பானக மையமாகத் திகழ்வதே எங்கள் நோக்கம்.',
  storyVisionEn:
    'Our vision is to nurture a welcoming Tamil heritage café in Valayapatty and Namakkal where families, students, and travellers feel right at home.',
  founderNotesTa: 'இந்தப் பகுதியை நிர்வாகப் பலகையிலிருந்து நீங்கள் திருத்தலாம்.',
  founderNotesEn: 'This founder & heritage note is editable from the Admin Dashboard.',

  // B. Branding & appearance
  brandColorPrimary: '#792509',
  brandColorAccent: '#C3440C',
  brandColorBg: '#FFF8EB',
  fontPair: 'noto_playfair',
  kolamPatternDefault: 'sikku',
  kolamOpacity: 0.075,
  kolamDensity: 'normal',
  themeMode: 'light',
  mobileBottomNavEnabled: true,

  // C. POS sync settings
  posOutletId: 'valayapatty-01',
  posProductMapping: {
    nameField: 'nameEn',
    priceField: 'priceInr',
    categoryField: 'category',
    stockField: 'isAvailable',
  },
  posSyncMenu: true,
  posSyncPrices: true,
  posSyncImages: true,
  posSyncStock: true,
  posAutoSyncEnabled: false,

  // F. Google services
  googleMapsUrl:
    'https://www.google.com/maps/search/?api=1&query=3%2F15+Trichy+Road+Valayapatty+Namakkal+Tamil+Nadu',
  googleMapsEmbedUrl:
    'https://maps.google.com/maps?q=Valayapatty,Namakkal,Tamil%20Nadu&t=&z=14&ie=UTF8&iwloc=&output=embed',
  googleReviewUrl:
    'https://www.google.com/maps/search/?api=1&query=Paanagam+Cafe+Valayapatty+Namakkal',
  gbpAccountId: '',
  gbpLocationId: '',
  gbpReviewSyncEnabled: false,
  searchConsoleCode: '',
  gaMeasurementId: '',
  metaPixelId: '',

  // G. Gemini AI preferences (API key managed strictly server-side via process.env.GEMINI_API_KEY)
  geminiModel: 'gemini-4-hydrogen',
  geminiFreeQuotaOnly: true,
  geminiChatbotEnabled: true,
  geminiMarketingEnabled: true,
  geminiSentimentEnabled: true,
  geminiBilingualReplyEnabled: true,
  geminiRequireApproval: true,
  geminiDailyLimit: 250,
  geminiFallbackBehavior: 'local_faq_menu',

  // H. Ordering rules
  onlineOrderingEnabled: true,
  minOrderInr: 0,
  takeawayEnabled: true,
  collectionSlots: [
    'In 15 mins',
    'In 20 mins',
    'In 30 mins',
    'In 1 hour',
    'Morning 06:30 AM',
    'Evening 05:30 PM',
  ],
  prepTimeMinutes: 15,
  maxSimultaneousOrders: 25,
  orderTypesEnabled: ['takeaway_pickup'],
  paymentMethods: ['counter_cash_upi'],
  couponMaxPerOrder: 1,
  requirePosAck: false,
  autoOrderNotifications: true,

  // I. Notification switches
  notifyTriggers: {
    newOrders: true,
    orderCancellations: true,
    failedWhatsApp: true,
    posFailures: true,
    negativeReviews: true,
    lowApiQuota: true,
    tokenExpiry: true,
    websiteErrors: true,
    backupFailures: true,
  },
  notifyChannels: ['in_app'],

  // J. Security & retention
  sessionTimeoutMinutes: 720,
  dataRetentionDays: 365,
  allowlistEmails: [] as string[],
  analyticsConsentRequired: true,
  privacyPolicyTa:
    'உங்கள் பெயர், தொலைபேசி எண் மற்றும் ஆர்டர் விவரங்கள் உங்கள் டேக்அவே ஆர்டர்களை உறுதிப்படுத்தவும், நீங்கள் சம்மதித்தால் WhatsApp Cloud API வழியாக ஆர்டர் நிலை அறிவிப்புகளை அனுப்பவும் மட்டுமே பயன்படுத்தப்படுகின்றன.',
  privacyPolicyEn:
    'Your name, mobile number, and order details are used strictly to prepare your takeaway order and, with your explicit consent, deliver automated order status notifications via the official WhatsApp Business Cloud API.',
  termsTa:
    'இணையதளத்தில் உள்ள ஆரம்ப விலைகளும் உணவுப் பட்டியலும் POS அமைப்புடன் இணைக்கப்பட்டவை. நேரடி ஆர்டர் உறுதிப்படுத்தலின் போது இறுதி விலையும் இருப்பும் சரிபார்க்கப்படும்.',
  termsEn:
    'Menu items and indicative launch prices synchronize with Paanagam POS. Final prices and live availability are revalidated server-side at checkout.',
  cancellationPolicyTa:
    'ஆர்டர் தயாரிக்கத் தொடங்குவதற்கு முன்பு வாடிக்கையாளர்கள் எங்கள் +91 7871797171 எண்ணைத் தொடர்பு கொண்டு ஆர்டரை மாற்றவோ ரத்து செய்யவோ முடியும்.',
  cancellationPolicyEn:
    'Takeaway orders may be modified or cancelled before preparation begins by contacting +91 7871797171 with your Order Reference.',

  // K. Hosting & domain
  customDomain: '',
  hostingProvider: 'Node.js / Express + SQLite',
  sslStatus: 'managed_by_host',
  maintenanceMode: false,
  maintenanceMessageTa: 'இணையதளம் பராமரிப்பில் உள்ளது. விரைவில் வருவோம்.',
  maintenanceMessageEn: 'Site is briefly under scheduled maintenance. Please call +91 7871797171.',
  websiteVersion: '2.1.0',

  // M. Free-tier & cost control
  waDailyMessageLimit: 150,
  waMonthlyBudgetInr: 0,
  autoSuspendOptionalOnLimit: true,
  paidFeaturesApproved: false,
};

export function getSiteSettingsFromDb() {
  const row = db.prepare(`SELECT value_json FROM site_settings WHERE key = 'main'`).get() as
    | { value_json: string }
    | undefined;
  if (!row) return { ...DEFAULT_SITE_SETTINGS };
  try {
    const stored = JSON.parse(row.value_json) as Record<string, unknown>;
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...stored,
      posProductMapping: {
        ...DEFAULT_SITE_SETTINGS.posProductMapping,
        ...((stored.posProductMapping as Record<string, string>) || {}),
      },
      notifyTriggers: {
        ...DEFAULT_SITE_SETTINGS.notifyTriggers,
        ...((stored.notifyTriggers as Record<string, boolean>) || {}),
      },
    };
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

export function incrementUsageCounter(
  service: 'gemini' | 'whatsapp_utility' | 'whatsapp_marketing' | 'whatsapp_service' | 'firebase',
  estimatedCostInr = 0,
) {
  const today = new Date().toISOString().slice(0, 10);
  const id = `${today}::${service}`;
  db.prepare(
    `INSERT INTO usage_counters (id, date_key, service, count, estimated_cost_inr)
     VALUES (?, ?, ?, 1, ?)
     ON CONFLICT(id) DO UPDATE SET
       count = count + 1,
       estimated_cost_inr = estimated_cost_inr + excluded.estimated_cost_inr`,
  ).run(id, today, service, estimatedCostInr);
}

export function getUsageCostSummary() {
  const settings = getSiteSettingsFromDb();
  const todayKey = new Date().toISOString().slice(0, 10);
  const monthKey = todayKey.slice(0, 7);

  const todayRows = db
    .prepare(`SELECT service, count FROM usage_counters WHERE date_key = ?`)
    .all(todayKey) as Array<{ service: string; count: number }>;

  const monthRows = db
    .prepare(
      `SELECT service, SUM(count) as count, SUM(estimated_cost_inr) as cost
       FROM usage_counters WHERE date_key LIKE ? GROUP BY service`,
    )
    .all(`${monthKey}%`) as Array<{ service: string; count: number; cost: number }>;

  let geminiTodayCount = 0;
  const waToday: Record<string, number> = { utility: 0, marketing: 0, service: 0 };
  for (const r of todayRows) {
    if (r.service === 'gemini') geminiTodayCount = r.count;
    if (r.service === 'whatsapp_utility') waToday.utility = r.count;
    if (r.service === 'whatsapp_marketing') waToday.marketing = r.count;
    if (r.service === 'whatsapp_service') waToday.service = r.count;
  }

  const waMonth: Record<string, number> = { utility: 0, marketing: 0, service: 0 };
  let estimatedMonthCostInr = 0;
  for (const r of monthRows) {
    if (r.service === 'whatsapp_utility') waMonth.utility = r.count;
    if (r.service === 'whatsapp_marketing') waMonth.marketing = r.count;
    if (r.service === 'whatsapp_service') waMonth.service = r.count;
    estimatedMonthCostInr += Number(r.cost || 0);
  }

  const whatsappTodayCount = waToday.utility + waToday.marketing + waToday.service;
  const geminiLimit = Number(settings.geminiDailyLimit || 250);
  const waLimit = Number(settings.waDailyMessageLimit || 150);
  const monthlyBudget = Number(settings.waMonthlyBudgetInr || 0);

  const optionalFeaturesSuspended = Boolean(
    settings.autoSuspendOptionalOnLimit &&
      (geminiTodayCount >= geminiLimit ||
        whatsappTodayCount >= waLimit ||
        (monthlyBudget > 0 && estimatedMonthCostInr >= monthlyBudget)),
  );

  return {
    todayKey,
    monthKey,
    geminiTodayCount,
    geminiDailyLimit: geminiLimit,
    whatsappTodayCount,
    whatsappDailyLimit: waLimit,
    whatsappByCategoryToday: waToday,
    whatsappByCategoryMonth: waMonth,
    estimatedMonthCostInr: Math.round(estimatedMonthCostInr * 100) / 100,
    monthlyBudgetInr: monthlyBudget,
    paidFeaturesApproved: Boolean(settings.paidFeaturesApproved),
    autoSuspendOptionalOnLimit: Boolean(settings.autoSuspendOptionalOnLimit),
    optionalFeaturesSuspended,
  };
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      pos_product_id TEXT UNIQUE NOT NULL,
      name_ta TEXT NOT NULL,
      name_en TEXT NOT NULL,
      category TEXT NOT NULL,
      price_inr REAL NOT NULL,
      description_ta TEXT NOT NULL,
      description_en TEXT NOT NULL,
      image_url TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_featured INTEGER NOT NULL DEFAULT 0,
      dietary_info TEXT NOT NULL DEFAULT '',
      variants_json TEXT NOT NULL DEFAULT '[]',
      add_ons_json TEXT NOT NULL DEFAULT '[]',
      applicable_offer_code TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS offers_coupons (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      title_ta TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description_ta TEXT NOT NULL,
      description_en TEXT NOT NULL,
      type TEXT NOT NULL,
      discount_value REAL NOT NULL,
      min_order_inr REAL NOT NULL DEFAULT 0,
      applicable_category TEXT NOT NULL DEFAULT 'all',
      start_at TEXT NOT NULL,
      expiry_at TEXT NOT NULL,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupon_redemptions (
      id TEXT PRIMARY KEY,
      coupon_code TEXT NOT NULL,
      order_id TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      discount_inr REAL NOT NULL,
      redeemed_at TEXT NOT NULL,
      UNIQUE(coupon_code, order_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_ref TEXT UNIQUE NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      pickup_time TEXT NOT NULL,
      order_type TEXT NOT NULL DEFAULT 'takeaway_pickup',
      notes TEXT NOT NULL DEFAULT '',
      whatsapp_consent INTEGER NOT NULL DEFAULT 0,
      items_json TEXT NOT NULL,
      subtotal_inr REAL NOT NULL,
      discount_inr REAL NOT NULL DEFAULT 0,
      total_inr REAL NOT NULL,
      coupon_code TEXT,
      status TEXT NOT NULL DEFAULT 'received',
      whatsapp_notification_status TEXT NOT NULL DEFAULT 'queued_config_required',
      whatsapp_last_error TEXT,
      pos_sync_status TEXT NOT NULL DEFAULT 'local_pos_saved',
      language TEXT NOT NULL DEFAULT 'ta',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_queue (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE NOT NULL,
      order_id TEXT,
      order_ref TEXT,
      recipient_phone TEXT NOT NULL,
      message_type TEXT NOT NULL,
      template_name TEXT,
      category TEXT NOT NULL DEFAULT 'utility',
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      wamid TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_retry_at TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id TEXT PRIMARY KEY,
      wamid TEXT UNIQUE NOT NULL,
      direction TEXT NOT NULL,
      from_phone TEXT NOT NULL,
      to_phone TEXT NOT NULL,
      message_type TEXT NOT NULL,
      body TEXT NOT NULL,
      detected_language TEXT,
      gemini_intent TEXT,
      sentiment TEXT,
      linked_order_ref TEXT,
      status TEXT NOT NULL DEFAULT 'received',
      raw_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      food_rating INTEGER NOT NULL DEFAULT 5,
      cleanliness_rating INTEGER NOT NULL DEFAULT 5,
      service_rating INTEGER NOT NULL DEFAULT 5,
      product_name TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      suggestions TEXT NOT NULL DEFAULT '',
      sentiment TEXT NOT NULL DEFAULT 'neutral',
      category_tags_json TEXT NOT NULL DEFAULT '[]',
      ai_reply_draft_ta TEXT NOT NULL DEFAULT '',
      ai_reply_draft_en TEXT NOT NULL DEFAULT '',
      published_reply TEXT NOT NULL DEFAULT '',
      is_approved_reply INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      title_en TEXT NOT NULL,
      excerpt_ta TEXT NOT NULL,
      excerpt_en TEXT NOT NULL,
      content_ta TEXT NOT NULL,
      content_en TEXT NOT NULL,
      image_url TEXT NOT NULL,
      kolam_type TEXT NOT NULL DEFAULT 'pulli',
      status TEXT NOT NULL DEFAULT 'published',
      scheduled_at TEXT,
      published_at TEXT,
      author TEXT NOT NULL DEFAULT 'Paanagam Editorial',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      title_en TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'image',
      media_url TEXT NOT NULL,
      thumbnail_url TEXT NOT NULL,
      caption_ta TEXT NOT NULL,
      caption_en TEXT NOT NULL,
      consent_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title_ta TEXT NOT NULL,
      title_en TEXT NOT NULL,
      description_ta TEXT NOT NULL,
      description_en TEXT NOT NULL,
      festival_type TEXT NOT NULL,
      kolam_type TEXT NOT NULL DEFAULT 'festival',
      banner_image_url TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      special_hours TEXT NOT NULL DEFAULT '05:00 AM - 08:00 PM',
      linked_coupon_code TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_drafts (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      content_ta TEXT NOT NULL,
      content_en TEXT NOT NULL,
      hashtags TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT 'instagram',
      kolam_template TEXT NOT NULL DEFAULT 'sikku',
      status TEXT NOT NULL DEFAULT 'draft',
      scheduled_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integrations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'configuration_required',
      is_free_tier INTEGER NOT NULL DEFAULT 1,
      billing_note TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      missing_permissions_json TEXT NOT NULL DEFAULT '[]',
      last_tested_at TEXT,
      last_synced_at TEXT,
      last_error TEXT
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      page TEXT NOT NULL,
      product_id TEXT,
      language TEXT NOT NULL DEFAULT 'ta',
      device_category TEXT NOT NULL DEFAULT 'desktop',
      source TEXT NOT NULL DEFAULT 'direct',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_credentials (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS data_requests (
      id TEXT PRIMARY KEY,
      request_type TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'administrator',
      password_hash TEXT NOT NULL DEFAULT '',
      salt TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings_history (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      summary TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_conversations (
      phone TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL DEFAULT '',
      unread_count INTEGER NOT NULL DEFAULT 0,
      ai_assist_enabled INTEGER NOT NULL DEFAULT 0,
      human_takeover INTEGER NOT NULL DEFAULT 0,
      consent_granted INTEGER NOT NULL DEFAULT 1,
      last_message_at TEXT NOT NULL,
      last_message_preview TEXT NOT NULL DEFAULT '',
      last_inbound_at TEXT,
      linked_order_ref TEXT
    );

    CREATE TABLE IF NOT EXISTS usage_counters (
      id TEXT PRIMARY KEY,
      date_key TEXT NOT NULL,
      service TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      estimated_cost_inr REAL NOT NULL DEFAULT 0
    );
  `);

  addColumnIfMissing('whatsapp_messages', 'ai_suggested_reply_ta', 'TEXT');
  addColumnIfMissing('whatsapp_messages', 'ai_suggested_reply_en', 'TEXT');
  addColumnIfMissing('whatsapp_messages', 'sender_actor', 'TEXT');
  addColumnIfMissing('whatsapp_messages', 'media_url', 'TEXT');
  addColumnIfMissing('whatsapp_messages', 'interactive_payload', 'TEXT');
  addColumnIfMissing('whatsapp_messages', 'is_read_by_admin', 'INTEGER NOT NULL DEFAULT 0');

  seedInitialData();
}

function seedInitialData() {
  const now = new Date().toISOString();

  // 1. Seed default site settings if missing
  const existingSettings = db
    .prepare(`SELECT value_json FROM site_settings WHERE key = 'main'`)
    .get() as { value_json: string } | undefined;

  if (!existingSettings) {
    db.prepare(`INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)`).run(
      'main',
      JSON.stringify(DEFAULT_SITE_SETTINGS),
      now,
    );
  }

  // 2. Seed initial POS menu items (clearly marked as initial reference catalog until live paanagam-pos syncs)
  const menuCount = (db.prepare(`SELECT COUNT(*) as c FROM menu_items`).get() as { c: number }).c;
  if (menuCount === 0) {
    const initialMenu = [
      {
        id: 'item-filter-coffee',
        posProductId: 'POS-COF-001',
        nameTa: 'பாரம்பரிய பில்டர் காபி',
        nameEn: 'Traditional Filter Coffee',
        category: 'coffee',
        priceInr: 30,
        descriptionTa:
          'புதிதாக வறுத்து அரைத்த காபி டிகாஷனுடன், பித்தளை டவரா டம்ளரில் மணமணக்கும் பில்டர் காபி.',
        descriptionEn:
          'Freshly brewed South Indian decoction folded into frothed milk, served in traditional brass davara style.',
        imageUrl: '/src/assets/images/hero_filter_coffee_1795685332466.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 1,
        dietaryInfo: 'Vegetarian · Fresh Milk',
        variants: [
          { id: 'reg', labelTa: 'சாதாரணம் (120ml)', labelEn: 'Regular (120ml)', priceDeltaInr: 0 },
          { id: 'lg', labelTa: 'பெரியது (180ml)', labelEn: 'Large (180ml)', priceDeltaInr: 15 },
        ],
        addOns: [
          { id: 'less-sugar', labelTa: 'குறைந்த சர்க்கரை', labelEn: 'Less Sugar', priceInr: 0 },
          { id: 'extra-decoction', labelTa: 'கூடுதல் டிகாஷன்', labelEn: 'Extra Decoction', priceInr: 10 },
        ],
        applicableOfferCode: 'FILTER10',
      },
      {
        id: 'item-karupatti-coffee',
        posProductId: 'POS-COF-002',
        nameTa: 'கருப்பட்டி காபி',
        nameEn: 'Karupatti Coffee',
        category: 'coffee',
        priceInr: 40,
        descriptionTa:
          'சுத்தமான பனை கருப்பட்டியின் இயற்கை இனிப்புடன் கூடிய பாரம்பரிய காபி.',
        descriptionEn:
          'Aromatic filter coffee naturally sweetened with unrefined Tamil palm jaggery (karupatti).',
        imageUrl: '/src/assets/images/menu_karupatti_coffee_1795685331508.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 1,
        dietaryInfo: 'Vegetarian · Refined Sugar Free',
        variants: [
          { id: 'reg', labelTa: 'சாதாரணம்', labelEn: 'Regular', priceDeltaInr: 0 },
          { id: 'parcel', labelTa: 'பார்சல் பிளாஸ்க் (250ml)', labelEn: 'Takeaway Flask (250ml)', priceDeltaInr: 35 },
        ],
        addOns: [],
        applicableOfferCode: 'PAANAGAM27',
      },
      {
        id: 'item-sukku-coffee',
        posProductId: 'POS-COF-003',
        nameTa: 'சுக்கு மல்லி காபி',
        nameEn: 'Sukku Malli Coffee',
        category: 'coffee',
        priceInr: 35,
        descriptionTa:
          'உலர்ந்த இஞ்சி (சுக்கு), கொத்தமல்லி விதை, மிளகு மற்றும் கருப்பட்டி கலந்த இதமான மூலிகை காபி.',
        descriptionEn:
          'Soothing herbal brew crafted with roasted dry ginger, coriander seeds, black pepper, and palm jaggery.',
        imageUrl: '/src/assets/images/menu_karupatti_coffee_1795685331508.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 0,
        dietaryInfo: 'Vegan Option · Caffeine Free',
        variants: [
          { id: 'reg', labelTa: 'சாதாரணம்', labelEn: 'Regular', priceDeltaInr: 0 },
        ],
        addOns: [],
        applicableOfferCode: null,
      },
      {
        id: 'item-ginger-tea',
        posProductId: 'POS-TEA-001',
        nameTa: 'இஞ்சி டீ',
        nameEn: 'Fresh Ginger Tea',
        category: 'tea',
        priceInr: 25,
        descriptionTa: 'தட்டிய பச்சை இஞ்சியுடன் கொதிக்க வைத்த உற்சாகமான பால் டீ.',
        descriptionEn: 'Brisk South Indian tea simmered with freshly crushed ginger root.',
        imageUrl: '/src/assets/images/menu_herbal_teas_1795685332472.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 0,
        dietaryInfo: 'Vegetarian',
        variants: [],
        addOns: [{ id: 'jaggery', labelTa: 'நாட்டு சர்க்கரை', labelEn: 'Cane Jaggery', priceInr: 5 }],
        applicableOfferCode: null,
      },
      {
        id: 'item-ginger-honey-tea',
        posProductId: 'POS-TEA-002',
        nameTa: 'இஞ்சி தேன் டீ',
        nameEn: 'Ginger Honey Tea',
        category: 'tea',
        priceInr: 35,
        descriptionTa: 'இஞ்சி சாறு மற்றும் இயற்கை தேன் கலந்த தொண்டைக்கு இதமான பானம்.',
        descriptionEn: 'Warm infused ginger tea finished with pure golden forest honey.',
        imageUrl: '/src/assets/images/menu_herbal_teas_1795685332472.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 1,
        dietaryInfo: 'Dairy Free',
        variants: [],
        addOns: [],
        applicableOfferCode: null,
      },
      {
        id: 'item-lemon-tea',
        posProductId: 'POS-TEA-003',
        nameTa: 'எலுமிச்சை டீ',
        nameEn: 'Lemon Tea',
        category: 'tea',
        priceInr: 25,
        descriptionTa: 'புதிய எலுமிச்சை சாறு சேர்த்த புத்துணர்ச்சியூட்டும் கருப்பு தேநீர்.',
        descriptionEn: 'Bright black tea infusion with freshly squeezed local lime.',
        imageUrl: '/src/assets/images/menu_herbal_teas_1795685332472.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 0,
        dietaryInfo: 'Vegan · Dairy Free',
        variants: [],
        addOns: [],
        applicableOfferCode: null,
      },
      {
        id: 'item-lemongrass-tea',
        posProductId: 'POS-TEA-004',
        nameTa: 'எலுமிச்சை புல் டீ (லெமன்கிராஸ்)',
        nameEn: 'Lemongrass Tea',
        category: 'tea',
        priceInr: 35,
        descriptionTa: 'நறுமணமிக்க எலுமிச்சை புல் இலைகளில் தயாரிக்கப்படும் மூலிகை தேநீர்.',
        descriptionEn: 'Fragrant steeped lemongrass herbal tea with soothing citrus notes.',
        imageUrl: '/src/assets/images/menu_herbal_teas_1795685332472.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 0,
        dietaryInfo: 'Vegan · Dairy Free',
        variants: [],
        addOns: [],
        applicableOfferCode: null,
      },
      {
        id: 'item-paanagam',
        posProductId: 'POS-REF-001',
        nameTa: 'பாரம்பரிய பானகம்',
        nameEn: 'Traditional Paanagam',
        category: 'refreshments',
        priceInr: 35,
        descriptionTa:
          'வெல்லம், எலுமிச்சை, சுக்கு, ஏலக்காய் மற்றும் துளசி இலைகள் சேர்த்து மண் குவளையில் பரிமாறப்படும் குளிர்ச்சியான தமிழ் பானம்.',
        descriptionEn:
          'Our signature traditional Tamil cooling elixir of jaggery, lime, dry ginger, cardamom, and tulsi.',
        imageUrl: '/src/assets/images/menu_paanagam_cooler_1795685333350.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 1,
        dietaryInfo: 'Vegan · Natural Cooling Elixir',
        variants: [
          { id: 'cup', labelTa: 'குவளை (200ml)', labelEn: 'Cup (200ml)', priceDeltaInr: 0 },
          { id: 'bottle', labelTa: 'பார்சல் பாட்டில் (350ml)', labelEn: 'Takeaway Bottle (350ml)', priceDeltaInr: 25 },
        ],
        addOns: [{ id: 'extra-tulsi', labelTa: 'கூடுதல் துளசி & ஏலம்', labelEn: 'Extra Tulsi & Cardamom', priceInr: 5 }],
        applicableOfferCode: 'PAANAGAM27',
      },
      {
        id: 'item-bun-muska',
        posProductId: 'POS-SNK-001',
        nameTa: 'பன் மஸ்கா',
        nameEn: 'Classic Bun Muska',
        category: 'snacks',
        priceInr: 45,
        descriptionTa: 'இளஞ்சூடான மிருதுவான பன் உடன் வெண்ணெய் மற்றும் சர்க்கரை தடவிய மாலை சிற்றுண்டி.',
        descriptionEn: 'Warm toasted sweet bun generously layered with whipped butter — the classic coffee companion.',
        imageUrl: '/src/assets/images/menu_cafe_snacks_1795685332979.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 1,
        dietaryInfo: 'Vegetarian',
        variants: [
          { id: 'classic', labelTa: 'கிளாசிக் வெண்ணெய்', labelEn: 'Classic Butter', priceDeltaInr: 0 },
          { id: 'jam', labelTa: 'வெண்ணெய் + ஜாம்', labelEn: 'Butter & Jam', priceDeltaInr: 10 },
        ],
        addOns: [],
        applicableOfferCode: null,
      },
      {
        id: 'item-pani-puri',
        posProductId: 'POS-SNK-002',
        nameTa: 'பாணி பூரி',
        nameEn: 'Crisp Pani Puri',
        category: 'snacks',
        priceInr: 50,
        descriptionTa: 'புதினா, கொத்தமல்லி மசாலா நீருடன் மொறுமொறுப்பான பாணி பூரி.',
        descriptionEn: 'Crisp puris served with spiced mint-coriander water and potato-chickpea filling.',
        imageUrl: '/src/assets/images/menu_cafe_snacks_1795685332979.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 0,
        dietaryInfo: 'Vegetarian · Freshly Assembled',
        variants: [],
        addOns: [],
        applicableOfferCode: null,
      },
      {
        id: 'item-chicken-pops',
        posProductId: 'POS-SNK-003',
        nameTa: 'சிக்கன் பாப்ஸ்',
        nameEn: 'Crispy Chicken Pops',
        category: 'snacks',
        priceInr: 90,
        descriptionTa: 'சிறப்பு மசாலாவில் பொரித்த மொறுமொறுப்பான சிக்கன் பாப்ஸ்.',
        descriptionEn: 'Golden bite-sized spiced chicken pops served hot with house dip.',
        imageUrl: '/src/assets/images/menu_cafe_snacks_1795685332979.jpg',
        isAvailable: 1,
        isPublished: 1,
        isFeatured: 0,
        dietaryInfo: 'Non-Vegetarian',
        variants: [],
        addOns: [],
        applicableOfferCode: null,
      },
    ];

    const insertMenu = db.prepare(`
      INSERT INTO menu_items (
        id, pos_product_id, name_ta, name_en, category, price_inr,
        description_ta, description_en, image_url, is_available, is_published,
        is_featured, dietary_info, variants_json, add_ons_json, applicable_offer_code, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of initialMenu) {
      insertMenu.run(
        item.id,
        item.posProductId,
        item.nameTa,
        item.nameEn,
        item.category,
        item.priceInr,
        item.descriptionTa,
        item.descriptionEn,
        item.imageUrl,
        item.isAvailable,
        item.isPublished,
        item.isFeatured,
        item.dietaryInfo,
        JSON.stringify(item.variants),
        JSON.stringify(item.addOns),
        item.applicableOfferCode,
        now,
      );
    }
  }

  // 3. Seed approved offers & digital coupons
  const offerCount = (db.prepare(`SELECT COUNT(*) as c FROM offers_coupons`).get() as { c: number }).c;
  if (offerCount === 0) {
    const insertOffer = db.prepare(`
      INSERT INTO offers_coupons (
        id, code, title_ta, title_en, description_ta, description_en,
        type, discount_value, min_order_inr, applicable_category,
        start_at, expiry_at, max_uses, used_count, is_active, is_approved, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertOffer.run(
      'offer-opening-27',
      'PAANAGAM27',
      'திறப்பு விழா சிறப்பு 20% தள்ளுபடி',
      'Grand Opening 20% Celebration Offer',
      'டிசம்பர் 27 திறப்பு விழா கொண்டாட்டமாக அனைத்து காபி மற்றும் பானக ஆர்டர்களுக்கும் 20% சலுகை.',
      'Celebrate our Grand Opening on 27 Dec 2026 with 20% off orders above ₹60.',
      'opening',
      20,
      60,
      'all',
      '2026-11-01T00:00:00+05:30',
      '2027-01-15T23:59:59+05:30',
      500,
      0,
      1,
      1,
      now,
    );

    insertOffer.run(
      'offer-filter-10',
      'FILTER10',
      'காலை காபி ₹10 சலுகை',
      'Morning Filter Coffee ₹10 Off',
      'ரூ.50-க்கு மேல் வாங்கும் காபி ஆர்டர்களுக்கு உடனடி ₹10 தள்ளுபடி.',
      'Flat ₹10 off on coffee orders above ₹50 during morning hours.',
      'fixed',
      10,
      50,
      'coffee',
      '2026-11-01T00:00:00+05:30',
      '2027-03-31T23:59:59+05:30',
      300,
      0,
      1,
      1,
      now,
    );

    insertOffer.run(
      'offer-pongal-combo',
      'PONGAL15',
      'தை பொங்கல் பாரம்பரிய 15% சலுகை',
      'Pongal Heritage 15% Festival Special',
      'பொங்கல் சிறப்பு பானகம் மற்றும் கருப்பட்டி காபி காம்போ சலுகை.',
      'Festival celebration 15% savings across refreshments and snacks.',
      'festival',
      15,
      80,
      'all',
      '2027-01-10T00:00:00+05:30',
      '2027-01-20T23:59:59+05:30',
      250,
      0,
      1,
      1,
      now,
    );
  }

  // 4. Seed Coffee & Stories blog articles
  const storyCount = (db.prepare(`SELECT COUNT(*) as c FROM stories`).get() as { c: number }).c;
  if (storyCount === 0) {
    const insertStory = db.prepare(`
      INSERT INTO stories (
        id, slug, category, title_ta, title_en, excerpt_ta, excerpt_en,
        content_ta, content_en, image_url, kolam_type, status, scheduled_at, published_at, author, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertStory.run(
      'story-davara-culture',
      'tamil-filter-coffee-and-stories',
      'Tamil coffee culture',
      'டவரா டம்ளரும் தீராத கதைகளும்',
      'Brass Davara Tumblers and Endless Stories',
      'வளையப்பட்டி காலைப் பொழுதில் ஒரு கோப்பை பில்டர் காபி எவ்வாறு அன்பான உரையாடல்களைத் தொடங்குகிறது.',
      'How a morning cup of brass-tumbler filter coffee sparks warm neighborhood stories in Valayapatty.',
      'தமிழகத்தின் எந்தவொரு ஊரிலும் காலை சூரியன் உதிக்கும் முன்பே கமழும் முதல் மணம் பில்டர் காபியின் மணம்தான். டவராவில் இருந்து டம்ளருக்கு ஆற்றி ஊற்றும்போது எழும் நுரையைப் போல, நண்பர்கள் மற்றும் குடும்பத்தினரின் உரையாடல்களும் சுவையாகப் பொங்கி வழிகின்றன. பானகத்தில் ஒவ்வொரு கோப்பை காபியும் ஒரு புதிய கதையின் தொடக்கமாக இருக்க வேண்டும் என்பதே எங்கள் ஆசை.',
      'Before the morning sun warms Trichy Road in Valayapatty, the gentle hiss of a brass filter coffee decoction marks the start of the day. Pulling coffee between davara and tumbler creates more than frothy crema—it builds the rhythm for shared laughter, local news, and unhurried conversations. At Paanagam, every cup is an invitation to pause and share a story.',
      '/src/assets/images/hero_filter_coffee_1795685332466.jpg',
      'sikku',
      'published',
      null,
      now,
      'Paanagam Editorial',
      now,
    );

    insertStory.run(
      'story-paanagam-recipe',
      'heritage-of-traditional-paanagam',
      'Traditional recipes',
      'ஏன் பானகம்? — நம் மண்ணின் குளிர்ச்சி',
      'Why Paanagam? The Timeless Cooling Elixir',
      'வெல்லம், சுக்கு, ஏலக்காய் மற்றும் துளசியுடன் தயாராகும் பானகத்தின் பாரம்பரிய மகத்துவம்.',
      'Discover the restorative balance of jaggery, dry ginger, cardamom, and lime in traditional Tamil Paanagam.',
      'கோடை வெயிலுக்கும் பண்டிகைக் கொண்டாட்டங்களுக்கும் நம் முன்னோர்கள் நமக்குக் கொடுத்த இயற்கை அமுதம் பானகம். வெல்லத்தின் இனிப்பும், எலுமிச்சையின் புளிப்பும், சுக்கு-ஏலக்காயின் மணமும் உடலுக்கும் மனதுக்கும் புத்துணர்ச்சி தருகிறது. பானகம் கஃபேயின் பெயரிலேயே இந்தப் பாரம்பரியத்தைக் கொண்டாடுவதில் பெருமை கொள்கிறோம்.',
      'Long before bottled sodas arrived, Tamil households welcomed guests and festival processions with freshly stirred Paanagam. Balancing mineral-rich jaggery, bright lime, aromatic cardamom, warming dry ginger, and sacred tulsi, it restores energy naturally. Naming our café Paanagam honours this enduring coastal and Kongu-belt hospitality.',
      '/src/assets/images/menu_paanagam_cooler_1795685333350.jpg',
      'floral',
      'published',
      null,
      now,
      'Paanagam Editorial',
      now,
    );

    insertStory.run(
      'story-karupatti-spotlight',
      'karupatti-palm-jaggery-spotlight',
      'Ingredient spotlights',
      'பனை கருப்பட்டியும் சுக்கும் — சுவையின் ரகசியம்',
      'Palm Karupatti & Dry Ginger: Pure Flavour Spotlight',
      'வெள்ளை சர்க்கரைக்கு மாற்றாக நம் கிராமியப் பனை கருப்பட்டியின் ஆழமான சுவை.',
      'Why unrefined Tamil palm karupatti brings rich caramel depth to our signature coffee and herbal brews.',
      'பனை மரத்திலிருந்து கிடைக்கும் பதநீரைக் காய்ச்சி உருவாக்கப்படும் கருப்பட்டி, காபியின் கசப்புடன் சேரும்போது தனித்துவமான மணத்தையும் சுவையையும் தருகிறது. கூடவே சுக்கு சேரும்போது காலை நேர சோர்வை நீக்கும் அருமருந்தாக மாறுகிறது.',
      'Simmered from pure palmyra nectar, dark karupatti lends earthy mineral warmth that pairs effortlessly with medium-dark roasted coffee beans and sun-dried sukku ginger—delivering clean sweetness without refined sugar.',
      '/src/assets/images/menu_karupatti_coffee_1795685331508.jpg',
      'pulli',
      'published',
      null,
      now,
      'Paanagam Editorial',
      now,
    );
  }

  // 5. Seed Gallery items using authentic generated images
  const galleryCount = (db.prepare(`SELECT COUNT(*) as c FROM gallery_items`).get() as { c: number }).c;
  if (galleryCount === 0) {
    const insertGallery = db.prepare(`
      INSERT INTO gallery_items (
        id, category, title_ta, title_en, media_type, media_url, thumbnail_url, caption_ta, caption_en, consent_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const items = [
      [
        'gal-1',
        'beverages',
        'பித்தளை டவரா பில்டர் காபி',
        'Brass Davara Filter Coffee',
        'image',
        '/src/assets/images/hero_filter_coffee_1795685332466.jpg',
        '/src/assets/images/hero_filter_coffee_1795685332466.jpg',
        'காலை வெயிலில் ஆவி பறக்கும் பாரம்பரிய பில்டர் காபி.',
        'Morning sunlight and steaming brass davara filter coffee.',
      ],
      [
        'gal-2',
        'preparation',
        'கருப்பட்டி மற்றும் சுக்கு காபி தயாரிப்பு',
        'Karupatti & Sukku Preparation',
        'image',
        '/src/assets/images/menu_karupatti_coffee_1795685331508.jpg',
        '/src/assets/images/menu_karupatti_coffee_1795685331508.jpg',
        'தூய பனை கருப்பட்டியும் சுக்கும் கலந்த சுவை.',
        'Raw palm jaggery and dry ginger ready for our heritage brews.',
      ],
      [
        'gal-3',
        'beverages',
        'மண் குவளை பாரம்பரிய பானகம்',
        'Terracotta Cup Paanagam',
        'image',
        '/src/assets/images/menu_paanagam_cooler_1795685333350.jpg',
        '/src/assets/images/menu_paanagam_cooler_1795685333350.jpg',
        'துளசி, ஏலக்காய் மணக்கும் பாரம்பரிய பானகம்.',
        'Chilled jaggery-lime Paanagam garnished with fresh tulsi and cardamom.',
      ],
      [
        'gal-4',
        'beverages',
        'இஞ்சி தேன் & லெமன்கிராஸ் தேநீர்',
        'Ginger Honey & Lemongrass Infusions',
        'image',
        '/src/assets/images/menu_herbal_teas_1795685332472.jpg',
        '/src/assets/images/menu_herbal_teas_1795685332472.jpg',
        'இதமான மாலை நேர மூலிகை தேநீர் வகைகள்.',
        'Fresh ginger honey and lemongrass teas steeped to order.',
      ],
      [
        'gal-5',
        'beverages',
        'பன் மஸ்கா, பாணி பூரி & சிற்றுண்டிகள்',
        'Bun Muska, Pani Puri & Snacks',
        'image',
        '/src/assets/images/menu_cafe_snacks_1795685332979.jpg',
        '/src/assets/images/menu_cafe_snacks_1795685332979.jpg',
        'நண்பர்களுடன் பகிரும் மாலை நேரச் சிற்றுண்டிகள்.',
        'Golden toasted Bun Muska, crisp pani puri, and crispy chicken pops.',
      ],
    ];

    for (const [id, category, titleTa, titleEn, mediaType, mediaUrl, thumb, capTa, capEn] of items) {
      insertGallery.run(id, category, titleTa, titleEn, mediaType, mediaUrl, thumb, capTa, capEn, 1, now);
    }
  }

  // 6. Seed Events & Tamil Festival Celebrations
  const eventCount = (db.prepare(`SELECT COUNT(*) as c FROM events`).get() as { c: number }).c;
  if (eventCount === 0) {
    const insertEvent = db.prepare(`
      INSERT INTO events (
        id, slug, title_ta, title_en, description_ta, description_en,
        festival_type, kolam_type, banner_image_url, start_date, end_date, special_hours, linked_coupon_code, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertEvent.run(
      'evt-grand-opening',
      'grand-opening-27-dec-2026',
      'பானகம் பிரம்மாண்ட திறப்பு விழா',
      'Paanagam Café Grand Opening',
      'டிசம்பர் 27, 2026 அன்று காலை 5:00 மணி முதல் வளையப்பட்டி திருச்சி சாலையில் எங்கள் முதல் கோப்பை காபியும் கதையும் தொடங்குகிறது!',
      'Join us on 27 December 2026 from 5:00 AM at 3/15 Trichy Road, Valayapatty as we pour our first filter coffee and celebrate Tamil café culture.',
      'Grand Opening',
      'festival',
      '/src/assets/images/hero_filter_coffee_1795685332466.jpg',
      '2026-12-27',
      '2026-12-28',
      '05:00 AM - 08:00 PM',
      'PAANAGAM27',
      1,
      now,
    );

    insertEvent.run(
      'evt-pongal-2027',
      'thai-pongal-kolam-celebration',
      'தைப் பொங்கல் & கோலத் திருவிழா',
      'Thai Pongal & Kolam Celebration',
      'மார்கழி கோல அலங்காரத்துடன் கூடிய பொங்கல் சிறப்பு பானகம் மற்றும் கருப்பட்டி காபி கொண்டாட்டம்.',
      'Traditional Margazhi-Pongal kolam showcase with seasonal Paanagam and Karupatti Coffee specials.',
      'Pongal',
      'pulli',
      '/src/assets/images/menu_paanagam_cooler_1795685333350.jpg',
      '2027-01-14',
      '2027-01-17',
      '05:00 AM - 08:30 PM',
      'PONGAL15',
      1,
      now,
    );

    insertEvent.run(
      'evt-tamil-new-year',
      'chithirai-tamil-puthandu',
      'தமிழ் புத்தாண்டு கொண்டாட்டம்',
      'Tamil New Year Celebration',
      'புத்தாண்டு சிறப்பு இனிப்பு, பானகம் மற்றும் குடும்பத்துடன் கூடும் காலை விருந்து.',
      'Welcome Chithirai with traditional herbal Paanagam and festive café platters.',
      'Tamil New Year',
      'floral',
      '/src/assets/images/menu_karupatti_coffee_1795685331508.jpg',
      '2027-04-14',
      '2027-04-15',
      '05:00 AM - 08:00 PM',
      null,
      1,
      now,
    );

    insertEvent.run(
      'evt-karthigai-deepam',
      'karthigai-deepam-evenings',
      'கார்த்திகை தீப மாலை',
      'Karthigai Deepam Lamplit Evenings',
      'அகல் விளக்கு ஒளியில் சுக்கு காபியும் இஞ்சி தேன் தேநீரும்.',
      'Warm clay-lamp lit café evenings with Sukku Malli Coffee and Ginger Honey Tea.',
      'Karthigai Deepam',
      'kambi',
      '/src/assets/images/menu_herbal_teas_1795685332472.jpg',
      '2026-12-03',
      '2026-12-04',
      '05:00 AM - 08:00 PM',
      null,
      1,
      now,
    );
  }

  // 7. Ensure all 11 Integration Health entries exist in honest initial states (never falsely marked Connected!)
  const upsertInteg = db.prepare(`
    INSERT OR IGNORE INTO integrations (id, name, status, is_free_tier, billing_note, config_json, missing_permissions_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  upsertInteg.run(
    'paanagam_pos',
    'Paanagam POS',
    'configuration_required',
    1,
    'Local SQLite catalog active. Connect paanagam-pos REST or Firebase endpoint when ready.',
    JSON.stringify({
      mode: 'local_sqlite_with_adapter',
      firebaseProjectId: process.env.PAANAGAM_POS_FIREBASE_PROJECT_ID || 'paanagam-pos',
      restApiUrl: process.env.PAANAGAM_POS_API_URL || '',
      hasApiKey: Boolean(process.env.PAANAGAM_POS_API_KEY),
      autoSyncIntervalMinutes: 15,
    }),
    JSON.stringify(['PAANAGAM_POS_API_URL or authorized paanagam-pos service credentials']),
  );

  upsertInteg.run(
    'firebase_spark',
    'Firebase',
    'configuration_required',
    1,
    'Free Spark tier policy enforced. Blaze billing is never enabled automatically.',
    JSON.stringify({ projectId: process.env.PAANAGAM_POS_FIREBASE_PROJECT_ID || 'paanagam-pos', tier: 'spark' }),
    JSON.stringify(['Firebase Web/Service config for paanagam-pos']),
  );

  upsertInteg.run(
    'meta_whatsapp_cloud',
    'WhatsApp Cloud API',
    'configuration_required',
    1,
    'Direct Meta Cloud API (+91 7871797171). Service replies free within 24h; utility/marketing templates subject to Meta pricing.',
    JSON.stringify({
      appId: process.env.META_APP_ID || '',
      wabaId: process.env.META_WABA_ID || '',
      phoneNumberId: process.env.META_PHONE_NUMBER_ID || '',
      businessDisplayName: 'Paanagam Café',
      businessNumber: '+91 7871797171',
      graphApiVersion: 'v21.0',
      defaultLanguage: 'ta',
      messagingEnabled: true,
      webhookCallbackPath: '/api/webhooks/whatsapp',
      paidCampaignsApproved: false,
      tokenExpiresAt: null,
    }),
    JSON.stringify([
      'META_WABA_ID',
      'META_PHONE_NUMBER_ID',
      'META_SYSTEM_USER_TOKEN',
      'META_APP_SECRET',
      'META_WEBHOOK_VERIFY_TOKEN',
    ]),
  );

  upsertInteg.run(
    'meta_webhook',
    'Meta Webhook',
    'configuration_required',
    1,
    'Verifies X-Hub-Signature-256 HMAC and deduplicates inbound events by wamid.',
    JSON.stringify({ callbackPath: '/api/webhooks/whatsapp' }),
    JSON.stringify(['META_APP_SECRET', 'META_WEBHOOK_VERIFY_TOKEN']),
  );

  upsertInteg.run(
    'meta_facebook',
    'Facebook',
    'configuration_required',
    1,
    'Official Meta Graph API for Facebook Page posts & insights.',
    JSON.stringify({ appId: process.env.META_APP_ID || '', facebookPageId: '', publishingEnabled: false, schedulingEnabled: false }),
    JSON.stringify(['Facebook Page ID', 'Page Access Token', 'pages_read_engagement']),
  );

  upsertInteg.run(
    'meta_instagram',
    'Instagram',
    'configuration_required',
    1,
    'Official Instagram Graph API for Business Account media & captions.',
    JSON.stringify({ instagramAccountId: '', publishingEnabled: false }),
    JSON.stringify(['Instagram Business Account ID', 'instagram_basic']),
  );

  upsertInteg.run(
    'google_business_profile',
    'Google Business Profile',
    'configuration_required',
    1,
    'Direct Google review link is active; live GBP API review sync requires Google Business Account & Location IDs.',
    JSON.stringify({ accountId: '', locationId: '', syncEnabled: false }),
    JSON.stringify(['Google Business Profile Account ID', 'Location ID']),
  );

  upsertInteg.run(
    'google_maps',
    'Google Maps',
    'connected',
    1,
    'Zero-cost Google Maps location pin, directions URL & Valayapatty embed active.',
    JSON.stringify({ embedConfigured: true }),
    '[]',
  );

  upsertInteg.run(
    'gemini_ai',
    'Gemini',
    process.env.GEMINI_API_KEY ? 'connected' : 'configuration_required',
    1,
    'Uses free-tier-first gemini-4-hydrogen server-side with local Tamil/English fallback.',
    JSON.stringify({ model: 'gemini-4-hydrogen', quotaExhausted: false, lastQuotaErrorAt: null }),
    process.env.GEMINI_API_KEY ? '[]' : JSON.stringify(['GEMINI_API_KEY server secret']),
  );

  upsertInteg.run(
    'website_hosting',
    'Website Hosting',
    'connected',
    1,
    'Express + SQLite full-stack server running with PWA manifest and SEO endpoints.',
    JSON.stringify({ runtime: 'node-express-sqlite', port: Number(process.env.PORT || 3000) }),
    '[]',
  );

  upsertInteg.run(
    'analytics',
    'Analytics',
    'connected',
    1,
    'Consent-gated privacy-safe analytics active locally; optional GA4 Measurement ID configurable.',
    JSON.stringify({ localConsentAnalytics: true }),
    '[]',
  );

  // Also ensure legacy meta_social row stays compatible if present
  upsertInteg.run(
    'meta_social',
    'Meta Facebook & Instagram Graph API',
    'configuration_required',
    1,
    'Official Meta Graph API integration.',
    JSON.stringify({ appId: process.env.META_APP_ID || '', facebookPageId: '', instagramAccountId: '' }),
    JSON.stringify(['pages_read_engagement', 'instagram_basic', 'Page Access Token']),
  );
}
