import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCheck,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import type {
  WhatsAppConversation,
  WhatsAppMessageItem,
  WhatsAppTemplate,
} from '../types';

interface AdminWhatsAppInboxProps {
  token: string;
  onRefreshGlobal?: () => Promise<void>;
}

export const AdminWhatsAppInbox: React.FC<AdminWhatsAppInboxProps> = ({
  token,
  onRefreshGlobal,
}) => {
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [messages, setMessages] = useState<WhatsAppMessageItem[]>([]);
  const [search, setSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyLang, setReplyLang] = useState<'ta' | 'en'>('ta');
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');

  const loadInbox = useCallback(async () => {
    const res = await fetch('/api/admin/whatsapp/inbox', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      conversations: WhatsAppConversation[];
      templates: WhatsAppTemplate[];
    };
    setConversations(data.conversations || []);
    setTemplates(data.templates || []);
  }, [token]);

  const loadMessages = useCallback(
    async (phone: string) => {
      const res = await fetch(`/api/admin/whatsapp/inbox/${encodeURIComponent(phone)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { messages: WhatsAppMessageItem[] };
      setMessages(data.messages || []);
      await loadInbox();
    },
    [token, loadInbox],
  );

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (selectedPhone) {
      loadMessages(selectedPhone);
    }
  }, [selectedPhone, loadMessages]);

  const activeConv = conversations.find((c) => c.phone === selectedPhone) || null;

  const isWithin24h = Boolean(
    activeConv?.lastInboundAt &&
      Date.now() - new Date(activeConv.lastInboundAt).getTime() <= 24 * 60 * 60 * 1000,
  );

  const toggleConvSetting = async (patch: {
    aiAssistEnabled?: boolean;
    humanTakeover?: boolean;
  }) => {
    if (!activeConv) return;
    setNotice('');
    const res = await fetch(`/api/admin/whatsapp/inbox/${encodeURIComponent(activeConv.phone)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      setNotice(err.error || 'Permission denied');
      return;
    }
    await loadInbox();
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !replyText.trim()) return;
    setSending(true);
    setNotice('');
    try {
      const tpl = templates.find((t) => t.name === selectedTemplate);
      const category = tpl
        ? tpl.category === 'MARKETING'
          ? 'marketing'
          : 'utility'
        : 'service';
      const res = await fetch(
        `/api/admin/whatsapp/inbox/${encodeURIComponent(activeConv.phone)}/reply`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            text: replyText.trim(),
            templateName: selectedTemplate || undefined,
            templateLanguage: replyLang,
            category,
          }),
        },
      );
      const data = (await res.json()) as { error?: string; status?: string };
      if (!res.ok) {
        setNotice(data.error || 'Unable to send WhatsApp reply.');
      } else {
        setReplyText('');
        setSelectedTemplate('');
        setNotice(`Message status: ${data.status || 'queued'}`);
        await loadMessages(activeConv.phone);
        if (onRefreshGlobal) await onRefreshGlobal();
      }
    } finally {
      setSending(false);
    }
  };

  const filteredConvs = conversations.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.phone.includes(q) ||
      c.customerName.toLowerCase().includes(q) ||
      (c.linkedOrderRef || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#792509]">
            Unified WhatsApp Cloud API Inbox
          </h2>
          <p className="text-xs text-[#302019]/75">
            Direct Meta Cloud API (+91 7871797171) conversations. AI auto-reply defaults OFF; admins review or toggle per thread.
          </p>
        </div>
        <button
          type="button"
          onClick={loadInbox}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#792509]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#792509] hover:bg-[#FDF2DE]"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Threads
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#792509]/25 bg-[#FDF2DE] px-4 py-2.5 text-xs font-medium text-[#792509]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
        {/* Left Conversation List */}
        <div className="lg:col-span-4 rounded-2xl border border-[#792509]/15 bg-white flex flex-col overflow-hidden">
          <div className="p-3 border-b border-[#792509]/10">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search phone, name, or order ref..."
              className="w-full rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-3 py-2 text-xs"
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#792509]/10">
            {filteredConvs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#302019]/60 space-y-2">
                <MessageSquare className="w-8 h-8 mx-auto text-[#792509]/30" />
                <p>No WhatsApp Cloud API conversations yet.</p>
                <p className="text-[11px]">
                  Inbound customer webhooks and outbound inbox messages appear here.
                </p>
              </div>
            ) : (
              filteredConvs.map((c) => {
                const selected = c.phone === selectedPhone;
                return (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => setSelectedPhone(c.phone)}
                    className={`w-full text-left p-3.5 transition-colors space-y-1 ${
                      selected ? 'bg-[#FDF2DE]' : 'hover:bg-[#FFF8EB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#792509] truncate">
                        {c.customerName || `+${c.phone}`}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {c.unreadCount > 0 && (
                          <span className="rounded-md bg-[#C3440C] px-1.5 py-0.5 text-[10px] font-mono font-bold text-white tabular-nums">
                            {c.unreadCount}
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-[#302019]/55">
                          {new Date(c.lastMessageAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] font-mono text-[#302019]/70">+{c.phone}</p>
                    <p className="text-xs text-[#302019]/80 truncate">{c.lastMessagePreview}</p>
                    <div className="flex items-center gap-2 text-[10px] font-mono text-[#792509]/75">
                      {c.linkedOrderRef && <span>Order: {c.linkedOrderRef}</span>}
                      <span>· AI: {c.aiAssistEnabled ? 'ON' : 'OFF'}</span>
                      {c.humanTakeover && <span>· HUMAN</span>}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Conversation Detail & Composer */}
        <div className="lg:col-span-8 rounded-2xl border border-[#792509]/15 bg-white flex flex-col overflow-hidden">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-xs text-[#302019]/65 space-y-2">
              <MessageSquare className="w-10 h-10 text-[#792509]/30" />
              <p className="font-semibold text-[#792509]">Select a conversation thread</p>
              <p>
                View customer order history, bilingual Tamil & English Gemini reply suggestions, and send approved WhatsApp Cloud API messages.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="border-b border-[#792509]/15 bg-[#FDF2DE]/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#792509]">
                      {activeConv.customerName || 'WhatsApp Guest'} ·{' '}
                      <span className="font-mono">+{activeConv.phone}</span>
                    </h3>
                    <p className="text-[11px] text-[#302019]/75">
                      Consent:{' '}
                      <strong>{activeConv.consentGranted ? 'Opted In' : 'Opted Out'}</strong> ·{' '}
                      24h Service Window:{' '}
                      <strong className={isWithin24h ? 'text-emerald-700' : 'text-amber-800'}>
                        {isWithin24h ? 'Open (Free Reply)' : 'Closed (Template Required)'}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        toggleConvSetting({ aiAssistEnabled: !activeConv.aiAssistEnabled })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        activeConv.aiAssistEnabled
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-[#792509]/25 bg-white text-[#302019]/80'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>AI Auto-Reply: {activeConv.aiAssistEnabled ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        toggleConvSetting({ humanTakeover: !activeConv.humanTakeover })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        activeConv.humanTakeover
                          ? 'border-[#C3440C] bg-[#C3440C] text-white'
                          : 'border-[#792509]/25 bg-white text-[#792509]'
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Human Takeover: {activeConv.humanTakeover ? 'ACTIVE' : 'OFF'}</span>
                    </button>
                  </div>
                </div>

                {/* Linked POS Orders */}
                {activeConv.associatedOrders && activeConv.associatedOrders.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {activeConv.associatedOrders.map((o) => (
                      <div
                        key={o.orderRef}
                        className="rounded-lg border border-[#792509]/15 bg-white px-2.5 py-1 font-mono"
                      >
                        <span className="font-bold text-[#792509]">{o.orderRef}</span> ·{' '}
                        <span className="uppercase text-[#C3440C]">{o.status}</span> · ₹{o.totalInr}{' '}
                        · {o.pickupTime}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Message History */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FFF8EB]/50 max-h-[340px]">
                {messages.map((m) => {
                  const isOut = m.direction === 'outbound';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs space-y-1.5 border ${
                          isOut
                            ? 'bg-[#792509] text-white border-[#792509]'
                            : 'bg-white text-[#302019] border-[#792509]/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 text-[10px] opacity-75 font-mono">
                          <span>
                            {isOut ? `Outbound (${m.senderActor || 'Cloud API'})` : 'Customer'} ·{' '}
                            {m.messageType}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            {isOut && <CheckCheck className="w-3 h-3" />}
                            {m.status}
                          </span>
                        </div>

                        <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>

                        {!isOut && (m.geminiIntent || m.sentiment) && (
                          <p className="text-[10px] font-mono text-[#C3440C]">
                            Gemini: {m.geminiIntent} · Sentiment: {m.sentiment} · Lang:{' '}
                            {(m.detectedLanguage || 'ta').toUpperCase()}
                          </p>
                        )}
                      </div>

                      {/* Bilingual AI Suggested Replies for Admin Review */}
                      {!isOut && (m.aiSuggestedReplyTa || m.aiSuggestedReplyEn) && (
                        <div className="mt-1.5 max-w-[85%] rounded-xl border border-[#792509]/20 bg-[#FDF2DE] p-2.5 text-[11px] space-y-1.5">
                          <p className="font-semibold text-[#792509]">
                            Gemini Suggested Replies (Click to load in composer):
                          </p>
                          {m.aiSuggestedReplyTa && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyText(m.aiSuggestedReplyTa || '');
                                setReplyLang('ta');
                              }}
                              className="block w-full text-left rounded-lg bg-white p-2 hover:bg-[#FFF8EB] border border-[#792509]/15"
                            >
                              <strong className="text-[#C3440C]">TA:</strong> {m.aiSuggestedReplyTa}
                            </button>
                          )}
                          {m.aiSuggestedReplyEn && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyText(m.aiSuggestedReplyEn || '');
                                setReplyLang('en');
                              }}
                              className="block w-full text-left rounded-lg bg-white p-2 hover:bg-[#FFF8EB] border border-[#792509]/15"
                            >
                              <strong className="text-[#C3440C]">EN:</strong> {m.aiSuggestedReplyEn}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Composer */}
              <form onSubmit={handleSendReply} className="border-t border-[#792509]/15 bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={selectedTemplate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedTemplate(val);
                      const found = templates.find((t) => t.name === val);
                      if (found && !replyText.trim()) {
                        setReplyText(
                          replyLang === 'ta'
                            ? `பானகம் கஃபே அறிவிப்பு (${found.purpose})`
                            : `Paanagam Café update: ${found.purpose}`,
                        );
                      }
                    }}
                    className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Free-form Service Reply (within 24h window)</option>
                    {templates.map((t) => (
                      <option key={t.name} value={t.name}>
                        Template: {t.name} ({t.category})
                      </option>
                    ))}
                  </select>

                  <select
                    value={replyLang}
                    onChange={(e) => setReplyLang(e.target.value as 'ta' | 'en')}
                    className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] px-2.5 py-1.5 text-xs"
                  >
                    <option value="ta">தமிழ் (ta)</option>
                    <option value="en">English (en)</option>
                  </select>

                  {!isWithin24h && !selectedTemplate && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-800">
                      <ShieldAlert className="w-3.5 h-3.5" /> Select an approved template outside 24h window
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      replyLang === 'ta'
                        ? 'வாடிக்கையாளருக்கு தமிழ் அல்லது ஆங்கிலத்தில் பதில் எழுதுங்கள்...'
                        : 'Write a manual WhatsApp Cloud API reply...'
                    }
                    className="flex-1 rounded-xl border border-[#792509]/25 bg-[#FFF8EB] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C3440C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#792509] disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sending ? 'Sending...' : 'Send'}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
