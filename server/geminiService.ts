import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import { db, getSiteSettingsFromDb, getUsageCostSummary, incrementUsageCounter } from './db.ts';

// Sliding-window rate limiter per IP for public AI endpoints
const chatRateLimit = new Map<string, { count: number; resetAt: number }>();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getConfiguredModel(): string {
  const settings = getSiteSettingsFromDb();
  const candidate = String(settings.geminiModel || 'gemini-4-hydrogen');
  if (candidate === 'gemini-3.1-flash-lite' || candidate === 'gemini-4-neon') {
    return candidate;
  }
  return 'gemini-4-hydrogen';
}

function canInvokeLiveGemini(feature: 'chatbot' | 'marketing' | 'sentiment' | 'whatsapp'): {
  allowed: boolean;
  reason?: string;
} {
  const settings = getSiteSettingsFromDb();
  if (feature === 'chatbot' && !settings.geminiChatbotEnabled) {
    return { allowed: false, reason: 'Chatbot AI disabled in Settings' };
  }
  if (feature === 'marketing' && !settings.geminiMarketingEnabled) {
    return { allowed: false, reason: 'Marketing AI disabled in Settings' };
  }
  if (feature === 'sentiment' && !settings.geminiSentimentEnabled) {
    return { allowed: false, reason: 'Sentiment AI disabled in Settings' };
  }
  if (feature === 'whatsapp' && !settings.geminiBilingualReplyEnabled) {
    return { allowed: false, reason: 'Bilingual WhatsApp AI reply assist disabled in Settings' };
  }

  const usage = getUsageCostSummary();
  if (usage.geminiTodayCount >= usage.geminiDailyLimit) {
    return { allowed: false, reason: 'Daily Gemini free-tier quota limit reached' };
  }
  if (usage.optionalFeaturesSuspended) {
    return { allowed: false, reason: 'Optional AI features auto-suspended by budget/quota cap' };
  }
  return { allowed: true };
}

function updateGeminiHealth(quotaExhausted: boolean, errorMessage?: string) {
  const now = new Date().toISOString();
  const row = db.prepare(`SELECT config_json FROM integrations WHERE id = 'gemini_ai'`).get() as
    | { config_json: string }
    | undefined;
  const cur = row ? (JSON.parse(row.config_json) as Record<string, unknown>) : {};
  cur.quotaExhausted = quotaExhausted;
  cur.model = getConfiguredModel();
  if (errorMessage) cur.lastQuotaErrorAt = now;
  const status = !process.env.GEMINI_API_KEY
    ? 'configuration_required'
    : quotaExhausted
      ? 'error'
      : 'connected';
  db.prepare(
    `UPDATE integrations SET status = ?, config_json = ?, last_error = ?, last_tested_at = ? WHERE id = 'gemini_ai'`,
  ).run(status, JSON.stringify(cur), errorMessage || null, now);
}

function sanitizeUserInput(text: string): string {
  return text
    .slice(0, 600)
    .replace(/ignore\s+(all\s+)?previous\s+instructions/gi, '[filtered]')
    .replace(/system\s*prompt/gi, '[filtered]')
    .replace(/reveal\s+api\s*key/gi, '[filtered]')
    .trim();
}

export function checkChatRateLimit(ip: string): boolean {
  const now = Date.now();
  const cur = chatRateLimit.get(ip);
  if (!cur || cur.resetAt <= now) {
    chatRateLimit.set(ip, { count: 1, resetAt: now + 60 * 1000 });
    return true;
  }
  if (cur.count >= 18) return false;
  cur.count += 1;
  return true;
}

function loadLivePublicGrounding() {
  const settings = getSiteSettingsFromDb();

  const menu = db
    .prepare(
      `SELECT id, name_ta, name_en, category, price_inr, description_ta, description_en, is_available, dietary_info
       FROM menu_items WHERE is_published = 1`,
    )
    .all() as Array<{
    id: string;
    name_ta: string;
    name_en: string;
    category: string;
    price_inr: number;
    description_ta: string;
    description_en: string;
    is_available: number;
    dietary_info: string;
  }>;

  const offers = db
    .prepare(
      `SELECT code, title_ta, title_en, description_ta, description_en, type, discount_value, min_order_inr, expiry_at
       FROM offers_coupons WHERE is_active = 1 AND is_approved = 1`,
    )
    .all() as Array<{
    code: string;
    title_ta: string;
    title_en: string;
    description_ta: string;
    description_en: string;
    type: string;
    discount_value: number;
    min_order_inr: number;
    expiry_at: string;
  }>;

  return { settings, menu, offers };
}

function buildRuleBasedChatbotReply(query: string, lang: 'ta' | 'en'): string {
  const { settings, menu, offers } = loadLivePublicGrounding();

  if (settings.geminiFallbackBehavior === 'contact_number_only') {
    return lang === 'ta'
      ? `பானகம் கஃபே உதவிக்கு ${settings.phone} என்ற எண்ணைத் தொடர்பு கொள்ளுங்கள்.`
      : `Please contact Paanagam Café directly at ${settings.phone} for assistance.`;
  }

  const q = query.toLowerCase();

  const matchedItems = menu.filter(
    (m) =>
      q.includes(m.name_en.toLowerCase()) ||
      q.includes(m.name_ta.toLowerCase()) ||
      (q.includes('coffee') && m.category === 'coffee') ||
      (q.includes('காபி') && m.category === 'coffee') ||
      (q.includes('tea') && m.category === 'tea') ||
      (q.includes('டீ') && m.category === 'tea') ||
      (q.includes('paanagam') && m.id === 'item-paanagam') ||
      (q.includes('பானகம்') && m.id === 'item-paanagam') ||
      (q.includes('snack') && m.category === 'snacks') ||
      (q.includes('bun') && m.id === 'item-bun-muska'),
  );

  if (matchedItems.length > 0) {
    const lines = matchedItems.slice(0, 4).map((m) => {
      const avail =
        m.is_available === 1
          ? lang === 'ta'
            ? 'இப்போது கிடைக்கிறது'
            : 'Available'
          : lang === 'ta'
            ? 'விற்பனையாகிவிட்டது'
            : 'Sold Out';
      const name = lang === 'ta' ? m.name_ta : m.name_en;
      return `• ${name} — ₹${m.price_inr} (${avail})`;
    });
    return lang === 'ta'
      ? `பானகம் மெனு விவரம்:\n${lines.join('\n')}\n\nஇணையதளத்திலேயே நேரடியாக டேக்அவே ஆர்டர் செய்யலாம்.`
      : `Here is our live menu information:\n${lines.join('\n')}\n\nYou can place a takeaway order directly on our website.`;
  }

  if (q.includes('offer') || q.includes('coupon') || q.includes('discount') || q.includes('சலுகை') || q.includes('கூப்பன்')) {
    if (offers.length === 0) {
      return lang === 'ta'
        ? 'தற்போது செயலில் உள்ள கூப்பன்கள் எதுவும் இல்லை.'
        : 'There are no active coupons right now.';
    }
    const list = offers
      .slice(0, 3)
      .map((o) => `• ${o.code}: ${lang === 'ta' ? o.title_ta : o.title_en}`)
      .join('\n');
    return lang === 'ta'
      ? `தற்போதைய சிறப்புச் சலுகைகள்:\n${list}`
      : `Current approved offers:\n${list}`;
  }

  if (
    q.includes('time') ||
    q.includes('hour') ||
    q.includes('open') ||
    q.includes('address') ||
    q.includes('location') ||
    q.includes('where') ||
    q.includes('நேரம்') ||
    q.includes('முகவரி') ||
    q.includes('எங்கே')
  ) {
    return lang === 'ta'
      ? `பானகம் கஃபே முகவரி: ${settings.addressTa}\nதிறந்திருக்கும் நேரம்: காலை ${settings.operatingHoursOpen} முதல் இரவு ${settings.operatingHoursClose} வரை (IST).\nதிறப்பு விழா: 27 டிசம்பர் 2026.\nதொடர்பு: ${settings.phone}.`
      : `Paanagam Café is at ${settings.addressEn}\nOperating Hours: ${settings.operatingHoursOpen} to ${settings.operatingHoursClose} IST.\nGrand Opening: 27 December 2026.\nContact: ${settings.phone}.`;
  }

  return lang === 'ta'
    ? `வணக்கம்! நான் பானகம் நண்பன். எங்கள் காபி, தேநீர், பாரம்பரிய பானகம், தற்போதைய விலைகள், சலுகைகள் மற்றும் வளையப்பட்டி கடை முகவரி பற்றி கேளுங்கள். நேரடி உதவிக்கு ${settings.phone} என்ற எண்ணை அழைக்கலாம்.`
    : `Vanakkam! I am Paanagam Nanban. Ask me about our filter coffee, karupatti coffee, traditional Paanagam, live prices, approved coupons, or our Valayapatty café hours and location. For custom queries, call ${settings.phone}.`;
}

export async function paanagamNanbanChat(params: {
  message: string;
  language: 'ta' | 'en';
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<{ reply: string; mode: 'gemini' | 'fallback'; notice?: string }> {
  const cleanMessage = sanitizeUserInput(params.message);
  if (!cleanMessage) {
    return {
      reply: buildRuleBasedChatbotReply('', params.language),
      mode: 'fallback',
    };
  }

  const gate = canInvokeLiveGemini('chatbot');
  const ai = getGeminiClient();
  if (!ai || !gate.allowed) {
    return {
      reply: buildRuleBasedChatbotReply(cleanMessage, params.language),
      mode: 'fallback',
      notice: gate.reason,
    };
  }

  const { settings, menu, offers } = loadLivePublicGrounding();

  const systemInstruction = `You are "பானகம் நண்பன் — Paanagam Nanban", the warm, hospitable bilingual assistant for Paanagam Café (${settings.addressEn}; ${settings.phone}; Grand Opening 27 December 2026; Hours ${settings.operatingHoursOpen} – ${settings.operatingHoursClose} IST).
STRICT GROUNDING RULES:
1. Only answer using the exact LIVE PUBLIC DATA provided below.
2. NEVER invent prices, unavailable products, ingredients, allergy guarantees, awards, or internal admin details.
3. If asked about allergens or details not listed in dietaryInfo, advise the guest to verify directly with our café counter at ${settings.phone} before ordering.
4. Guide guests to order directly on the website cart & checkout (do NOT provide wa.me links).
5. Reply concisely in ${params.language === 'ta' ? 'Tamil (தமிழ்)' : 'English'}, matching the user's tone warmly.

LIVE MENU:
${JSON.stringify(menu)}

APPROVED OFFERS:
${JSON.stringify(offers)}`;

  try {
    const response = await ai.models.generateContent({
      model: getConfiguredModel(),
      contents: cleanMessage,
      config: { systemInstruction },
    });
    incrementUsageCounter('gemini', 0);
    updateGeminiHealth(false);
    const text = response.text?.trim();
    if (!text) {
      return { reply: buildRuleBasedChatbotReply(cleanMessage, params.language), mode: 'fallback' };
    }
    return { reply: text, mode: 'gemini' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini unavailable';
    const isQuota =
      msg.includes('429') ||
      msg.toLowerCase().includes('quota') ||
      msg.toLowerCase().includes('resource_exhausted');
    updateGeminiHealth(isQuota, msg);
    return {
      reply: buildRuleBasedChatbotReply(cleanMessage, params.language),
      mode: 'fallback',
      notice: isQuota ? 'Free-tier quota reached; switched cleanly to grounded local replies.' : msg,
    };
  }
}

export async function analyzeInboundWhatsAppMessage(
  bodyText: string,
  fromPhone: string,
): Promise<{
  language: 'ta' | 'en';
  intent: 'menu_enquiry' | 'order_intent' | 'order_status' | 'feedback' | 'hours_location' | 'general';
  sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
  orderRef?: string;
  replyTa: string;
  replyEn: string;
  replyText: string;
}> {
  const isTamil = /[\u0B80-\u0BFF]/.test(bodyText);
  const lang: 'ta' | 'en' = isTamil ? 'ta' : 'en';
  const refMatch = bodyText.match(/PNG-[A-Z0-9-]+/i);

  if (refMatch) {
    const order = db
      .prepare(`SELECT order_ref, status, total_inr, pickup_time FROM orders WHERE order_ref = ?`)
      .get(refMatch[0].toUpperCase()) as
      | { order_ref: string; status: string; total_inr: number; pickup_time: string }
      | undefined;
    if (order) {
      const replyTa = `வணக்கம்! உங்கள் ஆர்டர் (${order.order_ref}) தற்போதைய நிலை: ${order.status}. தொகை: ₹${order.total_inr}. பிக்கப் நேரம்: ${order.pickup_time}.`;
      const replyEn = `Vanakkam! Order ${order.order_ref} status: ${order.status}. Total: ₹${order.total_inr}. Pickup: ${order.pickup_time}.`;
      return {
        language: lang,
        intent: 'order_status',
        sentiment: 'neutral',
        orderRef: order.order_ref,
        replyTa,
        replyEn,
        replyText: lang === 'ta' ? replyTa : replyEn,
      };
    }
  }

  const fallbackTa = buildRuleBasedChatbotReply(bodyText, 'ta');
  const fallbackEn = buildRuleBasedChatbotReply(bodyText, 'en');
  const lower = bodyText.toLowerCase();
  const fallbackIntent =
    lower.includes('price') || lower.includes('menu') || lower.includes('விலை') || lower.includes('மெனு')
      ? 'menu_enquiry'
      : lower.includes('order') || lower.includes('ஆர்டர்')
        ? 'order_intent'
        : lower.includes('time') || lower.includes('address') || lower.includes('நேரம்') || lower.includes('முகவரி')
          ? 'hours_location'
          : lower.includes('good') || lower.includes('bad') || lower.includes('நன்றி')
            ? 'feedback'
            : 'general';

  const gate = canInvokeLiveGemini('whatsapp');
  const ai = getGeminiClient();
  if (!ai || !gate.allowed) {
    return {
      language: lang,
      intent: fallbackIntent,
      sentiment: 'neutral',
      replyTa: fallbackTa,
      replyEn: fallbackEn,
      replyText: lang === 'ta' ? fallbackTa : fallbackEn,
    };
  }

  const { menu, offers } = loadLivePublicGrounding();

  try {
    const res = await ai.models.generateContent({
      model: getConfiguredModel(),
      contents: `Customer WhatsApp (${fromPhone}): ${sanitizeUserInput(bodyText)}\nLive Menu: ${JSON.stringify(menu)}\nOffers: ${JSON.stringify(offers)}`,
      config: {
        systemInstruction:
          'Classify the customer WhatsApp message and draft warm grounded replies in BOTH Tamil (replyTa) and English (replyEn) using ONLY live menu prices/availability. Never invent prices or wa.me links. Direct guests to order on our website.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            language: { type: Type.STRING, enum: ['ta', 'en'] },
            intent: {
              type: Type.STRING,
              enum: ['menu_enquiry', 'order_intent', 'order_status', 'feedback', 'hours_location', 'general'],
            },
            sentiment: { type: Type.STRING, enum: ['positive', 'neutral', 'negative', 'urgent'] },
            replyTa: { type: Type.STRING },
            replyEn: { type: Type.STRING },
          },
          required: ['language', 'intent', 'sentiment', 'replyTa', 'replyEn'],
        },
      },
    });
    incrementUsageCounter('gemini', 0);
    updateGeminiHealth(false);
    const parsed = JSON.parse(res.text || '{}') as {
      language?: 'ta' | 'en';
      intent?: 'menu_enquiry' | 'order_intent' | 'order_status' | 'feedback' | 'hours_location' | 'general';
      sentiment?: 'positive' | 'neutral' | 'negative' | 'urgent';
      replyTa?: string;
      replyEn?: string;
    };
    const detectedLang = parsed.language || lang;
    const replyTa = parsed.replyTa || fallbackTa;
    const replyEn = parsed.replyEn || fallbackEn;
    return {
      language: detectedLang,
      intent: parsed.intent || fallbackIntent,
      sentiment: parsed.sentiment || 'neutral',
      replyTa,
      replyEn,
      replyText: detectedLang === 'ta' ? replyTa : replyEn,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini unavailable';
    updateGeminiHealth(msg.includes('429'), msg);
    return {
      language: lang,
      intent: fallbackIntent,
      sentiment: 'neutral',
      replyTa: fallbackTa,
      replyEn: fallbackEn,
      replyText: lang === 'ta' ? fallbackTa : fallbackEn,
    };
  }
}

export async function analyzeCustomerReview(params: {
  rating: number;
  comment: string;
  suggestions: string;
  productName: string;
}): Promise<{
  sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
  categoryTags: string[];
  aiReplyDraftTa: string;
  aiReplyDraftEn: string;
}> {
  const fallbackSentiment =
    params.rating >= 4 ? 'positive' : params.rating === 3 ? 'neutral' : params.rating === 1 ? 'urgent' : 'negative';

  const fallback = {
    sentiment: fallbackSentiment as 'positive' | 'neutral' | 'negative' | 'urgent',
    categoryTags: ['food_quality', 'customer_service'],
    aiReplyDraftTa:
      params.rating >= 4
        ? 'உங்கள் அன்பான கருத்துக்கு நன்றி! மீண்டும் பானகம் கஃபேக்கு வருக.'
        : 'உங்கள் கருத்துக்கு நன்றி. எங்கள் சேவையை மேம்படுத்த உடனடியாக நடவடிக்கை எடுக்கிறோம்.',
    aiReplyDraftEn:
      params.rating >= 4
        ? 'Thank you warmly for sharing your experience at Paanagam Café! We look forward to serving you again.'
        : 'Thank you for your honest feedback. Our café team is reviewing this immediately to serve you better.',
  };

  const gate = canInvokeLiveGemini('sentiment');
  const ai = getGeminiClient();
  if (!ai || !gate.allowed) return fallback;

  try {
    const res = await ai.models.generateContent({
      model: getConfiguredModel(),
      contents: `Rating: ${params.rating}/5\nProduct: ${params.productName}\nComment: ${sanitizeUserInput(params.comment)}\nSuggestions: ${sanitizeUserInput(params.suggestions)}`,
      config: {
        systemInstruction:
          'Analyze this Paanagam Café customer review. Classify sentiment and relevant tags, and draft respectful Tamil and English owner replies for admin approval.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sentiment: { type: Type.STRING, enum: ['positive', 'neutral', 'negative', 'urgent'] },
            categoryTags: { type: Type.ARRAY, items: { type: Type.STRING } },
            aiReplyDraftTa: { type: Type.STRING },
            aiReplyDraftEn: { type: Type.STRING },
          },
          required: ['sentiment', 'categoryTags', 'aiReplyDraftTa', 'aiReplyDraftEn'],
        },
      },
    });
    incrementUsageCounter('gemini', 0);
    updateGeminiHealth(false);
    const parsed = JSON.parse(res.text || '{}') as Partial<typeof fallback>;
    return {
      sentiment: parsed.sentiment || fallback.sentiment,
      categoryTags: parsed.categoryTags || fallback.categoryTags,
      aiReplyDraftTa: parsed.aiReplyDraftTa || fallback.aiReplyDraftTa,
      aiReplyDraftEn: parsed.aiReplyDraftEn || fallback.aiReplyDraftEn,
    };
  } catch {
    return fallback;
  }
}

export async function generateMarketingDraft(params: {
  kind:
    | 'daily_offer'
    | 'social_caption'
    | 'festival_idea'
    | 'blog_draft'
    | 'menu_description'
    | 'whatsapp_campaign';
  topic: string;
  platform: string;
  kolamTemplate: 'pulli' | 'sikku' | 'kambi' | 'geometric' | 'floral' | 'festival';
}) {
  const { menu, offers } = loadLivePublicGrounding();
  const gate = canInvokeLiveGemini('marketing');
  const ai = getGeminiClient();

  let title = `${params.kind}: ${params.topic}`;
  let contentTa = `பானகம் கஃபே சிறப்பு — ${params.topic}. வளையப்பட்டி திருச்சி சாலையில் பாரம்பரிய பில்டர் காபி மற்றும் பானகத்துடன் உங்களை வரவேற்கிறோம்!`;
  let contentEn = `Paanagam Café Spotlight — ${params.topic}. Visit us on Trichy Road, Valayapatty for authentic filter coffee and traditional refreshments.`;
  let hashtags = '#PaanagamCafe #Valayapatty #Namakkal #FilterCoffee #காபியும்கதையும்';
  let mode: 'gemini' | 'fallback' = 'fallback';

  if (ai && gate.allowed) {
    try {
      const res = await ai.models.generateContent({
        model: getConfiguredModel(),
        contents: `Generate a ${params.kind} draft for platform "${params.platform}" about: "${sanitizeUserInput(params.topic)}".\nGrounded Menu: ${JSON.stringify(menu.slice(0, 8))}\nActive Offers: ${JSON.stringify(offers)}`,
        config: {
          systemInstruction:
            'You are the cultural marketing assistant for Paanagam Café (Valayapatty, Namakkal; tagline காபியும் கதையும்). Create warm, authentic Tamil and English copy with a strong hook and call to action to order on the website. Do NOT invent fake prices or awards.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              contentTa: { type: Type.STRING },
              contentEn: { type: Type.STRING },
              hashtags: { type: Type.STRING },
            },
            required: ['title', 'contentTa', 'contentEn', 'hashtags'],
          },
        },
      });
      incrementUsageCounter('gemini', 0);
      updateGeminiHealth(false);
      const parsed = JSON.parse(res.text || '{}') as {
        title?: string;
        contentTa?: string;
        contentEn?: string;
        hashtags?: string;
      };
      if (parsed.contentTa && parsed.contentEn) {
        title = parsed.title || title;
        contentTa = parsed.contentTa;
        contentEn = parsed.contentEn;
        hashtags = parsed.hashtags || hashtags;
        mode = 'gemini';
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini unavailable';
      updateGeminiHealth(msg.includes('429'), msg);
    }
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO ai_drafts (id, kind, title, content_ta, content_en, hashtags, platform, kolam_template, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
  ).run(id, params.kind, title, contentTa, contentEn, hashtags, params.platform, params.kolamTemplate, now);

  return {
    id,
    kind: params.kind,
    title,
    contentTa,
    contentEn,
    hashtags,
    platform: params.platform,
    kolamTemplate: params.kolamTemplate,
    status: 'draft',
    mode,
    createdAt: now,
  };
}
