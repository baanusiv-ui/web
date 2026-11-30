export type Lang = 'ta' | 'en';

export type KolamType = 'pulli' | 'sikku' | 'kambi' | 'geometric' | 'floral' | 'festival';

export type AdminRole =
  | 'owner'
  | 'administrator'
  | 'marketing_manager'
  | 'order_manager'
  | 'read_only';

export interface AdminUserRecord {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface ProductVariant {
  id: string;
  labelTa: string;
  labelEn: string;
  priceDeltaInr: number;
}

export interface ProductAddOn {
  id: string;
  labelTa: string;
  labelEn: string;
  priceInr: number;
}

export interface MenuItem {
  id: string;
  posProductId: string;
  nameTa: string;
  nameEn: string;
  category: 'coffee' | 'tea' | 'refreshments' | 'snacks';
  priceInr: number;
  descriptionTa: string;
  descriptionEn: string;
  imageUrl: string;
  isAvailable: boolean;
  isPublished: boolean;
  isFeatured: boolean;
  dietaryInfo: string;
  variants: ProductVariant[];
  addOns: ProductAddOn[];
  applicableOfferCode?: string | null;
  updatedAt: string;
}

export interface CouponOffer {
  id: string;
  code: string;
  titleTa: string;
  titleEn: string;
  descriptionTa: string;
  descriptionEn: string;
  type: 'opening' | 'percentage' | 'fixed' | 'combo' | 'festival' | 'time_based';
  discountValue: number;
  minOrderInr: number;
  applicableCategory: string;
  startAt: string;
  expiryAt: string;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  isApproved: boolean;
  createdAt: string;
}

export interface CartItemInput {
  productId: string;
  variantId?: string;
  addOnIds?: string[];
  quantity: number;
  notes?: string;
}

export interface OrderItemLine {
  productId: string;
  nameTa: string;
  nameEn: string;
  variantLabelTa?: string;
  variantLabelEn?: string;
  addOnLabels?: string[];
  unitPriceInr: number;
  quantity: number;
  lineTotalInr: number;
  notes?: string;
}

export type OrderStatus =
  | 'received'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled';

export interface OrderRecord {
  id: string;
  orderRef: string;
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  pickupTime: string;
  orderType: string;
  notes: string;
  whatsappConsent: boolean;
  items: OrderItemLine[];
  subtotalInr: number;
  discountInr: number;
  totalInr: number;
  couponCode: string | null;
  status: OrderStatus;
  whatsappNotificationStatus: string;
  whatsappLastError: string | null;
  posSyncStatus: string;
  language: Lang;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewItem {
  id: string;
  customerName: string;
  rating: number;
  foodRating: number;
  cleanlinessRating: number;
  serviceRating: number;
  productName: string;
  comment: string;
  suggestions: string;
  sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
  categoryTags: string[];
  aiReplyDraftTa: string;
  aiReplyDraftEn: string;
  publishedReply: string;
  isApprovedReply: boolean;
  createdAt: string;
}

export interface StoryArticle {
  id: string;
  slug: string;
  category: string;
  titleTa: string;
  titleEn: string;
  excerptTa: string;
  excerptEn: string;
  contentTa: string;
  contentEn: string;
  imageUrl: string;
  kolamType: KolamType;
  status: 'draft' | 'scheduled' | 'published';
  scheduledAt: string | null;
  publishedAt: string | null;
  author: string;
  createdAt: string;
}

export interface GalleryItem {
  id: string;
  category:
    | 'interior'
    | 'beverages'
    | 'preparation'
    | 'opening'
    | 'festivals'
    | 'kolam'
    | 'community';
  titleTa: string;
  titleEn: string;
  mediaType: 'image' | 'youtube' | 'meta_embed';
  mediaUrl: string;
  thumbnailUrl: string;
  captionTa: string;
  captionEn: string;
  consentVerified: boolean;
  createdAt: string;
}

export interface EventItem {
  id: string;
  slug: string;
  titleTa: string;
  titleEn: string;
  descriptionTa: string;
  descriptionEn: string;
  festivalType: string;
  kolamType: KolamType;
  bannerImageUrl: string;
  startDate: string;
  endDate: string;
  specialHours: string;
  linkedCouponCode: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface SiteSettings {
  // A. General business
  businessNameEn: string;
  businessNameTa: string;
  taglineTa: string;
  taglineEn: string;
  heroHeadlineTa: string;
  heroHeadlineEn: string;
  heroSubtitleTa: string;
  heroSubtitleEn: string;
  addressTa: string;
  addressEn: string;
  phone: string;
  whatsappNumber: string;
  businessEmail: string;
  websiteUrl: string;
  openingDateIso: string;
  timezone: string;
  currency: string;
  operatingHoursOpen: string;
  operatingHoursClose: string;
  holidaySchedules: string;
  temporaryClosure: boolean;
  temporaryClosureNoteTa: string;
  temporaryClosureNoteEn: string;
  defaultLanguage: Lang;
  launchOverrideMode: 'auto' | 'countdown' | 'live';
  openingAnnouncementTa: string;
  openingAnnouncementEn: string;
  storyPhilosophyTa: string;
  storyPhilosophyEn: string;
  storyHospitalityTa: string;
  storyHospitalityEn: string;
  storyIngredientsTa: string;
  storyIngredientsEn: string;
  storyVisionTa: string;
  storyVisionEn: string;
  founderNotesTa: string;
  founderNotesEn: string;

  // B. Branding & appearance
  brandColorPrimary: string;
  brandColorAccent: string;
  brandColorBg: string;
  fontPair: 'noto_playfair' | 'noto_jakarta';
  kolamPatternDefault: KolamType;
  kolamOpacity: number;
  kolamDensity: 'compact' | 'normal' | 'airy';
  themeMode: 'light' | 'dark' | 'auto';
  mobileBottomNavEnabled: boolean;

  // C. POS synchronization preferences
  posOutletId: string;
  posProductMapping: {
    nameField: string;
    priceField: string;
    categoryField: string;
    stockField: string;
  };
  posSyncMenu: boolean;
  posSyncPrices: boolean;
  posSyncImages: boolean;
  posSyncStock: boolean;
  posAutoSyncEnabled: boolean;

  // F. Google services
  googleMapsUrl: string;
  googleMapsEmbedUrl: string;
  googleReviewUrl: string;
  gbpAccountId: string;
  gbpLocationId: string;
  gbpReviewSyncEnabled: boolean;
  searchConsoleCode: string;
  gaMeasurementId: string;
  metaPixelId: string;

  // G. Gemini AI preferences (no API key field)
  geminiModel: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite' | 'gemini-4-neon';
  geminiFreeQuotaOnly: boolean;
  geminiChatbotEnabled: boolean;
  geminiMarketingEnabled: boolean;
  geminiSentimentEnabled: boolean;
  geminiBilingualReplyEnabled: boolean;
  geminiRequireApproval: boolean;
  geminiDailyLimit: number;
  geminiFallbackBehavior: 'local_faq_menu' | 'contact_number_only';

  // H. Ordering rules
  onlineOrderingEnabled: boolean;
  minOrderInr: number;
  takeawayEnabled: boolean;
  collectionSlots: string[];
  prepTimeMinutes: number;
  maxSimultaneousOrders: number;
  orderTypesEnabled: string[];
  paymentMethods: string[];
  couponMaxPerOrder: number;
  requirePosAck: boolean;
  autoOrderNotifications: boolean;

  // I. Admin Notification preferences
  notifyTriggers: {
    newOrders: boolean;
    orderCancellations: boolean;
    failedWhatsApp: boolean;
    posFailures: boolean;
    negativeReviews: boolean;
    lowApiQuota: boolean;
    tokenExpiry: boolean;
    websiteErrors: boolean;
    backupFailures: boolean;
  };
  notifyChannels: string[];

  // J. Security & privacy
  sessionTimeoutMinutes: number;
  dataRetentionDays: number;
  allowlistEmails: string[];
  analyticsConsentRequired: boolean;
  privacyPolicyTa: string;
  privacyPolicyEn: string;
  termsTa: string;
  termsEn: string;
  cancellationPolicyTa: string;
  cancellationPolicyEn: string;

  // K. Hosting & domain
  customDomain: string;
  hostingProvider: string;
  sslStatus: string;
  maintenanceMode: boolean;
  maintenanceMessageTa: string;
  maintenanceMessageEn: string;
  websiteVersion: string;

  // M. Free-tier & cost controls
  waDailyMessageLimit: number;
  waMonthlyBudgetInr: number;
  autoSuspendOptionalOnLimit: boolean;
  paidFeaturesApproved: boolean;
}

export interface IntegrationInfo {
  id: string;
  name: string;
  status:
    | 'connected'
    | 'disconnected'
    | 'configuration_required'
    | 'sync_pending'
    | 'error';
  isFreeTier: boolean;
  billingNote: string;
  lastTestedAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  missingPermissions: string[];
  publicSummary: Record<string, string | boolean | number | string[]>;
}

export interface WhatsAppTemplate {
  id?: string;
  name: string;
  purpose: string;
  language: 'ta' | 'en' | 'en_US';
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  status: string;
}

export interface WhatsAppConversation {
  phone: string;
  customerName: string;
  unreadCount: number;
  aiAssistEnabled: boolean;
  humanTakeover: boolean;
  consentGranted: boolean;
  lastMessageAt: string;
  lastMessagePreview: string;
  lastInboundAt: string | null;
  linkedOrderRef: string | null;
  associatedOrders?: Array<{
    orderRef: string;
    status: string;
    totalInr: number;
    pickupTime: string;
    createdAt: string;
  }>;
}

export interface WhatsAppMessageItem {
  id: string;
  wamid: string;
  direction: 'inbound' | 'outbound';
  fromPhone: string;
  toPhone: string;
  messageType: string;
  body: string;
  detectedLanguage: string | null;
  geminiIntent: string | null;
  sentiment: string | null;
  linkedOrderRef: string | null;
  status: string;
  aiSuggestedReplyTa: string | null;
  aiSuggestedReplyEn: string | null;
  senderActor: string | null;
  createdAt: string;
}

export interface AiDraftItem {
  id: string;
  kind:
    | 'daily_offer'
    | 'social_caption'
    | 'festival_idea'
    | 'blog_draft'
    | 'menu_description'
    | 'review_reply'
    | 'whatsapp_campaign';
  title: string;
  contentTa: string;
  contentEn: string;
  hashtags: string;
  platform: string;
  kolamTemplate: KolamType;
  status: 'draft' | 'approved' | 'published' | 'rejected';
  scheduledAt: string | null;
  createdAt: string;
}

export interface WhatsAppQueueItem {
  id: string;
  orderId: string | null;
  orderRef: string | null;
  recipientPhone: string;
  messageType: string;
  templateName: string | null;
  category: 'utility' | 'marketing' | 'service';
  payloadJson: string;
  status: 'queued' | 'queued_config_required' | 'sent' | 'delivered' | 'read' | 'failed';
  wamid: string | null;
  attempts: number;
  nextRetryAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UsageCostSummary {
  todayKey: string;
  monthKey: string;
  geminiTodayCount: number;
  geminiDailyLimit: number;
  whatsappTodayCount: number;
  whatsappDailyLimit: number;
  whatsappByCategoryToday: Record<string, number>;
  whatsappByCategoryMonth: Record<string, number>;
  estimatedMonthCostInr: number;
  monthlyBudgetInr: number;
  paidFeaturesApproved: boolean;
  autoSuspendOptionalOnLimit: boolean;
  optionalFeaturesSuspended: boolean;
}
