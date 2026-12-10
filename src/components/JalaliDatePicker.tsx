import React, { useState, useRef, useEffect } from "react";
import { Calendar, ChevronRight, ChevronLeft, ChevronDown } from "lucide-react";
import {
  gregorianToJalali,
  jalaliToGregorian,
  getDaysInJalaliMonth,
  getJalaliFirstDayOfWeekday,
  JALALI_MONTH_NAMES,
  toPersianDigits,
  JalaliDate,
  formatJalaliToString,
  parseJalaliString,
} from "../lib/jalali";

interface JalaliDatePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disablePastDates?: boolean;
  id?: string;
  ariaLabel?: string;
}

export default function JalaliDatePicker({
  value,
  onChange,
  placeholder = "انتخاب تاریخ",
  className = "",
  disablePastDates = false,
  id,
  ariaLabel = "انتخاب تاریخ شمسی",
}: JalaliDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const [currentView, setCurrentView] = useState<JalaliDate>(() => {
    const parsed = parseJalaliString(value);
    if (parsed) return parsed;
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  });

  const [selectedDate, setSelectedDate] = useState<JalaliDate | null>(() =>
    parseJalaliString(value)
  );

  useEffect(() => {
    const parsed = parseJalaliString(value);
    setSelectedDate(parsed);
    if (parsed) setCurrentView(parsed);
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const todayJalali = (() => {
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  })();

  const daysInMonth = getDaysInJalaliMonth(currentView.jy, currentView.jm);
  const firstDayIndex = getJalaliFirstDayOfWeekday(currentView.jy, currentView.jm);

  const handlePrevMonth = () => {
    setCurrentView((prev) =>
      prev.jm === 1 ? { jy: prev.jy - 1, jm: 12, jd: 1 } : { ...prev, jm: prev.jm - 1, jd: 1 }
    );
  };

  const handleNextMonth = () => {
    setCurrentView((prev) =>
      prev.jm === 12 ? { jy: prev.jy + 1, jm: 1, jd: 1 } : { ...prev, jm: prev.jm + 1, jd: 1 }
    );
  };

  const isPastDate = (day: number) => {
    const gDay = jalaliToGregorian(currentView.jy, currentView.jm, day);
    const dayObj = new Date(gDay.gy, gDay.gm - 1, gDay.gd);
    const todayObj = new Date();
    todayObj.setHours(0, 0, 0, 0);
    return dayObj < todayObj;
  };

  const handleDaySelect = (day: number) => {
    if (disablePastDates && isPastDate(day)) return;
    const selected: JalaliDate = { jy: currentView.jy, jm: currentView.jm, jd: day };
    setSelectedDate(selected);
    onChange(formatJalaliToString(selected));
    setIsOpen(false);
  };

  const selectToday = () => {
    setSelectedDate(todayJalali);
    setCurrentView(todayJalali);
    onChange(formatJalaliToString(todayJalali));
    setIsOpen(false);
  };

  const yearsRange = Array.from({ length: 11 }, (_, i) => todayJalali.jy - 2 + i);
  const blanks = Array.from({ length: firstDayIndex }, (_, i) => i);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div ref={containerRef} className={`relative select-none ${className}`} dir="rtl">
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full relative flex items-center justify-between px-4 py-3 pr-10 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold text-right hover:border-teal-500 transition-colors"
      >
        <Calendar className="absolute right-3 top-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
        <span className={selectedDate ? "" : "text-slate-400 font-medium"}>
          {selectedDate ? toPersianDigits(formatJalaliToString(selectedDate)) : placeholder}
        </span>
      </button>

      {isOpen && (
        <div className="absolute z-50 mt-2 right-0 left-0 sm:left-auto sm:w-[320px] bg-white dark:bg-[#121c20] rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-4">
          <div className="flex items-center justify-between mb-4 gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="ماه قبل"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <div className="relative">
                <select
                  aria-label="انتخاب ماه"
                  value={currentView.jm}
                  onChange={(e) =>
                    setCurrentView((prev) => ({ ...prev, jm: parseInt(e.target.value, 10), jd: 1 }))
                  }
                  className="appearance-none bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-xs font-black px-2.5 py-1.5 pr-6 rounded-lg border border-teal-200 dark:border-teal-800 focus:outline-none"
                >
                  {JALALI_MONTH_NAMES.map((name, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-teal-600 absolute left-1.5 top-2 pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  aria-label="انتخاب سال"
                  value={currentView.jy}
                  onChange={(e) =>
                    setCurrentView((prev) => ({ ...prev, jy: parseInt(e.target.value, 10), jd: 1 }))
                  }
                  className="appearance-none bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-xs font-black px-2.5 py-1.5 pr-6 rounded-lg border border-teal-200 dark:border-teal-800 focus:outline-none"
                >
                  {yearsRange.map((yr) => (
                    <option key={yr} value={yr}>
                      {toPersianDigits(yr)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-teal-600 absolute left-1.5 top-2 pointer-events-none" />
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="ماه بعد"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2 text-center text-[11px] font-black text-slate-400">
            <span>ش</span>
            <span>ی</span>
            <span>د</span>
            <span>س</span>
            <span>چ</span>
            <span>پ</span>
            <span>ج</span>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {blanks.map((b) => (
              <div key={`blank-${b}`} className="w-full aspect-square" />
            ))}
            {days.map((day) => {
              const disabled = disablePastDates && isPastDate(day);
              const active =
                selectedDate !== null &&
                selectedDate.jy === currentView.jy &&
                selectedDate.jm === currentView.jm &&
                selectedDate.jd === day;
              const today =
                todayJalali.jy === currentView.jy &&
                todayJalali.jm === currentView.jm &&
                todayJalali.jd === day;

              return (
                <button
                  type="button"
                  key={`day-${day}`}
                  disabled={disabled}
                  onClick={() => handleDaySelect(day)}
                  className={`w-full aspect-square rounded-lg flex items-center justify-center text-xs font-bold tabular-nums transition-colors ${
                    disabled
                      ? "text-slate-300 dark:text-slate-700 line-through cursor-not-allowed"
                      : active
                      ? "bg-teal-700 text-white font-black"
                      : today
                      ? "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-500 font-black"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {toPersianDigits(day)}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 mt-3 pt-3 flex justify-between items-center gap-2">
            <button
              type="button"
              onClick={selectToday}
              className="px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 text-xs font-black transition-colors"
            >
              امروز
            </button>
            <span className="text-[11px] text-slate-400 font-bold tabular-nums">
              امروز: {toPersianDigits(`${todayJalali.jy}/${todayJalali.jm}/${todayJalali.jd}`)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
