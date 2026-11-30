import React, { useState } from 'react';
import { Phone, Send, X } from 'lucide-react';
import type { Lang } from '../types';
import { OfficialKnotMark } from './OfficialLogo';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  mode?: 'gemini' | 'fallback';
}

interface ChatbotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Lang;
}

export const ChatbotDrawer: React.FC<ChatbotDrawerProps> = ({ isOpen, onClose, lang }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text:
        lang === 'ta'
          ? 'வணக்கம்! நான் பானகம் நண்பன். எங்கள் காபி, பானகம், தற்போதைய விலைகள், சலுகைகள் மற்றும் வளையப்பட்டி கடை நேரம் பற்றி எதுவும் கேளுங்கள்.'
          : 'Vanakkam! I am Paanagam Nanban. Ask me about our live menu prices, availability, approved offers, or our Valayapatty café hours and location.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const quickPrompts =
    lang === 'ta'
      ? [
          'பில்டர் காபி விலை என்ன?',
          'இன்றைய சலுகை கூப்பன்கள்?',
          'கடை எங்கே உள்ளது, நேரம் என்ன?',
        ]
      : [
          'Filter coffee & Paanagam price?',
          'Any active coupon offers?',
          'Where is Valayapatty café & hours?',
        ];

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: clean, language: lang }),
      });
      const data = (await res.json()) as { reply?: string; mode?: 'gemini' | 'fallback'; error?: string };
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            data.reply ||
            data.error ||
            (lang === 'ta'
              ? 'மன்னிக்கவும், இப்போது பதில் அளிக்க முடியவில்லை. +91 7871797171 எண்ணை அழைக்கவும்.'
              : 'Sorry, unable to respond right now. Please call +91 7871797171.'),
          mode: data.mode,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            lang === 'ta'
              ? 'இணையத் தொடர்பு துண்டிக்கப்பட்டுள்ளது. +91 7871797171 எண்ணைத் தொடர்பு கொள்ளவும்.'
              : 'Network unavailable. Please call +91 7871797171 for assistance.',
          mode: 'fallback',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-20 right-4 md:right-6 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[#792509]/25 bg-[#FFF8EB] shadow-2xl flex flex-col overflow-hidden max-h-[70vh]">
      {/* Header */}
      <div className="flex items-center justify-between bg-[#792509] px-4 py-3 text-[#FFF8EB]">
        <div className="flex items-center gap-2.5">
          <OfficialKnotMark className="w-7 h-7" />
          <div>
            <p className="text-sm font-semibold leading-tight">
              {lang === 'ta' ? 'பானகம் நண்பன்' : 'Paanagam Nanban'}
            </p>
            <p className="text-[11px] text-[#FFF8EB]/80">
              {lang === 'ta' ? 'நேரடி மெனு உதவியாளர்' : 'Grounded Café Assistant'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-white/10"
          aria-label="Close assistant"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FFF8EB]">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-line leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#C3440C] text-white rounded-br-xs'
                  : 'bg-white border border-[#792509]/15 text-[#302019] rounded-bl-xs'
              }`}
            >
              {m.text}
            </div>
            {m.role === 'assistant' && m.mode && (
              <span className="mt-1 text-[10px] text-[#302019]/50">
                {m.mode === 'gemini'
                  ? 'Gemini Live Grounded'
                  : lang === 'ta'
                    ? 'உள்ளூர் மெனு தேடல்'
                    : 'Local Menu Search'}
              </span>
            )}
          </div>
        ))}
        {loading && (
          <div className="text-xs text-[#792509]/70">
            {lang === 'ta' ? 'பதில் தயாராகிறது...' : 'Checking live menu...'}
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-1.5 overflow-x-auto px-3 py-2 border-t border-[#792509]/10 bg-[#FDF2DE]/70">
        {quickPrompts.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => sendMessage(q)}
            className="shrink-0 rounded-md border border-[#792509]/20 bg-white px-2.5 py-1 text-[11px] font-medium text-[#792509] hover:bg-[#FDF2DE]"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input + Direct Phone Escalation */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 border-t border-[#792509]/15 bg-white p-2.5"
      >
        <a
          href="tel:+917871797171"
          className="p-2 rounded-lg border border-[#792509]/20 text-[#792509] hover:bg-[#FDF2DE]"
          title="+91 7871797171"
        >
          <Phone className="w-4 h-4" />
        </a>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={lang === 'ta' ? 'கேள்வியைத் தட்டச்சு செய்யவும்...' : 'Ask about menu, prices, hours...'}
          className="flex-1 bg-transparent px-2 py-1.5 text-xs sm:text-sm outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-lg bg-[#C3440C] p-2 text-white hover:bg-[#792509] disabled:opacity-50"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
