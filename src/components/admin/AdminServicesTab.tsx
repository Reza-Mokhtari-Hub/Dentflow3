import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { formatToman, toPersianDigits } from "../../lib/format";
import { CLINIC_IMAGES } from "../../lib/images";
import { toast } from "../../lib/toast";
import { uploadAdminImage } from "../../lib/uploadImage";
import { serviceUpsertSchema } from "../../schemas";
import type { ServiceFaqItem, ServiceItem, ServiceStepItem } from "../../types";
import SmartImage from "../common/SmartImage";
import AdminRichEditor from "./AdminRichEditor";

const ICON_OPTIONS = [
  "Sparkles",
  "ShieldCheck",
  "Smile",
  "HeartPulse",
  "Stethoscope",
  "Scissors",
  "Sun",
  "Layers",
  "Activity"
] as const;

export default function AdminServicesTab() {
  const { refresh } = useClinic();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editor modal
  const [editingId, setEditingId] = useState<string | null | "new">(null);
  const [slug, setSlug] = useState<string>("");
  const [title, setTitle] = useState<string>("");
  const [shortDescription, setShortDescription] = useState<string>("");
  const [fullDescription, setFullDescription] = useState<string>("");
  const [iconName, setIconName] = useState<string>("Sparkles");
  const [coverImage, setCoverImage] = useState<string>(CLINIC_IMAGES.dentalChair);
  const [priceFrom, setPriceFrom] = useState<string>("2000000");
  const [priceTo, setPriceTo] = useState<string>("");
  const [durationMinutes, setDurationMinutes] = useState<string>("45");
  const [sessionsCount, setSessionsCount] = useState<string>("۱ جلسه");
  const [recoveryTime, setRecoveryTime] = useState<string>("بدون نقاهت");
  const [idealForText, setIdealForText] = useState<string>("");
  const [steps, setSteps] = useState<ServiceStepItem[]>([]);
  const [faqs, setFaqs] = useState<ServiceFaqItem[]>([]);
  const [active, setActive] = useState<boolean>(true);
  const [order, setOrder] = useState<number>(1);
  const [uploading, setUploading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<ServiceItem[]>("/api/admin/content/services");
      setServices(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت خدمات.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  const openNew = () => {
    setEditingId("new");
    setSlug("");
    setTitle("");
    setShortDescription("");
    setFullDescription("<p>توضیحات کامل درمان...</p>");
    setIconName("Sparkles");
    setCoverImage(CLINIC_IMAGES.dentalChair);
    setPriceFrom("2000000");
    setPriceTo("");
    setDurationMinutes("45");
    setSessionsCount("۱ جلسه");
    setRecoveryTime("بدون نقاهت");
    setIdealForText("");
    setSteps([{ title: "معاینه و تصویربرداری اولیه", description: "بررسی دقیق وضعیت دهان و دندان" }]);
    setFaqs([]);
    setActive(true);
    setOrder(services.length + 1);
  };

  const openEdit = (srv: ServiceItem) => {
    setEditingId(srv.id);
    setSlug(srv.slug);
    setTitle(srv.title);
    setShortDescription(srv.shortDescription);
    setFullDescription(srv.fullDescription);
    setIconName(srv.iconName);
    setCoverImage(srv.coverImage);
    setPriceFrom(String(srv.priceFrom));
    setPriceTo(srv.priceTo !== undefined ? String(srv.priceTo) : "");
    setDurationMinutes(String(srv.durationMinutes));
    setSessionsCount(srv.sessionsCount);
    setRecoveryTime(srv.recoveryTime);
    setIdealForText(srv.idealFor.join("\n"));
    setSteps(srv.steps);
    setFaqs(srv.faqs);
    setActive(srv.active);
    setOrder(srv.order);
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadAdminImage(file);
      setCoverImage(url);
      toast.success("تصویر خدمت بارگذاری شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در آپلود تصویر.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const rawSlug = slug.trim().toLowerCase();
    const finalSlug = /^[a-z0-9-]+$/.test(rawSlug) ? rawSlug : `srv-${Date.now().toString(36)}`;

    const payloadRaw = {
      slug: finalSlug,
      title: title.trim(),
      shortDescription: shortDescription.trim(),
      fullDescription: fullDescription.trim(),
      iconName,
      coverImage: coverImage.trim(),
      priceFrom: Number(priceFrom || 0),
      priceTo: priceTo.trim() ? Number(priceTo) : undefined,
      durationMinutes: Number(durationMinutes || 30),
      sessionsCount: sessionsCount.trim(),
      recoveryTime: recoveryTime.trim(),
      idealFor: idealForText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      steps: steps.filter((s) => s.title.trim() && s.description.trim()),
      faqs: faqs.filter((f) => f.question.trim() && f.answer.trim()),
      active,
      order
    };

    const parsed = serviceUpsertSchema.safeParse(payloadRaw);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "مقادیر فرم خدمت معتبر نیست.");
      return;
    }

    setSaving(true);
    try {
      if (editingId === "new") {
        await apiPost<ServiceItem>("/api/admin/content/services", parsed.data);
        toast.success("خدمت جدید ایجاد شد.");
      } else if (editingId) {
        await apiPut<ServiceItem>(`/api/admin/content/services/${editingId}`, parsed.data);
        toast.success("خدمت با موفقیت ویرایش شد.");
      }
      setEditingId(null);
      await Promise.all([loadServices(), refresh()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره خدمت.");
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= services.length) return;
    const copy = [...services];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setServices(copy);
    try {
      await apiPut("/api/admin/content/services/reorder", {
        orderedIds: copy.map((s) => s.id)
      });
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر ترتیب.");
      await loadServices();
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/admin/content/services/${id}`);
      setConfirmDeleteId(null);
      toast.success("خدمت حذف شد.");
      await Promise.all([loadServices(), refresh()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف خدمت.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">مدیریت خدمات و تعرفه‌ها</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            ویرایش شرح درمان‌ها، بازه قیمت، مدت زمان، مراحل درمان و ترتیب نمایش در سایت
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>افزودن خدمت جدید</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm">در حال دریافت خدمات...</span>
        </div>
      ) : (
        <div className="space-y-3">
          {services.map((srv, idx) => (
            <div
              key={srv.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-14 w-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 shrink-0">
                  <SmartImage
                    src={srv.coverImage}
                    alt={srv.title}
                    fallbackTitle={srv.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                      {srv.title}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        srv.active
                          ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {srv.active ? "فعال" : "غیرفعال"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    شروع قیمت: {formatToman(srv.priceFrom)}
                    {srv.priceTo ? ` تا ${formatToman(srv.priceTo)}` : ""} · مدت:{" "}
                    {toPersianDigits(srv.durationMinutes)} دقیقه
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void handleMove(idx, -1)}
                  aria-label="انتقال به بالا"
                  className="h-8 w-8 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-35"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === services.length - 1}
                  onClick={() => void handleMove(idx, 1)}
                  aria-label="انتقال به پایین"
                  className="h-8 w-8 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center disabled:opacity-35"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(srv)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>ویرایش</span>
                </button>
                {confirmDeleteId === srv.id ? (
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleDelete(srv.id)}
                      className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold"
                    >
                      حذف
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)}>
                      لغو
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(srv.id)}
                    aria-label="حذف خدمت"
                    className="h-8 w-8 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {editingId ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingId === "new" ? "ایجاد خدمت جدید" : "ویرایش خدمت درمانی"}
              </h3>
              <button type="button" onClick={() => setEditingId(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">عنوان خدمت *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">شناسه URL (اختیاری - انگلیسی)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="digital-implant"
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">شروع تعرفه (تومان) *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={priceFrom}
                  onChange={(e) => setPriceFrom(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">سقف تعرفه (اختیاری - تومان)</label>
                <input
                  type="number"
                  min={0}
                  value={priceTo}
                  onChange={(e) => setPriceTo(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">مدت هر جلسه (دقیقه)</label>
                <input
                  type="number"
                  min={10}
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">تعداد جلسات</label>
                <input
                  type="text"
                  required
                  value={sessionsCount}
                  onChange={(e) => setSessionsCount(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">آیکون خدمت</label>
                <select
                  value={iconName}
                  onChange={(e) => setIconName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                >
                  {ICON_OPTIONS.map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">دوره نقاهت</label>
                <input
                  type="text"
                  required
                  value={recoveryTime}
                  onChange={(e) => setRecoveryTime(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-9">
                <label className="block text-xs font-medium mb-1">تصویر کاور</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
              </div>
              <label className="sm:col-span-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:border-teal-600">
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                <span>آپلود تصویر</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleCoverUpload(e)}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">توضیح کوتاه *</label>
              <textarea
                rows={2}
                required
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">شرح کامل درمان *</label>
              <AdminRichEditor value={fullDescription} onChange={setFullDescription} />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">مناسب برای (هر مورد در یک خط)</label>
              <textarea
                rows={2}
                value={idealForText}
                onChange={(e) => setIdealForText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">مراحل انجام کار</span>
                <button
                  type="button"
                  onClick={() => setSteps((prev) => [...prev, { title: "", description: "" }])}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400"
                >
                  + افزودن مرحله
                </button>
              </div>
              {steps.map((st, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={st.title}
                    onChange={(e) =>
                      setSteps((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, title: e.target.value } : row))
                      )
                    }
                    placeholder="عنوان مرحله"
                    className="col-span-4 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={st.description}
                    onChange={(e) =>
                      setSteps((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row))
                      )
                    }
                    placeholder="توضیح مرحله"
                    className="col-span-7 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 text-rose-600 flex items-center justify-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span>خدمت در وب‌سایت فعال و قابل رزرو باشد</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>ذخیره خدمت</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
