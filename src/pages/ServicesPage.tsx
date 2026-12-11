import { useMemo, useState } from "react";
import { ArrowLeft, Clock, Search } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { formatToman, toPersianDigits } from "../lib/format";
import Link from "../components/common/Link";
import ServiceIcon from "../components/common/ServiceIcon";
import SmartImage from "../components/common/SmartImage";

type SortMode = "order" | "price_asc" | "price_desc";

export default function ServicesPage() {
  const { data, loading } = useClinic();
  const [search, setSearch] = useState<string>("");
  const [sortMode, setSortMode] = useState<SortMode>("order");

  const services = useMemo(() => {
    const list = data?.services ?? [];
    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.shortDescription.toLowerCase().includes(q)
        )
      : list;

    return filtered.slice().sort((a, b) => {
      if (sortMode === "price_asc") return a.priceFrom - b.priceFrom;
      if (sortMode === "price_desc") return b.priceFrom - a.priceFrom;
      return a.order - b.order;
    });
  }, [data?.services, search, sortMode]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          خدمات تخصصی دندانپزشکی
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          تمامی خدمات درمانی و زیبایی با تعرفه شفاف، تجهیزات دیجیتال روز و استاندارد کامل استریلیزاسیون ارائه می‌شوند.
        </p>
      </div>

      {/* Filter & Sort Controls */}
      <div className="flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی خدمت (مثلاً ایمپلنت، لمینت، ارتودنسی...)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-10 pl-4 py-2.5 text-sm focus:outline-none focus:border-teal-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 self-start">
          {(
            [
              { id: "order", label: "پیش‌فرض" },
              { id: "price_asc", label: "ارزان‌ترین" },
              { id: "price_desc", label: "تخصصی‌تر" }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSortMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sortMode === tab.id
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            {search.trim() ? "خدمتی با این جستجو یافت نشد" : "در حال حاضر خدمتی ثبت نشده است"}
          </p>
          {search.trim() ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="text-sm text-teal-700 dark:text-teal-400 font-medium hover:underline"
            >
              نمایش همه خدمات
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {services.map((srv, index) => (
            <Link
              key={srv.id}
              to={`/services/${srv.slug}`}
              className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden flex flex-col hover:border-teal-500 transition-colors"
            >
              <div className="h-48 overflow-hidden">
                <SmartImage
                  src={srv.coverImage}
                  alt={srv.title}
                  fallbackTitle={srv.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">{toPersianDigits(String(index + 1).padStart(2, "0"))}.</span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                      <span className="tabular-nums">{toPersianDigits(srv.durationMinutes)} دقیقه</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-teal-700 dark:text-teal-400">
                      <ServiceIcon name={srv.iconName} className="h-5 w-5" />
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                      {srv.title}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {srv.shortDescription}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    از {formatToman(srv.priceFrom)}
                  </span>
                  <span className="text-xs font-medium text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                    <span>مشاهده جزئیات</span>
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
