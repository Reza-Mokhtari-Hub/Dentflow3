import { ArrowLeft, Award, GraduationCap } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { toPersianDigits } from "../lib/format";
import Link from "../components/common/Link";
import SmartImage from "../components/common/SmartImage";

export default function DoctorsPage() {
  const { data, loading } = useClinic();
  const clinicName = data?.siteSettings.clinicName || "کلینیک دندانپزشکی دنت‌فلو";
  const doctors = data?.doctors ?? [];
  const services = data?.services ?? [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          پزشکان و متخصصین کلینیک
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          آشنایی با تیم درمانی {clinicName}، سوابق دانشگاهی، شماره نظام پزشکی و حوزه‌های تخصصی هر پزشک.
        </p>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((n) => (
            <div key={n} className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : doctors.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 text-center">
          <p className="text-slate-600 dark:text-slate-400">در حال حاضر پزشکی ثبت نشده است.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {doctors.map((doc) => {
            const docServices = services.filter((s) => doc.serviceIds.includes(s.id));
            return (
              <div
                key={doc.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden flex flex-col"
              >
                <div className="p-6 flex flex-col sm:flex-row gap-6">
                  <div className="w-full sm:w-40 h-56 sm:h-48 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                    <SmartImage src={doc.avatarUrl} alt={doc.fullName} fallbackTitle={doc.fullName} />
                  </div>
                  <div className="space-y-3 flex-1">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">{doc.fullName}</h2>
                      <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mt-1">{doc.specialty}</p>
                    </div>

                    <div className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                      {doc.medicalCouncilNumber || doc.experienceYears > 0 ? (
                        <p className="flex items-center gap-2 tabular-nums">
                          <Award className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
                          <span>
                            {doc.medicalCouncilNumber ? `نظام پزشکی: ${toPersianDigits(doc.medicalCouncilNumber)}` : ""}
                            {doc.medicalCouncilNumber && doc.experienceYears > 0 ? " · " : ""}
                            {doc.experienceYears > 0 ? `${toPersianDigits(doc.experienceYears)} سال سابقه` : ""}
                          </span>
                        </p>
                      ) : null}
                      {doc.education ? (
                        <p className="flex items-start gap-2">
                          <GraduationCap className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{doc.education}</span>
                        </p>
                      ) : null}
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                      {doc.bio}
                    </p>
                  </div>
                </div>

                <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 mt-auto">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {docServices.length > 0
                      ? `خدمات: ${docServices.slice(0, 3).map((s) => s.title).join(" · ")}`
                      : "معاینه و مشاوره تخصصی"}
                  </div>
                  <Link
                    to={`/doctors/${doc.slug}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                  >
                    <span>مشاهده پروفایل و برنامه حضور</span>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
