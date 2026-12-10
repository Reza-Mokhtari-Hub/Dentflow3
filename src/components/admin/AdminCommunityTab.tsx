import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Archive,
  Check,
  Edit3,
  HelpCircle,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  Send,
  Star,
  Trash2,
  X
} from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { toPersianDigits } from "../../lib/format";
import { formatIsoDateTimeToJalali } from "../../lib/jalali";
import { toast } from "../../lib/toast";
import { faqUpsertSchema, testimonialAdminUpdateSchema } from "../../schemas";
import type {
  ContactMessageItem,
  ContactMessageStatus,
  FaqItem,
  TestimonialItem,
  TestimonialStatus
} from "../../types";

// ---------------------------------------------------------------------------
// 1. FAQs Management
// ---------------------------------------------------------------------------
export function AdminFaqsTab() {
  const { refresh } = useClinic();
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null | "new">(null);
  const [question, setQuestion] = useState<string>("");
  const [answer, setAnswer] = useState<string>("");
  const [category, setCategory] = useState<string>("عمومی");
  const [order, setOrder] = useState<string>("1");
  const [active, setActive] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<FaqItem[]>("/api/admin/content/faqs");
      setFaqs(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت سوالات متداول.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFaqs();
  }, [loadFaqs]);

  const openNew = () => {
    setEditingId("new");
    setQuestion("");
    setAnswer("");
    setCategory("عمومی");
    setOrder(String(faqs.length + 1));
    setActive(true);
  };

  const openEdit = (item: FaqItem) => {
    setEditingId(item.id);
    setQuestion(item.question);
    setAnswer(item.answer);
    setCategory(item.category);
    setOrder(String(item.order));
    setActive(item.active);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId || saving) return;

    const parsed = faqUpsertSchema.safeParse({
      question: question.trim(),
      answer: answer.trim(),
      category: category.trim(),
      order: Number(order) || 0,
      active
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "لطفاً سوال و پاسخ را کامل وارد کنید.");
      return;
    }

    setSaving(true);
    try {
      if (editingId === "new") {
        await apiPost("/api/admin/content/faqs", parsed.data);
        toast.success("سوال جدید اضافه شد.");
      } else {
        await apiPut(`/api/admin/content/faqs/${editingId}`, parsed.data);
        toast.success("سوال ویرایش شد.");
      }
      setEditingId(null);
      await loadFaqs();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره سوال.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/admin/content/faqs/${id}`);
      toast.success("سوال حذف شد.");
      setConfirmDeleteId(null);
      await loadFaqs();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف سوال.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <span>مدیریت سوالات متداول</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            سوالات پرتکرار مراجعین با دسته‌بندی و اولویت نمایش در سایت
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          <span>سوال جدید</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : faqs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
          هنوز سوالی ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {faqs.map((faq) => (
            <div
              key={faq.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {faq.category}
                    </span>
                    <span className="text-[11px] text-slate-400">ترتیب: {toPersianDigits(faq.order)}</span>
                    {!faq.active ? (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-[10px]">غیرفعال</span>
                    ) : null}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{faq.question}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{faq.answer}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(faq)}
                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-teal-600 inline-flex items-center gap-1"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>ویرایش</span>
                  </button>
                  {confirmDeleteId === faq.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDelete(faq.id)}
                        className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                      >
                        تایید حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
                      >
                        لغو
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(faq.id)}
                      aria-label="حذف سوال"
                      className="h-8 w-8 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editingId ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{editingId === "new" ? "افزودن سوال متداول" : "ویرایش سوال"}</h3>
              <button type="button" onClick={() => setEditingId(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">دسته‌بندی *</label>
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">ترتیب نمایش</label>
                <input
                  type="number"
                  dir="ltr"
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">پرسش *</label>
              <input
                type="text"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">پاسخ *</label>
              <textarea
                rows={4}
                required
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              <span>فعال در سایت</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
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
                <span>ذخیره</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Testimonials Moderation
// ---------------------------------------------------------------------------
const REVIEW_STATUS_LABELS: Record<TestimonialStatus, string> = {
  pending: "در انتظار تایید",
  approved: "تایید شده",
  rejected: "رد شده"
};

const REVIEW_STATUS_CLASSES: Record<TestimonialStatus, string> = {
  pending: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  approved: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  rejected: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
};

export function AdminReviewsTab() {
  const { refresh } = useClinic();
  const [reviews, setReviews] = useState<TestimonialItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filter, setFilter] = useState<"all" | TestimonialStatus>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editing, setEditing] = useState<TestimonialItem | null>(null);
  const [treatment, setTreatment] = useState<string>("");
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<TestimonialItem[]>("/api/admin/content/testimonials");
      setReviews(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت دیدگاه‌ها.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const updateReviewQuick = async (
    id: string,
    patch: { status?: TestimonialStatus; showOnHome?: boolean }
  ) => {
    try {
      await apiPut(`/api/admin/content/testimonials/${id}`, patch);
      toast.success("وضعیت دیدگاه به‌روزرسانی شد.");
      await loadReviews();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در به‌روزرسانی دیدگاه.");
    }
  };

  const openEdit = (item: TestimonialItem) => {
    setEditing(item);
    setTreatment(item.treatment);
    setRating(item.rating);
    setComment(item.comment);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;

    const parsed = testimonialAdminUpdateSchema.safeParse({
      treatment: treatment.trim(),
      rating,
      comment: comment.trim()
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "اطلاعات دیدگاه معتبر نیست.");
      return;
    }

    setSaving(true);
    try {
      await apiPut(`/api/admin/content/testimonials/${editing.id}`, parsed.data);
      toast.success("دیدگاه ویرایش شد.");
      setEditing(null);
      await loadReviews();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره دیدگاه.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/admin/content/testimonials/${id}`);
      toast.success("دیدگاه حذف شد.");
      setConfirmDeleteId(null);
      await loadReviews();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف دیدگاه.");
    }
  };

  const filtered = reviews.filter((r) => filter === "all" || r.status === filter);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-teal-600" aria-hidden="true" />
          <span>مدیریت و تایید دیدگاه بیماران</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          بررسی نظرات ثبت‌شده توسط مراجعین، تایید برای نمایش در صفحه اصلی یا ویرایش متن
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "all", label: "همه دیدگاه‌ها" },
            { id: "pending", label: "در انتظار تایید" },
            { id: "approved", label: "تایید شده" },
            { id: "rejected", label: "رد شده" }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              filter === tab.id
                ? "bg-teal-600 border-teal-600 text-white"
                : "bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
          دیدگاهی در این بخش ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{item.name}</span>
                    <span className="text-xs text-slate-500">({item.treatment})</span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${REVIEW_STATUS_CLASSES[item.status]}`}>
                      {REVIEW_STATUS_LABELS[item.status]}
                    </span>
                    {item.isDemo ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                        نمونه نمایشی
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1 text-amber-500">
                    {Array.from({ length: item.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    ))}
                    <span className="text-[11px] text-slate-400 mr-2">
                      {formatIsoDateTimeToJalali(item.createdAt)}
                    </span>
                  </div>
                </div>

                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={item.showOnHome}
                    onChange={(e) => void updateReviewQuick(item.id, { showOnHome: e.target.checked })}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                  <span>نمایش در صفحه اصلی</span>
                </label>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{item.comment}</p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {item.status !== "approved" ? (
                  <button
                    type="button"
                    onClick={() => void updateReviewQuick(item.id, { status: "approved" })}
                    className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>تایید انتشار</span>
                  </button>
                ) : null}
                {item.status !== "rejected" ? (
                  <button
                    type="button"
                    onClick={() => void updateReviewQuick(item.id, { status: "rejected", showOnHome: false })}
                    className="h-8 px-3 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold"
                  >
                    رد کردن
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>ویرایش</span>
                </button>
                {confirmDeleteId === item.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                    >
                      تایید حذف
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
                    >
                      لغو
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    aria-label="حذف دیدگاه"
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

      {editing ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">ویرایش دیدگاه ({editing.name})</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">عنوان درمان</label>
              <input
                type="text"
                required
                value={treatment}
                onChange={(e) => setTreatment(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">امتیاز</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {toPersianDigits(n)} ستاره
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">متن دیدگاه</label>
              <textarea
                rows={4}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold"
              >
                ذخیره تغییرات
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Contact Messages Inbox
// ---------------------------------------------------------------------------
const MSG_STATUS_LABELS: Record<ContactMessageStatus, string> = {
  unread: "خوانده‌نشده",
  read: "خوانده‌شده",
  archived: "بایگانی"
};

const MSG_STATUS_CLASSES: Record<ContactMessageStatus, string> = {
  unread: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  read: "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800",
  archived: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
};

export function AdminMessagesTab() {
  const [messages, setMessages] = useState<ContactMessageItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filter, setFilter] = useState<"all" | ContactMessageStatus>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Reply Modal
  const [replyTarget, setReplyTarget] = useState<ContactMessageItem | null>(null);
  const [replyText, setReplyText] = useState<string>("");
  const [sendEmail, setSendEmail] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<ContactMessageItem[]>("/api/admin/content/messages");
      setMessages(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت پیام‌ها.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const updateStatus = async (id: string, status: ContactMessageStatus) => {
    try {
      await apiPut(`/api/admin/content/messages/${id}`, { status });
      toast.success("وضعیت پیام به‌روزرسانی شد.");
      await loadMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در به‌روزرسانی وضعیت.");
    }
  };

  const openReply = (msg: ContactMessageItem) => {
    setReplyTarget(msg);
    setReplyText(msg.adminReply ?? "");
    setSendEmail(Boolean(msg.email));
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyTarget || saving || !replyText.trim()) return;
    setSaving(true);
    try {
      await apiPut(`/api/admin/content/messages/${replyTarget.id}`, {
        status: "read",
        adminReply: replyText.trim(),
        sendEmail: Boolean(replyTarget.email && sendEmail)
      });
      toast.success(
        replyTarget.email && sendEmail ? "پاسخ ثبت و به ایمیل فرستنده ارسال شد." : "پاسخ در پرونده پیام ثبت شد."
      );
      setReplyTarget(null);
      await loadMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت پاسخ.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/admin/content/messages/${id}`);
      toast.success("پیام حذف شد.");
      setConfirmDeleteId(null);
      await loadMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف پیام.");
    }
  };

  const filtered = messages.filter((m) => filter === "all" || m.status === filter);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Mail className="h-5 w-5 text-teal-600" aria-hidden="true" />
          <span>صندوق پیام‌های تماس با ما</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          مشاهده، بایگانی و پاسخ‌گویی به پیام‌های ارسال‌شده از فرم تماس سایت
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "all", label: "همه پیام‌ها" },
            { id: "unread", label: "خوانده‌نشده" },
            { id: "read", label: "خوانده‌شده" },
            { id: "archived", label: "بایگانی‌شده" }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              filter === tab.id
                ? "bg-teal-600 border-teal-600 text-white"
                : "bg-white dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
          پیامی در این پوشه وجود ندارد.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((msg) => (
            <div
              key={msg.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{msg.subject}</span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${MSG_STATUS_CLASSES[msg.status]}`}>
                      {MSG_STATUS_LABELS[msg.status]}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    فرستنده: <strong className="text-slate-700 dark:text-slate-200">{msg.name}</strong> ·{" "}
                    <span dir="ltr">{toPersianDigits(msg.phone)}</span>
                    {msg.email ? ` · ${msg.email}` : ""} · {formatIsoDateTimeToJalali(msg.createdAt)}
                  </p>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                {msg.message}
              </p>

              {msg.adminReply ? (
                <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 p-3 text-xs text-slate-700 dark:text-slate-200">
                  <strong className="block mb-1 text-teal-700 dark:text-teal-300">پاسخ ثبت‌شده:</strong>
                  {msg.adminReply}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openReply(msg)}
                  className="h-8 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>پاسخ و پیگیری</span>
                </button>
                {msg.status === "unread" ? (
                  <button
                    type="button"
                    onClick={() => void updateStatus(msg.id, "read")}
                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    علامت‌گذاری خوانده‌شده
                  </button>
                ) : null}
                {msg.status !== "archived" ? (
                  <button
                    type="button"
                    onClick={() => void updateStatus(msg.id, "archived")}
                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>بایگانی</span>
                  </button>
                ) : null}
                {confirmDeleteId === msg.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDelete(msg.id)}
                      className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                    >
                      تایید حذف
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
                    >
                      لغو
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(msg.id)}
                    aria-label="حذف پیام"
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

      {replyTarget ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSendReply(e)}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">پاسخ به پیام {replyTarget.name}</h3>
              <button type="button" onClick={() => setReplyTarget(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">موضوع: {replyTarget.subject}</p>
            <textarea
              rows={5}
              required
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="متن پاسخ کلینیک را بنویسید..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
            />
            {replyTarget.email ? (
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                <span>ارسال همزمان پاسخ به ایمیل {replyTarget.email}</span>
              </label>
            ) : (
              <p className="text-[11px] text-slate-400">فرستنده ایمیل ثبت نکرده است؛ پاسخ صرفاً در سامانه ثبت می‌شود.</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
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
                <span>ثبت پاسخ</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
