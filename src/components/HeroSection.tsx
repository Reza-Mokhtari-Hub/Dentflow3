import React from "react";
import { Calendar, Sparkles, ArrowLeft, ShieldCheck, Phone } from "lucide-react";
import { stats } from "../data";
import { ServiceIcon } from "./ServiceIcon";
import type { ClinicConfig } from "../types/clinic";
import ImageWithFallback from "./ui/ImageWithFallback";

interface HeroSectionProps {
  clinicConfig: ClinicConfig;
  scrollToSection: (id: string) => void;
}

export default function HeroSection({ clinicConfig, scrollToSection }: HeroSectionProps) {
  return (
    <section
      id="hero"
      className="relative pt-10 pb-16 sm:pt-14 sm:pb-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Right Editorial Column */}
          <div className="lg:col-span-7 text-right space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60 px-3.5 py-1.5 rounded-lg">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>دندانپزشکی دیجیتال تخصصی با متریال سوئیسی و آلمانی</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white leading-[1.25] tracking-tight">
              لبخند طبیعی و سلامت ماندگار دندان، با دقت{" "}
              <span className="text-teal-700 dark:text-teal-400">جراحی دیجیتال</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl font-medium">
              در کلینیک تخصصی دنت فلو، تحت نظر {clinicConfig.doctorName} ({clinicConfig.doctorTitle})،
              خدمات ایمپلنت فوری، لمینت سرامیکی، ارتودنسی نامرئی و درمان ریشه بدون درد با
              استریلیزاسیون اتوکلاو کلاس B و امکان پرداخت اقساطی ارائه می‌شود.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToSection("booking")}
                className="px-6 py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm transition-colors flex items-center gap-2 shadow-sm"
              >
                <Calendar className="w-4 h-4" />
                <span>رزرو آنلاین نوبت</span>
                <ArrowLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection("ai-assistant")}
                className="px-5 py-3.5 rounded-xl bg-white dark:bg-[#121c20] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-bold text-sm transition-colors flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>مشاوره هوشمند درمان</span>
              </button>

              <a
                href={`tel:${clinicConfig.phoneRaw}`}
                className="px-4 py-3.5 rounded-xl text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 font-bold text-sm flex items-center gap-2 transition-colors tabular-nums"
              >
                <Phone className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span dir="ltr">{clinicConfig.phoneRaw}</span>
              </a>
            </div>

            {/* 4-Column Clinical Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-800">
              {stats.map((st, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-[#121c20] border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 text-right"
                >
                  <div className="flex items-center justify-between gap-1 text-teal-700 dark:text-teal-400">
                    <span className="text-lg sm:text-xl font-black tabular-nums text-slate-900 dark:text-white">
                      {st.value}
                    </span>
                    <ServiceIcon iconName={st.icon} className="w-4 h-4" />
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-1">
                    {st.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Left Visual Showcase Column */}
          <div className="lg:col-span-5">
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <ImageWithFallback
                  src="/images/hero-clinic-interior.jpg"
                  alt="محیط دیجیتال و استریل کلینیک دندانپزشکی دنت فلو"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-right">
                <div className="bg-slate-50 dark:bg-slate-900/70 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                    پزشک ارشد کلینیک
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white mt-0.5 block">
                    {clinicConfig.doctorName}
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/70 rounded-xl p-3 border border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                    ساعات پذیرش
                  </span>
                  <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400 mt-0.5 block line-clamp-1">
                    {clinicConfig.workingHours.split("|")[0]}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
