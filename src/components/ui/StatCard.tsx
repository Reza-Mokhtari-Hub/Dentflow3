import React from "react";

interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  icon?: React.ReactNode;
  tone?: "default" | "teal" | "amber" | "rose";
}

const TONE_MAP = {
  default: "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white",
  teal: "bg-teal-50/60 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-800/60 text-teal-800 dark:text-teal-300",
  amber: "bg-amber-50/60 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300",
  rose: "bg-rose-50/60 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60 text-rose-800 dark:text-rose-300",
};

export default function StatCard({ label, value, unit, icon, tone = "default" }: StatCardProps) {
  return (
    <div className={`rounded-2xl border p-4 sm:p-5 text-right transition-colors ${TONE_MAP[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</span>
        {icon && <span className="opacity-80">{icon}</span>}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-xl sm:text-2xl font-black tabular-nums">{value}</span>
        {unit && <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{unit}</span>}
      </div>
    </div>
  );
}
