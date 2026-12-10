import React, { useState, useEffect } from "react";
import { Image as ImageIcon, Upload, Save, Loader2 } from "lucide-react";
import { smileCases as defaultSmileCases } from "../data";
import type { ClinicConfig, SmileCase } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import ImageWithFallback from "./ui/ImageWithFallback";

interface GalleryTabProps {
  clinicConfig: ClinicConfig;
  setClinicConfig: React.Dispatch<React.SetStateAction<ClinicConfig>>;
  adminToken: string | null;
}

export default function GalleryTab({
  clinicConfig,
  setClinicConfig,
  adminToken,
}: GalleryTabProps) {
  const [cases, setCases] = useState<SmileCase[]>(
    Array.isArray(clinicConfig.smileCases) && clinicConfig.smileCases.length > 0
      ? clinicConfig.smileCases
      : defaultSmileCases
  );
  const [selectedId, setSelectedId] = useState<number>(cases[0]?.id || 1);
  const [uploadingSide, setUploadingSide] = useState<"before" | "after" | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (Array.isArray(clinicConfig.smileCases) && clinicConfig.smileCases.length > 0) {
      setCases(clinicConfig.smileCases);
    }
  }, [clinicConfig.smileCases]);

  const activeCase = cases.find((c) => c.id === selectedId) || cases[0];

  const handleFieldChange = (field: keyof SmileCase, val: string) => {
    if (!activeCase) return;
    setCases((prev) => prev.map((c) => (c.id === activeCase.id ? { ...c, [field]: val } : c)));
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>, side: "before" | "after") => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("حجم فایل تصویر نباید بیشتر از ۵ مگابایت باشد.");
      return;
    }
    setUploadingSide(side);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const res = await apiFetch<{ url: string }>("/api/upload", {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({ file: reader.result, fileName: file.name }),
        });
        handleFieldChange(side === "before" ? "beforeUrl" : "afterUrl", res.url);
        toast.success(`تصویر ${side === "before" ? "قبل" : "بعد"} از درمان آپلود شد.`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "خطا در آپلود تصویر.");
      } finally {
        setUploadingSide(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveGallery = async () => {
    setSaving(true);
    try {
      const nextConfig: ClinicConfig = { ...clinicConfig, smileCases: cases };
      const res = await apiFetch<{ clinicConfig: ClinicConfig }>("/api/admin/config", {
        method: "PUT",
        token: adminToken,
        body: JSON.stringify(nextConfig),
      });
      setClinicConfig(res.clinicConfig);
      toast.success("تغییرات گالری قبل و بعد ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره گالری.");
    } finally {
      setSaving(false);
    }
  };

  if (!activeCase) return null;

  return (
    <div className="space-y-6 text-right" id="gallery-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-teal-700 dark:text-teal-400" />
            <span>مدیریت گالری مقایسه قبل و بعد</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            تصاویر و توضیحات نمونه‌کارهای زیبایی کلینیک را ویرایش و ذخیره کنید.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveGallery()}
          className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-1.5 self-start"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? "در حال ذخیره..." : "ذخیره گالری لبخند"}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        {cases.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedId(c.id)}
            className={`px-3 py-3 rounded-xl text-xs font-extrabold border text-center transition-colors ${
              c.id === activeCase.id
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            <span className="line-clamp-1">{c.title}</span>
          </button>
        ))}
      </div>

      <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 block mb-1">
              عنوان نمونه‌کار
            </label>
            <input
              type="text"
              value={activeCase.title}
              onChange={(e) => handleFieldChange("title", e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-sm font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 block mb-1">
              دسته‌بندی
            </label>
            <input
              type="text"
              value={activeCase.category}
              onChange={(e) => handleFieldChange("category", e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 block mb-1">
            شرح درمان
          </label>
          <textarea
            rows={2}
            value={activeCase.description}
            onChange={(e) => handleFieldChange("description", e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs resize-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {(["before", "after"] as const).map((side) => {
            const url = side === "before" ? activeCase.beforeUrl : activeCase.afterUrl;
            const isUploading = uploadingSide === side;
            return (
              <div key={side} className="space-y-2">
                <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300 block">
                  {side === "before" ? "تصویر قبل از درمان" : "تصویر بعد از درمان"}
                </span>
                <div className="relative aspect-[16/10] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900">
                  <ImageWithFallback
                    src={url}
                    alt={side === "before" ? "قبل از درمان" : "بعد از درمان"}
                    className="w-full h-full object-cover"
                  />
                  <label className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-white/95 text-slate-900 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow">
                    {isUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{isUploading ? "در حال آپلود..." : "تغییر تصویر"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleUpload(e, side)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
