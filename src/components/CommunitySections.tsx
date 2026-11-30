import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ExternalLink,
  MapPin,
  Phone,
  Share2,
  Star,
  X,
} from 'lucide-react';
import type {
  EventItem,
  GalleryItem,
  Lang,
  ReviewItem,
  SiteSettings,
  StoryArticle,
} from '../types';
import { KolamCornerAccent, KolamDivider, KolamPattern } from './KolamPattern';
import { OfficialLogo } from './OfficialLogo';
import { PWAInstallButton } from './PWAInstallAndStatus';
import { Footer, type FooterLegalTab } from './Footer';

interface CommunitySectionsProps {
  lang: Lang;
  settings: SiteSettings;
  gallery: GalleryItem[];
  stories: StoryArticle[];
  events: EventItem[];
  reviews: ReviewItem[];
  onReviewSubmitted: (review: ReviewItem) => void;
  onApplyCoupon: (code: string) => void;
  onOpenAdmin: () => void;
  cookieConsent: boolean;
  onUpdateCookieConsent: (val: boolean) => void;
}

export const CommunitySections: React.FC<CommunitySectionsProps> = ({
  lang,
  settings,
  gallery,
  stories,
  events,
  reviews,
  onReviewSubmitted,
  onApplyCoupon,
  onOpenAdmin,
  cookieConsent,
  onUpdateCookieConsent,
}) => {
  const [galleryCat, setGalleryCat] = useState('all');
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);
  const [activeStory, setActiveStory] = useState<StoryArticle | null>(null);
  const [legalTab, setLegalTab] = useState<null | FooterLegalTab>(null);

  // Review Form State
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revFood, setRevFood] = useState(5);
  const [revClean, setRevClean] = useState(5);
  const [revService, setRevService] = useState(5);
  const [revProduct, setRevProduct] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSuggest, setRevSuggest] = useState('');
  const [revLoading, setRevLoading] = useState(false);
  const [revSuccess, setRevSuccess] = useState('');

  // Data deletion/export form
  const [reqType, setReqType] = useState<'export' | 'deletion'>('deletion');
  const [reqPhone, setReqPhone] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqDone, setReqDone] = useState('');

  const filteredGallery =
    galleryCat === 'all' ? gallery : gallery.filter((g) => g.category === galleryCat);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevLoading(true);
    setRevSuccess('');
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: revName,
          rating: revRating,
          foodRating: revFood,
          cleanlinessRating: revClean,
          serviceRating: revService,
          productName: revProduct,
          comment: revComment,
          suggestions: revSuggest,
        }),
      });
      const data = (await res.json()) as { review?: ReviewItem };
      if (res.ok && data.review) {
        onReviewSubmitted(data.review);
        setRevName('');
        setRevProduct('');
        setRevComment('');
        setRevSuggest('');
        setRevSuccess(
          lang === 'ta'
            ? 'உங்கள் மதிப்புரைக்கு மிக்க நன்றி!'
            : 'Thank you! Your review has been published.',
        );
      }
    } finally {
      setRevLoading(false);
    }
  };

  const handleDataRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/privacy/data-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestType: reqType, customerPhone: reqPhone, customerEmail: reqEmail }),
    });
    if (res.ok) {
      setReqDone(
        lang === 'ta'
          ? 'உங்கள் தரவு கோரிக்கை பதிவு செய்யப்பட்டது.'
          : 'Your privacy request has been logged for admin processing.',
      );
      setReqPhone('');
      setReqEmail('');
    }
  };

  return (
    <>
      {/* Events & Tamil Festival Celebrations */}
      <section id="events" className="py-14 bg-[#FDF2DE]/45 border-y border-[#792509]/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 mb-8">
            <p className="text-xs font-semibold text-[#C3440C]">
              {lang === 'ta' ? '04. நிகழ்வுகள் & திருவிழாக்கள்' : '04. Events & Celebrations'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#792509]">
              {lang === 'ta' ? 'பானகம் கொண்டாட்டங்கள்' : 'Festivals & Café Celebrations'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {events.map((ev) => (
              <article
                key={ev.id}
                className="relative overflow-hidden rounded-2xl border border-[#792509]/20 bg-white flex flex-col sm:flex-row"
              >
                <div className="sm:w-44 aspect-4/3 sm:aspect-auto shrink-0 bg-[#FDF2DE]">
                  <img
                    src={ev.bannerImageUrl}
                    alt={lang === 'ta' ? ev.titleTa : ev.titleEn}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="relative p-5 flex-1 space-y-2">
                  <div className="absolute inset-0 pointer-events-none">
                    <KolamPattern patternType={ev.kolamType} opacity={0.05} size={72} />
                  </div>
                  <div className="relative z-10 space-y-2">
                    <p className="text-xs text-[#C3440C] font-medium">
                      {ev.festivalType} · {ev.startDate}
                    </p>
                    <h3 className="text-lg font-bold text-[#792509]">
                      {lang === 'ta' ? ev.titleTa : ev.titleEn}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#302019]/80">
                      {lang === 'ta' ? ev.descriptionTa : ev.descriptionEn}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#302019]/70">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#C3440C]" />
                        {ev.specialHours}
                      </span>
                      {ev.linkedCouponCode && (
                        <button
                          type="button"
                          onClick={() => onApplyCoupon(ev.linkedCouponCode!)}
                          className="font-mono font-semibold text-[#C3440C] underline underline-offset-2"
                        >
                          {lang === 'ta' ? 'கூப்பன்:' : 'Use Coupon:'} {ev.linkedCouponCode}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Coffee & Stories Blog Section */}
      <section id="stories" className="py-14 sm:py-18 bg-[#FFF8EB]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 mb-8">
            <p className="text-xs font-semibold text-[#C3440C]">
              {lang === 'ta' ? '05. காபியும் கதையும்' : '05. Coffee & Stories'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#792509]">
              {lang === 'ta' ? 'ஊரின் கதைகளும் சுவையின் ரகசியமும்' : 'Stories, Recipes & Local Culture'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {stories.map((st) => (
              <article
                key={st.id}
                className="relative rounded-2xl border border-[#792509]/15 bg-white overflow-hidden flex flex-col"
              >
                <div className="aspect-4/3 bg-[#FDF2DE]">
                  <img
                    src={st.imageUrl}
                    alt={lang === 'ta' ? st.titleTa : st.titleEn}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs text-[#302019]/65">
                      {st.category} · {st.author}
                    </p>
                    <h3 className="text-lg font-bold text-[#792509]">
                      {lang === 'ta' ? st.titleTa : st.titleEn}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#302019]/80 line-clamp-3">
                      {lang === 'ta' ? st.excerptTa : st.excerptEn}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveStory(st)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C3440C] hover:text-[#792509]"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{lang === 'ta' ? 'முழுக் கதையைப் படிக்க' : 'Read Full Story'}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <KolamDivider />
        </div>
      </section>

      {/* Gallery Section */}
      <section id="gallery" className="py-12 sm:py-16 bg-[#FDF2DE]/45 border-y border-[#792509]/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#C3440C]">
                {lang === 'ta' ? '06. புகைப்படத் தொகுப்பு' : '06. Visual Gallery'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#792509]">
                {lang === 'ta' ? 'பானகம் காட்சிகள்' : 'Inside Paanagam Café'}
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', ta: 'அனைத்தும்', en: 'All' },
                { id: 'beverages', ta: 'பானங்கள்', en: 'Beverages' },
                { id: 'preparation', ta: 'தயாரிப்பு', en: 'Preparation' },
                { id: 'kolam', ta: 'கோலம்', en: 'Kolam' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setGalleryCat(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    galleryCat === c.id
                      ? 'bg-[#792509] text-white'
                      : 'bg-white border border-[#792509]/15 text-[#302019]'
                  }`}
                >
                  {lang === 'ta' ? c.ta : c.en}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredGallery.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setLightboxItem(g)}
                className="group relative rounded-2xl border border-[#792509]/20 bg-white p-2 text-left hover:shadow-md transition-all"
              >
                <KolamCornerAccent position="top-right" />
                <div className="aspect-4/3 overflow-hidden rounded-xl bg-[#FDF2DE]">
                  <img
                    src={g.thumbnailUrl}
                    alt={lang === 'ta' ? g.titleTa : g.titleEn}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                  />
                </div>
                <div className="px-2 pt-3 pb-1">
                  <p className="text-sm font-semibold text-[#792509]">
                    {lang === 'ta' ? g.titleTa : g.titleEn}
                  </p>
                  <p className="text-xs text-[#302019]/70 mt-0.5">
                    {lang === 'ta' ? g.captionTa : g.captionEn}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Customer Reviews & Feedback Section */}
      <section id="reviews" className="py-14 sm:py-18 bg-[#FFF8EB]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#C3440C]">
                  {lang === 'ta' ? '07. வாடிக்கையாளர் கருத்துகள்' : '07. Reviews & Feedback'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#792509]">
                  {lang === 'ta' ? 'உங்கள் அனுபவத்தைப் பகிருங்கள்' : 'Share Your Paanagam Experience'}
                </h2>
                <p className="text-sm text-[#302019]/80">
                  {lang === 'ta'
                    ? 'மெய்யான வாடிக்கையாளர் கருத்துகள் மட்டுமே இங்கு வெளியிடப்படுகின்றன.'
                    : 'Every review here comes directly from verified guests — zero fabricated ratings.'}
                </p>
              </div>

              {settings.googleReviewUrl && (
                <a
                  href={settings.googleReviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#792509]/25 bg-white px-4 py-2.5 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE]"
                >
                  <ExternalLink className="w-4 h-4 text-[#C3440C]" />
                  <span>
                    {lang === 'ta' ? 'Google-இல் மதிப்புரை எழுத' : 'Review us on Google Business Profile'}
                  </span>
                </a>
              )}

              {reviews.length === 0 ? (
                <div className="relative rounded-2xl border border-[#792509]/15 bg-white p-8 text-center overflow-hidden">
                  <div className="absolute inset-0 pointer-events-none">
                    <KolamPattern patternType="floral" opacity={0.06} size={76} />
                  </div>
                  <p className="relative z-10 text-sm font-medium text-[#792509]">
                    {lang === 'ta'
                      ? 'முதல் கருத்தைப் பதிவு செய்யுங்கள்!'
                      : 'Be the first guest to leave feedback for Paanagam Café!'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-2xl border border-[#792509]/15 bg-white p-5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#792509]">{rev.customerName}</span>
                        <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#C3440C]">
                          <Star className="w-3.5 h-3.5 fill-[#C3440C]" />
                          {rev.rating}/5
                        </span>
                      </div>
                      {rev.productName && (
                        <p className="text-xs text-[#302019]/60">{rev.productName}</p>
                      )}
                      <p className="text-sm text-[#302019]/90">{rev.comment}</p>
                      {rev.isApprovedReply && rev.publishedReply && (
                        <div className="mt-2 rounded-lg bg-[#FDF2DE] p-3 text-xs text-[#792509]">
                          <span className="font-semibold">
                            {lang === 'ta' ? 'பானகம் பதில்: ' : 'Paanagam Reply: '}
                          </span>
                          {rev.publishedReply}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Feedback Submission Form */}
            <div className="lg:col-span-6">
              <form
                onSubmit={handleReviewSubmit}
                className="rounded-2xl border border-[#792509]/20 bg-white p-6 space-y-4"
              >
                <h3 className="text-lg font-bold text-[#792509]">
                  {lang === 'ta' ? 'கருத்துப் படிவம்' : 'Leave Customer Feedback'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {lang === 'ta' ? 'பெயர் *' : 'Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={revName}
                      onChange={(e) => setRevName(e.target.value)}
                      className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {lang === 'ta' ? 'சுவைத்த உணவு/பானம்' : 'Item Tried'}
                    </label>
                    <input
                      type="text"
                      value={revProduct}
                      onChange={(e) => setRevProduct(e.target.value)}
                      placeholder="Filter Coffee, Paanagam..."
                      className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[
                    { label: lang === 'ta' ? 'மொத்த மதிப்பீடு' : 'Overall', val: revRating, set: setRevRating },
                    { label: lang === 'ta' ? 'உணவுத் தரம்' : 'Food', val: revFood, set: setRevFood },
                    { label: lang === 'ta' ? 'தூய்மை' : 'Cleanliness', val: revClean, set: setRevClean },
                    { label: lang === 'ta' ? 'சேவை' : 'Service', val: revService, set: setRevService },
                  ].map((r) => (
                    <div key={r.label} className="rounded-lg border border-[#792509]/15 bg-[#FFF8EB] p-2">
                      <span className="block text-[11px] text-[#302019]/70 mb-1">{r.label}</span>
                      <select
                        value={r.val}
                        onChange={(e) => r.set(Number(e.target.value))}
                        className="w-full bg-transparent font-mono font-bold text-[#792509]"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} ★
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    {lang === 'ta' ? 'உங்கள் கருத்து *' : 'Your Review *'}
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    {lang === 'ta' ? 'பரிந்துரைகள் (விருப்பம்)' : 'Suggestions (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={revSuggest}
                    onChange={(e) => setRevSuggest(e.target.value)}
                    className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-sm"
                  />
                </div>

                {revSuccess && (
                  <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                    {revSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={revLoading}
                  className="w-full rounded-xl bg-[#C3440C] py-3 text-sm font-semibold text-white hover:bg-[#792509] transition-colors"
                >
                  {revLoading
                    ? lang === 'ta'
                      ? 'சேமிக்கப்படுகிறது...'
                      : 'Submitting...'
                    : lang === 'ta'
                      ? 'கருத்தைப் பதிவு செய்யவும்'
                      : 'Submit Feedback'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Meta Social Community Feed Showcase */}
      <section className="py-10 bg-[#FFF8EB] border-t border-[#792509]/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SocialFeedStrip lang={lang} />
        </div>
      </section>

      {/* Contact & Google Maps Section */}
      <section id="contact" className="py-14 bg-[#FDF2DE]/55 border-t border-[#792509]/15">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 rounded-2xl border border-[#792509]/20 bg-white p-6 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#C3440C]">
                  {lang === 'ta' ? '08. முகவரி & தொடர்பு' : '08. Visit & Contact'}
                </p>
                <h2 className="text-2xl font-bold text-[#792509]">
                  {lang === 'ta' ? 'வளையப்பட்டி பானகம் கஃபே' : 'Find Us in Valayapatty'}
                </h2>
              </div>

              <div className="space-y-3 text-sm text-[#302019]/90">
                <p className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#C3440C] shrink-0 mt-1" />
                  <span>{lang === 'ta' ? settings.addressTa : settings.addressEn}</span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#C3440C] shrink-0" />
                  <a href="tel:+917871797171" className="font-mono font-semibold text-[#792509] hover:underline">
                    {settings.phone}
                  </a>
                </p>
                <p className="text-xs text-[#302019]/75">
                  {lang === 'ta'
                    ? 'தினமும் காலை 05:00 AM முதல் இரவு 08:00 PM வரை (IST)'
                    : 'Open Daily · 05:00 AM to 08:00 PM IST'}
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href={settings.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C3440C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#792509]"
                >
                  <MapPin className="w-4 h-4" />
                  <span>{lang === 'ta' ? 'வழிகாட்டி (Get Directions)' : 'Get Directions'}</span>
                </a>
                <PWAInstallButton lang={lang} />
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[#792509]/20 bg-white overflow-hidden min-h-[280px]">
              <iframe
                title="Paanagam Café Valayapatty Location"
                src={settings.googleMapsEmbedUrl}
                className="w-full h-full min-h-[280px] border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </section>

      <Footer
        lang={lang}
        settings={settings}
        onSelectLegalTab={setLegalTab}
        onOpenAdmin={onOpenAdmin}
      />

      {/* Story Reader Modal */}
      {activeStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-[#FFF8EB] border border-[#792509]/25 p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#C3440C] font-semibold">{activeStory.category}</p>
                <h3 className="text-2xl font-bold text-[#792509] mt-1">
                  {lang === 'ta' ? activeStory.titleTa : activeStory.titleEn}
                </h3>
              </div>
              <button type="button" onClick={() => setActiveStory(null)} className="p-2 text-[#302019]/70">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img loading="lazy" decoding="async"
              src={activeStory.imageUrl}
              alt={activeStory.titleEn}
              referrerPolicy="no-referrer"
              className="w-full aspect-16/9 object-cover rounded-xl"
            />
            <p className="text-sm sm:text-base text-[#302019]/90 leading-relaxed whitespace-pre-line">
              {lang === 'ta' ? activeStory.contentTa : activeStory.contentEn}
            </p>
            <div className="pt-3 border-t border-[#792509]/15 flex justify-between items-center text-xs">
              <span className="text-[#302019]/60">{activeStory.author}</span>
              <button
                type="button"
                onClick={() => navigator.share?.({ title: activeStory.titleEn, url: window.location.href }).catch(() => {})}
                className="inline-flex items-center gap-1 text-[#C3440C] font-semibold"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{lang === 'ta' ? 'பகிர்' : 'Share'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gallery Lightbox Modal */}
      {lightboxItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[#FFF8EB] p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-[#792509]">
                {lang === 'ta' ? lightboxItem.titleTa : lightboxItem.titleEn}
              </h3>
              <button type="button" onClick={() => setLightboxItem(null)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img loading="lazy" decoding="async"
              src={lightboxItem.mediaUrl}
              alt={lightboxItem.titleEn}
              referrerPolicy="no-referrer"
              className="w-full max-h-[65vh] object-contain rounded-xl bg-[#FDF2DE]"
            />
            <p className="text-xs text-[#302019]/80">
              {lang === 'ta' ? lightboxItem.captionTa : lightboxItem.captionEn}
            </p>
          </div>
        </div>
      )}

      {/* Legal, Cookie & Customer Data Rights Modal */}
      {legalTab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#FFF8EB] border border-[#792509]/25 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#792509]">
                {legalTab === 'privacy' && (lang === 'ta' ? 'தனியுரிமைக் கொள்கை' : 'Privacy Policy')}
                {legalTab === 'terms' && (lang === 'ta' ? 'விதிமுறைகள்' : 'Terms & Conditions')}
                {legalTab === 'cancellation' && (lang === 'ta' ? 'ரத்து கொள்கை' : 'Ordering & Cancellation')}
                {legalTab === 'cookies' && (lang === 'ta' ? 'குக்கீ விருப்பங்கள்' : 'Cookie Preferences')}
                {legalTab === 'data_request' && (lang === 'ta' ? 'தரவு கோரிக்கை' : 'Customer Data Export / Deletion')}
              </h3>
              <button type="button" onClick={() => setLegalTab(null)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>

            {legalTab === 'privacy' && (
              <p className="text-sm leading-relaxed">{lang === 'ta' ? settings.privacyPolicyTa : settings.privacyPolicyEn}</p>
            )}
            {legalTab === 'terms' && (
              <p className="text-sm leading-relaxed">{lang === 'ta' ? settings.termsTa : settings.termsEn}</p>
            )}
            {legalTab === 'cancellation' && (
              <p className="text-sm leading-relaxed">{lang === 'ta' ? settings.cancellationPolicyTa : settings.cancellationPolicyEn}</p>
            )}
            {legalTab === 'cookies' && (
              <div className="space-y-3 text-sm">
                <p>
                  {lang === 'ta'
                    ? 'மெனு செயல்திறன் மற்றும் பகுப்பாய்வு நிகழ்வுகளுக்கு உங்கள் அனுமதியைத் தேர்ந்தெடுக்கலாம்.'
                    : 'Choose whether to allow optional non-PII analytics tracking (Essential PWA & cart storage stays active).'}
                </p>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={cookieConsent}
                    onChange={(e) => onUpdateCookieConsent(e.target.checked)}
                    className="accent-[#C3440C]"
                  />
                  <span>{lang === 'ta' ? 'விருப்பப் பகுப்பாய்வு குக்கீகளை அனுமதி' : 'Allow optional analytics'}</span>
                </label>
              </div>
            )}
            {legalTab === 'data_request' && (
              <form onSubmit={handleDataRequest} className="space-y-3 text-sm">
                <select
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value as 'export' | 'deletion')}
                  className="w-full rounded-lg border border-[#792509]/20 bg-white px-3 py-2"
                >
                  <option value="deletion">{lang === 'ta' ? 'எனது தரவை நீக்கவும்' : 'Request Data Deletion'}</option>
                  <option value="export">{lang === 'ta' ? 'எனது தரவைப் பெறவும்' : 'Request Data Export'}</option>
                </select>
                <input
                  type="tel"
                  value={reqPhone}
                  onChange={(e) => setReqPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-[#792509]/20 bg-white px-3 py-2"
                  required
                />
                <input
                  type="email"
                  value={reqEmail}
                  onChange={(e) => setReqEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="w-full rounded-lg border border-[#792509]/20 bg-white px-3 py-2"
                />
                {reqDone && <p className="text-xs text-emerald-700">{reqDone}</p>}
                <button type="submit" className="w-full rounded-lg bg-[#C3440C] py-2.5 text-white font-semibold">
                  {lang === 'ta' ? 'கோரிக்கையை அனுப்பவும்' : 'Submit Request'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

interface SocialPost {
  id: string;
  message?: string;
  created_time?: string;
  permalink_url?: string;
  full_picture?: string;
}

const SocialFeedStrip: React.FC<{ lang: Lang }> = ({ lang }) => {
  const [feed, setFeed] = useState<{ connected: boolean; posts: SocialPost[]; note?: string }>({
    connected: false,
    posts: [],
  });

  useEffect(() => {
    fetch('/api/social/feed')
      .then((r) => r.json())
      .then((d: { connected: boolean; posts: SocialPost[]; note?: string }) => setFeed(d))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#C3440C]">
            {lang === 'ta' ? 'சமூக ஊடகப் புதுப்பிப்புகள்' : 'Facebook & Instagram Community'}
          </p>
          <h3 className="text-xl font-bold text-[#792509]">
            {lang === 'ta' ? 'பானகம் சமூக வலைதள இணைப்பு' : 'Live Social Updates'}
          </h3>
        </div>
        <span className="text-xs text-[#302019]/70 font-mono">
          {feed.connected ? 'Meta Graph API Connected' : 'Awaiting Meta Page Token in Admin'}
        </span>
      </div>

      {feed.connected && feed.posts.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {feed.posts.slice(0, 3).map((post) => (
            <a
              key={post.id}
              href={post.permalink_url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-[#792509]/15 bg-white overflow-hidden hover:shadow-md transition-shadow"
            >
              {post.full_picture && (
                <img
                  src={post.full_picture}
                  alt="Paanagam Café social post"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full aspect-4/3 object-cover"
                />
              )}
              <div className="p-4 text-xs text-[#302019]/85 line-clamp-3">
                {post.message || 'Paanagam Café update'}
              </div>
            </a>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[#792509]/15 bg-[#FDF2DE]/65 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#302019]/80">
          <p>
            {lang === 'ta'
              ? 'நிர்வாகப் பலகையின் Integration Wizard வழியாக Facebook & Instagram பக்கத்தை இணைத்தவுடன் நேரடி இடுகைகள் இங்கே தோன்றும்.'
              : 'Once Facebook Page & Instagram Business credentials are connected in Admin Integration Wizard, recent café posts will stream automatically here.'}
          </p>
          <span className="font-mono text-[#792509] shrink-0">@paanagamcafe</span>
        </div>
      )}
    </div>
  );
};

