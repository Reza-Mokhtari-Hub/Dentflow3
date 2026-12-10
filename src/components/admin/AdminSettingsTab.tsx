import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Bot,
  Building2,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload
} from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiGet, apiPut } from "../../lib/api";
import { toast } from "../../lib/toast";
import { uploadAdminImage } from "../../lib/uploadImage";
import { aiSettingsSchema, siteSettingsSchema } from "../../schemas";
import type { AiSettings, InsuranceItem, SiteSettings, TrustStatItem } from "../../types";
import SmartImage from "../common/SmartImage";
import AdminRichEditor from "./AdminRichEditor";

type SettingsSectionTab = "clinic" | "finance_legal" | "ai_templates";

export default function AdminSettingsTab() {
  const { refresh } = useClinic();
  const [loading, setLoading] = useState<boolean>(true);
  const [section, setSection] = useState<SettingsSectionTab>("clinic");
  const [site, setSite] = useState<SiteSettings | null>(null);
  const [ai, setAi] = useState<AiSettings | null>(null);
  const [savingSite, setSavingSite] = useState<boolean>(false);
  const [savingAi, setSavingAi] = useState<boolean>(false);
  const [uploadingLogo, setUploadingLogo] = useState<boolean>(false);

  // Text helpers for array fields inside SiteSettings
  const [aboutValuesText, setAboutValuesText] = useState<string>("");
  const [equipmentText, setEquipmentText] = useState<string>("");
  const [quickRepliesText, setQuickRepliesText] = useState<string>("");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [siteRes, aiRes] = await Promise.all([
        apiGet<SiteSettings>("/api/admin/settings/site"),
        apiGet<AiSettings>("/api/admin/settings/ai")
      ]);
      setSite(siteRes);
      setAi(aiRes);
      setAboutValuesText(siteRes.aboutValues.join("\n"));
      setEquipmentText(siteRes.equipmentHighlights.join("\n"));
      setQuickRepliesText(aiRes.quickReplies.join("\n"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت تنظیمات کلینیک.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleUploadLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !site) return;
    setUploadingLogo(true);
    try {
      const url = await uploadAdminImage(file);
      setSite({ ...site, logoUrl: url });
      toast.success("لوگوی کلینیک بارگذاری شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بارگذاری لوگو.");
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  };

  const handleSaveSite = async (e: FormEvent) => {
    e.preventDefault();
    if (!site || savingSite) return;

    const payload: SiteSettings = {
      ...site,
      aboutValues: aboutValuesText
        .split("\n")
        .map((s) => s.trim())
        .filter((s) => s.length >= 2),
      equipmentHighlights: equipmentText
        .split("\n")
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
    };

    const parsed = siteSettingsSchema.safeParse(payload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "لطفاً مقادیر تنظیمات سایت را بررسی کنید.");
      return;
    }

    setSavingSite(true);
    try {
      const saved = await apiPut<SiteSettings>("/api/admin/settings/site", parsed.data);
      setSite(saved);
      toast.success("تنظیمات کلینیک ذخیره شد.");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات سایت.");
    } finally {
      setSavingSite(false);
    }
  };

  const handleSaveAi = async (e: FormEvent) => {
    e.preventDefault();
    if (!ai || savingAi) return;

    const payload: AiSettings = {
      ...ai,
      quickReplies: quickRepliesText
        .split("\n")
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, 8)
    };

    const parsed = aiSettingsSchema.safeParse(payload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "لطفاً تنظیمات دستیار هوشمند را بررسی کنید.");
      return;
    }

    setSavingAi(true);
    try {
      const saved = await apiPut<AiSettings>("/api/admin/settings/ai", parsed.data);
      setAi(saved);
      setQuickRepliesText(saved.quickReplies.join("\n"));
      toast.success("تنظیمات دستیار هوشمند ذخیره شد.");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات دستیار.");
    } finally {
      setSavingAi(false);
    }
  };

  if (loading || !site || !ai) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">تنظیمات کلینیک، محتوای اصلی و هوش مصنوعی</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          ویرایش اطلاعات تماس، آمار کلینیک، شرایط اقساط، بیمه‌های طرف قرارداد، قالب پیام‌ها و دستیار هوشمند
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSection("clinic")}
          className={`h-10 px-4 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
            section === "clinic"
              ? "bg-teal-600 border-teal-600 text-white"
              : "bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>مشخصات و صفحه اصلی</span>
        </button>
        <button
          type="button"
          onClick={() => setSection("finance_legal")}
          className={`h-10 px-4 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
            section === "finance_legal"
              ? "bg-teal-600 border-teal-600 text-white"
              : "bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>اقساط، بیمه‌ها و صفحات قانونی</span>
        </button>
        <button
          type="button"
          onClick={() => setSection("ai_templates")}
          className={`h-10 px-4 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
            section === "ai_templates"
              ? "bg-teal-600 border-teal-600 text-white"
              : "bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
          }`}
        >
          <Bot className="h-4 w-4" />
          <span>دستیار هوشمند و قالب پیام‌ها</span>
        </button>
      </div>

      {/* SECTION 1: Clinic Info & Landing Copy */}
      {section === "clinic" ? (
        <form onSubmit={(e) => void handleSaveSite(e)} className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">اطلاعات پایه و راه‌های ارتباطی</h3>

            <div className="flex flex-wrap items-center gap-4">
              {site.logoUrl ? (
                <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50">
                  <SmartImage src={site.logoUrl} alt="لوگو" className="w-full h-full object-contain" />
                </div>
              ) : null}
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-semibold mb-1">مسیر لوگوی سفارشی (اختیاری)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={site.logoUrl ?? ""}
                    onChange={(e) => setSite({ ...site, logoUrl: e.target.value })}
                    className="flex-1 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                  />
                  <label className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                    {uploadingLogo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>آپلود لوگو</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void handleUploadLogo(e)} className="hidden" />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">نام کلینیک</label>
                <input
                  type="text"
                  required
                  value={site.clinicName}
                  onChange={(e) => setSite({ ...site, clinicName: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">شعار برند (Tagline)</label>
                <input
                  type="text"
                  required
                  value={site.tagline}
                  onChange={(e) => setSite({ ...site, tagline: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تلفن نمایشی</label>
                <input
                  type="text"
                  required
                  value={site.phone}
                  onChange={(e) => setSite({ ...site, phone: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تلفن شماره‌گیری (انگلیسی)</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={site.phoneRaw}
                  onChange={(e) => setSite({ ...site, phoneRaw: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تلفن اورژانس</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={site.emergencyPhone}
                  onChange={(e) => setSite({ ...site, emergencyPhone: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">ایمیل کلینیک</label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={site.email}
                  onChange={(e) => setSite({ ...site, email: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">نشانی کامل</label>
                <input
                  type="text"
                  required
                  value={site.address}
                  onChange={(e) => setSite({ ...site, address: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">ساعات کاری خلاصه</label>
                <input
                  type="text"
                  required
                  value={site.workingHoursText}
                  onChange={(e) => setSite({ ...site, workingHoursText: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">عرض جغرافیایی (Lat)</label>
                <input
                  type="number"
                  step="any"
                  dir="ltr"
                  value={site.latitude}
                  onChange={(e) => setSite({ ...site, latitude: Number(e.target.value) || 0 })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">طول جغرافیایی (Lng)</label>
                <input
                  type="number"
                  step="any"
                  dir="ltr"
                  value={site.longitude}
                  onChange={(e) => setSite({ ...site, longitude: Number(e.target.value) || 0 })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
            </div>

            {/* Emergency banner */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={site.emergencyBannerEnabled}
                  onChange={(e) => setSite({ ...site, emergencyBannerEnabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                <span>نمایش نوار فوریت‌ها / اطلاعیه بالای سایت</span>
              </label>
              <input
                type="text"
                value={site.emergencyBannerText}
                onChange={(e) => setSite({ ...site, emergencyBannerText: e.target.value })}
                placeholder="متن نوار اطلاعیه بالای صفحه..."
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
              />
            </div>

            {/* Social Links */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-semibold mb-1">اینستاگرام</label>
                <input
                  type="text"
                  dir="ltr"
                  value={site.socialLinks.instagram ?? ""}
                  onChange={(e) =>
                    setSite({ ...site, socialLinks: { ...site.socialLinks, instagram: e.target.value } })
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تلگرام</label>
                <input
                  type="text"
                  dir="ltr"
                  value={site.socialLinks.telegram ?? ""}
                  onChange={(e) =>
                    setSite({ ...site, socialLinks: { ...site.socialLinks, telegram: e.target.value } })
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">واتساپ</label>
                <input
                  type="text"
                  dir="ltr"
                  value={site.socialLinks.whatsapp ?? ""}
                  onChange={(e) =>
                    setSite({ ...site, socialLinks: { ...site.socialLinks, whatsapp: e.target.value } })
                  }
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
              </div>
            </div>
          </div>

          {/* Hero, About & Stats */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">محتوای صفحه اصلی، درباره ما و آمار</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">تیتر اصلی (Hero Headline)</label>
                <input
                  type="text"
                  required
                  value={site.heroHeadline}
                  onChange={(e) => setSite({ ...site, heroHeadline: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">نشان بالای تیتر</label>
                <input
                  type="text"
                  value={site.heroBadgeText}
                  onChange={(e) => setSite({ ...site, heroBadgeText: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">زیرتیتر اصلی (Hero Subheadline)</label>
                <textarea
                  rows={2}
                  required
                  value={site.heroSubheadline}
                  onChange={(e) => setSite({ ...site, heroSubheadline: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">متن رضایت/امتیاز</label>
                <input
                  type="text"
                  value={site.heroRatingText}
                  onChange={(e) => setSite({ ...site, heroRatingText: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">پروتکل استریلیزاسیون</label>
                <input
                  type="text"
                  required
                  value={site.sterilizationProtocol}
                  onChange={(e) => setSite({ ...site, sterilizationProtocol: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">داستان و معرفی کلینیک</label>
              <textarea
                rows={3}
                required
                value={site.aboutStory}
                onChange={(e) => setSite({ ...site, aboutStory: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">ارزش‌های کلینیک (هر خط یک مورد)</label>
                <textarea
                  rows={4}
                  value={aboutValuesText}
                  onChange={(e) => setAboutValuesText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تجهیزات شاخص کلینیک (هر خط یک مورد)</label>
                <textarea
                  rows={4}
                  value={equipmentText}
                  onChange={(e) => setEquipmentText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs"
                />
              </div>
            </div>

            {/* Trust Stats with Demo Flag */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 dark:text-white">آمارهای اعتماد کلینیک</label>
                <button
                  type="button"
                  onClick={() =>
                    setSite({
                      ...site,
                      trustStats: [...site.trustStats, { label: "عنوان آمار", value: "۱۰۰+", isDemo: false }]
                    })
                  }
                  className="text-xs font-semibold text-teal-600 inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن ردیف</span>
                </button>
              </div>
              <div className="space-y-2">
                {site.trustStats.map((stat: TrustStatItem, idx: number) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={stat.value}
                      onChange={(e) => {
                        const next = [...site.trustStats];
                        next[idx] = { ...stat, value: e.target.value };
                        setSite({ ...site, trustStats: next });
                      }}
                      placeholder="مقدار (مثلاً ۱۲ سال)"
                      className="w-32 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={stat.label}
                      onChange={(e) => {
                        const next = [...site.trustStats];
                        next[idx] = { ...stat, label: e.target.value };
                        setSite({ ...site, trustStats: next });
                      }}
                      placeholder="برچسب"
                      className="flex-1 min-w-[160px] h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    />
                    <label className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                      <input
                        type="checkbox"
                        checked={Boolean(stat.isDemo)}
                        onChange={(e) => {
                          const next = [...site.trustStats];
                          next[idx] = { ...stat, isDemo: e.target.checked };
                          setSite({ ...site, trustStats: next });
                        }}
                        className="h-3.5 w-3.5 rounded accent-amber-600"
                      />
                      <span>نمونه نمایشی</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSite({
                          ...site,
                          trustStats: site.trustStats.filter((_, i) => i !== idx)
                        })
                      }
                      className="h-9 w-9 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSite}
              className="h-11 px-6 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {savingSite ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>ذخیره تنظیمات کلینیک</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* SECTION 2: Installments, Insurance & Legal Pages */}
      {section === "finance_legal" ? (
        <form onSubmit={(e) => void handleSaveSite(e)} className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">قوانین ماشین‌حساب اقساط کلینیک</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">حداقل پیش‌پرداخت (درصد)</label>
                <input
                  type="number"
                  dir="ltr"
                  min={0}
                  max={90}
                  value={site.installmentMinDownPaymentPercent}
                  onChange={(e) =>
                    setSite({ ...site, installmentMinDownPaymentPercent: Number(e.target.value) || 0 })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">حداکثر تعداد اقساط (ماه)</label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  max={36}
                  value={site.installmentMaxMonths}
                  onChange={(e) => setSite({ ...site, installmentMaxMonths: Number(e.target.value) || 1 })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">کارمزد ماهانه (درصد)</label>
                <input
                  type="number"
                  dir="ltr"
                  step="0.1"
                  min={0}
                  max={15}
                  value={site.installmentMonthlyInterestPercent}
                  onChange={(e) =>
                    setSite({ ...site, installmentMonthlyInterestPercent: Number(e.target.value) || 0 })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">توضیحات شرایط اقساط</label>
              <textarea
                rows={2}
                value={site.installmentDescription}
                onChange={(e) => setSite({ ...site, installmentDescription: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
              />
            </div>

            {/* Insurances */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 dark:text-white">بیمه‌های طرف قرارداد</label>
                <button
                  type="button"
                  onClick={() =>
                    setSite({
                      ...site,
                      insurances: [
                        ...site.insurances,
                        { id: `ins-${Date.now().toString(36)}`, name: "بیمه جدید", coverageNote: "معرفی‌نامه آنلاین", active: true }
                      ]
                    })
                  }
                  className="text-xs font-semibold text-teal-600 inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن بیمه</span>
                </button>
              </div>
              <div className="space-y-2">
                {site.insurances.map((ins: InsuranceItem, idx: number) => (
                  <div key={ins.id} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={ins.name}
                      onChange={(e) => {
                        const next = [...site.insurances];
                        next[idx] = { ...ins, name: e.target.value };
                        setSite({ ...site, insurances: next });
                      }}
                      placeholder="نام بیمه"
                      className="w-44 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={ins.coverageNote}
                      onChange={(e) => {
                        const next = [...site.insurances];
                        next[idx] = { ...ins, coverageNote: e.target.value };
                        setSite({ ...site, insurances: next });
                      }}
                      placeholder="توضیح پوشش"
                      className="flex-1 min-w-[160px] h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                    />
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={ins.active}
                        onChange={(e) => {
                          const next = [...site.insurances];
                          next[idx] = { ...ins, active: e.target.checked };
                          setSite({ ...site, insurances: next });
                        }}
                        className="h-3.5 w-3.5 rounded accent-teal-600"
                      />
                      <span>فعال</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSite({ ...site, insurances: site.insurances.filter((_, i) => i !== idx) })
                      }
                      className="h-9 w-9 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">صفحات قانونی و نماد اعتماد</h3>

            <div>
              <label className="block text-xs font-semibold mb-1.5">متن صفحه حریم خصوصی (/privacy)</label>
              <AdminRichEditor
                value={site.legalPages.privacyHtml}
                onChange={(html) =>
                  setSite({ ...site, legalPages: { ...site.legalPages, privacyHtml: html } })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">متن صفحه قوانین و مقررات (/terms)</label>
              <AdminRichEditor
                value={site.legalPages.termsHtml}
                onChange={(html) =>
                  setSite({ ...site, legalPages: { ...site.legalPages, termsHtml: html } })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">کد یا متن نشان اعتماد الکترونیک (فوتر)</label>
              <textarea
                rows={2}
                dir="ltr"
                value={site.trustBadgeHtml}
                onChange={(e) => setSite({ ...site, trustBadgeHtml: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs text-left font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSite}
              className="h-11 px-6 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {savingSite ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>ذخیره اقساط و قوانین</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* SECTION 3: AI Assistant & Notification Templates */}
      {section === "ai_templates" ? (
        <div className="space-y-5">
          {/* AI Settings Form */}
          <form
            onSubmit={(e) => void handleSaveAi(e)}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal-600" />
                <span>تنظیمات دستیار هوشمند کلینیک (Gemini)</span>
              </h3>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={ai.enabled}
                  onChange={(e) => setAi({ ...ai, enabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                <span>دستیار فعال باشد</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">نام دستیار</label>
                <input
                  type="text"
                  required
                  value={ai.assistantName}
                  onChange={(e) => setAi({ ...ai, assistantName: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">پیام خوش‌آمدگویی اولیه</label>
                <input
                  type="text"
                  required
                  value={ai.greeting}
                  onChange={(e) => setAi({ ...ai, greeting: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">دستورالعمل سیستمی (System Prompt)</label>
              <textarea
                rows={4}
                required
                value={ai.systemPrompt}
                onChange={(e) => setAi({ ...ai, systemPrompt: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">سوالات پیشنهادی سریع (هر خط یک سوال، حداکثر ۸ مورد)</label>
              <textarea
                rows={4}
                value={quickRepliesText}
                onChange={(e) => setQuickRepliesText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingAi}
                className="h-10 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>ذخیره تنظیمات دستیار</span>
              </button>
            </div>
          </form>

          {/* Notification Templates Form */}
          <form
            onSubmit={(e) => void handleSaveSite(e)}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">قالب پیامک و ایمیل اطلاع‌رسانی</h3>
            <p className="text-[11px] text-slate-500">
              متغیرهای قابل استفاده: <span dir="ltr">{"{{name}} {{date}} {{time}} {{code}}"}</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">تایید رزرو نوبت</label>
                <textarea
                  rows={2}
                  value={site.notificationTemplates.bookingConfirmed}
                  onChange={(e) =>
                    setSite({
                      ...site,
                      notificationTemplates: { ...site.notificationTemplates, bookingConfirmed: e.target.value }
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">یادآوری نوبت</label>
                <textarea
                  rows={2}
                  value={site.notificationTemplates.bookingReminder}
                  onChange={(e) =>
                    setSite({
                      ...site,
                      notificationTemplates: { ...site.notificationTemplates, bookingReminder: e.target.value }
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">لغو نوبت</label>
                <textarea
                  rows={2}
                  value={site.notificationTemplates.bookingCancelled}
                  onChange={(e) =>
                    setSite({
                      ...site,
                      notificationTemplates: { ...site.notificationTemplates, bookingCancelled: e.target.value }
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">پیامک کد ورود پورتال بیمار</label>
                <textarea
                  rows={2}
                  value={site.notificationTemplates.otpMessage}
                  onChange={(e) =>
                    setSite({
                      ...site,
                      notificationTemplates: { ...site.notificationTemplates, otpMessage: e.target.value }
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSite}
                className="h-10 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingSite ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>ذخیره قالب پیام‌ها</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
