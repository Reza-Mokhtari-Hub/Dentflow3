import React, { useState } from "react";
import { Star, Check, X, Trash2, MessageSquare } from "lucide-react";
import type { Testimonial } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import StatusBadge from "./ui/StatusBadge";
import ConfirmDialog from "./ui/ConfirmDialog";
import EmptyState from "./ui/EmptyState";
import ImageWithFallback from "./ui/ImageWithFallback";

interface ReviewsTabProps {
  testimonials: Testimonial[];
  setTestimonials: React.Dispatch<React.SetStateAction<Testimonial[]>>;
  adminToken: string | null;
}

export default function ReviewsTab({
  testimonials,
  setTestimonials,
  adminToken,
}: ReviewsTabProps) {
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Testimonial | null>(null);

  const handleStatusChange = async (id: number, status: "approved" | "pending") => {
    setBusyId(id);
    try {
      const res = await apiFetch<{ testimonial: Testimonial }>(`/api/testimonials/${id}`, {
        method: "PUT",
        token: adminToken,
        body: JSON.stringify({ status }),
      });
      setTestimonials((prev) => prev.map((t) => (t.id === id ? res.testimonial : t)));
      toast.success(status === "approved" ? "دیدگاه تایید و منتشر شد." : "دیدگاه به حالت تعلیق برگشت.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت دیدگاه.");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await apiFetch(`/api/testimonials/${deleteTarget.id}`, {
        method: "DELETE",
        token: adminToken,
      });
      setTestimonials((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      toast.success("دیدگاه با موفقیت حذف شد.");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف دیدگاه.");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = testimonials.filter((t) => (filter === "all" ? true : t.status === filter));

  return (
    <div className="space-y-6 text-right" id="reviews-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            مدیریت دیدگاه‌ها و نظرات بیماران
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            نظرات ارسال‌شده را پیش از انتشار عمومی در سایت بررسی، تایید یا حذف کنید.
          </p>
        </div>

        <div className="flex gap-2">
          {(["all", "pending", "approved"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                filter === key
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              }`}
            >
              {key === "all" && `همه (${testimonials.length})`}
              {key === "pending" &&
                `در انتظار (${testimonials.filter((t) => t.status === "pending").length})`}
              {key === "approved" &&
                `تایید شده (${testimonials.filter((t) => t.status === "approved").length})`}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="w-6 h-6" />}
          title="دیدگاهی یافت نشد"
          description="دیدگاهی با این فیلتر وجود ندارد."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((t) => (
            <div
              key={t.id}
              className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ImageWithFallback
                    src={t.avatarUrl || "/images/avatar-sara.svg"}
                    fallbackSrc="/images/avatar-sara.svg"
                    alt={t.name}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {t.name}
                      </span>
                      <StatusBadge status={t.status || "approved"} />
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t.treatment}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${
                          i < t.rating ? "fill-current" : "text-slate-200 dark:text-slate-700"
                        }`}
                      />
                    ))}
                  </div>
                  {t.status === "pending" ? (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void handleStatusChange(t.id, "approved")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>تایید</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void handleStatusChange(t.id, "pending")}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>تعلیق</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => setDeleteTarget(t)}
                    aria-label="حذف دیدگاه"
                    className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl">
                «{t.comment}»
              </p>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="حذف دیدگاه"
        message={`آیا از حذف دیدگاه «${deleteTarget?.name || ""}» مطمئن هستید؟`}
        loading={busyId === deleteTarget?.id}
      />
    </div>
  );
}
