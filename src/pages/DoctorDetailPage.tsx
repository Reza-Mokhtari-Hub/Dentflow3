import { useEffect, useState } from "react";
import { ArrowRight, Award, Calendar, Clock, GraduationCap } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { apiGet } from "../lib/api";
import { formatToman, toPersianDigits } from "../lib/format";
import { JALALI_WEEKDAYS } from "../lib/jalali";
import type { DoctorItem } from "../types";
import Link from "../components/common/Link";
import SmartImage from "../components/common/SmartImage";

export default function DoctorDetailPage({ slug }: { slug: string }) {
  const { data } = useClinic();
  const [doctor, setDoctor] = useState<DoctorItem | null>(() => {
    return data?.doctors.find((d) => d.slug === slug || d.id === slug) ?? null;
  });
  const [loading, setLoading] = useState<boolean>(!doctor);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const cached = data?.doctors.find((d) => d.slug === slug || d.id === slug);
    if (cached) {
      setDoctor(cached);
      setLoading(false);
      return;
    }

    setLoading(true);
    apiGet<DoctorItem>(`/api/public/doctors/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (active) {
          setDoctor(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "پزشک مورد نظر یافت نشد.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, data?.doctors]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error || !doctor) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">پزشک مورد نظر یافت نشد</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{error}</p>
        <Link to="/doctors" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-400">
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>بازگشت به لیست پزشکان</span>
        </Link>
      </div>
    );
  }

  const doctorServices = (data?.services ?? []).filter((s) => doctor.serviceIds.includes(s.id));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:text-teal-600">صفحه اصلی</Link>
        <span>/</span>
        <Link to="/doctors" className="hover:text-teal-600">پزشکان</Link>
        <span>/</span>
        <span className="text-slate-800 dark:text-slate-200 font-medium">{doctor.fullName}</span>
      </div>

      {/* Profile Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 flex flex-col md:flex-row gap-8">
        <div className="w-full md:w-56 h-72 md:h-64 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
          <SmartImage src={doctor.avatarUrl} alt={doctor.fullName} fallbackTitle={doctor.fullName} loading="eager" />
        </div>
        <div className="flex-1 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">{doctor.fullName}</h1>
            <p className="text-base font-semibold text-teal-700 dark:text-teal-400">{doctor.specialty}</p>
            {doctor.medicalCouncilNumber || doctor.experienceYears > 0 ? (
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-300 pt-1">
                {doctor.medicalCouncilNumber ? (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Award className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>شماره نظام پزشکی: {toPersianDigits(doctor.medicalCouncilNumber)}</span>
                  </span>
                ) : null}
                {doctor.experienceYears > 0 ? (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>{toPersianDigits(doctor.experienceYears)} سال سابقه تخصصی</span>
                  </span>
                ) : null}
              </div>
            ) : null}
            {doctor.education ? (
              <p className="text-sm text-slate-600 dark:text-slate-400 flex items-start gap-2">
                <GraduationCap className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
                <span>{doctor.education}</span>
              </p>
            ) : null}
            {doctor.bio ? (
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed pt-2">
                {doctor.bio}
              </p>
            ) : null}
          </div>

          <div>
            <Link
              to={`/booking?doctor=${encodeURIComponent(doctor.id)}`}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>رزرو نوبت با {doctor.fullName}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Weekly Schedule + Offered Services */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">برنامه هفتگی حضور در کلینیک</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {doctor.weeklySchedule.map((day) => (
              <div key={day.dayOfWeek} className="py-2.5 flex items-center justify-between gap-4">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {JALALI_WEEKDAYS[day.dayOfWeek] ?? `روز ${day.dayOfWeek}`}
                </span>
                {day.enabled ? (
                  <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                    {toPersianDigits(day.startTime)} الی {toPersianDigits(day.endTime)}
                  </span>
                ) : (
                  <span className="text-slate-400 dark:text-slate-500">عدم حضور</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">خدمات قابل ارائه توسط پزشک</h2>
          {doctorServices.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">معاینه عمومی و مشاوره طرح درمان</p>
          ) : (
            <div className="space-y-3">
              {doctorServices.map((srv) => (
                <Link
                  key={srv.id}
                  to={`/services/${srv.slug}`}
                  className="block rounded-xl border border-slate-200 dark:border-slate-800 p-4 hover:border-teal-500 transition-colors"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-semibold text-slate-900 dark:text-white">{srv.title}</span>
                    <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                      از {formatToman(srv.priceFrom)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">{srv.shortDescription}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
