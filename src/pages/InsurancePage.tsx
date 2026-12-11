import { CheckCircle2, FileText } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { toPersianDigits } from "../lib/format";
import Link from "../components/common/Link";

export default function InsurancePage() {
  const { data } = useClinic();
  const insurances = (data?.siteSettings.insurances ?? []).filter((i) => i.active);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="space-y-3 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          بیمه‌های تکمیلی طرف قرارداد
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {data?.siteSettings.clinicName || "کلینیک دندانپزشکی دنت‌فلو"} برای تسهیل دریافت هزینه‌های درمانی، با بیمه‌های تکمیلی زیر همکاری داشته و صورتحساب رسمی ممهور به مهر نظام پزشکی و رادیوگرافی ارائه می‌دهد.
        </p>
      </div>

      {insurances.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
          در حال حاضر فهرست بیمه‌ای ثبت نشده است.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {insurances.map((ins, idx) => (
            <div
              key={ins.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-2.5"
            >
              <div className="text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                {toPersianDigits(String(idx + 1).padStart(2, "0"))}.
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{ins.name}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{ins.coverageNote}</p>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
          <FileText className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          <h2>مدارک مورد نیاز برای بازپرداخت بیمه تکمیلی</h2>
        </div>
        <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
            <span>کارت ملی و معرفی‌نامه آنلاین یا استعلام کدملی از کارگزاری بیمه</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
            <span>گرافی دیجیتال پیش و پس از درمان (در کلینیک تهیه و تحویل داده می‌شود)</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
            <span>صورتحساب ریز درمان با کد خدمات و مهر پزشک معالج</span>
          </li>
        </ul>

        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            to="/contact"
            className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600"
          >
            استعلام پوشش بیمه
          </Link>
          <Link
            to="/booking"
            className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            رزرو نوبت آنلاین
          </Link>
        </div>
      </div>
    </div>
  );
}
