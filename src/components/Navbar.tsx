import React, { useState } from 'react';
import {
  ChevronDown,
  Home,
  MapPin,
  Menu as MenuIcon,
  MessageSquare,
  ShoppingBag,
  Tag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { Lang } from '../types';
import { OfficialLogo } from './OfficialLogo';

interface NavbarProps {
  lang: Lang;
  onToggleLang: () => void;
  cartCount: number;
  onOpenCart: () => void;
  onOpenChat: () => void;
  onNavigateSection: (sectionId: string) => void;
  onOpenAdmin: () => void;
  showMobileBottomNav?: boolean;
  chatbotEnabled?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  lang,
  onToggleLang,
  cartCount,
  onOpenCart,
  onOpenChat,
  onNavigateSection,
  showMobileBottomNav = true,
  chatbotEnabled = true,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const primaryLinks = [
    { id: 'home', ta: 'முகப்பு', en: 'Home' },
    { id: 'story', ta: 'எங்கள் கதை', en: 'Our Story' },
    { id: 'menu', ta: 'மெனு', en: 'Menu' },
    { id: 'offers', ta: 'சலுகைகள்', en: 'Offers' },
    { id: 'contact', ta: 'தொடர்பு', en: 'Contact' },
  ];

  const secondaryLinks = [
    { id: 'gallery', ta: 'புகைப்படங்கள்', en: 'Gallery' },
    { id: 'reviews', ta: 'மதிப்புரைகள்', en: 'Reviews' },
    { id: 'stories', ta: 'காபியும் கதையும்', en: 'Coffee & Stories' },
    { id: 'events', ta: 'நிகழ்வுகள்', en: 'Events' },
  ];

  const handleNav = (id: string) => {
    setMoreOpen(false);
    setMobileDrawerOpen(false);
    onNavigateSection(id);
  };

  return (
    <>
      {/* Desktop & Mobile Top Header (3-zone contract, <=56px mobile height) */}
      <header className="sticky top-0 z-40 border-b border-[#792509]/15 bg-[#FFF8EB]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 md:h-16 max-w-7xl items-center justify-between gap-4 md:gap-8 px-4 sm:px-6">
          {/* Zone 1: Official Paanagam Logo */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex items-center shrink-0 focus-visible:outline-2 focus-visible:outline-[#C3440C] rounded-lg"
            aria-label="Paanagam Café Home"
          >
            <OfficialLogo heightClass="h-9 md:h-11" />
          </button>

          {/* Zone 2: Concise Single-Line Desktop Links + Explore Dropdown */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#302019]/85"
          >
            {primaryLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => handleNav(link.id)}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#C3440C] hover:text-[#792509] transition-colors"
              >
                {lang === 'ta' ? link.ta : link.en}
              </button>
            ))}

            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#C3440C] hover:text-[#792509] transition-colors"
                aria-expanded={moreOpen}
              >
                <span>{lang === 'ta' ? 'மேலும்' : 'More'}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {moreOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-[#792509]/15 bg-[#FFF8EB] p-1.5 shadow-lg">
                  {secondaryLinks.map((link) => (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => handleNav(link.id)}
                      className="w-full text-left px-3 py-2 rounded-lg text-sm text-[#302019] hover:bg-[#FDF2DE] hover:text-[#792509] transition-colors whitespace-nowrap"
                    >
                      {lang === 'ta' ? link.ta : link.en}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Zone 3: Language Toggle + Primary Order Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center justify-center rounded-lg border border-[#792509]/25 px-3 py-1.5 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              aria-label="Switch Website Language"
            >
              {lang === 'ta' ? 'தமிழ் / EN' : 'EN / தமிழ்'}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#792509] transition-colors whitespace-nowrap shrink-0 min-h-[36px] tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {lang === 'ta' ? 'ஆர்டர்' : 'Order'}
                {cartCount > 0 ? ` (${cartCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen((v) => !v)}
              className="lg:hidden inline-flex items-center justify-center rounded-lg border border-[#792509]/20 p-2 text-[#792509] min-h-[40px] min-w-[40px]"
              aria-label="Open navigation menu"
            >
              {mobileDrawerOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Full-Section Drawer */}
        {mobileDrawerOpen && (
          <div className="lg:hidden border-t border-[#792509]/15 bg-[#FFF8EB] px-4 py-4 space-y-1">
            {[...primaryLinks, ...secondaryLinks].map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => handleNav(link.id)}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#302019] hover:bg-[#FDF2DE] hover:text-[#792509]"
              >
                {lang === 'ta' ? link.ta : link.en}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Mobile Bottom Thumb-Zone Navigation (5 tabs, <= 64px height) */}
      {showMobileBottomNav && (
        <nav
          aria-label="Mobile Bottom Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[#792509]/20 bg-[#FFF8EB]/95 backdrop-blur-md grid grid-cols-5 items-center"
        >
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex flex-col items-center justify-center min-h-[44px] text-[#302019]/80 hover:text-[#C3440C]"
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">
              {lang === 'ta' ? 'முகப்பு' : 'Home'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('menu')}
            className="flex flex-col items-center justify-center min-h-[44px] text-[#302019]/80 hover:text-[#C3440C]"
          >
            <UtensilsCrossed className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">
              {lang === 'ta' ? 'மெனு' : 'Menu'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('offers')}
            className="flex flex-col items-center justify-center min-h-[44px] text-[#302019]/80 hover:text-[#C3440C]"
          >
            <Tag className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">
              {lang === 'ta' ? 'சலுகை' : 'Offers'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="relative flex flex-col items-center justify-center min-h-[44px] text-[#C3440C]"
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap tabular-nums">
              {lang === 'ta' ? 'ஆர்டர்' : 'Order'}
              {cartCount > 0 ? ` (${cartCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('contact')}
            className="flex flex-col items-center justify-center min-h-[44px] text-[#302019]/80 hover:text-[#C3440C]"
          >
            <MapPin className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5 whitespace-nowrap">
              {lang === 'ta' ? 'இடம்' : 'Location'}
            </span>
          </button>
        </nav>
      )}

      {/* Accessible Floating Paanagam Nanban Assistant Button */}
      {chatbotEnabled && (
        <button
          type="button"
          onClick={onOpenChat}
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-[#792509] px-4 py-3 text-xs font-semibold text-[#FFF8EB] shadow-lg hover:bg-[#C3440C] transition-colors min-h-[44px]"
          aria-label={lang === 'ta' ? 'பானகம் நண்பன் உதவி' : 'Ask Paanagam Nanban'}
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">
            {lang === 'ta' ? 'பானகம் நண்பன்' : 'Paanagam Nanban'}
          </span>
        </button>
      )}
    </>
  );
};
