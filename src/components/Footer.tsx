import React, { useState } from 'react';
import {
  Facebook,
  Instagram,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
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
  onOpenAdmin: () => void;
  cookieConsent: boolean;
  onUpdateCookieConsent: (val: boolean) => void;
}

export const Footer: React.FC<FooterProps> = ({
  lang,
  settings,
  onOpenAdmin,
  cookieConsent,
  onUpdateCookieConsent,
}) => {
  const [legalTab, setLegalTab] = useState<null | FooterLegalTab>(null);
  const [reqType, setReqType] = useState<'export' | 'deletion'>('deletion');
  const [reqPhone, setReqPhone] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqDone, setReqDone] = useState('');

  const handleDataRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/privacy/data-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: reqType,
        customerPhone: reqPhone,
        customerEmail: reqEmail,
      }),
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

  const phoneHref = `tel:${settings.phone.replace(/\s+/g, '')}`;

  return (
    <>
      <footer className="relative border-t border-[#792509]/20 bg-[#302019] text-[#FFF8EB] pt-12 pb-24 md:pb-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-8">
            {/* Brand & Address */}
            <div className="space-y-2.5">
              <OfficialLogo heightClass="h-12" withFrame />
              <p className="text-xs text-[#FFF8EB]/75 max-w-md leading-relaxed">
                {lang === 'ta' ? settings.addressTa : settings.addressEn} · {settings.phone}
              </p>
            </div>

            {/* Social Links & Legal Policies */}
            <div className="flex flex-col sm:flex-row sm:items-start gap-8">
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FFF8EB]/55">
                  {lang === 'ta' ? 'இணைந்திருங்கள்' : 'Connect'}
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href="https://instagram.com/paanagamcafe"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[#FFF8EB]/85 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <Instagram className="w-3.5 h-3.5 text-[#E58A54]" />
                    <span>Instagram</span>
                  </a>
                  <a
                    href="https://facebook.com/paanagamcafe"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[#FFF8EB]/85 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <Facebook className="w-3.5 h-3.5 text-[#E58A54]" />
                    <span>Facebook</span>
                  </a>
                  {settings.googleMapsUrl && (
                    <a
                      href={settings.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Google Maps"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[#FFF8EB]/85 hover:bg-white/10 hover:text-white transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#E58A54]" />
                      <span>{lang === 'ta' ? 'வரைபடம்' : 'Maps'}</span>
                    </a>
                  )}
                  <a
                    href={phoneHref}
                    aria-label="Call Paanagam Café"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[#FFF8EB]/85 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#E58A54]" />
                    <span>{lang === 'ta' ? 'அழைக்க' : 'Call'}</span>
                  </a>
                  {settings.businessEmail && (
                    <a
                      href={`mailto:${settings.businessEmail}`}
                      aria-label="Email Paanagam Café"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[#FFF8EB]/85 hover:bg-white/10 hover:text-white transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#E58A54]" />
                      <span>{lang === 'ta' ? 'மின்னஞ்சல்' : 'Email'}</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FFF8EB]/55">
                  {lang === 'ta' ? 'கொள்கைகள்' : 'Policies'}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#FFF8EB]/80">
                  <button
                    type="button"
                    onClick={() => setLegalTab('privacy')}
                    className="hover:text-white underline-offset-2 hover:underline"
                  >
                    {lang === 'ta' ? 'தனியுரிமைக் கொள்கை' : 'Privacy Policy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalTab('terms')}
                    className="hover:text-white underline-offset-2 hover:underline"
                  >
                    {lang === 'ta' ? 'விதிமுறைகள்' : 'Terms'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalTab('cancellation')}
                    className="hover:text-white underline-offset-2 hover:underline"
                  >
                    {lang === 'ta' ? 'ரத்து கொள்கை' : 'Cancellation Policy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalTab('cookies')}
                    className="hover:text-white underline-offset-2 hover:underline"
                  >
                    {lang === 'ta' ? 'குக்கீ விருப்பங்கள்' : 'Cookie Preferences'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalTab('data_request')}
                    className="hover:text-white underline-offset-2 hover:underline"
                  >
                    {lang === 'ta' ? 'தரவு நீக்கம் / பதிவிறக்கம்' : 'Data Rights'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Copyright & Discreet Admin Login */}
          <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#FFF8EB]/60">
            <span>© 2026 Paanagam Café (பானகம் — காபியும் கதையும்), Valayapatty, Namakkal.</span>
            <div className="flex flex-wrap items-center gap-4">
              <span>Official Meta WhatsApp Cloud API · {settings.phone}</span>
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenAdmin();
                }}
                className="inline-flex items-center gap-1 text-[11px] text-[#FFF8EB]/50 hover:text-[#FFF8EB]/90 transition-colors underline-offset-2 hover:underline"
              >
                <ShieldCheck className="w-3 h-3" />
                <span>Admin Login / நிர்வாக உள்நுழைவு</span>
              </a>
            </div>
          </div>
        </div>
      </footer>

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
              <button type="button" onClick={() => setLegalTab(null)} className="p-1.5" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {legalTab === 'privacy' && (
              <p className="text-sm leading-relaxed">
                {lang === 'ta' ? settings.privacyPolicyTa : settings.privacyPolicyEn}
              </p>
            )}
            {legalTab === 'terms' && (
              <p className="text-sm leading-relaxed">
                {lang === 'ta' ? settings.termsTa : settings.termsEn}
              </p>
            )}
            {legalTab === 'cancellation' && (
              <p className="text-sm leading-relaxed">
                {lang === 'ta' ? settings.cancellationPolicyTa : settings.cancellationPolicyEn}
              </p>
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
