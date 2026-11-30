import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Share2, Tag, X } from 'lucide-react';
import type { CouponOffer, Lang, MenuItem } from '../types';
import { KolamCornerAccent, KolamDivider, KolamPattern } from './KolamPattern';
import { OfficialLogo } from './OfficialLogo';
import { QRCodeBox } from './QRCodeBox';

interface MenuAndOffersProps {
  lang: Lang;
  menu: MenuItem[];
  offers: CouponOffer[];
  posStatus: string;
  lastUpdatedAt: string;
  onAddToCart: (item: MenuItem, variantId?: string, addOnIds?: string[], notes?: string) => void;
  onApplyCouponToCart: (code: string) => void;
}

export const MenuAndOffers: React.FC<MenuAndOffersProps> = ({
  lang,
  menu,
  offers,
  posStatus,
  lastUpdatedAt,
  onAddToCart,
  onApplyCouponToCart,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string | undefined>(undefined);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [itemNotes, setItemNotes] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const categories = [
    { id: 'all', ta: 'அனைத்தும்', en: 'All' },
    { id: 'coffee', ta: 'காபி', en: 'Coffee' },
    { id: 'tea', ta: 'தேநீர்', en: 'Tea' },
    { id: 'refreshments', ta: 'பாரம்பரிய பானகம்', en: 'Refreshments' },
    { id: 'snacks', ta: 'சிற்றுண்டிகள்', en: 'Snacks' },
  ];

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.nameEn.toLowerCase().includes(q) ||
        item.nameTa.toLowerCase().includes(q) ||
        item.descriptionEn.toLowerCase().includes(q) ||
        item.descriptionTa.toLowerCase().includes(q)
      );
    });
  }, [menu, category, search]);

  const openProductDetail = (item: MenuItem) => {
    setSelectedItem(item);
    setSelectedVariant(item.variants[0]?.id);
    setSelectedAddOns([]);
    setItemNotes('');
  };

  const quickAdd = (item: MenuItem) => {
    if (!item.isAvailable) return;
    if (item.variants.length > 0 || item.addOns.length > 0) {
      openProductDetail(item);
      return;
    }
    onAddToCart(item, undefined, [], '');
    setJustAddedId(item.id);
    setTimeout(() => setJustAddedId(null), 1200);
  };

  const confirmModalAdd = () => {
    if (!selectedItem || !selectedItem.isAvailable) return;
    onAddToCart(selectedItem, selectedVariant, selectedAddOns, itemNotes);
    setJustAddedId(selectedItem.id);
    setSelectedItem(null);
    setTimeout(() => setJustAddedId(null), 1200);
  };

  const handleShareOffer = async (offer: CouponOffer) => {
    const text =
      lang === 'ta'
        ? `பானகம் கஃபே சலுகை: ${offer.titleTa} — குறியீடு: ${offer.code}`
        : `Paanagam Café Offer: ${offer.titleEn} — Use Code: ${offer.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Paanagam Café Offer', text });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(offer.code);
    setCopiedCode(offer.code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <>
      {/* Live Digital Menu Section */}
      <section id="menu" className="py-12 sm:py-16 bg-[#FDF2DE]/45 border-y border-[#792509]/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#C3440C]">
                {lang === 'ta' ? '02. நேரடி மெனு & ஆர்டர்' : '02. Live Digital Menu'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#792509]">
                {lang === 'ta' ? 'இன்றைய பானகம் மெனு' : 'Today’s Menu from Paanagam POS'}
              </h2>
              <p className="text-xs text-[#302019]/70">
                {posStatus === 'connected'
                  ? lang === 'ta'
                    ? 'நேரடி POS இணைப்பு செயலில் உள்ளது'
                    : 'Synced with live Paanagam POS'
                  : lang === 'ta'
                    ? 'ஆரம்பத் திறப்பு மெனு பட்டியல் · இறுதி விலை POS-இல் சரிபார்க்கப்படும்'
                    : 'Indicative launch catalog · Final prices & stock revalidated at checkout'}
                {' · '}
                <span className="font-mono tabular-nums">
                  {new Date(lastUpdatedAt).toLocaleTimeString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#792509]/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ta' ? 'காபி, டீ, பானகம் தேடு...' : 'Search coffee, tea, snacks...'}
                className="w-full rounded-xl border border-[#792509]/20 bg-white pl-9 pr-3 py-2.5 text-sm outline-none focus:border-[#C3440C]"
              />
            </div>
          </div>

          {/* Interactive Category Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                  category === cat.id
                    ? 'bg-[#792509] text-white'
                    : 'bg-white border border-[#792509]/15 text-[#302019] hover:bg-[#FDF2DE]'
                }`}
              >
                {lang === 'ta' ? cat.ta : cat.en}
              </button>
            ))}
          </div>

          {/* Uniform 3-Column Menu Grid */}
          {filteredMenu.length === 0 ? (
            <div className="relative rounded-2xl border border-[#792509]/15 bg-white p-12 text-center overflow-hidden">
              <div className="absolute inset-0 pointer-events-none">
                <KolamPattern patternType="pulli" opacity={0.07} size={72} />
              </div>
              <p className="relative z-10 text-sm font-medium text-[#792509]">
                {lang === 'ta'
                  ? 'தேடலுக்குப் பொருந்தும் உணவுப் பொருட்கள் இல்லை.'
                  : 'No menu items match your current filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredMenu.map((item) => (
                <article
                  key={item.id}
                  className="group relative flex flex-col rounded-2xl border border-[#792509]/15 bg-white overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all"
                >
                  <KolamCornerAccent position="top-right" color="#792509" />
                  <button
                    type="button"
                    onClick={() => openProductDetail(item)}
                    className="relative aspect-4/3 w-full overflow-hidden bg-[#FDF2DE] text-left"
                  >
                    <img
                      src={item.imageUrl}
                      alt={lang === 'ta' ? item.nameTa : item.nameEn}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
                        !item.isAvailable ? 'grayscale opacity-60' : ''
                      }`}
                    />
                    {!item.isAvailable && (
                      <div className="absolute inset-0 bg-[#302019]/50 flex items-center justify-center">
                        <span className="rounded-md bg-[#302019] px-3 py-1 text-xs font-semibold text-white">
                          {lang === 'ta' ? 'விற்பனையாகிவிட்டது' : 'Sold Out'}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#302019]/60">
                        {item.category.toUpperCase()}
                        {item.dietaryInfo ? ` · ${item.dietaryInfo}` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => openProductDetail(item)}
                        className="text-left block w-full"
                      >
                        <h3 className="text-base font-semibold text-[#792509] leading-snug">
                          {lang === 'ta' ? item.nameTa : item.nameEn}
                        </h3>
                        <p className="text-xs text-[#302019]/55 mt-0.5">
                          {lang === 'ta' ? item.nameEn : item.nameTa}
                        </p>
                      </button>
                      <p className="text-xs sm:text-sm text-[#302019]/80 line-clamp-2 pt-1">
                        {lang === 'ta' ? item.descriptionTa : item.descriptionEn}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#792509]/10">
                      <span className="font-mono text-base font-bold text-[#302019] tabular-nums">
                        ₹{item.priceInr}
                      </span>
                      <button
                        type="button"
                        disabled={!item.isAvailable}
                        onClick={() => quickAdd(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#C3440C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#792509] disabled:bg-[#302019]/25 disabled:text-[#302019]/50 transition-colors min-h-[38px]"
                      >
                        {justAddedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>{lang === 'ta' ? 'சேர்க்கப்பட்டது' : 'Added'}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              {item.isAvailable
                                ? lang === 'ta'
                                  ? 'சேர்க்க'
                                  : 'Add'
                                : lang === 'ta'
                                  ? 'இல்லை'
                                  : 'Unavailable'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Product Detail & Variants Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#FFF8EB] border border-[#792509]/25 overflow-hidden shadow-2xl">
            <div className="relative aspect-16/10 bg-[#FDF2DE]">
              <img
                src={selectedItem.imageUrl}
                alt={selectedItem.nameEn}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="absolute top-3 right-3 rounded-full bg-white/90 p-2 text-[#302019] shadow"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <p className="text-xs text-[#302019]/65">{selectedItem.dietaryInfo}</p>
                <h3 className="text-xl font-bold text-[#792509]">
                  {lang === 'ta' ? selectedItem.nameTa : selectedItem.nameEn}
                </h3>
                <p className="text-sm text-[#302019]/80 mt-1">
                  {lang === 'ta' ? selectedItem.descriptionTa : selectedItem.descriptionEn}
                </p>
              </div>

              {selectedItem.variants.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#792509]">
                    {lang === 'ta' ? 'அளவு / வகை' : 'Choose Variant'}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {selectedItem.variants.map((v) => (
                      <label
                        key={v.id}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs cursor-pointer ${
                          selectedVariant === v.id
                            ? 'border-[#C3440C] bg-[#FDF2DE]'
                            : 'border-[#792509]/15 bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="variant"
                            checked={selectedVariant === v.id}
                            onChange={() => setSelectedVariant(v.id)}
                            className="accent-[#C3440C]"
                          />
                          {lang === 'ta' ? v.labelTa : v.labelEn}
                        </span>
                        <span className="font-mono tabular-nums">
                          {v.priceDeltaInr > 0 ? `+₹${v.priceDeltaInr}` : 'Base'}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {selectedItem.addOns.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#792509]">
                    {lang === 'ta' ? 'கூடுதல் விருப்பங்கள்' : 'Add-ons'}
                  </p>
                  {selectedItem.addOns.map((ad) => {
                    const checked = selectedAddOns.includes(ad.id);
                    return (
                      <label
                        key={ad.id}
                        className="flex items-center justify-between rounded-lg border border-[#792509]/15 bg-white px-3 py-2 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedAddOns((prev) =>
                                checked ? prev.filter((x) => x !== ad.id) : [...prev, ad.id],
                              )
                            }
                            className="accent-[#C3440C]"
                          />
                          {lang === 'ta' ? ad.labelTa : ad.labelEn}
                        </span>
                        <span className="font-mono tabular-nums">
                          {ad.priceInr > 0 ? `+₹${ad.priceInr}` : 'Free'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div>
                <input
                  type="text"
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder={lang === 'ta' ? 'சிறப்பு குறிப்பு (விருப்பம்)' : 'Item note (optional)'}
                  className="w-full rounded-lg border border-[#792509]/20 bg-white px-3 py-2 text-xs"
                />
              </div>

              <button
                type="button"
                disabled={!selectedItem.isAvailable}
                onClick={confirmModalAdd}
                className="w-full rounded-xl bg-[#C3440C] py-3 text-sm font-semibold text-white hover:bg-[#792509] disabled:opacity-50"
              >
                {selectedItem.isAvailable
                  ? lang === 'ta'
                    ? 'ஆர்டர் கூடையில் சேர்க்கவும்'
                    : 'Add to Takeaway Order'
                  : lang === 'ta'
                    ? 'தற்போது இல்லை'
                    : 'Sold Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Digital Coupons & Offers Section */}
      <section id="offers" className="py-14 sm:py-18 bg-[#FFF8EB]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 mb-10">
            <p className="text-xs font-semibold text-[#C3440C]">
              {lang === 'ta' ? '03. சிறப்புச் சலுகைகள் & QR கூப்பன்கள்' : '03. Offers & Digital QR Coupons'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#792509]">
              {lang === 'ta' ? 'இன்றைய அங்கீகரிக்கப்பட்ட சலுகைகள்' : 'Approved Digital Coupons'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="relative overflow-hidden rounded-2xl border border-[#792509]/20 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="absolute inset-0 pointer-events-none">
                  <KolamPattern patternType="kambi" color="#C3440C" opacity={0.05} size={84} />
                </div>

                <div className="relative z-10 flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <OfficialLogo heightClass="h-8" />
                    <p className="text-xs font-medium text-[#C3440C]">
                      {offer.type.toUpperCase()} ·{' '}
                      {offer.type === 'fixed' ? `₹${offer.discountValue} OFF` : `${offer.discountValue}% OFF`}
                    </p>
                    <h3 className="text-base font-bold text-[#792509]">
                      {lang === 'ta' ? offer.titleTa : offer.titleEn}
                    </h3>
                    <p className="text-xs text-[#302019]/80 leading-relaxed">
                      {lang === 'ta' ? offer.descriptionTa : offer.descriptionEn}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <QRCodeBox value={`PAANAGAM-COUPON:${offer.code}`} size={78} />
                  </div>
                </div>

                <div className="relative z-10 border-t border-dashed border-[#792509]/25 pt-3 space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#302019]/75">
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-[#792509]">
                      <Tag className="w-3.5 h-3.5 text-[#C3440C]" />
                      {offer.code}
                    </span>
                    <span className="tabular-nums">
                      {lang === 'ta' ? 'குறைந்தபட்சம்' : 'Min'} ₹{offer.minOrderInr} ·{' '}
                      {lang === 'ta' ? 'காலாவதி' : 'Exp'}{' '}
                      {new Date(offer.expiryAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onApplyCouponToCart(offer.code)}
                      className="flex-1 rounded-lg bg-[#C3440C] py-2 text-xs font-semibold text-white hover:bg-[#792509] transition-colors"
                    >
                      {lang === 'ta' ? 'கூடையில் பயன்படுத்து' : 'Apply to Order'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareOffer(offer)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#792509]/25 px-3 py-2 text-xs font-medium text-[#792509] hover:bg-[#FDF2DE]"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>
                        {copiedCode === offer.code
                          ? lang === 'ta'
                            ? 'நகலெடுக்கப்பட்டது'
                            : 'Copied'
                          : lang === 'ta'
                            ? 'பகிர்'
                            : 'Share'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <KolamDivider />
        </div>
      </section>
    </>
  );
};
