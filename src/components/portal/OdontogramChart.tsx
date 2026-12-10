import { useMemo, useState } from "react";
import { toPersianDigits } from "../../lib/format";
import {
  FDI_ADULT_TEETH,
  type DentalChartMap,
  type ToothRecord,
  type ToothStatus,
  type ToothSurface
} from "../../types";

export const TOOTH_STATUS_META: Record<
  ToothStatus,
  { label: string; badgeClass: string; fillClass: string; strokeClass: string; dotClass: string }
> = {
  healthy: {
    label: "سالم",
    badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    fillClass: "fill-white dark:fill-slate-900",
    strokeClass: "stroke-slate-300 dark:stroke-slate-600",
    dotClass: "bg-slate-300 dark:bg-slate-600"
  },
  decayed: {
    label: "پوسیدگی",
    badgeClass: "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    fillClass: "fill-amber-200 dark:fill-amber-800/70",
    strokeClass: "stroke-amber-600 dark:stroke-amber-400",
    dotClass: "bg-amber-500"
  },
  filled: {
    label: "پرکردگی / ترمیم",
    badgeClass: "bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800",
    fillClass: "fill-sky-200 dark:fill-sky-800/70",
    strokeClass: "stroke-sky-600 dark:stroke-sky-400",
    dotClass: "bg-sky-500"
  },
  root_canal: {
    label: "درمان ریشه",
    badgeClass: "bg-violet-50 dark:bg-violet-950/50 text-violet-800 dark:text-violet-300 border-violet-200 dark:border-violet-800",
    fillClass: "fill-violet-200 dark:fill-violet-800/70",
    strokeClass: "stroke-violet-600 dark:stroke-violet-400",
    dotClass: "bg-violet-500"
  },
  crown: {
    label: "روکش",
    badgeClass: "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
    fillClass: "fill-indigo-200 dark:fill-indigo-800/70",
    strokeClass: "stroke-indigo-600 dark:stroke-indigo-400",
    dotClass: "bg-indigo-500"
  },
  implant: {
    label: "ایمپلنت",
    badgeClass: "bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800",
    fillClass: "fill-teal-200 dark:fill-teal-800/70",
    strokeClass: "stroke-teal-600 dark:stroke-teal-400",
    dotClass: "bg-teal-500"
  },
  missing: {
    label: "کشیده‌شده / خالی",
    badgeClass: "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700",
    fillClass: "fill-slate-100/70 dark:fill-slate-900/40",
    strokeClass: "stroke-slate-300 dark:stroke-slate-700 stroke-dasharray-2",
    dotClass: "bg-slate-400"
  },
  extract_needed: {
    label: "نیاز به کشیدن",
    badgeClass: "bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800",
    fillClass: "fill-rose-200 dark:fill-rose-900/70",
    strokeClass: "stroke-rose-600 dark:stroke-rose-400",
    dotClass: "bg-rose-600"
  }
};

const SURFACE_LABELS: Record<ToothSurface, string> = {
  M: "مزیال (M)",
  O: "اکلوزال (O)",
  D: "دیستال (D)",
  B: "باکال (B)",
  L: "لینگوال (L)"
};

const TOOTH_POSITION_NAMES: Record<string, string> = {
  "1": "سانترال (پیش میانی)",
  "2": "لترال (پیش کناری)",
  "3": "کانین (نیش)",
  "4": "پرمولر اول (آسیای کوچک اول)",
  "5": "پرمولر دوم (آسیای کوچک دوم)",
  "6": "مولر اول (آسیای بزرگ اول)",
  "7": "مولر دوم (آسیای بزرگ دوم)",
  "8": "مولر سوم (دندان عقل)"
};

const QUADRANT_NAMES: Record<string, string> = {
  "1": "فک بالا راست",
  "2": "فک بالا چپ",
  "3": "فک پایین چپ",
  "4": "فک پایین راست"
};

export function getFdiToothLabel(fdiCode: string): string {
  const quadrant = QUADRANT_NAMES[fdiCode[0]] || "";
  const position = TOOTH_POSITION_NAMES[fdiCode[1]] || "";
  if (!quadrant || !position) return `دندان ${toPersianDigits(fdiCode)}`;
  return `${position} — ${quadrant}`;
}

interface OdontogramChartProps {
  dentalChart: DentalChartMap;
  selectedTooth?: string | null;
  onSelectTooth?: (fdiCode: string) => void;
  showInspector?: boolean;
}

const UPPER_RIGHT = ["18", "17", "16", "15", "14", "13", "12", "11"] as const;
const UPPER_LEFT = ["21", "22", "23", "24", "25", "26", "27", "28"] as const;
const LOWER_RIGHT = ["48", "47", "46", "45", "44", "43", "42", "41"] as const;
const LOWER_LEFT = ["31", "32", "33", "34", "35", "36", "37", "38"] as const;

export default function OdontogramChart({
  dentalChart,
  selectedTooth: controlledTooth,
  onSelectTooth,
  showInspector = true
}: OdontogramChartProps) {
  const firstAnnotatedTooth = useMemo(() => {
    const keys = Object.keys(dentalChart);
    return keys.find((k) => FDI_ADULT_TEETH.includes(k)) ?? "16";
  }, [dentalChart]);

  const [internalTooth, setInternalTooth] = useState<string>(firstAnnotatedTooth);
  const activeTooth = controlledTooth !== undefined ? controlledTooth : internalTooth;

  const handleSelect = (code: string) => {
    setInternalTooth(code);
    onSelectTooth?.(code);
  };

  const renderToothButton = (code: string, isUpper: boolean) => {
    const record: ToothRecord | undefined = dentalChart[code];
    const status: ToothStatus = record?.status ?? "healthy";
    const meta = TOOTH_STATUS_META[status];
    const isSelected = activeTooth === code;
    const isMolar = code[1] === "6" || code[1] === "7" || code[1] === "8";
    const hasSurfaces = Boolean(record?.surfaces && Object.keys(record.surfaces).length > 0);

    return (
      <button
        key={code}
        type="button"
        onClick={() => handleSelect(code)}
        title={`${toPersianDigits(code)} — ${meta.label}`}
        aria-label={`دندان ${toPersianDigits(code)} وضعیت ${meta.label}`}
        aria-pressed={isSelected}
        className={`group flex flex-col items-center gap-1 p-1 rounded-lg transition-all shrink-0 ${
          isSelected
            ? "bg-teal-50 dark:bg-teal-950/60 ring-2 ring-teal-600 dark:ring-teal-400"
            : "hover:bg-slate-100 dark:hover:bg-slate-800/70"
        }`}
      >
        {!isUpper ? (
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {toPersianDigits(code)}
          </span>
        ) : null}

        <svg
          viewBox="0 0 36 44"
          className={`w-7 h-9 sm:w-8 sm:h-10 transition-transform ${isUpper ? "" : "rotate-180"} ${
            status === "missing" ? "opacity-45" : ""
          }`}
          aria-hidden="true"
        >
          {/* Root */}
          {isMolar ? (
            <path
              d="M9 19 L11 4 C11 2 14 2 15 4 L18 14 L21 4 C22 2 25 2 25 4 L27 19 Z"
              className={`${meta.fillClass} ${meta.strokeClass}`}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M11 19 L15 4 C16 2 20 2 21 4 L25 19 Z"
              className={`${meta.fillClass} ${meta.strokeClass}`}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          )}

          {/* Crown */}
          <rect
            x="6"
            y="17"
            width="24"
            height="21"
            rx={isMolar ? "6" : "8"}
            className={`${meta.fillClass} ${meta.strokeClass}`}
            strokeWidth="1.8"
          />

          {/* Implant screw lines */}
          {status === "implant" ? (
            <g className="stroke-teal-700 dark:stroke-teal-300" strokeWidth="1.5">
              <line x1="14" y1="8" x2="22" y2="8" />
              <line x1="14" y1="12" x2="22" y2="12" />
              <line x1="15" y1="16" x2="21" y2="16" />
            </g>
          ) : null}

          {/* Root canal line */}
          {status === "root_canal" ? (
            <line
              x1="18"
              y1="6"
              x2="18"
              y2="24"
              className="stroke-violet-700 dark:stroke-violet-300"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ) : null}

          {/* Extract needed cross */}
          {status === "extract_needed" ? (
            <g className="stroke-rose-700 dark:stroke-rose-300" strokeWidth="2" strokeLinecap="round">
              <line x1="12" y1="22" x2="24" y2="33" />
              <line x1="24" y1="22" x2="12" y2="33" />
            </g>
          ) : null}

          {/* Surface dot indicator */}
          {hasSurfaces ? (
            <circle cx="18" cy="27.5" r="3" className="fill-current text-slate-700 dark:text-slate-200" />
          ) : null}
        </svg>

        {isUpper ? (
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {toPersianDigits(code)}
          </span>
        ) : null}
      </button>
    );
  };

  const selectedRecord: ToothRecord = activeTooth
    ? dentalChart[activeTooth] ?? { status: "healthy" }
    : { status: "healthy" };
  const selectedMeta = TOOTH_STATUS_META[selectedRecord.status];

  return (
    <div className="space-y-6">
      {/* Legend */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(TOOTH_STATUS_META) as ToothStatus[]).map((st) => {
          const item = TOOTH_STATUS_META[st];
          return (
            <div
              key={st}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-700 dark:text-slate-300"
            >
              <span className={`h-2.5 w-2.5 rounded-full ${item.dotClass}`} aria-hidden="true" />
              <span>{item.label}</span>
            </div>
          );
        })}
      </div>

      {/* Arch Diagram (LTR tooth anatomical layout matching dental chart convention) */}
      <div className="overflow-x-auto pb-2">
        <div
          dir="ltr"
          className="min-w-[680px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b111c] p-4 sm:p-5 space-y-5"
        >
          {/* Upper Jaw */}
          <div className="space-y-2">
            <div dir="rtl" className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 px-1">
              <span>فک بالا — چپ</span>
              <span>فک بالا — راست</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">{UPPER_RIGHT.map((c) => renderToothButton(c, true))}</div>
              <div className="w-px h-12 bg-slate-300 dark:bg-slate-700 shrink-0" aria-hidden="true" />
              <div className="flex items-center gap-1">{UPPER_LEFT.map((c) => renderToothButton(c, true))}</div>
            </div>
          </div>

          <div className="border-t border-dashed border-slate-300 dark:border-slate-700" />

          {/* Lower Jaw */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">{LOWER_RIGHT.map((c) => renderToothButton(c, false))}</div>
              <div className="w-px h-12 bg-slate-300 dark:bg-slate-700 shrink-0" aria-hidden="true" />
              <div className="flex items-center gap-1">{LOWER_LEFT.map((c) => renderToothButton(c, false))}</div>
            </div>
            <div dir="rtl" className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 px-1">
              <span>فک پایین — چپ</span>
              <span>فک پایین — راست</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tooth Inspector */}
      {showInspector && activeTooth ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">جزئیات دندان انتخاب‌شده (کد FDI)</p>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                دندان {toPersianDigits(activeTooth)} — {getFdiToothLabel(activeTooth)}
              </h3>
            </div>
            <span className={`px-3 py-1 rounded-lg border text-xs font-semibold ${selectedMeta.badgeClass}`}>
              {selectedMeta.label}
            </span>
          </div>

          {selectedRecord.surfaces && Object.keys(selectedRecord.surfaces).length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">سطوح درگیر:</span>
              {(Object.entries(selectedRecord.surfaces) as Array<[ToothSurface, ToothStatus]>).map(
                ([surface, st]) => (
                  <span
                    key={surface}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                  >
                    {SURFACE_LABELS[surface]}: {TOOTH_STATUS_META[st].label}
                  </span>
                )
              )}
            </div>
          ) : null}

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {selectedRecord.note
              ? `یادداشت پزشک: ${selectedRecord.note}`
              : "یادداشت بالینی اضافه‌ای برای این دندان ثبت نشده است."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
