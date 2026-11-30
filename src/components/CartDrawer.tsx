import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { Lang, MenuItem, OrderRecord } from '../types';
import { KolamCornerAccent, KolamPattern } from './KolamPattern';
import { OfficialLogo } from './OfficialLogo';
import { QRCodeBox } from './QRCodeBox';
import { useOnlineStatus } from '../hooks/usePWA';

export interface LocalCartItem {
  key: string;
  product: MenuItem;
  variantId?: string;
  addOnIds: string[];
  quantity: number;
  notes?: string;
}

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Lang;
  cart: LocalCartItem[];
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
  initialCouponCode?: string;
  orderTypesEnabled: string[];
  collectionSlots?: string[];
  minOrderInr?: number;
  onlineOrderingEnabled?: boolean;
  temporaryClosure?: boolean;
  maintenanceMode?: boolean;
  temporaryClosureNoteTa?: string;
  temporaryClosureNoteEn?: string;
}

const DEFAULT_SLOTS = [
  'In 15 mins',
  'In 20 mins',
  'In 30 mins',
  'In 1 hour',
  'Morning 06:30 AM',
  'Evening 05:30 PM',
];

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  lang,
  cart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  initialCouponCode = '',
  orderTypesEnabled,
  collectionSlots,
  minOrderInr = 0,
  onlineOrderingEnabled = true,
  temporaryClosure = false,
  maintenanceMode = false,
  temporaryClosureNoteTa = '',
  temporaryClosureNoteEn = '',
}) => {
  const isOnline = useOnlineStatus();
  const [tab, setTab] = useState<'cart' | 'track'>('cart');
  const activeSlots =
    collectionSlots && collectionSlots.length > 0 ? collectionSlots : DEFAULT_SLOTS;

  // Checkout fields
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupTime, setPickupTime] = useState(activeSlots[0] || 'In 20 mins');
  const [orderType, setOrderType] = useState(orderTypesEnabled[0] || 'takeaway_pickup');
  const [notes, setNotes] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [couponInput, setCouponInput] = useState(initialCouponCode);
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountInr: number } | null>(
    null,
  );
  const [couponFeedback, setCouponFeedback] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );

  // Order tracking state
  const [trackRef, setTrackRef] = useState('');
  const [trackPhoneLast4, setTrackPhoneLast4] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<OrderRecord | null>(null);
  const [trackError, setTrackError] = useState('');

  React.useEffect(() => {
    if (initialCouponCode) {
      setCouponInput(initialCouponCode);
      setConfirmedOrder(null);
      setTab('cart');
    }
  }, [initialCouponCode]);

  const subtotalInr = useMemo(() => {
    return cart.reduce((sum, entry) => {
      let unit = entry.product.priceInr;
      if (entry.variantId) {
        const v = entry.product.variants.find((vr) => vr.id === entry.variantId);
        if (v) unit += v.priceDeltaInr;
      }
      for (const aid of entry.addOnIds) {
        const ad = entry.product.addOns.find((a) => a.id === aid);
        if (ad) unit += ad.priceInr;
      }
      return sum + unit * entry.quantity;
    }, 0);
  }, [cart]);

  const discountInr = appliedCoupon ? Math.min(subtotalInr, appliedCoupon.discountInr) : 0;
  const totalInr = Math.max(0, subtotalInr - discountInr);

  if (!isOpen) return null;

  const handleApplyCoupon = async () => {
    setCouponFeedback('');
    if (!couponInput.trim()) {
      setAppliedCoupon(null);
      return;
    }
    try {
      const categories = Array.from(new Set(cart.map((c) => c.product.category)));
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput.trim(), subtotalInr, categories }),
      });
      const data = (await res.json()) as {
        valid: boolean;
        reason?: string;
        discountInr: number;
      };
      if (!data.valid) {
        setAppliedCoupon(null);
        setCouponFeedback(data.reason || (lang === 'ta' ? 'கூப்பன் செல்லாது' : 'Invalid coupon'));
      } else {
        setAppliedCoupon({
          code: couponInput.trim().toUpperCase(),
          discountInr: data.discountInr,
        });
        setCouponFeedback(
          lang === 'ta'
            ? `₹${data.discountInr} தள்ளுபடி சேர்க்கப்பட்டது`
            : `₹${data.discountInr} discount applied`,
        );
      }
    } catch {
      setCouponFeedback(
        lang === 'ta' ? 'கூப்பன் சரிபார்க்க முடியவில்லை' : 'Unable to validate coupon right now',
      );
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!isOnline) {
      setSubmitError(
        lang === 'ta'
          ? 'இணைய இணைப்பு இல்லை. ஆர்டரை உறுதிப்படுத்த இணையத்துடன் இணைக்கவும்.'
          : 'You are offline. Please reconnect so we can validate live prices and submit your order.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          customerName,
          customerPhone,
          pickupTime,
          orderType,
          notes,
          whatsappConsent,
          couponCode: appliedCoupon?.code || null,
          language: lang,
          items: cart.map((c) => ({
            productId: c.product.id,
            variantId: c.variantId,
            addOnIds: c.addOnIds,
            quantity: c.quantity,
            notes: c.notes,
          })),
        }),
      });
      const data = (await res.json()) as { error?: string; order?: OrderRecord };
      if (!res.ok || !data.order) {
        setSubmitError(data.error || 'Could not place order');
      } else {
        setConfirmedOrder(data.order);
        onClearCart();
        setAppliedCoupon(null);
        setIdempotencyKey(
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        );
      }
    } catch {
      setSubmitError(
        lang === 'ta'
          ? 'ஆர்டர் சமர்ப்பிப்பதில் பிழை ஏற்பட்டது.'
          : 'Network error while submitting order.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackedOrder(null);
    if (!trackRef.trim()) return;
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(trackRef.trim())}?phoneLast4=${encodeURIComponent(trackPhoneLast4.trim())}`,
      );
      const data = (await res.json()) as OrderRecord & { error?: string };
      if (!res.ok) {
        setTrackError(data.error || 'Order not found');
      } else {
        setTrackedOrder(data);
      }
    } catch {
      setTrackError('Unable to fetch order status.');
    }
  };

  const formatNotifStatus = (status: string) => {
    const map: Record<string, { ta: string; en: string }> = {
      sent: {
        ta: 'WhatsApp Cloud API வழியாக அனுப்பப்பட்டது',
        en: 'Sent via Official WhatsApp Cloud API',
      },
      delivered: {
        ta: 'WhatsApp-இல் சென்றடைந்தது',
        en: 'Delivered on WhatsApp',
      },
      read: {
        ta: 'WhatsApp-இல் படிக்கப்பட்டது',
        en: 'Read on WhatsApp',
      },
      queued_config_required: {
        ta: 'POS-இல் சேமிக்கப்பட்டது · WhatsApp Cloud API அமைப்பு நிலுவையில் உள்ளது',
        en: 'Saved in POS · WhatsApp Cloud API notification queued (API config pending)',
      },
      queued: {
        ta: 'WhatsApp அறிவிப்பு வரிசையில் உள்ளது',
        en: 'WhatsApp notification queued for delivery',
      },
      consent_not_given: {
        ta: 'POS-இல் சேமிக்கப்பட்டது (WhatsApp அறிவிப்பு தேர்வு செய்யப்படவில்லை)',
        en: 'Saved in POS (WhatsApp notifications opted out)',
      },
      delivery_failed_retrying: {
        ta: 'POS-இல் சேமிக்கப்பட்டது · WhatsApp அனுப்புதல் மீண்டும் முயற்சிக்கப்படுகிறது',
        en: 'Saved in POS · WhatsApp delivery failed, retry scheduled',
      },
    };
    const entry = map[status] || { ta: status, en: status };
    return lang === 'ta' ? entry.ta : entry.en;
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div className="relative flex h-full w-full max-w-lg flex-col bg-[#FFF8EB] text-[#302019] shadow-2xl border-l border-[#792509]/20">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#792509]/15 px-5 py-4">
          <div className="flex items-center gap-3">
            <ShoppingBag className="w-5 h-5 text-[#C3440C]" />
            <h2 className="text-lg font-semibold text-[#792509]">
              {lang === 'ta' ? 'உங்கள் டேக்அவே ஆர்டர்' : 'Direct Takeaway Checkout'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#302019]/70 hover:bg-[#FDF2DE] min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex gap-1 border-b border-[#792509]/10 bg-[#FDF2DE]/60 px-5 py-2">
          <button
            type="button"
            onClick={() => setTab('cart')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              tab === 'cart' ? 'bg-[#792509] text-white' : 'text-[#302019]/75 hover:text-[#792509]'
            }`}
          >
            {lang === 'ta' ? `கூடை (${cart.length})` : `Cart (${cart.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              tab === 'track' ? 'bg-[#792509] text-white' : 'text-[#302019]/75 hover:text-[#792509]'
            }`}
          >
            {lang === 'ta' ? 'ஆர்டர் நிலை பார்க்க' : 'Track Order'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'track' ? (
            <div className="space-y-4">
              <form onSubmit={handleTrackOrder} className="space-y-3 rounded-xl border border-[#792509]/15 bg-white/70 p-4">
                <label className="block text-xs font-semibold text-[#792509]">
                  {lang === 'ta' ? 'ஆர்டர் எண் (Order Reference)' : 'Order Reference'}
                </label>
                <input
                  type="text"
                  value={trackRef}
                  onChange={(e) => setTrackRef(e.target.value)}
                  placeholder="PNG-261126-ABCD"
                  className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm font-mono"
                  required
                />
                <label className="block text-xs font-semibold text-[#792509]">
                  {lang === 'ta' ? 'தொலைபேசி எண்ணின் கடைசி 4 இலக்கங்கள்' : 'Last 4 digits of mobile number'}
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={trackPhoneLast4}
                  onChange={(e) => setTrackPhoneLast4(e.target.value)}
                  placeholder="7171"
                  className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm font-mono"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C3440C] py-2.5 text-sm font-semibold text-white hover:bg-[#792509]"
                >
                  <Search className="w-4 h-4" />
                  <span>{lang === 'ta' ? 'நிலையைப் பார்க்க' : 'Check Status'}</span>
                </button>
              </form>

              {trackError && (
                <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {trackError}
                </p>
              )}

              {trackedOrder && (
                <div className="rounded-xl border border-[#792509]/20 bg-white p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-[#792509]">
                      {trackedOrder.orderRef}
                    </span>
                    <span className="text-xs font-semibold uppercase text-[#C3440C]">
                      {trackedOrder.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#302019]/75">
                    {lang === 'ta' ? 'பிக்கப் நேரம்' : 'Pickup'}: {trackedOrder.pickupTime} · ₹
                    <span className="tabular-nums">{trackedOrder.totalInr}</span>
                  </p>
                  <p className="text-xs text-[#302019]/75">
                    {formatNotifStatus(trackedOrder.whatsappNotificationStatus)}
                  </p>
                </div>
              )}
            </div>
          ) : confirmedOrder ? (
            /* Kolam-framed Order Confirmation & Digital Receipt */
            <div className="relative overflow-hidden rounded-2xl border border-[#792509]/25 bg-white p-6 space-y-4">
              <div className="absolute inset-0 pointer-events-none">
                <KolamPattern patternType="festival" opacity={0.07} size={84} />
              </div>
              <KolamCornerAccent position="top-right" />
              <KolamCornerAccent position="bottom-left" />

              <div className="relative z-10 space-y-4">
                <div className="flex items-center justify-between">
                  <OfficialLogo heightClass="h-9" />
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    {lang === 'ta' ? 'ஆர்டர் பதிவு செய்யப்பட்டது' : 'Order Confirmed in POS'}
                  </span>
                </div>

                <div className="border-t border-b border-[#792509]/15 py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#302019]/65">
                      {lang === 'ta' ? 'ஆர்டர் எண்' : 'Order Reference'}
                    </p>
                    <p className="font-mono text-lg font-bold text-[#792509] tabular-nums">
                      {confirmedOrder.orderRef}
                    </p>
                    <p className="text-xs text-[#302019]/75 mt-1">
                      {confirmedOrder.customerName} · {confirmedOrder.pickupTime}
                    </p>
                  </div>
                  <QRCodeBox value={confirmedOrder.orderRef} size={88} />
                </div>

                <div className="space-y-1.5 text-sm">
                  {confirmedOrder.items.map((line, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span>
                        {line.quantity} × {lang === 'ta' ? line.nameTa : line.nameEn}
                      </span>
                      <span className="font-mono tabular-nums">₹{line.lineTotalInr}</span>
                    </div>
                  ))}
                  {confirmedOrder.discountInr > 0 && (
                    <div className="flex justify-between text-xs text-emerald-700">
                      <span>
                        {lang === 'ta' ? 'கூப்பன் தள்ளுபடி' : 'Coupon Discount'} (
                        {confirmedOrder.couponCode})
                      </span>
                      <span className="font-mono tabular-nums">-₹{confirmedOrder.discountInr}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-[#792509]/15 font-bold text-[#792509]">
                    <span>{lang === 'ta' ? 'மொத்தத் தொகை' : 'Total Payable at Counter'}</span>
                    <span className="font-mono tabular-nums">₹{confirmedOrder.totalInr}</span>
                  </div>
                </div>

                <div className="rounded-lg bg-[#FDF2DE] p-3 text-xs space-y-1 border border-[#792509]/15">
                  <p className="font-semibold text-[#792509]">
                    {lang === 'ta'
                      ? 'WhatsApp Cloud API அறிவிப்பு நிலை'
                      : 'WhatsApp Cloud API Notification Status'}
                  </p>
                  <p className="text-[#302019]/85">
                    {formatNotifStatus(confirmedOrder.whatsappNotificationStatus)}
                  </p>
                  {confirmedOrder.whatsappLastError && (
                    <p className="text-amber-800">{confirmedOrder.whatsappLastError}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setConfirmedOrder(null);
                    onClose();
                  }}
                  className="w-full rounded-lg bg-[#792509] py-2.5 text-sm font-semibold text-white hover:bg-[#C3440C] transition-colors"
                >
                  {lang === 'ta' ? 'தொடரவும்' : 'Done'}
                </button>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="relative flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-[#792509]/15 bg-white/60 overflow-hidden">
              <div className="absolute inset-0 pointer-events-none">
                <KolamPattern patternType="pulli" opacity={0.07} size={72} />
              </div>
              <ShoppingBag className="w-10 h-10 text-[#792509]/40 mb-3 relative z-10" />
              <p className="text-sm font-medium text-[#792509] relative z-10">
                {lang === 'ta' ? 'உங்கள் ஆர்டர் கூடை காலியாக உள்ளது' : 'Your takeaway cart is empty'}
              </p>
              <p className="text-xs text-[#302019]/70 mt-1 relative z-10">
                {lang === 'ta'
                  ? 'மெனுவிலிருந்து காபி, தேநீர் அல்லது பானகத்தைத் தேர்ந்தெடுக்கவும்.'
                  : 'Select filter coffee, herbal teas, Paanagam, or snacks from our menu.'}
              </p>
            </div>
          ) : (
            <>
              {/* Cart Items */}
              <div className="space-y-3">
                {cart.map((entry) => {
                  let unit = entry.product.priceInr;
                  const variant = entry.product.variants.find((v) => v.id === entry.variantId);
                  if (variant) unit += variant.priceDeltaInr;
                  const addOns = entry.product.addOns.filter((a) => entry.addOnIds.includes(a.id));
                  addOns.forEach((a) => {
                    unit += a.priceInr;
                  });

                  return (
                    <div
                      key={entry.key}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[#792509]/15 bg-white p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#792509]">
                          {lang === 'ta' ? entry.product.nameTa : entry.product.nameEn}
                        </p>
                        {variant && (
                          <p className="text-xs text-[#302019]/70">
                            {lang === 'ta' ? variant.labelTa : variant.labelEn}
                          </p>
                        )}
                        {addOns.length > 0 && (
                          <p className="text-xs text-[#302019]/70">
                            + {addOns.map((a) => (lang === 'ta' ? a.labelTa : a.labelEn)).join(', ')}
                          </p>
                        )}
                        {entry.notes && (
                          <p className="text-xs italic text-[#302019]/65 mt-0.5">
                            “{entry.notes}”
                          </p>
                        )}
                        <p className="text-xs font-mono font-semibold text-[#C3440C] mt-1 tabular-nums">
                          ₹{unit * entry.quantity}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(entry.key, -1)}
                          className="w-8 h-8 rounded-md border border-[#792509]/20 flex items-center justify-center hover:bg-[#FDF2DE]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-mono font-semibold tabular-nums">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(entry.key, 1)}
                          className="w-8 h-8 rounded-md border border-[#792509]/20 flex items-center justify-center hover:bg-[#FDF2DE]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.key)}
                          className="w-8 h-8 rounded-md text-[#302019]/50 hover:text-red-700 flex items-center justify-center"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Coupon Box */}
              <div className="rounded-xl border border-[#792509]/15 bg-white/80 p-3.5 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#792509]">
                  <Tag className="w-3.5 h-3.5 text-[#C3440C]" />
                  <span>{lang === 'ta' ? 'சலுகைக் கூப்பன் குறியீடு' : 'Digital Coupon Code'}</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="PAANAGAM27"
                    className="flex-1 rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-xs font-mono uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="rounded-lg bg-[#792509] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C3440C] whitespace-nowrap"
                  >
                    {lang === 'ta' ? 'பயன்படுத்து' : 'Apply'}
                  </button>
                </div>
                {couponFeedback && (
                  <p className="text-xs text-[#792509]">{couponFeedback}</p>
                )}
              </div>

              {/* Direct On-Site Checkout Form (No wa.me redirect) */}
              <form onSubmit={handlePlaceOrder} className="space-y-3 rounded-xl border border-[#792509]/20 bg-white p-4">
                <h3 className="text-sm font-semibold text-[#792509]">
                  {lang === 'ta' ? 'பிக்கப் & வாடிக்கையாளர் விவரங்கள்' : 'Takeaway & Pickup Details'}
                </h3>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    {lang === 'ta' ? 'உங்கள் பெயர் *' : 'Your Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={lang === 'ta' ? 'எ.கா. கார்த்திக்' : 'e.g. Karthik'}
                    className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {lang === 'ta' ? 'மொபைல் எண் (WhatsApp) *' : 'Mobile Number (WhatsApp) *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {lang === 'ta' ? 'எடுத்துக்கொள்ளும் நேரம்' : 'Preferred Pickup Time'}
                      </span>
                    </label>
                    <select
                      value={pickupTime}
                      onChange={(e) => setPickupTime(e.target.value)}
                      className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm"
                    >
                      {activeSlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {orderTypesEnabled.length > 1 && (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {lang === 'ta' ? 'ஆர்டர் வகை' : 'Order Type'}
                    </label>
                    <select
                      value={orderType}
                      onChange={(e) => setOrderType(e.target.value)}
                      className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm"
                    >
                      {orderTypesEnabled.map((ot) => (
                        <option key={ot} value={ot}>
                          {ot === 'takeaway_pickup'
                            ? lang === 'ta'
                              ? 'டேக்அவே / நேரில் பிக்கப்'
                              : 'Takeaway / Self-Pickup'
                            : ot}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">
                    {lang === 'ta' ? 'சிறப்பு குறிப்புகள் (விருப்பம்)' : 'Order Notes (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={lang === 'ta' ? 'சர்க்கரை அளவு, சூடு...' : 'Less sugar, extra hot...'}
                    className="w-full rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-sm"
                  />
                </div>

                <label className="flex items-start gap-2.5 rounded-lg bg-[#FDF2DE] p-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappConsent}
                    onChange={(e) => setWhatsappConsent(e.target.checked)}
                    className="mt-0.5 accent-[#C3440C]"
                  />
                  <span>
                    {lang === 'ta'
                      ? 'எனது ஆர்டர் உறுதிப்படுத்தல் மற்றும் தயாரிப்பு நிலை அறிவிப்புகளை அதிகாரப்பூர்வ WhatsApp Business Cloud API (+91 7871797171) வழியாகப் பெற சம்மதிக்கிறேன்.'
                      : 'I consent to receive automated order confirmation & pickup updates via Paanagam Café’s official WhatsApp Business Cloud API (+91 7871797171).'}
                  </span>
                </label>

                {(!onlineOrderingEnabled || temporaryClosure || maintenanceMode) && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {temporaryClosure
                      ? (lang === 'ta' ? temporaryClosureNoteTa : temporaryClosureNoteEn) ||
                        (lang === 'ta'
                          ? 'கடை தற்காலிகமாக மூடப்பட்டுள்ளது.'
                          : 'Café is temporarily closed for online orders.')
                      : maintenanceMode
                        ? lang === 'ta'
                          ? 'பராமரிப்பு பணி நடைபெறுவதால் ஆர்டர்கள் தற்காலிகமாக நிறுத்தப்பட்டுள்ளன.'
                          : 'Orders are paused during scheduled site maintenance.'
                        : lang === 'ta'
                          ? 'ஆன்லைன் ஆர்டர் தற்காலிகமாக நிறுத்தப்பட்டுள்ளது.'
                          : 'Online takeaway ordering is currently paused by the café.'}
                  </p>
                )}

                {minOrderInr > 0 && subtotalInr < minOrderInr && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {lang === 'ta'
                      ? `குறைந்தபட்ச ஆர்டர் தொகை ₹${minOrderInr}. மேலும் ₹${minOrderInr - subtotalInr} சேர்க்கவும்.`
                      : `Minimum takeaway order is ₹${minOrderInr}. Add ₹${minOrderInr - subtotalInr} more to checkout.`}
                  </p>
                )}

                {submitError && (
                  <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {submitError}
                  </p>
                )}

                <div className="border-t border-[#792509]/15 pt-3 space-y-1 text-sm">
                  <div className="flex justify-between text-[#302019]/75">
                    <span>{lang === 'ta' ? 'கூட்டுத் தொகை' : 'Subtotal'}</span>
                    <span className="font-mono tabular-nums">₹{subtotalInr}</span>
                  </div>
                  {discountInr > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{lang === 'ta' ? 'தள்ளுபடி' : 'Discount'}</span>
                      <span className="font-mono tabular-nums">-₹{discountInr}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-[#792509]">
                    <span>{lang === 'ta' ? 'மொத்தத் தொகை' : 'Total'}</span>
                    <span className="font-mono tabular-nums">₹{totalInr}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !onlineOrderingEnabled ||
                    temporaryClosure ||
                    maintenanceMode ||
                    (minOrderInr > 0 && subtotalInr < minOrderInr)
                  }
                  className="w-full rounded-xl bg-[#C3440C] py-3 text-sm font-semibold text-white hover:bg-[#792509] transition-colors disabled:opacity-60 min-h-[46px]"
                >
                  {submitting
                    ? lang === 'ta'
                      ? 'ஆர்டர் சமர்ப்பிக்கப்படுகிறது...'
                      : 'Submitting to POS...'
                    : lang === 'ta'
                      ? 'நேரடியாக ஆர்டர் உறுதி செய்யவும்'
                      : 'Complete Takeaway Order'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
