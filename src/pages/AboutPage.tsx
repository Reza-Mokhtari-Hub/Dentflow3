import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { toPersianDigits } from "../lib/format";
import { CLINIC_IMAGES } from "../lib/images";
import Link from "../components/common/Link";
import SmartImage from "../components/common/SmartImage";

export default function AboutPage() {
  const { data } = useClinic();
  const settings = data?.siteSettings;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      {/* Intro Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 space-y-5 flex flex-col justify-center">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white text-balance">
            درباره {settings?.clinicName || "کلینیک دندانپزشکی دنت‌فلو"}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-[1.9]">
            {settings?.aboutStory ||
              "کلینیک دنت‌فلو با رویکرد دندانپزشکی دیجیتال و احترام به آرامش و آگاهی بیمار فعالیت می‌کند."}
          </p>
          {settings?.aboutValues.length ? (
            <ul className="space-y-3 pt-2">
              {settings.aboutValues.map((val, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm sm:text-base text-slate-800 dark:text-slate-200">
                  <CheckCircle2 className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{val}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="lg:col-span-6 min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
          <SmartImage
            src={CLINIC_IMAGES.waitingRoom}
            alt="فضای پذیرش و انتظار کلینیک دنت‌فلو"
            fallbackTitle="فضای آرامش‌بخش کلینیک دنت‌فلو"
            loading="eager"
          />
        </div>
      </div>

      {/* Sterilization & Equipment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 order-2 lg:order-1">
          <SmartImage
            src={CLINIC_IMAGES.teamAtWork}
            alt="تیم درمانی و استریلیزاسیون کلینیک"
            fallbackTitle="تجهیزات استریل کلاس B"
          />
        </div>

        <div className="lg:col-span-6 space-y-5 flex flex-col justify-center order-1 lg:order-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>پروتکل کنترل عفونت و تجهیزات</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            زنجیره کامل استریلیزاسیون و فناوری دیجیتال
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {settings?.sterilizationProtocol}
          </p>
          {settings?.equipmentHighlights.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {settings.equipmentHighlights.map((eq, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                >
                  <span className="font-mono text-xs text-teal-700 dark:text-teal-400 block mb-1 tabular-nums">
                    {toPersianDigits(String(idx + 1).padStart(2, "0"))}.
                  </span>
                  {eq}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Stats */}
      {settings?.trustStats.length ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {settings.trustStats.map((stat, idx) => (
            <div key={idx} className="space-y-1">
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {toPersianDigits(stat.value)}
              </div>
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">{stat.label}</div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">آشنایی با پزشکان و رزرو نوبت</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            برنامه حضور هر پزشک و خدمات تخصصی را پیش از ثبت نوبت بررسی کنید.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/doctors"
            className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600"
          >
            پزشکان کلینیک
          </Link>
          <Link
            to="/booking"
            className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            رزرو آنلاین نوبت
          </Link>
        </div>
      </div>
    </div>
  );
}
