import { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { toPersianDigits } from "../lib/format";
import Link from "../components/common/Link";

export default function FaqPage() {
  const { data, loading } = useClinic();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [openId, setOpenId] = useState<string | null>(null);

  const faqs = data?.faqs ?? [];

  const categories = useMemo(() => {
    const unique = Array.from(new Set(faqs.map((f) => f.category).filter(Boolean)));
    return ["all", ...unique];
  }, [faqs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return faqs.filter((f) => {
      const catOk = selectedCategory === "all" || f.category === selectedCategory;
      const searchOk =
        !q || f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [faqs, selectedCategory, search]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          پرسش‌های متداول مراجعین
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          پاسخ سوالاتی درباره نوبت‌دهی، ایمپلنت، زیبایی، پرداخت اقساطی، بیمه‌های تکمیلی و مراقبت‌های پس از درمان.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedCategory === cat
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {cat === "all" ? "همه موضوعات" : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو در سوالات..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-10 pl-4 py-2 text-sm focus:outline-none focus:border-teal-600"
          />
        </div>
      </div>

      {loading && !data ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center space-y-2">
          <p className="text-sm text-slate-600 dark:text-slate-400">موردی مطابق جستجوی شما یافت نشد.</p>
          <p className="text-xs text-slate-500">
            می‌توانید سوال خود را در بخش{" "}
            <Link to="/assistant" className="text-teal-700 dark:text-teal-400 font-semibold underline">
              دستیار هوشمند
            </Link>{" "}
            یا{" "}
            <Link to="/contact" className="text-teal-700 dark:text-teal-400 font-semibold underline">
              فرم تماس
            </Link>{" "}
            مطرح کنید.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a]">
          {filtered.map((faq, idx) => {
            const isOpen = openId === faq.id;
            return (
              <div key={faq.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : faq.id)}
                  className="w-full px-6 py-4 text-right flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400 dark:text-slate-500 block tabular-nums">
                      {toPersianDigits(String(idx + 1).padStart(2, "0"))} · {faq.category}
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white block">
                      {faq.question}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen ? (
                  <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {faq.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
