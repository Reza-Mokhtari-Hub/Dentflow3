import React, { useState, useRef } from "react";
import { MoveHorizontal, Calendar } from "lucide-react";
import type { SmileCase } from "../types/clinic";
import ImageWithFallback from "./ui/ImageWithFallback";

interface GallerySectionProps {
  cases: SmileCase[];
  scrollToSection: (id: string) => void;
}

export default function GallerySection({ cases, scrollToSection }: GallerySectionProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [sliderPos, setSliderPos] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentCase = cases[activeIndex] || cases[0];

  const updateFromClientX = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.min(rect.width, Math.max(0, clientX - rect.left));
    setSliderPos(Math.round((x / rect.width) * 100));
  };

  if (!currentCase) return null;

  return (
    <section
      id="gallery"
      className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 text-right">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
              نمونه‌کارهای بالینی
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              گالری مقایسه مراحل قبل و بعد درمان‌های لبخند
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              اسلایدر را به چپ و راست بکشید (یا از کلیدهای جهت‌نما استفاده کنید) تا تفاوت مراحل پیش و پس از
              درمان را در نمونه‌های آموزشی کلینیک مقایسه نمایید.
            </p>
          </div>

          <button
            type="button"
            onClick={() => scrollToSection("booking")}
            className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 self-start md:self-auto"
          >
            <Calendar className="w-4 h-4" />
            <span>مشاوره اصلاح طرح لبخند</span>
          </button>
        </div>

        {/* Case Selector Tabs */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="نمونه‌کارهای طراحی لبخند">
          {cases.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={activeIndex === idx}
              onClick={() => {
                setActiveIndex(idx);
                setSliderPos(50);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold border transition-colors ${
                activeIndex === idx
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white dark:bg-[#121c20] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-teal-600"
              }`}
            >
              {c.title}
            </button>
          ))}
        </div>

        {/* Comparison Viewport + Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8">
            <div
              ref={containerRef}
              dir="ltr"
              onMouseMove={(e) => {
                if (e.buttons === 1) updateFromClientX(e.clientX);
              }}
              onTouchMove={(e) => {
                if (e.touches[0]) updateFromClientX(e.touches[0].clientX);
              }}
              className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 select-none"
            >
              {/* After Image (Full background) */}
              <ImageWithFallback
                src={currentCase.afterUrl}
                alt={`تصویر بعد از درمان - ${currentCase.title}`}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />

              {/* Before Image (Clipped) */}
              <div
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{ width: `${sliderPos}%` }}
              >
                <ImageWithFallback
                  src={currentCase.beforeUrl}
                  alt={`تصویر قبل از درمان - ${currentCase.title}`}
                  className="absolute inset-0 w-full h-full object-cover max-w-none"
                  style={{
                    width: containerRef.current ? `${containerRef.current.clientWidth}px` : "100%",
                  }}
                />
              </div>

              {/* Divider Line & Handle */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow pointer-events-none"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white text-teal-700 border-2 border-teal-700 shadow-lg flex items-center justify-center">
                  <MoveHorizontal className="w-4 h-4" />
                </div>
              </div>

              {/* Accessible Range Overlay */}
              <input
                type="range"
                min={5}
                max={95}
                value={sliderPos}
                aria-label="اسلایدر مقایسه قبل و بعد درمان"
                onChange={(e) => setSliderPos(Number(e.target.value))}
                className="before-after-slider absolute inset-0 w-full h-full opacity-0 z-10"
              />

              {/* Labels */}
              <span className="absolute bottom-3 left-3 bg-slate-950/75 text-white text-[11px] font-bold px-2.5 py-1 rounded-md pointer-events-none">
                قبل از درمان
              </span>
              <span className="absolute bottom-3 right-3 bg-teal-700/90 text-white text-[11px] font-bold px-2.5 py-1 rounded-md pointer-events-none">
                بعد از درمان
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-right space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {currentCase.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {currentCase.description}
            </p>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-bold">نسبت مقایسه</span>
                <span className="font-mono font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
                  {sliderPos}% / {100 - sliderPos}%
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                نمونه بصری آموزشی برای معرفی روند درمان؛ مستندات بالینی بیماران تنها با رضایت کتبی ثبت می‌شوند.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
