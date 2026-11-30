import { useCallback, useEffect, useState } from 'react';
import type {
  CouponOffer,
  EventItem,
  GalleryItem,
  Lang,
  MenuItem,
  ReviewItem,
  SiteSettings,
  StoryArticle,
} from './types';
import { Navbar } from './components/Navbar';
import { HeroAndStory } from './components/HeroAndStory';
import { MenuAndOffers } from './components/MenuAndOffers';
import { CommunitySections } from './components/CommunitySections';
import { Footer } from './components/Footer';
import { CartDrawer, type LocalCartItem } from './components/CartDrawer';
import { ChatbotDrawer } from './components/ChatbotDrawer';
import { OfflineIndicator } from './components/PWAInstallAndStatus';
import { AdminDashboard } from './components/AdminDashboard';
import { KolamPattern } from './components/KolamPattern';
import { OfficialLogo } from './components/OfficialLogo';

interface BootstrapResponse {
  settings: SiteSettings;
  menu: MenuItem[];
  offers: CouponOffer[];
  stories: StoryArticle[];
  gallery: GalleryItem[];
  events: EventItem[];
  reviews: ReviewItem[];
  systemMeta: {
    posStatus: string;
    lastMenuUpdatedAt: string;
    whatsappCloudStatus: string;
  };
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = window.localStorage.getItem('paanagam_lang');
      return saved === 'en' ? 'en' : 'ta';
    } catch {
      return 'ta';
    }
  });

  const isAdminUrl = useCallback(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.search.includes('admin=1') ||
      window.location.hash === '#admin' ||
      window.location.pathname === '/admin' ||
      window.location.pathname === '/admin/'
    );
  }, []);

  const [isAdminView, setIsAdminView] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.search.includes('admin=1') ||
      window.location.hash === '#admin' ||
      window.location.pathname === '/admin' ||
      window.location.pathname === '/admin/'
    );
  });

  useEffect(() => {
    const syncAdminFromUrl = () => setIsAdminView(isAdminUrl());
    window.addEventListener('popstate', syncAdminFromUrl);
    window.addEventListener('hashchange', syncAdminFromUrl);
    return () => {
      window.removeEventListener('popstate', syncAdminFromUrl);
      window.removeEventListener('hashchange', syncAdminFromUrl);
    };
  }, [isAdminUrl]);

  const openAdmin = useCallback(() => {
    setIsAdminView(true);
    if (typeof window !== 'undefined' && !isAdminUrl()) {
      window.history.pushState({}, '', '/admin');
    }
  }, [isAdminUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        openAdmin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openAdmin]);

  const [data, setData] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState(false);

  const [cart, setCart] = useState<LocalCartItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('paanagam_cart_v1');
      return raw ? (JSON.parse(raw) as LocalCartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [couponForCart, setCouponForCart] = useState('');

  // Consent-gated non-PII analytics state
  const [cookieConsentChoice, setCookieConsentChoice] = useState<'granted' | 'declined' | null>(() => {
    try {
      const v = window.localStorage.getItem('paanagam_cookie_consent');
      return v === 'granted' || v === 'declined' ? v : null;
    } catch {
      return null;
    }
  });
  const [showConsentPrompt, setShowConsentPrompt] = useState(false);

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/public/bootstrap', { cache: 'no-store' });
      if (!res.ok) throw new Error('Bootstrap error');
      const json = (await res.json()) as BootstrapResponse;
      setData(json);
      setBootstrapError(false);
    } catch {
      setData(null);
      setBootstrapError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try { window.localStorage.removeItem('paanagam_offline_snapshot_v1'); } catch {}
    fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    if (!data || isAdminView) return;
    const section = window.location.pathname === '/menu' ? 'menu' : window.location.pathname === '/contact' ? 'contact' : '';
    if (section) document.getElementById(section)?.scrollIntoView({ block: 'start' });
  }, [data, isAdminView]);

  // Persist language choice & sync <html lang> + document title
  useEffect(() => {
    try {
      window.localStorage.setItem('paanagam_lang', lang);
    } catch {
      // ignore storage issues
    }
    document.documentElement.lang = lang;
    if (document.querySelector('link[rel="canonical"]')) return;
    document.title =
      lang === 'ta'
        ? 'பானகம் — காபியும் கதையும் | Paanagam Café Valayapatty, Namakkal'
        : 'Paanagam Café Valayapatty — Filter Coffee & Stories | பானகம்';
  }, [lang]);

  // Persist cart cleanly
  useEffect(() => {
    try {
      window.localStorage.setItem('paanagam_cart_v1', JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  // Delay subtle privacy banner slightly so initial viewport stays uncluttered
  useEffect(() => {
    if (cookieConsentChoice !== null || isAdminView) return;
    const timer = setTimeout(() => setShowConsentPrompt(true), 2400);
    return () => clearTimeout(timer);
  }, [cookieConsentChoice, isAdminView]);

  // Consent-gated page view telemetry
  useEffect(() => {
    if (cookieConsentChoice !== 'granted' || isAdminView) return;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'page_view',
        page: window.location.pathname === '/menu' ? 'menu' : window.location.pathname === '/contact' ? 'contact' : 'home',
        language: lang,
        deviceCategory: isMobile ? 'mobile' : 'desktop',
        source: document.referrer ? 'referral' : 'direct',
        consentGranted: true,
      }),
    }).catch(() => {});
  }, [cookieConsentChoice, isAdminView, lang]);

  // Dynamic Schema.org JSON-LD (CafeOrCoffeeShop + Menu) & GSC verification tag
  useEffect(() => {
    if (!data?.settings || isAdminView || document.getElementById('paanagam-jsonld')) return;
    const { settings, menu } = data;

    if (settings.searchConsoleCode) {
      let meta = document.querySelector('meta[name="google-site-verification"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'google-site-verification');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', settings.searchConsoleCode);
    }

    const baseUrl = settings.customDomain
      ? `https://${settings.customDomain.replace(/^https?:\/\//, '')}`
      : window.location.origin;

    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'CafeOrCoffeeShop',
      name: 'Paanagam Café (பானகம்)',
      alternateName: 'பானகம் — காபியும் கதையும்',
      url: baseUrl,
      telephone: settings.phone,
      image: `${baseUrl}/og-image.png`,
      servesCuisine: ['South Indian Filter Coffee', 'Traditional Tamil Refreshments', 'Herbal Tea', 'Snacks'],
      priceRange: '₹',
      address: {
        '@type': 'PostalAddress',
        streetAddress: '3/15, Trichy Road, Valayapatty',
        addressLocality: 'Namakkal',
        addressRegion: 'Tamil Nadu',
        addressCountry: 'IN',
      },
      openingHoursSpecification: [
        {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
          opens: settings.operatingHoursOpen || '05:00',
          closes: settings.operatingHoursClose || '20:00',
        },
      ],
      hasMenu: {
        '@type': 'Menu',
        hasMenuItem: menu.slice(0, 12).map((item) => ({
          '@type': 'MenuItem',
          name: `${item.nameEn} (${item.nameTa})`,
          description: item.descriptionEn,
          offers: {
            '@type': 'Offer',
            price: String(item.priceInr),
            priceCurrency: 'INR',
            availability: item.isAvailable
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          },
        })),
      },
    };

    let script = document.getElementById('paanagam-jsonld');
    if (!script) {
      script = document.createElement('script');
      script.id = 'paanagam-jsonld';
      script.setAttribute('type', 'application/ld+json');
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(jsonLd);
  }, [data, isAdminView]);

  // Apply Admin themeMode setting ('light' | 'dark' | 'auto')
  useEffect(() => {
    const mode = data?.settings?.themeMode || 'light';
    const root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
    } else if (mode === 'auto') {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', Boolean(prefersDark));
    } else {
      root.classList.remove('dark');
    }
  }, [data?.settings?.themeMode]);

  const handleToggleLang = () => {
    setLang((prev) => (prev === 'ta' ? 'en' : 'ta'));
  };

  const handleUpdateCookieConsent = (granted: boolean) => {
    const val = granted ? 'granted' : 'declined';
    setCookieConsentChoice(val);
    setShowConsentPrompt(false);
    try {
      window.localStorage.setItem('paanagam_cookie_consent', val);
    } catch {
      // ignore
    }
  };

  const handleNavigateSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (sectionId === 'menu' && cookieConsentChoice === 'granted') {
        fetch('/api/analytics/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'menu_view',
            page: 'menu',
            language: lang,
            deviceCategory: window.innerWidth < 768 ? 'mobile' : 'desktop',
            consentGranted: true,
          }),
        }).catch(() => {});
      }
    }
  };

  const handleAddToCart = (
    item: MenuItem,
    variantId?: string,
    addOnIds: string[] = [],
    notes = '',
  ) => {
    const sortedAddOns = [...addOnIds].sort();
    const key = `${item.id}::${variantId || 'default'}::${sortedAddOns.join(',')}::${notes.trim()}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { key, product: item, variantId, addOnIds: sortedAddOns, quantity: 1, notes }];
    });
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((c) => c.key !== key));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleApplyCouponToCart = (code: string) => {
    setCouponForCart(code);
    setCartOpen(true);
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (isAdminView) {
    return (
      <AdminDashboard
        onExitAdmin={() => {
          setIsAdminView(false);
          if (isAdminUrl()) {
            window.history.replaceState({}, '', '/');
          }
        }}
        onDataMutated={fetchBootstrap}
      />
    );
  }

  if (bootstrapError) {
    return <main className="p-8 text-center" role="alert">
      <p>{lang === 'ta' ? 'இணைய இணைப்பை சரிபார்க்கவும்.' : 'Please check your connection.'}</p>
      <button type="button" onClick={fetchBootstrap}>{lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}</button>
    </main>;
  }
  if (loading || !data) {
    return (
      <div className="relative min-h-screen bg-[#FFF8EB] flex flex-col items-center justify-center p-6">
        <div className="absolute inset-0 pointer-events-none">
          <KolamPattern patternType="pulli" opacity={0.07} size={88} />
        </div>
        <div className="relative z-10 flex flex-col items-center gap-4 text-center">
          <OfficialLogo heightClass="h-16" withFrame />
          <p className="text-sm font-medium text-[#792509]">
            {lang === 'ta' ? 'பானகம் கஃபே தயாராகிறது...' : 'Preparing Paanagam Café...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF8EB] text-[#302019]">
      <OfflineIndicator lang={lang} />

      {data.settings.maintenanceMode && (
        <div className="bg-amber-900 text-[#FFF8EB] px-4 py-2 text-center text-xs font-medium">
          {lang === 'ta'
            ? data.settings.maintenanceMessageTa
            : data.settings.maintenanceMessageEn}
        </div>
      )}

      {!data.settings.maintenanceMode && data.settings.temporaryClosure && (
        <div className="bg-[#792509] text-[#FFF8EB] px-4 py-2 text-center text-xs font-medium">
          {(lang === 'ta'
            ? data.settings.temporaryClosureNoteTa
            : data.settings.temporaryClosureNoteEn) ||
            (lang === 'ta'
              ? 'கடை தற்காலிகமாக மூடப்பட்டுள்ளது.'
              : 'Paanagam Café is temporarily closed.')}
        </div>
      )}

      <Navbar
        lang={lang}
        onToggleLang={handleToggleLang}
        cartCount={totalCartItems}
        onOpenCart={() => setCartOpen(true)}
        onOpenChat={() => setChatOpen(true)}
        onNavigateSection={handleNavigateSection}
        onOpenAdmin={openAdmin}
        showMobileBottomNav={data.settings.mobileBottomNavEnabled !== false}
        chatbotEnabled={data.settings.geminiChatbotEnabled !== false}
      />

      <main>
        <HeroAndStory
          lang={lang}
          settings={data.settings}
          onJumpToMenu={() => handleNavigateSection('menu')}
          onOpenCart={() => setCartOpen(true)}
        />

        <MenuAndOffers
          lang={lang}
          menu={data.menu}
          offers={data.offers}
          posStatus={data.systemMeta.posStatus}
          lastUpdatedAt={data.systemMeta.lastMenuUpdatedAt}
          onAddToCart={handleAddToCart}
          onApplyCouponToCart={handleApplyCouponToCart}
        />

        <section id="faq" aria-labelledby="faq-heading" className="max-w-4xl mx-auto px-6 py-12 space-y-4">
          <h2 id="faq-heading" className="text-2xl font-semibold">{lang === 'ta' ? 'அடிக்கடி கேட்கப்படும் கேள்விகள்' : 'Frequently asked questions'}</h2>
          {[
            [lang === 'ta' ? 'கஃபே எங்கே உள்ளது?' : 'Where is the café?', lang === 'ta' ? data.settings.addressTa : data.settings.addressEn],
            [lang === 'ta' ? 'திறந்திருக்கும் நேரம் என்ன?' : 'What are the opening hours?', data.settings.operatingHoursOpen + ' – ' + data.settings.operatingHoursClose],
            [lang === 'ta' ? 'எப்படி தொடர்பு கொள்வது?' : 'How can I contact the café?', data.settings.phone],
          ].map(([question, answer]) => <details key={question} className="border-b border-[#792509]/20 py-3"><summary className="cursor-pointer font-medium">{question}</summary><p className="mt-2">{answer}</p></details>)}
        </section>
        <CommunitySections
          lang={lang}
          settings={data.settings}
          gallery={data.gallery}
          stories={data.stories}
          events={data.events}
          reviews={data.reviews}
          onReviewSubmitted={(rev) =>
            setData((prev) => (prev ? { ...prev, reviews: [rev, ...prev.reviews] } : prev))
          }
          onApplyCoupon={handleApplyCouponToCart}
        />
      </main>

      <Footer
        lang={lang}
        settings={data.settings}
        onOpenAdmin={openAdmin}
        cookieConsent={cookieConsentChoice === 'granted'}
        onUpdateCookieConsent={handleUpdateCookieConsent}
      />

      {/* Subtle Consent-Gated Analytics Banner (Desktop bottom-left so mobile sticky stays <=15%) */}
      {showConsentPrompt && cookieConsentChoice === null && (
        <aside
          aria-label="Privacy and analytics preferences"
          className="hidden md:block fixed bottom-6 left-6 z-40 max-w-sm rounded-2xl border border-[#792509]/25 bg-white/95 backdrop-blur-md p-4 shadow-xl space-y-2.5"
        >
          <p className="text-xs text-[#302019]/85 leading-relaxed">
            {lang === 'ta'
              ? 'மெனு அனுபவத்தை மேம்படுத்த விருப்பப் பகுப்பாய்வு குக்கீகளைப் பயன்படுத்தலாமா? அத்தியாவசிய ஆர்டர் சேமிப்பு எப்போதும் செயல்படும்.'
              : 'Allow optional anonymous analytics to help us improve our Valayapatty café menu? Essential cart & PWA storage stays active.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleUpdateCookieConsent(true)}
              className="rounded-lg bg-[#C3440C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#792509]"
            >
              {lang === 'ta' ? 'அனுமதி' : 'Allow'}
            </button>
            <button
              type="button"
              onClick={() => handleUpdateCookieConsent(false)}
              className="rounded-lg border border-[#792509]/20 px-3 py-1.5 text-xs font-medium text-[#792509] hover:bg-[#FDF2DE]"
            >
              {lang === 'ta' ? 'அத்தியாவசியம் மட்டும்' : 'Essential Only'}
            </button>
          </div>
        </aside>
      )}

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        lang={lang}
        cart={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        initialCouponCode={couponForCart}
        orderTypesEnabled={data.settings.orderTypesEnabled || ['takeaway_pickup']}
        collectionSlots={data.settings.collectionSlots}
        minOrderInr={data.settings.minOrderInr}
        onlineOrderingEnabled={data.settings.onlineOrderingEnabled !== false}
        temporaryClosure={Boolean(data.settings.temporaryClosure)}
        maintenanceMode={Boolean(data.settings.maintenanceMode)}
        temporaryClosureNoteTa={data.settings.temporaryClosureNoteTa}
        temporaryClosureNoteEn={data.settings.temporaryClosureNoteEn}
      />

      {data.settings.geminiChatbotEnabled !== false && (
        <ChatbotDrawer
          isOpen={chatOpen}
          onClose={() => setChatOpen(false)}
          lang={lang}
        />
      )}
    </div>
  );
}
