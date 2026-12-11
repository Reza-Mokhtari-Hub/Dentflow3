import { useEffect, useRef, useState, type MouseEvent, type TouchEvent } from "react";
import { ArrowLeft, Check, Sliders } from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import type { GalleryCase } from "../../types";
import Link from "../common/Link";

interface GallerySectionProps {
  cases: GalleryCase[];
  headingLevel?: "h1" | "h2";
}

export default function GallerySection({ cases, headingLevel = "h2" }: GallerySectionProps) {
  const { data } = useClinic();
  const clinicName = data?.siteSettings.clinicName || "کلینیک دندانپزشکی دنت‌فلو";
  const [selectedCase, setSelectedCase] = useState<GalleryCase | null>(cases[0] ?? null);
  const [sliderPosition, setSliderPosition] = useState<number>(50);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const sliderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (cases.length === 0) {
      setSelectedCase(null);
      return;
    }
    const found = cases.find((c) => c.id === selectedCase?.id) ?? cases[0];
    setSelectedCase(found);
  }, [cases, selectedCase?.id]);

  const handleSliderMove = (clientX: number) => {
    if (!sliderRef.current) return;
    const rect = sliderRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPosition(percentage);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (!isDragging || e.touches.length === 0) return;
    handleSliderMove(e.touches[0].clientX);
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    handleSliderMove(e.clientX);
  };

  useEffect(() => {
    const handlePointerUp = () => setIsDragging(false);
    if (isDragging) {
      window.addEventListener("mouseup", handlePointerUp);
      window.addEventListener("touchend", handlePointerUp);
    }
    return () => {
      window.removeEventListener("mouseup", handlePointerUp);
      window.removeEventListener("touchend", handlePointerUp);
    };
  }, [isDragging]);

  if (!selectedCase) return null;

  const TitleTag = headingLevel;

  return (
    <section id="gallery" className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      <div className="text-center max-w-3xl mx-auto space-y-4 mb-12" id="gallery-header">
        <div
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 text-xs font-bold border border-teal-100 dark:border-teal-800"
          id="gallery-badge"
        >
          <span>دیدن قبل و بعد تفاوت را آشکار می‌کند</span>
        </div>
        <TitleTag
          className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight"
          id="gallery-title"
        >
          طراحی لبخند در {clinicName}
        </TitleTag>
        <p
          className="text-slate-500 dark:text-slate-400 text-sm sm:text-base leading-relaxed font-semibold"
          id="gallery-desc"
        >
          با موس یا لمس دست، اسلایدر وسط تصویر زیر را به چپ و راست حرکت دهید تا تفاوت فوق‌العاده کیفیت کار قبل و بعد از درمان بیماران ما را به وضوح مقایسه کنید.
        </p>
      </div>

      {/* Case Selector Tabs */}
      <div className="flex flex-wrap items-center justify-center gap-3 mb-10" id="gallery-filters">
        {cases.map((smileCase) => (
          <button
            key={smileCase.id}
            type="button"
            id={`btn-case-${smileCase.id}`}
            onClick={() => {
              setSelectedCase(smileCase);
              setSliderPosition(50);
            }}
            className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-300 cursor-pointer ${
              selectedCase.id === smileCase.id
                ? "bg-teal-600 text-white shadow-md shadow-teal-600/15"
                : "bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white border border-slate-200 dark:border-slate-800"
            }`}
          >
            {smileCase.title.split(" با ")[1] || smileCase.title}
          </button>
        ))}
      </div>

      {/* Master Double Grid for Gallery Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch" id="gallery-showcase">
        {/* Card A: Interactive comparison image frame (Spans 8 Columns) */}
        <div
          className="lg:col-span-8 bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 p-4 rounded-2xl shadow-xl shadow-teal-950/5 flex flex-col justify-center min-h-[350px]"
          id="slider-col"
        >
          <div
            ref={sliderRef}
            dir="ltr"
            className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-lg select-none cursor-ew-resize border border-slate-100 dark:border-slate-800 touch-none"
            onMouseMove={handleMouseMove}
            onTouchMove={handleTouchMove}
            onMouseDown={(e) => {
              setIsDragging(true);
              handleSliderMove(e.clientX);
            }}
            onTouchStart={(e) => {
              setIsDragging(true);
              if (e.touches.length > 0) handleSliderMove(e.touches[0].clientX);
            }}
            id="interactive-slider-frame"
          >
            {/* AFTER image (Full background) */}
            <img
              src={selectedCase.afterUrl}
              alt="بعد از درمان دندانپزشکی"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              id="img-after"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = "1";
                  img.src = "/images/laminate-after.jpg";
                }
              }}
            />

            {/* Visual Label After */}
            <div
              dir="rtl"
              className="absolute bottom-4 left-4 z-20 bg-teal-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm pointer-events-none"
              id="badge-after"
            >
              بعد از درمان
            </div>

            {/* BEFORE image (Left clipping side) */}
            <div
              className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none"
              style={{ clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)` }}
              id="img-before-wrapper"
            >
              <img
                src={selectedCase.beforeUrl}
                alt="قبل از درمان دندانپزشکی"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                id="img-before"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.dataset.fallbackApplied) {
                    img.dataset.fallbackApplied = "1";
                    img.src = "/images/laminate-before.jpg";
                  }
                }}
              />
            </div>

            {/* Visual Label Before */}
            <div
              dir="rtl"
              className="absolute bottom-4 right-4 z-20 bg-slate-900/80 backdrop-blur-sm text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm pointer-events-none"
              id="badge-before"
            >
              قبل از درمان
            </div>

            {/* Drag Handle Bar */}
            <div
              className="absolute top-0 bottom-0 w-1 bg-white shadow-2xl cursor-ew-resize z-30 pointer-events-none"
              style={{ left: `${sliderPosition}%`, transform: "translateX(-50%)" }}
              id="drag-bar"
            >
              <div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 bg-white rounded-full shadow-lg border border-slate-200 flex items-center justify-center text-teal-600"
                id="drag-handle-circle"
              >
                <Sliders className="w-5 h-5 rotate-90" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>

        {/* Card B: Case details and reservation bridge (Spans 4 Columns) */}
        <div
          className="lg:col-span-4 bg-white/90 dark:bg-[#0f172a] backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-8 rounded-2xl shadow-xl shadow-teal-950/5 flex flex-col justify-between text-right"
          id="case-details-col"
        >
          <div className="space-y-4">
            <span
              className="inline-block text-xs font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-1 rounded-md border border-teal-100 dark:border-teal-800"
              id="case-category"
            >
              دسته: {selectedCase.category}
            </span>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white" id="case-title">
              {selectedCase.title}
            </h3>
            <p className="text-slate-500 dark:text-slate-300 text-sm leading-relaxed font-semibold" id="case-desc">
              {selectedCase.description}
            </p>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3" id="case-features">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-bold" id="case-feat-1">
                <Check className="w-4 h-4 text-teal-500 shrink-0" aria-hidden="true" />
                <span>تضمین ثبات رنگ کامل بدون تغییر</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-bold" id="case-feat-2">
                <Check className="w-4 h-4 text-teal-500 shrink-0" aria-hidden="true" />
                <span>طراحی بر اساس زوایای طلایی فک و چهره</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-bold" id="case-feat-3">
                <Check className="w-4 h-4 text-teal-500 shrink-0" aria-hidden="true" />
                <span>قابلیت لمس طبیعی و تمیزپذیری آسان</span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 dark:border-slate-800" id="case-action">
            <Link
              id="btn-case-booking"
              to={selectedCase.serviceId ? `/booking?service=${encodeURIComponent(selectedCase.serviceId)}` : "/booking"}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300"
            >
              <span>مشاوره تخصصی و رزرو نوبت مشابه</span>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
