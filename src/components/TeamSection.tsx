import React, { useState } from "react";
import { Calendar, Stethoscope, Building2, ArrowLeft } from "lucide-react";
import type { ClinicBranch, DoctorProfile, Service } from "../types/clinic";
import ImageWithFallback from "./ui/ImageWithFallback";
import Modal from "./ui/Modal";

interface TeamSectionProps {
  doctors: DoctorProfile[];
  branches?: ClinicBranch[];
  services?: Service[];
  onBookDoctor: (doctorId: string, serviceId?: string) => void;
}

export default function TeamSection({
  doctors,
  branches = [],
  services = [],
  onBookDoctor,
}: TeamSectionProps) {
  const [selectedBranch, setSelectedBranch] = useState<string>("all");
  const [activeDoctor, setActiveDoctor] = useState<DoctorProfile | null>(null);

  const visibleDoctors = doctors.filter((d) => {
    if (!d.active) return false;
    if (selectedBranch === "all") return true;
    return d.branchIds.includes(selectedBranch);
  });

  return (
    <section id="team" className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 text-right">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
              کادر درمان کلینیک دنت فلو
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              دندانپزشکان و اعضای تیم درمانی
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              آشنایی با حوزه‌های تخصصی پزشکان کلینیک، خدمات قابل ارائه و رزرو مستقیم نوبت با پزشک مورد نظر.
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              تصاویر نمایشی پیش‌فرض تا زمان بارگذاری پرتره تاییدشده هر پزشک در پنل مدیریت نمایش داده می‌شوند.
            </p>
          </div>

          {branches.length > 1 && (
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                aria-label="فیلتر بر اساس شعبه"
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="all">همه شعبه‌ها</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {visibleDoctors.map((doc) => (
            <article
              key={doc.id}
              className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between text-right"
            >
              <div>
                <div className="aspect-[4/3] bg-[#eef6f5] dark:bg-slate-900 overflow-hidden">
                  <ImageWithFallback
                    src={doc.avatarUrl}
                    fallbackSrc="/images/dental-team-illustration.svg"
                    alt={doc.fullName}
                    className={
                      doc.avatarUrl.endsWith(".svg")
                        ? "w-full h-full object-contain p-3"
                        : "w-full h-full object-cover"
                    }
                  />
                </div>
                <div className="p-5 space-y-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{doc.fullName}</h3>
                    <p className="text-xs font-bold text-teal-700 dark:text-teal-400 mt-1">{doc.roleTitle}</p>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                    {doc.bio}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {doc.specialties.slice(0, 3).map((sp, i) => (
                      <span
                        key={i}
                        className="text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-900 px-2.5 py-1 rounded-md"
                      >
                        {sp}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveDoctor(doc)}
                  className="text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400"
                >
                  پروفایل پزشک
                </button>
                <button
                  type="button"
                  onClick={() => onBookDoctor(doc.id, doc.serviceIds[0])}
                  className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center gap-1"
                >
                  <span>رزرو نوبت</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      <Modal
        open={Boolean(activeDoctor)}
        onClose={() => setActiveDoctor(null)}
        title={activeDoctor?.fullName}
        subtitle={activeDoctor?.roleTitle}
      >
        {activeDoctor && (
          <div className="space-y-5 text-right">
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <div className="w-28 h-28 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 shrink-0 border border-slate-200 dark:border-slate-800">
                <ImageWithFallback
                  src={activeDoctor.avatarUrl}
                  fallbackSrc="/images/dental-team-illustration.svg"
                  alt={activeDoctor.fullName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-2">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeDoctor.bio}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeDoctor.specialties.map((s, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 px-2.5 py-1 rounded-md"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {activeDoctor.serviceIds.length > 0 && (
              <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-teal-700" />
                  <span>خدمات مرتبط در کلینیک:</span>
                </h4>
                <div className="flex flex-wrap gap-2">
                  {activeDoctor.serviceIds.map((sid) => {
                    const srv = services.find((item) => item.id === sid);
                    return (
                      <button
                        key={sid}
                        type="button"
                        onClick={() => {
                          const docId = activeDoctor.id;
                          setActiveDoctor(null);
                          onBookDoctor(docId, sid);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-teal-600"
                      >
                        {srv?.title || sid}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const docId = activeDoctor.id;
                  const firstSrv = activeDoctor.serviceIds[0];
                  setActiveDoctor(null);
                  onBookDoctor(docId, firstSrv);
                }}
                className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2"
              >
                <Calendar className="w-4 h-4" />
                <span>رزرو نوبت با {activeDoctor.fullName}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
