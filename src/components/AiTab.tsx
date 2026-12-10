import React, { useState } from "react";
import { Sparkles, Save, RotateCcw } from "lucide-react";
import type { AiConfig } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface AiTabProps {
  aiConfig: AiConfig;
  setAiConfig: React.Dispatch<React.SetStateAction<AiConfig>>;
  adminToken: string | null;
}

export default function AiTab({ aiConfig, setAiConfig, adminToken }: AiTabProps) {
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ aiConfig: AiConfig }>("/api/admin/ai-config", {
        method: "PUT",
        token: adminToken,
        body: JSON.stringify(aiConfig),
      });
      setAiConfig(res.aiConfig);
      toast.success("پیکربندی دستیار هوشمند با موفقیت در پایگاه داده ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات هوش مصنوعی.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setAiConfig({
      name: "دستیار هوشمند دنت فلو",
      greeting:
        "سلام! من دستیار هوشمند کلینیک دنت فلو هستم. هر سوالی درباره خدمات، هزینه‌ها، اقساط یا مراقبت‌های بعد از درمان دارید بپرسید.",
      prompt:
        "شما دستیار تخصصی، محترمانه و دلسوز کلینیک دندانپزشکی دیجیتال «دنت فلو» هستید. به زبان فارسی شفاف پاسخ دهید و تشخیص قطعی پزشکی صادر نکنید.",
    });
    toast.info("مقادیر پیش‌فرض جایگذاری شد. برای ثبت نهایی، دکمه ذخیره را بزنید.");
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 text-right" id="ai-tab">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          <span>پیکربندی دستیار هوشمند کلینیک</span>
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          نام نمایشی، پیام خوش‌آمدگویی و دستورالعمل رفتاری مدل Google Gemini 2.5 Flash را مدیریت کنید.
        </p>
      </div>

      <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="font-bold text-slate-500 block mb-1">نام نمایشی دستیار</label>
            <input
              type="text"
              required
              value={aiConfig.name}
              onChange={(e) => setAiConfig({ ...aiConfig, name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-500 block mb-1">موتور پردازشی فعال</label>
            <input
              type="text"
              disabled
              value="Google Gemini 2.5 Flash (Server-Side)"
              dir="ltr"
              className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500 text-left"
            />
          </div>
        </div>

        <div>
          <label className="font-bold text-slate-500 block mb-1">پیام خوش‌آمدگویی اولیه</label>
          <textarea
            rows={3}
            required
            value={aiConfig.greeting}
            onChange={(e) => setAiConfig({ ...aiConfig, greeting: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm resize-none"
          />
        </div>

        <div>
          <label className="font-bold text-slate-500 block mb-1">
            دستورالعمل سیستمی ربات (System Instruction)
          </label>
          <textarea
            rows={8}
            required
            value={aiConfig.prompt}
            onChange={(e) => setAiConfig({ ...aiConfig, prompt: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed resize-none"
          />
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>بازنشانی پیش‌فرض</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-extrabold flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "در حال ذخیره..." : "ذخیره تنظیمات هوش مصنوعی"}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
