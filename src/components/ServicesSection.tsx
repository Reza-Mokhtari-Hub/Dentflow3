import React, { useState } from "react";
import { CheckCircle2, ArrowLeft, Calendar, Search, Clock, Stethoscope } from "lucide-react";
import type { DoctorProfile, Service } from "../types/clinic";
import { ServiceIcon } from "./ServiceIcon";
import ImageWithFallback from "./ui/ImageWithFallback";
import Modal from "./ui/Modal";

const DEFAULT_SERVICE_IMAGES: Record<string, string> = {
  implant: "/images/service-cosmetic-implant.jpg",
  veneer: "/images/laminate-after.jpg",
  orthodontics: "/images/service-orthodontics-care.jpg",
  bleaching: "/images/preventive-bleaching-illustration.svg",
  pediatric: "/images/pediatric-care-illustration.svg",
  "root-canal": "/images/root-canal-illustration.svg",
  surgery: "/images/oral-surgery-illustration.svg",
};

interface ServicesSectionProps {
  services: Service[];
  doctors?: DoctorProfile[];
  setSelectedService: (serviceId: string) => void;
  setSelectedDoctorId?: (doctorId: string) => void;
  scrollToSection: (id: string) => void;
}

export default function ServicesSection({
  services,
  doctors = [],
  setSelectedService,
  setSelectedDoctorId,
  scrollToSection,
}: ServicesSectionProps) {
  const [activeService, setActiveService] = useState<Service | null>(null);
  const [query, setQuery] = useState("");

  const filtered = services.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.details.some((d) => d.toLowerCase().includes(q))
    );
  });

  const handleBookService = (serviceId: string, doctorId?: string) => {
    setSelectedService(serviceId);
    if (doctorId && setSelectedDoctorId) {
      setSelectedDoctorId(doctorId);
    }
    setActiveService(null);
    scrollToSection("booking");
  };

  const getAssignedDoctors = (service: Service) =>
    doctors.filter(
      (d) => d.active && (d.serviceIds.includes(service.id) || service.doctorIds?.includes(d.id))
    );

  return (
    <section
      id="services"
      className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 text-right">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
              خدمات تخصصی کلینیک
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              طرح درمان‌های تخصصی و تعرفه‌های شفاف دنت فلو
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              تمام درمان‌ها با اسکن سه‌بعدی دیجیتال، تجهیزات روتاری و متریال دارای تاییدیه بین‌المللی
              انجام می‌شوند.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو در خدمات..."
              aria-label="جستجو در خدمات دندانپزشکی"
              className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((srv) => {
            const isFeatured = srv.id === "implant" || srv.id === "veneer";
            const imgSrc =
              srv.imageUrl || DEFAULT_SERVICE_IMAGES[srv.id] || "/images/service-cosmetic-implant.jpg";
            return (
              <article
                key={srv.id}
                className={`rounded-2xl border overflow-hidden text-right flex flex-col justify-between transition-colors ${
                  isFeatured
                    ? "bg-white dark:bg-[#121c20] border-teal-300 dark:border-teal-800 shadow-sm"
                    : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800"
                }`}
              >
                <div>
                  <div className="relative aspect-[16/9] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                    <ImageWithFallback
                      src={imgSrc}
                      fallbackSrc="/images/service-cosmetic-implant.jpg"
                      alt={srv.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 right-3 w-10 h-10 rounded-xl bg-white/95 dark:bg-[#121c20]/95 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-teal-700 dark:text-teal-400 shadow-sm">
                      <ServiceIcon iconName={srv.iconName} className="w-5 h-5" />
                    </div>
                    {isFeatured && (
                      <span className="absolute top-3 left-3 text-[11px] font-bold text-teal-800 dark:text-teal-200 bg-white/95 dark:bg-teal-950/90 border border-teal-200 dark:border-teal-800 px-2.5 py-0.5 rounded-md">
                        خدمت پرتقاضا
                      </span>
                    )}
                  </div>

                  <div className="p-6 space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {srv.title}
                        </h3>
                        {srv.durationMinutes && (
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-teal-600" />
                            {srv.durationMinutes} دقیقه
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-2">
                        {srv.description}
                      </p>
                    </div>

                    <ul className="space-y-2 pt-1">
                      {srv.details.slice(0, 3).map((detail, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                          <span>{detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 block">تعرفه پایه</span>
                    <span className="text-xs sm:text-sm font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
                      {srv.priceEst}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveService(srv)}
                      className="px-3 py-2 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      جزئیات
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBookService(srv.id)}
                      className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center gap-1 transition-colors"
                    >
                      <span>رزرو</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <Modal
        open={Boolean(activeService)}
        onClose={() => setActiveService(null)}
        title={activeService?.title}
        subtitle={activeService?.priceEst}
        maxWidthClass="max-w-2xl"
      >
        {activeService && (
          <div className="space-y-5 text-right">
            <div className="aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900">
              <ImageWithFallback
                src={
                  activeService.imageUrl ||
                  DEFAULT_SERVICE_IMAGES[activeService.id] ||
                  "/images/service-cosmetic-implant.jpg"
                }
                fallbackSrc="/images/service-cosmetic-implant.jpg"
                alt={activeService.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600 dark:text-slate-300">
              <span className="px-3 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300">
                مدت تقریبی جلسه: {activeService.durationMinutes || 45} دقیقه
              </span>
              <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                {activeService.priceEst}
              </span>
            </div>

            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {activeService.description}
            </p>

            <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                جزئیات و استانداردهای درمانی این بخش:
              </h4>
              <ul className="space-y-2">
                {activeService.details.map((d, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>

            {(activeService.preparationNotes || activeService.recoveryNotes) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {activeService.preparationNotes && (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 space-y-1">
                    <h5 className="font-extrabold text-amber-900 dark:text-amber-300">آمادگی پیش از درمان</h5>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeService.preparationNotes}
                    </p>
                  </div>
                )}
                {activeService.recoveryNotes && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 space-y-1">
                    <h5 className="font-extrabold text-emerald-900 dark:text-emerald-300">مراقبت پس از درمان</h5>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeService.recoveryNotes}
                    </p>
                  </div>
                )}
              </div>
            )}

            {getAssignedDoctors(activeService).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-teal-700" />
                  <span>پزشکان ارائه‌دهنده این خدمت:</span>
                </h4>
                <div className="flex flex-wrap gap-2">
                  {getAssignedDoctors(activeService).map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleBookService(activeService.id, doc.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121c20] text-xs font-bold hover:border-teal-600"
                    >
                      {doc.fullName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeService.faqs && activeService.faqs.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  سوالات متداول این درمان
                </h4>
                <div className="space-y-2">
                  {activeService.faqs.map((faq, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                    >
                      <div className="font-extrabold text-slate-900 dark:text-white">{faq.q}</div>
                      <div className="text-slate-600 dark:text-slate-300">{faq.a}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleBookService(activeService.id)}
                className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2"
              >
                <Calendar className="w-4 h-4" />
                <span>رزرو نوبت برای {activeService.title}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}

