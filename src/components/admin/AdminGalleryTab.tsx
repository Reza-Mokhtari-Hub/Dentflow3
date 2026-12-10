import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Edit3, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { toast } from "../../lib/toast";
import { uploadAdminImage } from "../../lib/uploadImage";
import { galleryCaseUpsertSchema } from "../../schemas";
import type { GalleryCase, ServiceItem } from "../../types";
import SmartImage from "../common/SmartImage";

export default function AdminGalleryTab() {
  const { refresh } = useClinic();
  const [cases, setCases] = useState<GalleryCase[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal state
  const [editingId, setEditingId] = useState<string | null | "new">(null);
  const [title, setTitle] = useState<string>("");
  const [category, setCategory] = useState<string>("لمینت سرامیکی");
  const [serviceId, setServiceId] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [beforeUrl, setBeforeUrl] = useState<string>("");
  const [afterUrl, setAfterUrl] = useState<string>("");
  const [patientConsentConfirmed, setPatientConsentConfirmed] = useState<boolean>(false);
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [published, setPublished] = useState<boolean>(true);
  const [uploadingField, setUploadingField] = useState<"before" | "after" | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [gal, srvs] = await Promise.all([
        apiGet<GalleryCase[]>("/api/admin/content/gallery"),
        apiGet<ServiceItem[]>("/api/admin/content/services")
      ]);
      setCases(gal);
      setServices(srvs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت نمونه‌کارها.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openNew = () => {
    setEditingId("new");
    setTitle("");
    setCategory("لمینت سرامیکی");
    setServiceId(services[0]?.id || "");
    setDescription("");
    setBeforeUrl("");
    setAfterUrl("");
    setPatientConsentConfirmed(false);
    setIsDemo(false);
    setPublished(true);
  };

  const openEdit = (item: GalleryCase) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setServiceId(item.serviceId || "");
    setDescription(item.description);
    setBeforeUrl(item.beforeUrl);
    setAfterUrl(item.afterUrl);
    setPatientConsentConfirmed(item.patientConsentConfirmed);
    setIsDemo(item.isDemo);
    setPublished(item.published);
  };

  const handleUpload = async (field: "before" | "after", e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    try {
      const url = await uploadAdminImage(file);
      if (field === "before") setBeforeUrl(url);
      else setAfterUrl(url);
      toast.success("تصویر با موفقیت بارگذاری شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در آپلود تصویر.");
    } finally {
      setUploadingField(null);
      e.target.value = "";
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const parsed = galleryCaseUpsertSchema.safeParse({
      title: title.trim(),
      category: category.trim(),
      serviceId: serviceId || undefined,
      description: description.trim(),
      beforeUrl: beforeUrl.trim(),
      afterUrl: afterUrl.trim(),
      patientConsentConfirmed,
      isDemo,
      published
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "لطفاً اطلاعات نمونه‌کار و رضایت بیمار را کامل کنید.");
      return;
    }

    setSaving(true);
    try {
      if (editingId === "new") {
        await apiPost("/api/admin/content/gallery", parsed.data);
        toast.success("نمونه‌کار جدید اضافه شد.");
      } else if (editingId) {
        await apiPut(`/api/admin/content/gallery/${editingId}`, parsed.data);
        toast.success("نمونه‌کار به‌روزرسانی شد.");
      }
      setEditingId(null);
      await Promise.all([loadAll(), refresh()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره نمونه‌کار.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/admin/content/gallery/${id}`);
      setConfirmDeleteId(null);
      toast.success("نمونه‌کار حذف شد.");
      await Promise.all([loadAll(), refresh()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف نمونه‌کار.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            مدیریت گالری قبل و بعد از درمان
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            بارگذاری تصاویر قبل و بعد بیماران با تایید رضایت کتبی جهت نمایش در صفحه اصلی و گالری
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>افزودن نمونه‌کار جدید</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm">در حال دریافت نمونه‌کارها...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cases.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4"
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">قبل از درمان</span>
                  <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                    <SmartImage
                      src={c.beforeUrl}
                      alt={`قبل: ${c.title}`}
                      fallbackTitle="قبل از درمان"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">بعد از درمان</span>
                  <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                    <SmartImage
                      src={c.afterUrl}
                      alt={`بعد: ${c.title}`}
                      fallbackTitle="بعد از درمان"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">{c.title}</h3>
                  {c.isDemo ? (
                    <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
                      نمونه نمایشی
                    </span>
                  ) : null}
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      c.published
                        ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}
                  >
                    {c.published ? "منتشرشده" : "پیش‌نویس"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{c.description}</p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>ویرایش</span>
                </button>
                {confirmDeleteId === c.id ? (
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id)}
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
                    onClick={() => setConfirmDeleteId(c.id)}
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
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingId === "new" ? "افزودن نمونه‌کار جدید" : "ویرایش نمونه‌کار"}
              </h3>
              <button type="button" onClick={() => setEditingId(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">عنوان نمونه‌کار *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">دسته‌بندی *</label>
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">خدمت مرتبط (برای دکمه رزرو مشابه)</label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              >
                <option value="">بدون اتصال به خدمت خاص</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-9">
                <label className="block text-xs font-medium mb-1">تصویر قبل از درمان *</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={beforeUrl}
                  onChange={(e) => setBeforeUrl(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
              </div>
              <label className="sm:col-span-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                {uploadingField === "before" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>آپلود قبل</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleUpload("before", e)}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-9">
                <label className="block text-xs font-medium mb-1">تصویر بعد از درمان *</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={afterUrl}
                  onChange={(e) => setAfterUrl(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
              </div>
              <label className="sm:col-span-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                {uploadingField === "after" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>آپلود بعد</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleUpload("after", e)}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">توضیحات بالینی مورد *</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={patientConsentConfirmed}
                  onChange={(e) => setPatientConsentConfirmed(e.target.checked)}
                />
                <span>رضایت کتبی بیمار برای انتشار عمومی تصاویر دریافت شده است *</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isDemo} onChange={(e) => setIsDemo(e.target.checked)} />
                <span>برچسب «نمونه نمایشی» دارد</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
                <span>انتشار عمومی در گالری سایت</span>
              </label>
            </div>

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
                <span>ذخیره نمونه‌کار</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
