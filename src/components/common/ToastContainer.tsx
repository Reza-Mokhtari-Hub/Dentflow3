import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { toast, type ToastMessage } from "../../lib/toast";

export default function ToastContainer() {
  const [items, setItems] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const unsubscribe = toast.subscribe((msg) => {
      setItems((prev) => [...prev, msg]);
      const duration = msg.duration ?? 4500;
      window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== msg.id));
      }, duration);
    });
    return unsubscribe;
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-5 left-5 z-50 flex flex-col gap-2.5 w-[min(92vw,380px)] pointer-events-none"
    >
      {items.map((item) => {
        const toneClass =
          item.type === "success"
            ? "border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            : item.type === "error"
              ? "border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              : item.type === "warning"
                ? "border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100";

        const Icon =
          item.type === "success"
            ? CheckCircle2
            : item.type === "error"
              ? XCircle
              : item.type === "warning"
                ? AlertTriangle
                : Info;

        const iconColor =
          item.type === "success"
            ? "text-teal-600 dark:text-teal-400"
            : item.type === "error"
              ? "text-rose-600 dark:text-rose-400"
              : item.type === "warning"
                ? "text-amber-600 dark:text-amber-400"
                : "text-sky-600 dark:text-sky-400";

        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg ${toneClass}`}
          >
            <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
            <p className="text-sm leading-relaxed flex-1">{item.message}</p>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
              aria-label="بستن اعلان"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
