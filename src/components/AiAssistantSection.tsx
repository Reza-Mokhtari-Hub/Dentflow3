import React, { useState, useRef, useEffect } from "react";
import { Send, Sparkles, Bot, User, AlertCircle } from "lucide-react";
import { apiFetch } from "../lib/api";

interface AiAssistantSectionProps {
  aiName: string;
  aiGreeting: string;
}

interface ChatItem {
  role: "user" | "model";
  text: string;
  error?: boolean;
}

const QUICK_SUGGESTIONS = [
  "هزینه و شرایط اقساط ایمپلنت چقدر است؟",
  "لمینت سرامیکی بهتر است یا کامپوزیت ونیر؟",
  "بعد از جراحی دندان عقل چه مراقبت‌هایی لازم است؟",
];

export default function AiAssistantSection({ aiName, aiGreeting }: AiAssistantSectionProps) {
  const [messages, setMessages] = useState<ChatItem[]>([{ role: "model", text: aiGreeting }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === "model") {
        return [{ role: "model", text: aiGreeting }];
      }
      return prev;
    });
  }, [aiGreeting]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, loading]);

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;

    const historySnapshot = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: "user", text: query }]);
    if (!textOverride) setInput("");
    setLoading(true);

    try {
      const data = await apiFetch<{ reply?: string; text?: string }>("/api/chat", {
        method: "POST",
        body: JSON.stringify({ message: query, history: historySnapshot }),
      });
      const replyText = data.reply || data.text || "پاسخی دریافت نشد.";
      setMessages((prev) => [...prev, { role: "model", text: replyText }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "خطا در ارتباط با دستیار کلینیک.";
      setMessages((prev) => [...prev, { role: "model", text: msg, error: true }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      id="ai-assistant"
      className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            <span>مشاوره آنلاین ۲۴ ساعته کلینیک</span>
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            گفتگو با {aiName}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            پیش از مراجعه حضوری می‌توانید درباره خدمات درمانی، تعرفه‌های پایه و مراقبت‌های قبل و بعد از
            درمان سوال بپرسید.
          </p>
        </div>

        <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          {/* Header Bar */}
          <div className="px-5 py-4 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <div className="text-right">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{aiName}</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  پاسخگویی هوشمند بر اساس اطلاعات به‌روز کلینیک
                </p>
              </div>
            </div>
          </div>

          {/* Chat Log */}
          <div
            aria-live="polite"
            className="p-5 space-y-4 h-[340px] sm:h-[380px] overflow-y-auto bg-[#fafbf9] dark:bg-[#0d1518]"
          >
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex items-start gap-2.5 ${
                  m.role === "user" ? "flex-row-reverse" : "flex-row"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    m.role === "user"
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-100"
                      : m.error
                      ? "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300"
                      : "bg-teal-700 text-white"
                  }`}
                >
                  {m.role === "user" ? (
                    <User className="w-4 h-4" />
                  ) : m.error ? (
                    <AlertCircle className="w-4 h-4" />
                  ) : (
                    <Bot className="w-4 h-4" />
                  )}
                </div>
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-teal-700 text-white font-medium"
                      : m.error
                      ? "bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-semibold"
                      : "bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-medium"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Bot className="w-4 h-4 text-teal-600" />
                <span>در حال نوشتن پاسخ...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick Suggestions */}
          <div className="px-5 py-2.5 bg-slate-50/70 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
            {QUICK_SUGGESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void sendMessage(q)}
                className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-4 bg-white dark:bg-[#121c20] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="سوال خود درباره درمان یا نوبت‌دهی را بنویسید..."
              aria-label="پیام برای دستیار هوشمند کلینیک"
              className="flex-1 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="ارسال پیام"
              className="px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 transition-colors"
            >
              <span>ارسال</span>
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
