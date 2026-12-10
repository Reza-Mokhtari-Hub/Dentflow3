import React from "react";
import { Award, ShieldCheck, Cpu, CreditCard, ArrowLeft } from "lucide-react";
import type { ClinicConfig } from "../types/clinic";
import ImageWithFallback from "./ui/ImageWithFallback";

interface AboutSectionProps {
  clinicConfig: ClinicConfig;
  scrollToSection: (id: string) => void;
}

export default function AboutSection({ clinicConfig, scrollToSection }: AboutSectionProps) {
  const pillars = [
    {
      icon: Cpu,
      title: "اسکن سه‌بعدی و طراحی دیجیتال لبخند",
      desc: "پیش‌بینی نتیجه نهایی پیش از شروع درمان با دقت میکرونی و حذف قالب‌گیری‌های سنتی.",
    },
    {
      icon: ShieldCheck,
      title: "استریلیزاسیون اتوکلاو کلاس B",
      desc: "پک اختصاصی استریل برای هر مراجع با رعایت کامل پروتکل‌های کنترل عفونت و ثبت چرخه اتوکلاو.",
    },
    {
      icon: CreditCard,
      title: "پرداخت منعطف و اقساط شفاف",
      desc: clinicConfig.installmentInfo,
    },
  ];

  return (
    <section
      id="about"
      className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 text-right space-y-4">
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
              درباره کلینیک دنت فلو
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white leading-snug">
              تلفیق علم دندانپزشکی مدرن، آرامش بیمار و استانداردهای کنترل عفونت
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {clinicConfig.aboutDesc}
            </p>

            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {clinicConfig.doctorName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {clinicConfig.doctorTitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection("booking")}
              className="inline-flex items-center gap-2 text-sm font-extrabold text-teal-700 dark:text-teal-400 hover:underline pt-1"
            >
              <span>درخواست مشاوره حضوری و معاینه تخصصی</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121c20] aspect-[4/3]">
              <ImageWithFallback
                src="/images/about-dentist-consultation.jpg"
                fallbackSrc="/images/hero-clinic-interior.jpg"
                alt="مشاوره تخصصی دندانپزشکی در کلینیک دنت فلو"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121c20] aspect-[4/3]">
              <ImageWithFallback
                src="/images/dental-sterilization-suite.jpg"
                fallbackSrc="/images/hero-clinic-interior.jpg"
                alt="واحد استریلیزاسیون اتوکلاو کلاس B کلینیک"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {pillars.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 text-right space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
