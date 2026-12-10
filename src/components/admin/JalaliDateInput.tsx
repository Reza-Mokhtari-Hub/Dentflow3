import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toPersianDigits } from "../../lib/format";
import {
  formatIsoDateToJalali,
  getDaysInJalaliMonth,
  getJalaliFirstDayOfWeekday,
  gregorianToJalali,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS,
  jalaliToGregorian
} from "../../lib/jalali";

interface JalaliDateInputProps {
  value: string; // YYYY-MM-DD (Gregorian ISO)
  onChange: (isoDate: string) => void;
  id?: string;
  placeholder?: string;
  allowClear?: boolean;
}

function toIsoDate(gy: number, gm: number, gd: number): string {
  return `${gy}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

export default function JalaliDateInput({
  value,
  onChange,
  id,
  placeholder = "انتخاب تاریخ شمسی",
  allowClear = false
}: JalaliDateInputProps) {
  const [open, setOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const initialJalali = useMemo(() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) {
      return gregorianToJalali(Number(match[1]), Number(match[2]), Number(match[3]));
    }
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }, [value]);

  const [viewYear, setViewYear] = useState<number>(initialJalali.jy);
  const [viewMonth, setViewMonth] = useState<number>(initialJalali.jm);

  useEffect(() => {
    setViewYear(initialJalali.jy);
    setViewMonth(initialJalali.jm);
  }, [initialJalali.jy, initialJalali.jm]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const cells = useMemo(() => {
    const totalDays = getDaysInJalaliMonth(viewYear, viewMonth);
    const firstWeekday = getJalaliFirstDayOfWeekday(viewYear, viewMonth);
    const list: Array<{ key: string; day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      list.push({ key: `e-${i}`, day: null, iso: null });
    }
    for (let day = 1; day <= totalDays; day++) {
      const { gy, gm, gd } = jalaliToGregorian(viewYear, viewMonth, day);
      list.push({ key: `d-${day}`, day, iso: toIsoDate(gy, gm, gd) });
    }
    return list;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-1">
        <button
          id={id}
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm text-right flex items-center justify-between gap-2 text-slate-900 dark:text-white hover:border-teal-600 transition-colors"
        >
          <span className={value ? "tabular-nums font-medium" : "text-slate-400"}>
            {value ? formatIsoDateToJalali(value) : placeholder}
          </span>
          <Calendar className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
        </button>

        {allowClear && value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="پاک کردن تاریخ"
            className="h-10 w-10 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-rose-600 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="absolute right-0 top-11 z-40 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] shadow-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="ماه قبل"
              className="h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {JALALI_MONTH_NAMES[viewMonth - 1]} {toPersianDigits(viewYear)}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="ماه بعد"
              className="h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400">
            {JALALI_WEEKDAYS.map((w) => (
              <span key={w}>{w.slice(0, 1)}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) =>
              cell.day === null || !cell.iso ? (
                <div key={cell.key} className="h-8" />
              ) : (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso!);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    value === cell.iso
                      ? "bg-teal-600 text-white font-bold"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {toPersianDigits(cell.day)}
                </button>
              )
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
