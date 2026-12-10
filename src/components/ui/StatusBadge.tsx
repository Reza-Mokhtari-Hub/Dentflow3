import React from "react";

export type StatusVariant =
  | "pending"
  | "approved"
  | "cancelled"
  | "paid"
  | "partial"
  | "unpaid"
  | "unread"
  | "read"
  | "replied"
  | "planned"
  | "in_progress"
  | "completed";

const VARIANT_CLASSES: Record<StatusVariant, { label: string; classes: string }> = {
  pending: {
    label: "در انتظار بررسی",
    classes: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
  },
  approved: {
    label: "تایید شده",
    classes: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
  },
  cancelled: {
    label: "لغو شده",
    classes: "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
  },
  paid: {
    label: "تسویه کامل",
    classes: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
  },
  partial: {
    label: "پرداخت جزئی",
    classes: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
  },
  unpaid: {
    label: "بدهکار / معوق",
    classes: "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
  },
  unread: {
    label: "خوانده نشده",
    classes: "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
  },
  read: {
    label: "خوانده شده",
    classes: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  },
  replied: {
    label: "پاسخ داده شده",
    classes: "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
  },
  planned: {
    label: "طرح‌ریزی شده",
    classes: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  },
  in_progress: {
    label: "در حال انجام",
    classes: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
  },
  completed: {
    label: "تکمیل شده",
    classes: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
  },
};

export default function StatusBadge({
  status,
  customLabel,
}: {
  status: string;
  customLabel?: string;
}) {
  const config = VARIANT_CLASSES[status as StatusVariant] || {
    label: status,
    classes: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${config.classes}`}
    >
      {customLabel || config.label}
    </span>
  );
}
