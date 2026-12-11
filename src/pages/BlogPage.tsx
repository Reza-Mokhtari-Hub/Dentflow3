import { useEffect, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { apiGet } from "../lib/api";
import { toPersianDigits } from "../lib/format";
import { formatDateToJalaliString } from "../lib/jalali";
import type { ArticleItem } from "../types";
import Link from "../components/common/Link";
import SmartImage from "../components/common/SmartImage";

interface PaginatedArticles {
  items: ArticleItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export default function BlogPage() {
  const [search, setSearch] = useState<string>("");
  const [category, setCategory] = useState<string>("all");
  const [page, setPage] = useState<number>(1);
  const [result, setResult] = useState<PaginatedArticles | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiGet<PaginatedArticles>("/api/public/articles?page=1&limit=24")
      .then((res) => {
        if (!active) return;
        const unique = Array.from(
          new Set(res.items.map((a) => (a.category || "").trim()).filter(Boolean))
        );
        setCategories(unique);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: "9",
      ...(category !== "all" ? { category } : {}),
      ...(search.trim() ? { search: search.trim() } : {})
    });

    apiGet<PaginatedArticles>(`/api/public/articles?${params.toString()}`)
      .then((res) => {
        if (active) {
          setResult(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "خطا در دریافت مقالات");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, category, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          مجله علمی سلامت دهان و دندان
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          مطالب آموزشی کاربردی درباره نگهداری ایمپلنت، مقایسه روش‌های زیبایی، ارتودنسی و مراقبت‌های روزانه دهان.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              category === "all"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            همه مقالات
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                category === cat
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="جستجو در عنوان یا موضوع مقالات..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-10 pl-4 py-2 text-sm focus:outline-none focus:border-teal-600"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-rose-600 dark:text-rose-400">
          {error}
        </div>
      ) : !result || result.items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900 dark:text-white">مقاله‌ای در این بخش یافت نشد</p>
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setSearch("");
              setPage(1);
            }}
            className="text-sm text-teal-700 dark:text-teal-400 font-medium hover:underline"
          >
            نمایش همه مقالات
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {result.items.map((art) => (
              <Link
                key={art.id}
                to={`/blog/${art.slug}`}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden flex flex-col hover:border-teal-500 transition-colors"
              >
                <div className="h-48 overflow-hidden">
                  <SmartImage
                    src={art.coverImage}
                    alt={art.title}
                    fallbackTitle={art.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{art.category}</span>
                      {(() => {
                        const dt = art.publishedAt ? new Date(art.publishedAt) : null;
                        return dt && !Number.isNaN(dt.getTime()) ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{toPersianDigits(formatDateToJalaliString(dt))}</span>
                          </>
                        ) : null;
                      })()}
                      <span aria-hidden="true"> · </span>
                      <span>{toPersianDigits(art.readTimeMinutes)} دقیقه مطالعه</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors line-clamp-2">
                      {art.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                      {art.excerpt}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">{art.authorName}</span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                      <span>ادامه مطلب</span>
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {result.totalPages > 1 ? (
            <div className="flex items-center justify-center gap-2 pt-4">
              {Array.from({ length: result.totalPages }).map((_, idx) => {
                const p = idx + 1;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`h-9 min-w-9 px-3 rounded-lg text-sm font-medium tabular-nums transition-colors ${
                      page === p
                        ? "bg-teal-600 text-white"
                        : "border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-500"
                    }`}
                  >
                    {toPersianDigits(p)}
                  </button>
                );
              })}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
