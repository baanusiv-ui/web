import React, { useEffect, useState } from 'react';
import { ArrowRight, Calendar, Clock, MapPin } from 'lucide-react';
import type { Lang, SiteSettings } from '../types';
import { KolamCornerAccent, KolamDivider, KolamPattern } from './KolamPattern';
import { OfficialLogo } from './OfficialLogo';

interface HeroAndStoryProps {
  lang: Lang;
  settings: SiteSettings;
  onJumpToMenu: () => void;
  onOpenCart: () => void;
}

function getISTTimeParts() {
  const now = new Date();
  const istStr = now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  const istDate = new Date(istStr);
  const hours = istDate.getHours();
  const mins = istDate.getMinutes();
  return { now, istDate, totalMinutes: hours * 60 + mins };
}

function parseHm(hm: string): number {
  const [h, m] = (hm || '05:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export const HeroAndStory: React.FC<HeroAndStoryProps> = ({
  lang,
  settings,
  onJumpToMenu,
  onOpenCart,
}) => {
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, mins: 0, secs: 0, launched: false });
  const [isCafeOpenNow, setIsCafeOpenNow] = useState(false);

  useEffect(() => {
    const updateClock = () => {
      const targetMs = new Date(settings.openingDateIso || '2026-12-27T05:00:00+05:30').getTime();
      const diff = targetMs - Date.now();
      const launched =
        settings.launchOverrideMode === 'live' ||
        (settings.launchOverrideMode === 'auto' && diff <= 0);

      if (diff > 0) {
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const mins = Math.floor((diff / (1000 * 60)) % 60);
        const secs = Math.floor((diff / 1000) % 60);
        setCountdown({ days, hours, mins, secs, launched });
      } else {
        setCountdown({ days: 0, hours: 0, mins: 0, secs: 0, launched });
      }

      const { totalMinutes } = getISTTimeParts();
      const openM = parseHm(settings.operatingHoursOpen || '05:00');
      const closeM = parseHm(settings.operatingHoursClose || '20:00');
      setIsCafeOpenNow(totalMinutes >= openM && totalMinutes < closeM);
    };

    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, [settings]);

  const showCountdown =
    settings.launchOverrideMode === 'countdown' ||
    (settings.launchOverrideMode === 'auto' && !countdown.launched);

  return (
    <>
      {/* Hero Section */}
      <section id="home" className="relative overflow-hidden border-b border-[#792509]/12 bg-[#FFF8EB]">
        <div className="absolute inset-0 pointer-events-none">
          <KolamPattern
            patternType={settings.kolamPatternDefault || 'sikku'}
            color={settings.brandColorPrimary || '#792509'}
            opacity={typeof settings.kolamOpacity === 'number' ? settings.kolamOpacity : 0.075}
            size={110}
          />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 pt-8 pb-12 lg:py-16">
          {/* Pre-Launch Countdown / Announcement Strip */}
          {showCountdown ? (
            <div className="mb-8 rounded-2xl border border-[#792509]/20 bg-[#FDF2DE]/95 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#C3440C]">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ta'
                      ? 'பிரம்மாண்ட திறப்பு விழா · 27 டிசம்பர் 2026 (IST)'
                      : 'Grand Opening · 27 December 2026 (IST)'}
                  </span>
                </div>
                <p className="text-sm text-[#302019]/90">
                  {lang === 'ta' ? settings.openingAnnouncementTa : settings.openingAnnouncementEn}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {[
                  { val: countdown.days, ta: 'நாட்கள்', en: 'Days' },
                  { val: countdown.hours, ta: 'மணி', en: 'Hrs' },
                  { val: countdown.mins, ta: 'நிமிடம்', en: 'Min' },
                  { val: countdown.secs, ta: 'வினாடி', en: 'Sec' },
                ].map((unit) => (
                  <div
                    key={unit.en}
                    className="min-w-[56px] rounded-xl border border-[#792509]/20 bg-[#FFF8EB] px-2.5 py-2 text-center"
                  >
                    <div className="font-mono text-lg sm:text-xl font-bold text-[#792509] tabular-nums">
                      {String(unit.val).padStart(2, '0')}
                    </div>
                    <div className="text-[10px] font-medium text-[#302019]/70">
                      {lang === 'ta' ? unit.ta : unit.en}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mb-8 rounded-xl border border-[#792509]/15 bg-[#FDF2DE] px-4 py-3 text-sm text-[#792509] flex items-center justify-between gap-4">
              <span>{lang === 'ta' ? settings.openingAnnouncementTa : settings.openingAnnouncementEn}</span>
            </div>
          )}

          {/* Main 2-Column Editorial Hero */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div>
                <OfficialLogo heightClass="h-16 sm:h-20" withFrame />
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#792509] leading-tight">
                  {lang === 'ta' ? settings.heroHeadlineTa : settings.heroHeadlineEn}
                </h1>
                <p className="text-base sm:text-lg text-[#302019]/85 leading-relaxed max-w-xl">
                  {lang === 'ta' ? settings.heroSubtitleTa : settings.heroSubtitleEn}
                </p>
              </div>

              {/* Quiet unboxed operational metadata separated by middot */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs sm:text-sm text-[#302019]/80">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#792509]">
                  <Clock className="w-4 h-4 text-[#C3440C]" />
                  {settings.temporaryClosure
                    ? lang === 'ta'
                      ? 'தற்காலிக விடுமுறை'
                      : 'Temporarily Closed'
                    : showCountdown
                      ? lang === 'ta'
                        ? 'திறப்புக்கு முன் மெனு முன்னோட்டம்'
                        : 'Pre-Launch Menu Preview'
                      : isCafeOpenNow
                        ? lang === 'ta'
                          ? 'இப்போது திறந்துள்ளது'
                          : 'Open Now'
                        : lang === 'ta'
                          ? 'தற்போது மூடப்பட்டுள்ளது'
                          : 'Closed Now'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {settings.operatingHoursOpen || '05:00'} – {settings.operatingHoursClose || '20:00'} IST
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#C3440C]" />
                  {lang === 'ta' ? 'வளையப்பட்டி, நாமக்கல்' : 'Valayapatty, Namakkal'}
                </span>
              </div>

              {/* Primary & Secondary CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onJumpToMenu}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C3440C] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#792509] transition-colors min-h-[46px]"
                >
                  <span>{lang === 'ta' ? 'மெனு பார்த்து ஆர்டர் செய்க' : 'Explore Menu & Order'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenCart}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#792509]/30 bg-white/80 px-5 py-3.5 text-sm font-semibold text-[#792509] hover:bg-[#FDF2DE] transition-colors min-h-[46px]"
                >
                  <span>{lang === 'ta' ? 'டேக்அவே கூடை' : 'Takeaway Checkout'}</span>
                </button>
              </div>
            </div>

            {/* Hero 16:9 / Full-Height Authentic Photography Framed in Kolam */}
            <div className="lg:col-span-6 relative rounded-2xl border border-[#792509]/20 bg-[#FDF2DE] p-2.5 sm:p-3 flex">
              <KolamCornerAccent position="top-right" />
              <KolamCornerAccent position="bottom-left" />
              <div className="relative w-full overflow-hidden rounded-xl aspect-16/10 lg:aspect-auto lg:min-h-[420px]">
                <img
                  src="/src/assets/images/hero_filter_coffee_1795685332466.jpg"
                  alt="Authentic South Indian Filter Coffee in traditional brass davara tumbler at Paanagam Café"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#302019]/85 via-[#302019]/35 to-transparent p-5 text-[#FFF8EB]">
                  <p className="text-xs font-medium text-[#FFF8EB]/85">
                    {lang === 'ta'
                      ? 'பித்தளை டவரா பில்டர் காபி · பனை கருப்பட்டி · பாரம்பரிய பானகம்'
                      : 'Brass Davara Filter Coffee · Palm Karupatti · Traditional Paanagam'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Story Section */}
      <section id="story" className="py-14 sm:py-20 bg-[#FFF8EB]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 mb-10">
            <p className="text-xs font-semibold text-[#C3440C]">
              {lang === 'ta' ? '01. எங்கள் கதை' : '01. Our Story'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#792509]">
              {lang === 'ta'
                ? 'பாரம்பரிய தமிழ் விருந்தோம்பலும் காபியும் கதையும்'
                : 'Tamil Heritage Hospitality & Coffee Culture'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                titleTa: 'பானகம் தத்துவம்',
                titleEn: 'Paanagam Philosophy',
                bodyTa: settings.storyPhilosophyTa,
                bodyEn: settings.storyPhilosophyEn,
              },
              {
                titleTa: 'தமிழ் விருந்தோம்பல்',
                titleEn: 'Tamil Hospitality',
                bodyTa: settings.storyHospitalityTa,
                bodyEn: settings.storyHospitalityEn,
              },
              {
                titleTa: 'தூய மண்ணின் பொருட்கள்',
                titleEn: 'Authentic Ingredients',
                bodyTa: settings.storyIngredientsTa,
                bodyEn: settings.storyIngredientsEn,
              },
            ].map((card, idx) => (
              <article
                key={idx}
                className="relative rounded-2xl border border-[#792509]/15 bg-white/80 p-6 space-y-3"
              >
                <KolamCornerAccent position="top-right" color="#792509" />
                <h3 className="text-lg font-semibold text-[#792509]">
                  {lang === 'ta' ? card.titleTa : card.titleEn}
                </h3>
                <p className="text-sm text-[#302019]/85 leading-relaxed">
                  {lang === 'ta' ? card.bodyTa : card.bodyEn}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-8 rounded-2xl border border-[#792509]/15 bg-[#FDF2DE]/80 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h3 className="text-lg font-semibold text-[#792509]">
                {lang === 'ta' ? 'எங்கள் நோக்கம் & தயாரிப்புப் பயணம்' : 'Our Vision & Opening Journey'}
              </h3>
              <p className="text-sm text-[#302019]/85 leading-relaxed">
                {lang === 'ta' ? settings.storyVisionTa : settings.storyVisionEn}
              </p>
              <p className="text-xs text-[#302019]/65">
                {lang === 'ta' ? settings.founderNotesTa : settings.founderNotesEn}
              </p>
            </div>
            <div className="shrink-0">
              <img
                src="/src/assets/images/menu_paanagam_cooler_1795685333350.jpg"
                alt="Traditional Tamil Paanagam in clay cup"
                referrerPolicy="no-referrer"
                className="w-full md:w-56 aspect-4/3 rounded-xl object-cover border border-[#792509]/15"
              />
            </div>
          </div>

          <KolamDivider />
        </div>
      </section>
    </>
  );
};
