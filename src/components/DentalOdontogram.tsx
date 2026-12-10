import React from "react";
import type { ToothCondition } from "../types/clinic";

export const TOOTH_CONDITION_META: Record<
  ToothCondition,
  { label: string; badgeClass: string; toothClass: string }
> = {
  healthy: {
    label: "سالم",
    badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    toothClass: "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-teal-500",
  },
  filled: {
    label: "ترمیم / پرشده",
    badgeClass: "bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800",
    toothClass: "bg-sky-500 text-white border-sky-600",
  },
  decayed: {
    label: "پوسیدگی",
    badgeClass: "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800",
    toothClass: "bg-rose-600 text-white border-rose-700",
  },
  crowned: {
    label: "روکش / ایمپلنت",
    badgeClass: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    toothClass: "bg-amber-500 text-white border-amber-600",
  },
  missing: {
    label: "از دست رفته",
    badgeClass: "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700",
    toothClass: "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-300 dark:border-slate-700 line-through opacity-65",
  },
};

const FDI_CODES: Record<number, string> = {
  1: "18", 2: "17", 3: "16", 4: "15", 5: "14", 6: "13", 7: "12", 8: "11",
  9: "21", 10: "22", 11: "23", 12: "24", 13: "25", 14: "26", 15: "27", 16: "28",
  17: "38", 18: "37", 19: "36", 20: "35", 21: "34", 22: "33", 23: "32", 24: "31",
  25: "41", 26: "42", 27: "43", 28: "44", 29: "45", 30: "46", 31: "47", 32: "48",
};

interface DentalOdontogramProps {
  dentalChart: Record<string, ToothCondition>;
  editable?: boolean;
  onToggleTooth?: (toothNumber: number) => void;
}

export default function DentalOdontogram({
  dentalChart = {},
  editable = false,
  onToggleTooth,
}: DentalOdontogramProps) {
  const upperRight = [1, 2, 3, 4, 5, 6, 7, 8];
  const upperLeft = [9, 10, 11, 12, 13, 14, 15, 16];
  const lowerRight = [32, 31, 30, 29, 28, 27, 26, 25];
  const lowerLeft = [24, 23, 22, 21, 20, 19, 18, 17];

  const renderTooth = (num: number, arch: "upper" | "lower") => {
    const cond: ToothCondition = dentalChart[String(num)] || "healthy";
    const meta = TOOTH_CONDITION_META[cond];
    const fdi = FDI_CODES[num];

    return (
      <button
        key={num}
        type="button"
        disabled={!editable}
        onClick={() => editable && onToggleTooth?.(num)}
        aria-label={`دندان ${num} (کد FDI ${fdi}) - وضعیت: ${meta.label}`}
        title={`دندان ${num} | FDI ${fdi}: ${meta.label}`}
        className={`flex flex-col items-center justify-center rounded-xl border py-2 px-1 transition-all ${
          editable ? "cursor-pointer active:scale-95" : "cursor-default"
        } ${meta.toothClass}`}
      >
        <span className="text-[11px] font-black tabular-nums leading-none">{num}</span>
        <span className="text-[9px] font-mono opacity-80 mt-0.5 leading-none">{fdi}</span>
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60 mt-1" aria-hidden="true" />
        <span className="sr-only">{arch === "upper" ? "فک بالا" : "فک پایین"}</span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
          نقشه بالینی ۳۲ دندان (استاندارد یونیورسال + کد FDI)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TOOTH_CONDITION_META) as ToothCondition[]).map((key) => (
            <span
              key={key}
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${TOOTH_CONDITION_META[key].badgeClass}`}
            >
              {TOOTH_CONDITION_META[key].label}
            </span>
          ))}
        </div>
      </div>

      {/* Upper Arch */}
      <div className="space-y-1.5" dir="ltr">
        <div className="flex justify-between text-[10px] font-bold text-slate-400 px-1" dir="rtl">
          <span>فک بالا — چپ بیمار (۲۱ تا ۲۸)</span>
          <span>فک بالا — راست بیمار (۱۸ تا ۱۱)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/70 dark:bg-slate-900/50 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-8 gap-1.5">{upperRight.map((n) => renderTooth(n, "upper"))}</div>
          <div className="grid grid-cols-8 gap-1.5 sm:border-l sm:border-slate-200 dark:sm:border-slate-800 sm:pl-3">
            {upperLeft.map((n) => renderTooth(n, "upper"))}
          </div>
        </div>
      </div>

      {/* Lower Arch */}
      <div className="space-y-1.5" dir="ltr">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/70 dark:bg-slate-900/50 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-8 gap-1.5">{lowerRight.map((n) => renderTooth(n, "lower"))}</div>
          <div className="grid grid-cols-8 gap-1.5 sm:border-l sm:border-slate-200 dark:sm:border-slate-800 sm:pl-3">
            {lowerLeft.map((n) => renderTooth(n, "lower"))}
          </div>
        </div>
        <div className="flex justify-between text-[10px] font-bold text-slate-400 px-1" dir="rtl">
          <span>فک پایین — چپ بیمار (۳۱ تا ۳۸)</span>
          <span>فک پایین — راست بیمار (۴۸ تا ۴۱)</span>
        </div>
      </div>
    </div>
  );
}
