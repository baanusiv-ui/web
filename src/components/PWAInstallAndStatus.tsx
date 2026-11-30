import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import type { Lang } from '../types';

export const PWAInstallButton: React.FC<{ lang: Lang }> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-1.5 text-xs font-medium text-[#792509] hover:bg-[#FDF2DE] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{lang === 'ta' ? 'ஆப் நிறுவுக' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-[#FFF8EB] px-3 py-1.5 text-xs font-medium text-[#792509] hover:bg-[#FDF2DE] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{lang === 'ta' ? 'iPhone-இல் சேர்க்க' : 'Add to iPhone'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#FFF8EB] p-6 border border-[#792509]/20 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-semibold text-[#792509]">
                  {lang === 'ta' ? 'iPhone / iPad முகப்புத் திரையில் சேர்க்க' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 text-[#302019]/70 hover:text-[#792509]"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-[#302019]/85 leading-relaxed">
                {lang === 'ta'
                  ? '1. Safari கீழ்ப் பட்டியில் உள்ள Share பொத்தானைத் தட்டவும்.\n2. கீழே சென்று "Add to Home Screen" என்பதைத் தேர்ந்தெடுக்கவும்.'
                  : '1. Tap the Share button in Safari toolbar.\n2. Scroll down and tap "Add to Home Screen".'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#C3440C] py-2.5 text-sm font-medium text-white hover:bg-[#792509] transition-colors"
              >
                {lang === 'ta' ? 'சரி' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{
  lang: Lang;
  lastUpdatedAt?: string | null;
  usingCachedData?: boolean;
}> = ({ lang, lastUpdatedAt, usingCachedData }) => {
  const isOnline = useOnlineStatus();
  if (isOnline && !usingCachedData) return null;

  const formattedTime = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: 'short',
      })
    : '';

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-[#792509]/25 bg-[#302019] px-3.5 py-2 text-xs font-medium text-[#FFF8EB] shadow-lg max-w-[calc(100vw-2rem)]"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#C3440C] shrink-0" />
      <span>
        {lang === 'ta'
          ? `ஆஃப்லைன் நிலை — சேமிக்கப்பட்ட மெனு காட்டப்படுகிறது${formattedTime ? ` (${formattedTime})` : ''}. ஆர்டர் உறுதிப்படுத்த இணையம் தேவை.`
          : `Offline Mode — Showing cached menu${formattedTime ? ` (updated ${formattedTime})` : ''}. Reconnect to submit live orders.`}
      </span>
    </div>
  );
};
