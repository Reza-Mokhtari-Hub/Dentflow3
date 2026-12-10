import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  BookOpen,
  Edit3,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { toPersianDigits } from "../../lib/format";
import { formatIsoDateToJalali } from "../../lib/jalali";
import { CLINIC_IMAGES } from "../../lib/images";
import { toast } from "../../lib/toast";
import { uploadAdminImage } from "../../lib/uploadImage";
import { articleGenerateSchema, articleUpsertSchema } from "../../schemas";
import type { ArticleItem, ArticleStatus } from "../../types";
import SmartImage from "../common/SmartImage";
import AdminRichEditor from "./AdminRichEditor";
import JalaliDateInput from "./JalaliDateInput";

interface GeneratedDraftResponse {
  title: string;
  excerpt: string;
  category: string;
  readTimeMinutes: number;
  tags: string[];
  content: string;
  isFallback: boolean;
}

const STATUS_LABELS: Record<ArticleStatus, string> = {
  published: "منتشرشده",
  scheduled: "زمان‌بندی‌شده",
  draft: "پیش‌نویس"
};

const STATUS_CLASSES: Record<ArticleStatus, string> = {
  published: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  scheduled: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  draft: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
};

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeAsciiSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  if (cleaned.length >= 2) return cleaned;
  return `article-${Date.now().toString(36)}`;
}

export default function AdminArticlesTab() {
  const { refresh } = useClinic();
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<"all" | ArticleStatus>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal state
  const [editingId, setEditingId] = useState<string | null | "new">(null);
  const [slug, setSlug] = useState<string>("");
  const [title, setTitle] = useState<string>("");
  const [excerpt, setExcerpt] = useState<string>("");
  const [content, setContent] = useState<string>("");
  const [category, setCategory] = useState<string>("سلامت دهان");
  const [tagsText, setTagsText] = useState<string>("");
  const [coverImage, setCoverImage] = useState<string>(CLINIC_IMAGES.smileWhite);
  const [readTimeMinutes, setReadTimeMinutes] = useState<string>("5");
  const [status, setStatus] = useState<ArticleStatus>("draft");
  const [publishedDateIso, setPublishedDateIso] = useState<string>(todayIsoDate());
  const [authorName, setAuthorName] = useState<string>("تیم علمی دنت‌فلو");
  const [seoTitle, setSeoTitle] = useState<string>("");
  const [seoDescription, setSeoDescription] = useState<string>("");
  const [featured, setFeatured] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // AI Draft Generator state
  const [aiTopic, setAiTopic] = useState<string>("");
  const [aiKeywords, setAiKeywords] = useState<string>("");
  const [aiTone, setAiTone] = useState<"specialized" | "friendly" | "simple">("specialized");
  const [aiLength, setAiLength] = useState<"short" | "medium" | "long">("medium");
  const [generating, setGenerating] = useState<boolean>(false);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<ArticleItem[]>("/api/admin/content/articles");
      setArticles(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت مقالات.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const openNew = () => {
    setEditingId("new");
    setSlug("");
    setTitle("");
    setExcerpt("");
    setContent("<p>محتوای علمی مقاله را اینجا بنویسید یا از دستیار هوشمند پیش‌نویس بگیرید...</p>");
    setCategory("سلامت دهان");
    setTagsText("دندانپزشکی، سلامت دهان");
    setCoverImage(CLINIC_IMAGES.smileWhite);
    setReadTimeMinutes("5");
    setStatus("draft");
    setPublishedDateIso(todayIsoDate());
    setAuthorName("تیم علمی دنت‌فلو");
    setSeoTitle("");
    setSeoDescription("");
    setFeatured(false);
    setAiTopic("");
    setAiKeywords("");
  };

  const openEdit = (art: ArticleItem) => {
    setEditingId(art.id);
    setSlug(art.slug);
    setTitle(art.title);
    setExcerpt(art.excerpt);
    setContent(art.content);
    setCategory(art.category);
    setTagsText(art.tags.join("، "));
    setCoverImage(art.coverImage);
    setReadTimeMinutes(String(art.readTimeMinutes));
    setStatus(art.status);
    setPublishedDateIso(art.publishedAt ? art.publishedAt.slice(0, 10) : todayIsoDate());
    setAuthorName(art.authorName);
    setSeoTitle(art.seoTitle ?? "");
    setSeoDescription(art.seoDescription ?? "");
    setFeatured(art.featured);
    setAiTopic(art.title);
    setAiKeywords(art.tags.join("، "));
  };

  const handleUploadCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadAdminImage(file);
      setCoverImage(url);
      toast.success("تصویر شاخص بارگذاری شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بارگذاری تصویر.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleGenerateAiDraft = async () => {
    if (generating) return;
    const parsed = articleGenerateSchema.safeParse({
      topic: aiTopic.trim() || title.trim(),
      category: category.trim() || "سلامت دهان",
      keywords: aiKeywords.trim() || undefined,
      tone: aiTone,
      length: aiLength
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "لطفاً موضوع مقاله را وارد کنید.");
      return;
    }

    setGenerating(true);
    try {
      const draft = await apiPost<GeneratedDraftResponse>("/api/admin/content/articles/generate", parsed.data);
      setTitle(draft.title);
      setExcerpt(draft.excerpt);
      setCategory(draft.category || category);
      setReadTimeMinutes(String(draft.readTimeMinutes || 5));
      setTagsText((draft.tags ?? []).join("، "));
      setContent(draft.content);
      if (!slug.trim()) {
        setSlug(makeAsciiSlug(parsed.data.topic));
      }
      if (!seoTitle.trim()) {
        setSeoTitle(draft.title.slice(0, 140));
      }
      if (!seoDescription.trim()) {
        setSeoDescription(draft.excerpt.slice(0, 280));
      }
      toast.success(
        draft.isFallback
          ? "پیش‌نویس ساختاریافته آماده شد (حالت آفلاین هوش مصنوعی)."
          : "پیش‌نویس مقاله با هوش مصنوعی تولید شد."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تولید پیش‌نویس مقاله.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId || saving) return;

    const tags = tagsText
      .split(/[،,]/g)
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      slug: (slug.trim() || makeAsciiSlug(title)).toLowerCase(),
      title: title.trim(),
      excerpt: excerpt.trim(),
      content: content.trim(),
      category: category.trim(),
      tags,
      coverImage: coverImage.trim(),
      readTimeMinutes: Number(readTimeMinutes) || 5,
      status,
      publishedAt: `${publishedDateIso || todayIsoDate()}T09:00:00.000Z`,
      authorName: authorName.trim(),
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      featured
    };

    const parsed = articleUpsertSchema.safeParse(payload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "لطفاً تمام فیلدهای الزامی مقاله را با دقت تکمیل کنید.");
      return;
    }

    setSaving(true);
    try {
      if (editingId === "new") {
        await apiPost("/api/admin/content/articles", parsed.data);
        toast.success("مقاله جدید ذخیره شد.");
      } else {
        await apiPut(`/api/admin/content/articles/${editingId}`, parsed.data);
        toast.success("مقاله به‌روزرسانی شد.");
      }
      setEditingId(null);
      await loadArticles();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره مقاله.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/admin/content/articles/${id}`);
      toast.success("مقاله حذف شد.");
      setConfirmDeleteId(null);
      await loadArticles();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف مقاله.");
    }
  };

  const filtered = articles.filter((a) => statusFilter === "all" || a.status === statusFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <span>مدیریت مجله علمی و تولید محتوای هوشمند</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            نگارش، ویرایش، زمان‌بندی انتشار و تولید پیش‌نویس تخصصی با هوش مصنوعی
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>مقاله جدید</span>
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "all", label: "همه مقالات" },
            { id: "published", label: "منتشرشده" },
            { id: "scheduled", label: "زمان‌بندی‌شده" },
            { id: "draft", label: "پیش‌نویس" }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              statusFilter === tab.id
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
          مقاله‌ای در این وضعیت یافت نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((art) => (
            <div
              key={art.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex flex-col justify-between gap-4"
            >
              <div className="flex gap-3.5">
                <div className="w-24 h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                  <SmartImage src={art.coverImage} alt={art.title} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${STATUS_CLASSES[art.status]}`}>
                      {STATUS_LABELS[art.status]}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300">
                      {art.category}
                    </span>
                    {art.featured ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1">
                        <Star className="h-3 w-3" />
                        برگزیده
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">{art.title}</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {art.authorName} · {toPersianDigits(art.readTimeMinutes)} دقیقه ·{" "}
                    {formatIsoDateToJalali(art.publishedAt)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-mono text-slate-400 truncate max-w-[55%]" dir="ltr">
                  /articles/{art.slug}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(art)}
                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-teal-600 inline-flex items-center gap-1"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ویرایش</span>
                  </button>
                  {confirmDeleteId === art.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDelete(art.id)}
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
                      onClick={() => setConfirmDeleteId(art.id)}
                      aria-label="حذف مقاله"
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

      {/* Article Editor Modal */}
      {editingId ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-5 my-8 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId === "new" ? "افزودن مقاله جدید" : "ویرایش مقاله"}
              </h3>
              <button type="button" onClick={() => setEditingId(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            {/* AI Draft Assistant */}
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-800 dark:text-teal-300">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>دستیار تولید پیش‌نویس مقاله با هوش مصنوعی</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="موضوع مقاله (مثال: مراقبت بعد از ایمپلنت)"
                  className="sm:col-span-2 h-9 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 px-3 text-xs"
                />
                <input
                  type="text"
                  value={aiKeywords}
                  onChange={(e) => setAiKeywords(e.target.value)}
                  placeholder="کلمات کلیدی (با ویرگول)"
                  className="h-9 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 px-3 text-xs"
                />
                <div className="flex gap-2">
                  <select
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value as "specialized" | "friendly" | "simple")}
                    className="flex-1 h-9 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 px-2 text-xs"
                  >
                    <option value="specialized">علمی و دقیق</option>
                    <option value="friendly">صمیمی</option>
                    <option value="simple">ساده و روان</option>
                  </select>
                  <select
                    value={aiLength}
                    onChange={(e) => setAiLength(e.target.value as "short" | "medium" | "long")}
                    className="w-24 h-9 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 px-2 text-xs"
                  >
                    <option value="short">کوتاه</option>
                    <option value="medium">متوسط</option>
                    <option value="long">جامع</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerateAiDraft()}
                  className="h-9 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  <span>تولید پیش‌نویس هوشمند</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان مقاله *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">نامک انگلیسی (Slug) *</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="implant-care-guide"
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left font-mono"
                />
              </div>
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
                <label className="block text-xs font-semibold mb-1">نویسنده *</label>
                <input
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">وضعیت انتشار</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ArticleStatus)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="draft">پیش‌نویس</option>
                  <option value="scheduled">زمان‌بندی‌شده</option>
                  <option value="published">منتشرشده</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">تاریخ انتشار (شمسی)</label>
                <JalaliDateInput value={publishedDateIso} onChange={setPublishedDateIso} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">زمان مطالعه (دقیقه)</label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  max={60}
                  value={readTimeMinutes}
                  onChange={(e) => setReadTimeMinutes(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">برچسب‌ها (جدا شده با ویرگول)</label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="ایمپلنت، بهداشت دهان"
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">خلاصه مقاله *</label>
              <textarea
                rows={2}
                required
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">تصویر شاخص</label>
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-24 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 shrink-0">
                  <SmartImage src={coverImage} alt="پیش‌نمایش" className="w-full h-full object-cover" />
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  className="flex-1 min-w-[200px] h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
                <label className="h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  <span>آپلود تصویر</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void handleUploadCover(e)} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">متن کامل مقاله *</label>
              <AdminRichEditor value={content} onChange={setContent} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان سئو (اختیاری)</label>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">توضیحات متای سئو (اختیاری)</label>
                <input
                  type="text"
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              <span>نمایش به‌عنوان مقاله برگزیده</span>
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
                <span>ذخیره مقاله</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
