import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Calendar,
  Loader2,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  User
} from "lucide-react";
import Link from "../components/common/Link";
import { useAssistant } from "../context/AssistantContext";
import { useClinic } from "../context/ClinicContext";
import { toPersianDigits } from "../lib/format";

interface SuggestedAction {
  label: string;
  to: string;
}

function getSuggestedActions(text: string): SuggestedAction[] {
  const actions: SuggestedAction[] = [];
  if (/رزرو|نوبت|ویزیت|معاینه|تعیین وقت/.test(text)) {
    actions.push({ label: "رزرو آنلاین نوبت", to: "/booking" });
  }
  if (/هزینه|قیمت|تعرفه|تومان|اقساط|بیمه/.test(text)) {
    actions.push({ label: "مشاهده تعرفه‌ها و محاسبه اقساط", to: "/pricing" });
  }
  if (/ایمپلنت|لمینت|کامپوزیت|ارتودنسی|بلیچینگ|عصب|درمان/.test(text)) {
    actions.push({ label: "جزئیات خدمات تخصصی", to: "/services" });
  }
  if (/پزشک|دکتر|متخصص/.test(text)) {
    actions.push({ label: "تیم پزشکان کلینیک", to: "/doctors" });
  }
  return actions.slice(0, 2);
}

function formatMessageTime(iso: string): string {
  try {
    const dt = new Date(iso);
    const time = dt.toLocaleTimeString("fa-IR", {
      hour: "2-digit",
      minute: "2-digit"
    });
    return toPersianDigits(time);
  } catch {
    return "";
  }
}

export default function AssistantPage() {
  const {
    assistantName,
    greeting,
    quickReplies,
    aiEnabled,
    messages,
    sending,
    error,
    lastFailedText,
    sendMessage,
    retryLastMessage,
    resetConversation
  } = useAssistant();
  const { data } = useClinic();
  const [draft, setDraft] = useState<string>("");
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setDraft("");
    const ok = await sendMessage(trimmed);
    if (!ok) {
      setDraft(trimmed);
    }
  };

  const handleQuickReply = async (text: string) => {
    if (sending) return;
    await sendMessage(text);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>راهنمای هوشمند مراجعین کلینیک</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {assistantName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            پاسخگویی سریع به پرسش‌های شما درباره خدمات دندانپزشکی، بازه تعرفه‌ها، شرایط اقساط، آمادگی پیش از درمان و نوبت‌دهی آنلاین.
          </p>
        </div>

        <button
          type="button"
          onClick={resetConversation}
          disabled={sending || messages.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors self-start sm:self-auto"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>شروع گفتگوی جدید</span>
        </button>
      </div>

      {/* Medical Disclaimer */}
      <div
        role="note"
        className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 flex items-start gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <p className="leading-relaxed">
          اطلاعات ارائه‌شده در این بخش جنبه راهنمایی اولیه دارد و جایگزین معاینه بالینی، عکس رادیوگرافی و تشخیص مستقیم دندانپزشک نیست.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Chat Panel */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden flex flex-col">
          {!aiEnabled ? (
            <div className="p-8 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
                <Bot className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                دستیار هوشمند موقتاً غیرفعال است
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                در حال حاضر می‌توانید از طریق فرم تماس کلینیک یا رزرو آنلاین نوبت، مستقیماً با پذیرش کلینیک در ارتباط باشید.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  to="/booking"
                  className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
                >
                  رزرو آنلاین نوبت
                </Link>
                <Link
                  to="/contact"
                  className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:border-teal-600 transition-colors"
                >
                  تماس با کلینیک
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Quick Replies Strip */}
              <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-4 sm:px-6 py-3.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  پرسش‌های پیشنهادی برای شروع:
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickReplies.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sending}
                      onClick={() => void handleQuickReply(q)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 hover:text-teal-700 dark:hover:text-teal-300 disabled:opacity-50 transition-colors text-right"
                    >
                      {toPersianDigits(q)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Conversation Thread */}
              <div className="p-4 sm:p-6 space-y-5 min-h-[380px] max-h-[540px] overflow-y-auto">
                {/* Initial Greeting */}
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 space-y-1.5">
                    <div className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                      {assistantName}
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                      {toPersianDigits(greeting)}
                    </p>
                  </div>
                </div>

                {/* User & Model Turns */}
                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const suggested = !isUser ? getSuggestedActions(msg.text) : [];
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : ""}`}
                    >
                      <div
                        className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isUser
                            ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                            : "bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300"
                        }`}
                      >
                        {isUser ? (
                          <User className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Bot className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>

                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 space-y-2 ${
                          isUser
                            ? "rounded-tl-sm bg-teal-600 dark:bg-teal-600 text-white"
                            : "rounded-tr-sm border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100"
                        }`}
                      >
                        <p className="text-sm leading-relaxed whitespace-pre-line">
                          {toPersianDigits(msg.text)}
                        </p>

                        {suggested.length > 0 ? (
                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap gap-2">
                            {suggested.map((action) => (
                              <Link
                                key={action.to}
                                to={action.to}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-700 dark:text-teal-300 hover:border-teal-600 transition-colors"
                              >
                                <span>{action.label}</span>
                                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            ))}
                          </div>
                        ) : null}

                        <div
                          className={`text-[11px] tabular-nums ${
                            isUser ? "text-teal-100" : "text-slate-400 dark:text-slate-500"
                          }`}
                        >
                          {formatMessageTime(msg.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {sending ? (
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="rounded-2xl rounded-tr-sm border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                      <Loader2 className="h-4 w-4 animate-spin text-teal-600" aria-hidden="true" />
                      <span>در حال بررسی و نگارش پاسخ...</span>
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
                  >
                    <span>{error}</span>
                    {lastFailedText ? (
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => void retryLastMessage()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors self-start sm:self-auto"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>تلاش مجدد</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div ref={scrollEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="border-t border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-[#0f172a] space-y-2"
              >
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <label htmlFor="assistant-page-input" className="sr-only">
                      پرسش خود را بنویسید
                    </label>
                    <textarea
                      id="assistant-page-input"
                      rows={2}
                      maxLength={800}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={handleKeyDown}
                      disabled={sending}
                      placeholder="پرسش خود درباره درمان‌ها، تعرفه‌ها یا رزرو نوبت را بنویسید..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 resize-none disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sending || draft.trim().length === 0}
                    className="h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white dark:disabled:text-slate-500 text-sm font-semibold inline-flex items-center gap-2 transition-colors shrink-0 disabled:cursor-not-allowed"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>ارسال</span>
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  <span>برای ارسال کلید Enter و برای خط جدید Shift + Enter را فشار دهید</span>
                  <span>
                    {toPersianDigits(draft.length)} / {toPersianDigits(800)}
                  </span>
                </div>
              </form>
            </>
          )}
        </div>

        {/* Helpful Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              دسترسی سریع به خدمات کلینیک
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              اگر برای ویزیت حضوری آماده هستید یا به مشاوره تخصصی پزشک نیاز دارید، می‌توانید مستقیم نوبت خود را ثبت کنید.
            </p>
            <div className="space-y-2.5 pt-1">
              <Link
                to="/booking"
                className="w-full px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-between transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <span>رزرو آنلاین نوبت</span>
                </span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/pricing"
                className="w-full px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center justify-between transition-colors"
              >
                <span>محاسبه‌گر تعرفه و اقساط</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/booking/track"
                className="w-full px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center justify-between transition-colors"
              >
                <span>پیگیری یا لغو نوبت</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">اورژانس دندانپزشکی</h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              در صورت درد شدید ناگهانی، تورم یا شکستگی دندان در ساعات کاری با پذیرش کلینیک تماس بگیرید.
            </p>
            <a
              href={`tel:${data?.siteSettings.phoneRaw || "02122000000"}`}
              className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline tabular-nums"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              <span>{toPersianDigits(data?.siteSettings.phone || "۰۲۱-۲۲۰۰۰۰۰۰")}</span>
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
