import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Calendar, CheckCircle2, Clock, Loader2, Search, XCircle } from "lucide-react";
import Link from "../components/common/Link";
import { apiPost } from "../lib/api";
import { normalizeIranianPhone, toPersianDigits } from "../lib/format";
import { formatDateToJalaliString } from "../lib/jalali";
import { useRouter } from "../lib/router";
import { toast } from "../lib/toast";
import { bookingTrackSchema } from "../schemas";
import type { BookingItem, BookingStatus } from "../types";

interface TrackedBooking extends BookingItem {
  serviceTitle: string;
  doctorName: string;
}

const STATUS_META: Record<BookingStatus, { label: string; tone: string }> = {
  pending: { label: "در انتظار تایید پذیرش", tone: "text-amber-700 dark:text-amber-400" },
  approved: { label: "تایید‌شده", tone: "text-teal-700 dark:text-teal-400" },
  cancelled: { label: "لغو‌شده", tone: "text-rose-700 dark:text-rose-400" },
  completed: { label: "انجام‌شده", tone: "text-sky-700 dark:text-sky-400" },
  no_show: { label: "عدم حضور", tone: "text-slate-600 dark:text-slate-400" }
};

export default function BookingTrackPage() {
  const { query } = useRouter();
  const [trackingCode, setTrackingCode] = useState<string>(() => query.get("code") || "");
  const [phone, setPhone] = useState<string>(() => query.get("phone") || "");
  const [loading, setLoading] = useState<boolean>(false);
  const [cancelling, setCancelling] = useState<boolean>(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState<boolean>(false);
  const [booking, setBooking] = useState<TrackedBooking | null>(null);

  const performLookup = async (codeRaw: string, phoneRaw: string) => {
    const cleanPhone = normalizeIranianPhone(phoneRaw);
    const parsed = bookingTrackSchema.safeParse({
      trackingCode: codeRaw.trim().toUpperCase(),
      phone: cleanPhone
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "کد رهگیری و شماره موبایل را با فرمت صحیح وارد کنید.");
      return;
    }

    setLoading(true);
    try {
      const found = await apiPost<TrackedBooking>("/api/public/bookings/track", parsed.data);
      setBooking(found);
      setConfirmCancelOpen(false);
    } catch (err) {
      setBooking(null);
      toast.error(err instanceof Error ? err.message : "نوبتی با این مشخصات یافت نشد.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qCode = query.get("code");
    const qPhone = query.get("phone");
    if (qCode && qPhone) {
      void performLookup(qCode, qPhone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(trackingCode, phone);
  };

  const handleCancelBooking = async () => {
    if (!booking) return;
    setCancelling(true);
    try {
      const updated = await apiPost<BookingItem>("/api/public/bookings/cancel", {
        trackingCode: booking.trackingCode,
        phone: booking.phone
      });
      setBooking((prev) => (prev ? { ...prev, status: updated.status } : null));
      setConfirmCancelOpen(false);
      toast.success("نوبت شما با موفقیت لغو شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "امکان لغو نوبت وجود ندارد.");
    } finally {
      setCancelling(false);
    }
  };

  const statusInfo = booking ? STATUS_META[booking.status] : null;
  const canCancel = booking && (booking.status === "pending" || booking.status === "approved");

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          پیگیری و لغو آنلاین نوبت
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          کد رهگیری (مثلاً DF-123456) و شماره موبایل ثبت‌شده هنگام رزرو را وارد کنید.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              کد رهگیری نوبت *
            </label>
            <input
              id="track-code"
              type="text"
              dir="ltr"
              required
              value={trackingCode}
              onChange={(e) => setTrackingCode(e.target.value)}
              placeholder="DF-123456"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono uppercase text-left focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="track-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              شماره موبایل *
            </label>
            <input
              id="track-phone"
              type="tel"
              dir="ltr"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09123456789"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
            <span>{loading ? "در حال جستجو..." : "جستجوی نوبت"}</span>
          </button>
        </div>
      </form>

      {booking && statusInfo ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">وضعیت نوبت</div>
              <div className={`text-base font-bold flex items-center gap-2 mt-1 ${statusInfo.tone}`}>
                {booking.status === "cancelled" ? (
                  <XCircle className="h-5 w-5" aria-hidden="true" />
                ) : booking.status === "pending" ? (
                  <Clock className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                )}
                <span>{statusInfo.label}</span>
              </div>
            </div>

            <div className="text-left">
              <div className="text-xs text-slate-500 dark:text-slate-400">کد رهگیری</div>
              <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                {booking.trackingCode}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">نام بیمار</span>
              <span className="font-semibold text-slate-900 dark:text-white">{booking.fullName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">خدمت درمانی</span>
              <span className="font-semibold text-slate-900 dark:text-white">{booking.serviceTitle}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">پزشک معالج</span>
              <span className="font-semibold text-slate-900 dark:text-white">{booking.doctorName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">تاریخ و ساعت</span>
              <span className="font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                {toPersianDigits(formatDateToJalaliString(new Date(`${booking.dateIso}T12:00:00Z`)))} —{" "}
                {toPersianDigits(booking.timeSlot)}
              </span>
            </div>
          </div>

          {booking.adminNote ? (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-sm">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                پیام پذیرش کلینیک:
              </span>
              <p className="text-slate-700 dark:text-slate-200">{booking.adminNote}</p>
            </div>
          ) : null}

          {canCancel ? (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              {!confirmCancelOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    لغو آنلاین تا ۲۴ ساعت پیش از زمان نوبت امکان‌پذیر است.
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(true)}
                    className="px-4 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs sm:text-sm font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    لغو نوبت
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
                    <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>آیا از لغو قطعی این نوبت اطمینان دارید؟</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmCancelOpen(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => void handleCancelBooking()}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold"
                    >
                      {cancelling ? "در حال لغو..." : "تایید لغو نوبت"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="text-center pt-2">
        <Link
          to="/booking"
          className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline"
        >
          <Calendar className="h-4 w-4" aria-hidden="true" />
          <span>ثبت نوبت جدید</span>
        </Link>
      </div>
    </div>
  );
}
