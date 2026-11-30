import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Lang, SiteSettings } from '../types';
import { OfficialLogo } from './OfficialLogo';

export type FooterLegalTab =
  | 'privacy'
  | 'terms'
  | 'cancellation'
  | 'cookies'
  | 'data_request';

interface FooterProps {
  lang: Lang;
  settings: SiteSettings;
  onSelectLegalTab: (tab: FooterLegalTab) => void;
  onOpenAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  lang,
  settings,
  onSelectLegalTab,
  onOpenAdmin,
}) => {
  return (
    <footer className="relative border-t border-[#792509]/20 bg-[#302019] text-[#FFF8EB] pt-12 pb-24 md:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <OfficialLogo heightClass="h-12" withFrame />
            <p className="text-xs text-[#FFF8EB]/75 max-w-md">
              {lang === 'ta' ? settings.addressTa : settings.addressEn} · {settings.phone}
            </p>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-[#FFF8EB]/80">
            <button
              type="button"
              onClick={() => onSelectLegalTab('privacy')}
              className="hover:text-white underline-offset-2 hover:underline"
            >
              {lang === 'ta' ? 'தனியுரிமைக் கொள்கை' : 'Privacy Policy'}
            </button>
            <button
              type="button"
              onClick={() => onSelectLegalTab('terms')}
              className="hover:text-white underline-offset-2 hover:underline"
            >
              {lang === 'ta' ? 'விதிமுறைகள்' : 'Terms'}
            </button>
            <button
              type="button"
              onClick={() => onSelectLegalTab('cancellation')}
              className="hover:text-white underline-offset-2 hover:underline"
            >
              {lang === 'ta' ? 'ரத்து கொள்கை' : 'Cancellation Policy'}
            </button>
            <button
              type="button"
              onClick={() => onSelectLegalTab('cookies')}
              className="hover:text-white underline-offset-2 hover:underline"
            >
              {lang === 'ta' ? 'குக்கீ விருப்பங்கள்' : 'Cookie Preferences'}
            </button>
            <button
              type="button"
              onClick={() => onSelectLegalTab('data_request')}
              className="hover:text-white underline-offset-2 hover:underline"
            >
              {lang === 'ta' ? 'தரவு நீக்கம் / பதிவிறக்கம்' : 'Data Rights'}
            </button>
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#FFF8EB]/60">
          <span>© 2026 Paanagam Café (பானகம் — காபியும் கதையும்), Valayapatty, Namakkal.</span>
          <div className="flex flex-wrap items-center gap-4">
            <span>Official Meta WhatsApp Cloud API · +91 7871797171</span>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onOpenAdmin();
              }}
              className="inline-flex items-center gap-1 text-[11px] text-[#FFF8EB]/50 hover:text-[#FFF8EB]/90 transition-colors underline-offset-2 hover:underline"
            >
              <ShieldCheck className="w-3 h-3" />
              <span>நிர்வாக உள்நுழைவு / Admin Login</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
