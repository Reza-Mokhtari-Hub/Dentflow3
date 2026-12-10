import React, { useEffect, useState } from "react";
import { Plus, Edit3, Trash2, Sparkles, Upload, Save, X, FileText } from "lucide-react";
import type { BlogPost, CmsPage } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import RichTextEditor from "./RichTextEditor";
import ConfirmDialog from "./ui/ConfirmDialog";
import ImageWithFallback from "./ui/ImageWithFallback";

interface ArticlesTabProps {
  posts: BlogPost[];
  setPosts: React.Dispatch<React.SetStateAction<BlogPost[]>>;
  adminToken: string | null;
}

const PRESET_COVERS = [
  { label: "ایمپلنت دیجیتال", url: "/images/service-cosmetic-implant.jpg" },
  { label: "لمینت و زیبایی", url: "/images/laminate-after.jpg" },
  { label: "سفیدکردن دندان", url: "/images/bleaching-after.jpg" },
  { label: "فضای کلینیک", url: "/images/hero-clinic-interior.jpg" },
];

export default function ArticlesTab({ posts, setPosts, adminToken }: ArticlesTabProps) {
  const [subTab, setSubTab] = useState<"articles" | "cms">("articles");
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BlogPost | null>(null);
  const [aiTopic, setAiTopic] = useState("");

  const [form, setForm] = useState({
    title: "",
    excerpt: "",
    category: "ایمپلنت",
    readTime: "مطالعه ۵ دقیقه",
    imageUrl: "/images/service-cosmetic-implant.jpg",
    content: "<h2>مقدمه</h2><p>متن مقاله علمی...</p>",
    status: "published" as "published" | "draft" | "scheduled",
    tagsInput: "دندانپزشکی، ایمپلنت",
    seoTitle: "",
    seoDescription: "",
  });

  // CMS Pages state
  const [cmsPages, setCmsPages] = useState<CmsPage[]>([]);
  const [cmsSlug, setCmsSlug] = useState("");
  const [cmsTitle, setCmsTitle] = useState("");
  const [cmsCategory, setCmsCategory] = useState("راهنمای بیمار");
  const [cmsStatus, setCmsStatus] = useState<"published" | "draft">("published");
  const [cmsMetaTitle, setCmsMetaTitle] = useState("");
  const [cmsMetaDescription, setCmsMetaDescription] = useState("");
  const [cmsContent, setCmsContent] = useState("<p>محتوای صفحه اطلاع‌رسانی کلینیک...</p>");

  const loadCmsPages = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; pages: CmsPage[] }>("/api/cms/pages", {
        token: adminToken,
      });
      setCmsPages(res.pages || []);
    } catch {
      // ignore if user doesn't have cms:read
    }
  };

  useEffect(() => {
    void loadCmsPages();
  }, []);

  const openCreate = () => {
    setEditingPost(null);
    setForm({
      title: "",
      excerpt: "",
      category: "ایمپلنت",
      readTime: "مطالعه ۵ دقیقه",
      imageUrl: "/images/service-cosmetic-implant.jpg",
      content: "<h2>مقدمه</h2><p>متن مقاله علمی...</p>",
      status: "published",
      tagsInput: "دندانپزشکی، مراقبت",
      seoTitle: "",
      seoDescription: "",
    });
    setIsCreating(true);
  };

  const openEdit = (post: BlogPost) => {
    setIsCreating(false);
    setEditingPost(post);
    setForm({
      title: post.title,
      excerpt: post.excerpt,
      category: post.category,
      readTime: post.readTime,
      imageUrl: post.imageUrl || "/images/service-cosmetic-implant.jpg",
      content: post.content || "",
      status: post.status || "published",
      tagsInput: (post.tags || []).join("، "),
      seoTitle: post.seoTitle || "",
      seoDescription: post.seoDescription || "",
    });
  };

  const handleGenerateArticle = async () => {
    if (!aiTopic.trim()) {
      toast.warning("لطفاً موضوع مقاله را وارد کنید.");
      return;
    }
    setAiGenerating(true);
    try {
      const generated = await apiFetch<Partial<BlogPost>>("/api/articles/generate", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          topic: aiTopic.trim(),
          category: form.category,
          mode: "generate",
        }),
      });
      setForm((prev) => ({
        ...prev,
        title: generated.title || prev.title,
        excerpt: generated.excerpt || prev.excerpt,
        category: generated.category || prev.category,
        readTime: generated.readTime || prev.readTime,
        imageUrl: generated.imageUrl || prev.imageUrl,
        content: generated.content || prev.content,
      }));
      toast.success("پیش‌نویس مقاله با هوش مصنوعی تولید شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تولید مقاله.");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const res = await apiFetch<{ url: string }>("/api/upload", {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({ file: reader.result, fileName: file.name }),
        });
        setForm((prev) => ({ ...prev, imageUrl: res.url }));
        toast.success("تصویر کاور آپلود شد.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "خطا در آپلود کاور.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      toast.error("عنوان و متن مقاله الزامی است.");
      return;
    }
    setBusy(true);
    const payload = {
      title: form.title.trim(),
      excerpt: form.excerpt.trim(),
      category: form.category.trim(),
      readTime: form.readTime.trim(),
      imageUrl: form.imageUrl.trim(),
      content: form.content,
      status: form.status,
      tags: form.tagsInput
        .split(/[,،]+/)
        .map((t) => t.trim())
        .filter(Boolean),
      seoTitle: form.seoTitle.trim() || undefined,
      seoDescription: form.seoDescription.trim() || undefined,
    };

    try {
      if (editingPost) {
        const res = await apiFetch<{ article: BlogPost }>(`/api/articles/${editingPost.id}`, {
          method: "PUT",
          token: adminToken,
          body: JSON.stringify(payload),
        });
        setPosts((prev) => prev.map((p) => (p.id === editingPost.id ? res.article : p)));
        setEditingPost(null);
        toast.success("مقاله با موفقیت بروزرسانی شد.");
      } else {
        const res = await apiFetch<{ article: BlogPost }>("/api/articles", {
          method: "POST",
          token: adminToken,
          body: JSON.stringify(payload),
        });
        setPosts((prev) => [res.article, ...prev]);
        setIsCreating(false);
        toast.success(payload.status === "draft" ? "پیش‌نویس مقاله ذخیره شد." : "مقاله جدید منتشر شد.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره مقاله.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/articles/${deleteTarget.id}`, {
        method: "DELETE",
        token: adminToken,
      });
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      if (editingPost?.id === deleteTarget.id) setEditingPost(null);
      setDeleteTarget(null);
      toast.success("مقاله حذف شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف مقاله.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCmsPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmsSlug.trim() || !cmsTitle.trim()) {
      toast.error("شناسه Slug و عنوان صفحه الزامی است.");
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ page: CmsPage }>("/api/cms/pages", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          slug: cmsSlug.trim().toLowerCase(),
          title: cmsTitle.trim(),
          category: cmsCategory.trim(),
          status: cmsStatus,
          metaTitle: cmsMetaTitle.trim() || undefined,
          metaDescription: cmsMetaDescription.trim() || undefined,
          content: cmsContent,
        }),
      });
      setCmsPages((prev) => {
        const exists = prev.some((p) => p.slug === res.page.slug);
        return exists ? prev.map((p) => (p.slug === res.page.slug ? res.page : p)) : [...prev, res.page];
      });
      toast.success("صفحه CMS ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره صفحه CMS.");
    } finally {
      setBusy(false);
    }
  };

  const showEditor = isCreating || Boolean(editingPost);

  return (
    <div className="space-y-6 text-right" id="articles-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            مدیریت مقالات، دانشنامه و صفحات CMS
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            انتشار یا پیش‌نویس مقالات علمی، تنظیمات SEO، برچسب‌ها و مدیریت صفحات اطلاع‌رسانی کلینیک
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("articles")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
              subTab === "articles"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
            }`}
          >
            مقالات ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("cms")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 ${
              subTab === "cms"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>صفحات CMS ({cmsPages.length})</span>
          </button>
          {subTab === "articles" && (
            <button
              type="button"
              onClick={() => (showEditor ? (setIsCreating(false), setEditingPost(null)) : openCreate())}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5"
            >
              {showEditor ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showEditor ? "بازگشت به لیست" : "نوشتن مقاله جدید"}</span>
            </button>
          )}
        </div>
      </div>

      {subTab === "cms" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSaveCmsPage} className="lg:col-span-7 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">ایجاد / ویرایش صفحه محتوایی</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                dir="ltr"
                value={cmsSlug}
                onChange={(e) => setCmsSlug(e.target.value)}
                placeholder="slug (e.g. post-op-care)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
              <input
                type="text"
                required
                value={cmsTitle}
                onChange={(e) => setCmsTitle(e.target.value)}
                placeholder="عنوان صفحه"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
              />
              <input
                type="text"
                value={cmsCategory}
                onChange={(e) => setCmsCategory(e.target.value)}
                placeholder="دسته‌بندی"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <select
                value={cmsStatus}
                onChange={(e) => setCmsStatus(e.target.value as "published" | "draft")}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
              >
                <option value="published">منتشر شده (عمومی)</option>
                <option value="draft">پیش‌نویس (مخفی از عموم)</option>
              </select>
              <input
                type="text"
                value={cmsMetaTitle}
                onChange={(e) => setCmsMetaTitle(e.target.value)}
                placeholder="عنوان سئو (Meta Title)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={cmsMetaDescription}
                onChange={(e) => setCmsMetaDescription(e.target.value)}
                placeholder="توضیحات سئو (Meta Description)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <RichTextEditor value={cmsContent} onChange={setCmsContent} adminToken={adminToken} />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 rounded-xl bg-teal-700 text-white font-extrabold flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>ذخیره صفحه CMS</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 space-y-2.5">
            {cmsPages.map((pg) => (
              <div
                key={pg.id}
                className="p-4 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-extrabold text-slate-900 dark:text-white">{pg.title}</p>
                  <span className="font-mono text-slate-400" dir="ltr">
                    /api/public/cms/{pg.slug}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded font-bold ${pg.status === "published" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    {pg.status === "published" ? "منتشرشده" : "پیش‌نویس"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCmsSlug(pg.slug);
                      setCmsTitle(pg.title);
                      setCmsCategory(pg.category);
                      setCmsStatus(pg.status);
                      setCmsMetaTitle(pg.metaTitle || "");
                      setCmsMetaDescription(pg.metaDescription || "");
                      setCmsContent(pg.content);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold"
                  >
                    ویرایش
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : showEditor ? (
        <form onSubmit={handleSave} className="space-y-5 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              placeholder="موضوع مقاله را برای تولید پیش‌نویس با هوش مصنوعی بنویسید..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
            />
            <button
              type="button"
              disabled={aiGenerating}
              onClick={() => void handleGenerateArticle()}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>{aiGenerating ? "در حال تولید..." : "تولید با هوش مصنوعی"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="عنوان مقاله *"
              className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
            />
            <input
              type="text"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              placeholder="دسته‌بندی"
              className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <select
              value={form.status}
              onChange={(e) =>
                setForm((p) => ({ ...p, status: e.target.value as "published" | "draft" | "scheduled" }))
              }
              className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="published">منتشر شده</option>
              <option value="draft">پیش‌نویس (مخفی در سایت)</option>
              <option value="scheduled">زمان‌بندی‌شده</option>
            </select>
          </div>

          <textarea
            rows={2}
            value={form.excerpt}
            onChange={(e) => setForm((p) => ({ ...p, excerpt: e.target.value }))}
            placeholder="چکیده دو خطی مقاله..."
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs resize-none"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              value={form.tagsInput}
              onChange={(e) => setForm((p) => ({ ...p, tagsInput: e.target.value }))}
              placeholder="برچسب‌ها (با کاما جدا کنید)"
              className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={form.seoTitle}
              onChange={(e) => setForm((p) => ({ ...p, seoTitle: e.target.value }))}
              placeholder="عنوان سئو (SEO Title)"
              className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={form.seoDescription}
              onChange={(e) => setForm((p) => ({ ...p, seoDescription: e.target.value }))}
              placeholder="توضیح متا سئو"
              className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {PRESET_COVERS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setForm((p) => ({ ...p, imageUrl: preset.url }))}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  form.imageUrl === preset.url
                    ? "bg-teal-700 text-white border-teal-700"
                    : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                }`}
              >
                {preset.label}
              </button>
            ))}
            <label className="px-3 py-1.5 rounded-lg border border-dashed border-teal-600 text-teal-700 dark:text-teal-400 text-xs font-bold flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>آپلود کاور دلخواه</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleCoverUpload(e)}
                className="hidden"
              />
            </label>
          </div>

          <RichTextEditor
            value={form.content}
            onChange={(val) => setForm((p) => ({ ...p, content: val }))}
            adminToken={adminToken}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setEditingPost(null);
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              <span>{busy ? "در حال ذخیره..." : "ثبت و ذخیره مقاله"}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {posts.map((post) => (
            <div
              key={post.id}
              className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-video bg-slate-100 dark:bg-slate-900 relative">
                  <ImageWithFallback
                    src={post.imageUrl}
                    fallbackSrc="/images/service-cosmetic-implant.jpg"
                    alt={post.title}
                    className="w-full h-full object-cover"
                  />
                  {post.status && post.status !== "published" && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-lg bg-amber-600 text-white text-[10px] font-black">
                      {post.status === "draft" ? "پیش‌نویس" : "زمان‌بندی‌شده"}
                    </span>
                  )}
                </div>
                <div className="p-4 space-y-2">
                  <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                    {post.category} • {post.date}
                  </span>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                    {post.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {post.excerpt}
                  </p>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(post)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>ویرایش</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(post)}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="حذف مقاله"
        message={`آیا از حذف مقاله «${deleteTarget?.title || ""}» مطمئن هستید؟`}
        loading={busy}
      />
    </div>
  );
}
