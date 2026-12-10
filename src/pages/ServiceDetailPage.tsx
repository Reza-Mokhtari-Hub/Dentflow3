import { useEffect, useState } from "react";
import { ArrowRight, Calendar, CheckCircle2, Clock, Layers } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { apiGet } from "../lib/api";
import { formatToman, toPersianDigits } from "../lib/format";
import { sanitizeHtml } from "../lib/sanitizeHtml";
import type { ServiceItem } from "../types";
import Link from "../components/common/Link";
import SmartImage from "../components/common/SmartImage";

export default function ServiceDetailPage({ slug }: { slug: string }) {
  const { data } = useClinic();
  const [service, setService] = useState<ServiceItem | null>(() => {
    return data?.services.find((s) => s.slug === slug || s.id === slug) ?? null;
  });
  const [loading, setLoading] = useState<boolean>(!service);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const cached = data?.services.find((s) => s.slug === slug || s.id === slug);
    if (cached) {
      setService(cached);
      setLoading(false);
      return;
    }

    setLoading(true);
    apiGet<ServiceItem>(`/api/public/services/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (active) {
          setService(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "خدمت مورد نظر یافت نشد.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, data?.services]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="h-8 w-48 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error || !service) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">خدمت مورد نظر یافت نشد</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{error || "احتمالاً این خدمت در حال حاضر غیرفعال است."}</p>
        <Link to="/services" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-400">
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>بازگشت به فهرست خدمات</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:text-teal-600">صفحه اصلی</Link>
        <span>/</span>
        <Link to="/services" className="hover:text-teal-600">خدمات</Link>
        <span>/</span>
        <span className="text-slate-800 dark:text-slate-200 font-medium">{service.title}</span>
      </div>

      {/* Hero Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 h-64 sm:h-80 lg:h-auto rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
          <SmartImage src={service.coverImage} alt={service.title} fallbackTitle={service.title} loading="eager" />
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">{service.title}</h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {service.shortDescription}
            </p>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">تعرفه پایه</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {formatToman(service.priceFrom)}
                  {service.priceTo ? ` تا ${formatToman(service.priceTo)}` : ""}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>مدت هر جلسه</span>
                </div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {toPersianDigits(service.durationMinutes)} دقیقه
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>تعداد جلسات</span>
                </div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {toPersianDigits(service.sessionsCount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">دوره نقاهت</div>
                <div className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 text-xs leading-relaxed">
                  {toPersianDigits(service.recoveryTime)}
                </div>
              </div>
            </div>
          </div>

          <Link
            to={`/booking?service=${encodeURIComponent(service.id)}`}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>رزرو نوبت برای {service.title}</span>
          </Link>
        </div>
      </div>

      {/* Full Description */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8">
          <div
            className="editorial-prose text-sm sm:text-base"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(service.fullDescription) }}
          />
        </div>

        {/* Ideal for */}
        <div className="lg:col-span-5 space-y-6">
          {service.idealFor.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">مناسب برای چه کسانی است؟</h2>
              <ul className="space-y-2.5">
                {service.idealFor.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {service.faqs.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">سوالات متداول این درمان</h2>
              <div className="space-y-4">
                {service.faqs.map((f, idx) => (
                  <div key={idx} className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{f.question}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Treatment Steps */}
      {service.steps.length > 0 ? (
        <div className="space-y-5">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">مراحل انجام درمان در کلینیک</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {service.steps.map((step, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-2"
              >
                <div className="text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                  مرحله {toPersianDigits(idx + 1)}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{step.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
