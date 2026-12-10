import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  Bot,
  Loader2,
  Maximize2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  User,
  X
} from "lucide-react";
import { useAssistant } from "../../context/AssistantContext";
import { toPersianDigits } from "../../lib/format";
import { useRouter } from "../../lib/router";
import Link from "../common/Link";

export default function FloatingAssistantWidget() {
  const { pathname } = useRouter();
  const {
    assistantName,
    greeting,
    quickReplies,
    aiEnabled,
    messages,
    sending,
    error,
    lastFailedText,
    drawerOpen,
    setDrawerOpen,
    sendMessage,
    retryLastMessage,
    resetConversation
  } = useAssistant();

  const [draft, setDraft] = useState<string>("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (drawerOpen) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [drawerOpen, messages.length, sending]);

  // Hide widget on dedicated assistant page, patient portal, or admin panel
  if (
    !aiEnabled ||
    pathname === "/assistant" ||
    pathname === "/portal" ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  ) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setDraft("");
    const ok = await sendMessage(trimmed);
    if (!ok) setDraft(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!sending && draft.trim()) {
        const trimmed = draft.trim();
        setDraft("");
        void sendMessage(trimmed).then((ok) => {
          if (!ok) setDraft(trimmed);
        });
      }
    }
  };

  return (
    <>
      {drawerOpen ? (
        <section
          aria-label={assistantName}
          className="fixed bottom-20 left-4 sm:left-5 z-50 w-[min(92vw,390px)] h-[min(75vh,520px)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="px-4 py-3 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-teal-600/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">{assistantName}</h2>
                <p className="text-[11px] text-slate-300 truncate">راهنمای اولیه خدمات و نوبت‌دهی</p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                to="/assistant"
                onClick={() => setDrawerOpen(false)}
                aria-label="باز کردن صفحه کامل دستیار هوشمند"
                title="صفحه کامل"
                className="h-8 w-8 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={resetConversation}
                disabled={sending || messages.length === 0}
                aria-label="شروع گفتگوی جدید"
                title="گفتگوی جدید"
                className="h-8 w-8 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center transition-colors"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="بستن پنجره دستیار"
                className="h-8 w-8 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Disclaimer strip */}
          <div className="px-3.5 py-2 bg-amber-50/90 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/50 text-[11px] text-amber-900 dark:text-amber-200 shrink-0">
            پاسخ‌ها جنبه راهنمایی اولیه دارند و جایگزین معاینه دندانپزشک نیستند.
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 bg-slate-50/50 dark:bg-[#0b111c]/50">
            <div className="flex items-start gap-2.5">
              <div className="h-7 w-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
                <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                {toPersianDigits(greeting)}
              </div>
            </div>

            {messages.length === 0 ? (
              <div className="flex flex-wrap gap-1.5 pr-9">
                {quickReplies.slice(0, 4).map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(q)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 hover:text-teal-700 dark:hover:text-teal-300 transition-colors text-right"
                  >
                    {toPersianDigits(q)}
                  </button>
                ))}
              </div>
            ) : null}

            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}
                >
                  <div
                    className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border ${
                      isUser
                        ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                        : "bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300"
                    }`}
                  >
                    {isUser ? (
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line ${
                      isUser
                        ? "rounded-tl-sm bg-teal-600 text-white"
                        : "rounded-tr-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-800 dark:text-slate-100"
                    }`}
                  >
                    {toPersianDigits(msg.text)}
                  </div>
                </div>
              );
            })}

            {sending ? (
              <div className="flex items-start gap-2.5">
                <div className="h-7 w-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div className="rounded-2xl rounded-tr-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] px-3.5 py-2.5 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" aria-hidden="true" />
                  <span>در حال نگارش پاسخ...</span>
                </div>
              </div>
            ) : null}

            {error ? (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 space-y-2">
                <p>{error}</p>
                {lastFailedText ? (
                  <button
                    type="button"
                    onClick={() => void retryLastMessage()}
                    disabled={sending}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>تلاش مجدد</span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <div ref={endRef} />
          </div>

          {/* Drawer Footer Link + Input */}
          <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-3 space-y-2 shrink-0">
            <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
              <label htmlFor="floating-assistant-input" className="sr-only">
                پیام به دستیار هوشمند
              </label>
              <input
                id="floating-assistant-input"
                type="text"
                maxLength={800}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sending}
                placeholder="سوال خود را بپرسید..."
                className="flex-1 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || draft.trim().length === 0}
                aria-label="ارسال پیام"
                className="h-10 w-10 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white dark:disabled:text-slate-500 flex items-center justify-center transition-colors shrink-0 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </form>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <Link
                to="/booking"
                onClick={() => setDrawerOpen(false)}
                className="hover:text-teal-700 dark:hover:text-teal-400 font-medium inline-flex items-center gap-1"
              >
                <span>رزرو نوبت</span>
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              </Link>
              <Link
                to="/assistant"
                onClick={() => setDrawerOpen(false)}
                className="hover:text-teal-700 dark:hover:text-teal-400 font-medium"
              >
                باز کردن صفحه کامل
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setDrawerOpen(!drawerOpen)}
        aria-expanded={drawerOpen}
        aria-label={drawerOpen ? "بستن دستیار هوشمند" : "باز کردن دستیار هوشمند"}
        className="fixed bottom-4 left-4 sm:bottom-5 sm:left-5 z-40 h-12 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 shadow-lg shadow-teal-950/20 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold transition-colors"
      >
        {drawerOpen ? (
          <X className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">دستیار هوشمند</span>
      </button>
    </>
  );
}
