import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toPersianDigits } from "../../lib/format";
import {
  getDaysInJalaliMonth,
  getJalaliFirstDayOfWeekday,
  gregorianToJalali,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS,
  jalaliToGregorian
} from "../../lib/jalali";

interface JalaliCalendarProps {
  selectedDateIso: string;
  onSelectDate: (dateIso: string) => void;
  closedDatesIso: string[];
  bookingWindowDays: number;
  disabledWeekdays?: number[]; // 0 = Sat .. 6 = Fri
}

function toIsoDate(gy: number, gm: number, gd: number): string {
  const mm = String(gm).padStart(2, "0");
  const dd = String(gd).padStart(2, "0");
  return `${gy}-${mm}-${dd}`;
}

export default function JalaliCalendar({
  selectedDateIso,
  onSelectDate,
  closedDatesIso,
  bookingWindowDays,
  disabledWeekdays = []
}: JalaliCalendarProps) {
  const todayTehran = useMemo(() => {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
    const todayIso = formatter.format(new Date());
    const [y, m, d] = todayIso.split("-").map(Number);
    const jalali = gregorianToJalali(y, m, d);
    const maxDate = new Date(`${todayIso}T00:00:00Z`);
    maxDate.setUTCDate(maxDate.getUTCDate() + Math.max(1, bookingWindowDays));
    const maxIso = maxDate.toISOString().slice(0, 10);
    return { todayIso, maxIso, jalali };
  }, [bookingWindowDays]);

  const [viewYear, setViewYear] = useState<number>(todayTehran.jalali.jy);
  const [viewMonth, setViewMonth] = useState<number>(todayTehran.jalali.jm);

  const closedSet = useMemo(() => new Set(closedDatesIso), [closedDatesIso]);
  const disabledWeekdaySet = useMemo(() => new Set(disabledWeekdays), [disabledWeekdays]);

  const cells = useMemo(() => {
    const totalDays = getDaysInJalaliMonth(viewYear, viewMonth);
    const firstWeekday = getJalaliFirstDayOfWeekday(viewYear, viewMonth);
    const items: Array<{
      key: string;
      day: number | null;
      dateIso: string | null;
      disabled: boolean;
      isToday: boolean;
      isHoliday: boolean;
      reason?: string;
    }> = [];

    for (let i = 0; i < firstWeekday; i++) {
      items.push({
        key: `empty-${i}`,
        day: null,
        dateIso: null,
        disabled: true,
        isToday: false,
        isHoliday: false
      });
    }

    for (let day = 1; day <= totalDays; day++) {
      const { gy, gm, gd } = jalaliToGregorian(viewYear, viewMonth, day);
      const dateIso = toIsoDate(gy, gm, gd);
      const weekday = (firstWeekday + day - 1) % 7;

      const isPast = dateIso < todayTehran.todayIso;
      const isOutOfWindow = dateIso > todayTehran.maxIso;
      const isClinicHoliday = closedSet.has(dateIso);
      const isDoctorOffDay = disabledWeekdaySet.has(weekday);
      const isFriday = weekday === 6;

      const disabled = isPast || isOutOfWindow || isClinicHoliday || isDoctorOffDay || isFriday;
      let reason: string | undefined;
      if (isPast) reason = "تاریخ گذشته";
      else if (isOutOfWindow) reason = "خارج از بازه رزرو";
      else if (isClinicHoliday) reason = "تعطیل رسمی کلینیک";
      else if (isFriday || isDoctorOffDay) reason = "عدم پذیرش در این روز";

      items.push({
        key: dateIso,
        day,
        dateIso,
        disabled,
        isToday: dateIso === todayTehran.todayIso,
        isHoliday: isFriday || isClinicHoliday,
        reason
      });
    }

    return items;
  }, [viewYear, viewMonth, todayTehran, closedSet, disabledWeekdaySet]);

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

  const canGoPrev =
    viewYear > todayTehran.jalali.jy ||
    (viewYear === todayTehran.jalali.jy && viewMonth > todayTehran.jalali.jm);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 sm:p-5 space-y-4">
      {/* Month Navigation */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goPrevMonth}
          disabled={!canGoPrev}
          aria-label="ماه قبل"
          className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
          {JALALI_MONTH_NAMES[viewMonth - 1]} {toPersianDigits(viewYear)}
        </div>

        <button
          type="button"
          onClick={goNextMonth}
          aria-label="ماه بعد"
          className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
        {JALALI_WEEKDAYS.map((wd, idx) => (
          <div key={wd} className={`py-1.5 ${idx === 6 ? "text-rose-500 dark:text-rose-400" : ""}`}>
            {wd.slice(0, 1)}
            <span className="hidden sm:inline">{wd.slice(1)}</span>
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((cell) => {
          if (cell.day === null || !cell.dateIso) {
            return <div key={cell.key} className="h-10 sm:h-11" aria-hidden="true" />;
          }

          const isSelected = selectedDateIso === cell.dateIso;

          return (
            <button
              key={cell.key}
              type="button"
              disabled={cell.disabled}
              title={cell.reason}
              onClick={() => onSelectDate(cell.dateIso!)}
              className={`h-10 sm:h-11 rounded-xl text-xs sm:text-sm font-medium tabular-nums transition-colors flex flex-col items-center justify-center relative ${
                isSelected
                  ? "bg-teal-600 text-white font-bold shadow-sm"
                  : cell.disabled
                    ? "text-slate-300 dark:text-slate-600 bg-slate-50/50 dark:bg-slate-900/30 cursor-not-allowed line-through"
                    : cell.isToday
                      ? "border border-teal-500 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50"
                      : "text-slate-800 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-slate-800 border border-transparent hover:border-teal-200 dark:hover:border-slate-700"
              }`}
            >
              <span>{toPersianDigits(cell.day)}</span>
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" aria-hidden="true" />
          <span>تاریخ انتخاب‌شده</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-teal-500" aria-hidden="true" />
          <span>امروز</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <span>تعطیل / غیرفعال</span>
        </span>
      </div>
    </div>
  );
}
