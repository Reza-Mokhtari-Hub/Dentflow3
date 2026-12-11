import { useEffect, useState } from "react";
import { ArrowRight, Calendar, Share2 } from "lucide-react";
import { apiGet } from "../lib/api";
import { toPersianDigits } from "../lib/format";
import { formatDateToJalaliString } from "../lib/jalali";
import { sanitizeHtml } from "../lib/sanitizeHtml";
import { toast } from "../lib/toast";
import type { ArticleItem } from "../types";
import Link from "../components/common/Link";
import SmartImage from "../components/common/SmartImage";

export default function ArticleDetailPage({ slug }: { slug: string }) {
  const [article, setArticle] = useState<ArticleItem | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiGet<ArticleItem>(`/api/public/articles/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (active) {
          setArticle(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "مقاله مورد نظر یافت نشد.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("نشانی مقاله کپی شد.");
    } catch {
      toast.error("کپی خودکار انجام نشد.");
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-6">
        <div className="h-8 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">مقاله مورد نظر یافت نشد</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{error}</p>
        <Link to="/blog" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-400">
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>بازگشت به مجله سلامت</span>
        </Link>
      </div>
    );
  }

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:text-teal-600">صفحه اصلی</Link>
        <span>/</span>
        <Link to="/blog" className="hover:text-teal-600">مجله سلامت</Link>
        <span>/</span>
        <span className="truncate">{article.category}</span>
      </div>

      <header className="space-y-4">
        <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
          <span>{article.category}</span>
          {(() => {
            const dt = article.publishedAt ? new Date(article.publishedAt) : null;
            return dt && !Number.isNaN(dt.getTime()) ? (
              <>
                <span aria-hidden="true"> · </span>
                <span>{toPersianDigits(formatDateToJalaliString(dt))}</span>
              </>
            ) : null;
          })()}
          <span aria-hidden="true"> · </span>
          <span>{toPersianDigits(article.readTimeMinutes)} دقیقه مطالعه</span>
        </div>

        <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight text-slate-900 dark:text-white text-balance">
          {article.title}
        </h1>

        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {article.excerpt}
        </p>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
          <span className="font-medium text-slate-800 dark:text-slate-200">نویسنده: {article.authorName}</span>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>کپی لینک مقاله</span>
          </button>
        </div>
      </header>

      <div className="h-64 sm:h-80 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
        <SmartImage src={article.coverImage} alt={article.title} fallbackTitle={article.title} loading="eager" />
      </div>

      <div
        className="editorial-prose text-base"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.content) }}
      />

      {article.tags.length > 0 ? (
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          برچسب‌ها: {article.tags.join(" · ")}
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">نیاز به معاینه یا مشاوره دارید؟</h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            برای بررسی دقیق وضعیت دهان و دندان خود می‌توانید نوبت مشاوره آنلاین ثبت کنید.
          </p>
        </div>
        <Link
          to="/booking"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Calendar className="h-4 w-4" aria-hidden="true" />
          <span>رزرو آنلاین نوبت</span>
        </Link>
      </div>
    </article>
  );
}
