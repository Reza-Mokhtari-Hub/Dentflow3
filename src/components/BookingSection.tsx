import React, { useState, useEffect } from "react";
import {
  Calendar,
  CheckCircle2,
  Search,
  Clock,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
} from "lucide-react";
import type { ClinicBranch, ClinicConfig, DoctorProfile, Service } from "../types/clinic";
import JalaliDatePicker from "./JalaliDatePicker";
import StatusBadge from "./ui/StatusBadge";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import { gregorianToJalali, formatJalaliToString, toPersianDigits } from "../lib/jalali";

interface BookingSectionProps {
  services: Service[];
  selectedService: string;
  setSelectedService: (id: string) => void;
  clinicConfig: ClinicConfig;
  doctors?: DoctorProfile[];
  branches?: ClinicBranch[];
  selectedDoctorId?: string;
  setSelectedDoctorId?: (id: string) => void;
  onBookingCreated?: () => void;
}

interface AvailabilityInfo {
  morningUsed: number;
  morningCapacity: number;
  morningRemaining: number;
  afternoonUsed: number;
  afternoonCapacity: number;
  afternoonRemaining: number;
}

interface TrackedBooking {
  id: string;
  fullName: string;
  serviceId: string;
  date: string;
  timeSlot: "morning" | "afternoon";
  status: "pending" | "approved" | "cancelled";
  adminComment?: string;
}

export default function BookingSection({
  services,
  selectedService,
  setSelectedService,
  clinicConfig,
  doctors = [],
  branches = [],
  selectedDoctorId = "",
  setSelectedDoctorId,
  onBookingCreated,
}: BookingSectionProps) {
  const defaultToday = (() => {
    const now = new Date();
    return formatJalaliToString(
      gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate())
    );
  })();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [branchId, setBranchId] = useState(branches[0]?.id || "");
  const [localDoctorId, setLocalDoctorId] = useState(selectedDoctorId || "");
  const [recurrenceRule, setRecurrenceRule] = useState<"none" | "monthly" | "quarterly" | "biannual">("none");
  const [date, setDate] = useState(defaultToday);
  const [timeSlot, setTimeSlot] = useState<"morning" | "afternoon">("morning");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);
  const [availability, setAvailability] = useState<AvailabilityInfo | null>(null);

  const [trackCode, setTrackCode] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackError, setTrackError] = useState("");
  const [trackedResult, setTrackedResult] = useState<TrackedBooking | null>(null);

  const activeDoctorId = setSelectedDoctorId ? selectedDoctorId : localDoctorId;
  const updateDoctorId = (id: string) => {
    setLocalDoctorId(id);
    setSelectedDoctorId?.(id);
  };

  useEffect(() => {
    if (!branchId && branches[0]?.id) {
      setBranchId(branches[0].id);
    }
  }, [branches, branchId]);

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    apiFetch<{ ok: boolean } & AvailabilityInfo>(
      `/api/bookings/availability?date=${encodeURIComponent(date)}`
    )
      .then((res) => {
        if (!cancelled) setAvailability(res);
      })
      .catch(() => {
        if (!cancelled) setAvailability(null);
      });
    return () => {
      cancelled = true;
    };
  }, [date, confirmedRef]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!fullName.trim()) {
      setErrorMsg("لطفاً نام و نام خانوادگی خود را وارد کنید.");
      return;
    }
    if (!phone.trim()) {
      setErrorMsg("شماره تماس معتبر الزامی است.");
      return;
    }
    if (!date) {
      setErrorMsg("لطفاً تاریخ مراجعه را انتخاب کنید.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiFetch<{ refCode: string; booking: { id: string } }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          serviceId: selectedService || services[0]?.id || "implant",
          branchId: branchId || undefined,
          doctorId: activeDoctorId || undefined,
          recurrenceRule,
          date,
          timeSlot,
          notes: notes.trim(),
        }),
      });
      setConfirmedRef(result.refCode);
      setTrackCode(result.refCode);
      toast.success(`نوبت شما با کد رهگیری ${result.refCode} ثبت شد.`);
      setFullName("");
      setPhone("");
      setEmail("");
      setNotes("");
      onBookingCreated?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "خطا در ثبت نوبت. لطفاً دوباره تلاش کنید.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError("");
    setTrackedResult(null);
    const code = trackCode.trim();
    if (!code) {
      setTrackError("کد رهگیری را وارد کنید.");
      return;
    }
    setTrackingLoading(true);
    try {
      const res = await apiFetch<TrackedBooking>(
        `/api/bookings/track/${encodeURIComponent(code)}`
      );
      setTrackedResult(res);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : "نوبتی با این کد پیدا نشد.");
    } finally {
      setTrackingLoading(false);
    }
  };

  const morningFull = availability ? availability.morningRemaining <= 0 : false;
  const afternoonFull = availability ? availability.afternoonRemaining <= 0 : false;

  return (
    <section
      id="booking"
      className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-right space-y-2 max-w-2xl">
          <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
            نوبت‌دهی آنلاین و پیگیری
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            رزرو نوبت اینترنتی کلینیک دنت فلو
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            تاریخ و شیفت مورد نظر خود را انتخاب کنید تا ظرفیت واقعی کلینیک بررسی و کد رهگیری برای شما
            صادر شود.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Booking Form */}
          <div className="lg:col-span-7 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 text-right shadow-sm">
            {confirmedRef ? (
              <div className="text-center py-6 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  درخواست نوبت شما با موفقیت ثبت شد
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  کد رهگیری نوبت شما برای پیگیری وضعیت تایید پذیرش:
                </p>
                <div
                  dir="ltr"
                  className="inline-block px-5 py-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 font-mono text-lg font-black text-teal-800 dark:text-teal-300"
                >
                  {confirmedRef}
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmedRef(null)}
                    className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold"
                  >
                    ثبت نوبت جدید
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="booking-fullname" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                      نام و نام خانوادگی *
                    </label>
                    <input
                      id="booking-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثال: سارا محمدی"
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="booking-phone" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                      شماره موبایل *
                    </label>
                    <input
                      id="booking-phone"
                      type="tel"
                      dir="ltr"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09123456789"
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white text-left focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="booking-email" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                      ایمیل (اختیاری - جهت اتصال پورتال بیمار)
                    </label>
                    <input
                      id="booking-email"
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white text-left focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="booking-service" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                      خدمت درمانی مورد نظر *
                    </label>
                    <select
                      id="booking-service"
                      value={selectedService}
                      onChange={(e) => setSelectedService(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(branches.length > 0 || doctors.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {branches.length > 0 && (
                      <div className="space-y-1.5">
                        <label htmlFor="booking-branch" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                          شعبه کلینیک
                        </label>
                        <select
                          id="booking-branch"
                          value={branchId}
                          onChange={(e) => setBranchId(e.target.value)}
                          className="w-full px-3 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                        >
                          {branches.filter((b) => b.active).map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {doctors.length > 0 && (
                      <div className="space-y-1.5">
                        <label htmlFor="booking-doctor" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                          انتخاب پزشک (اختیاری)
                        </label>
                        <select
                          id="booking-doctor"
                          value={activeDoctorId}
                          onChange={(e) => updateDoctorId(e.target.value)}
                          className="w-full px-3 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                        >
                          <option value="">اولین پزشک در دسترس</option>
                          {doctors.filter((d) => d.active).map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.fullName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label htmlFor="booking-recurrence" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                        نوبت دوره‌ای / فالوآپ
                      </label>
                      <select
                        id="booking-recurrence"
                        value={recurrenceRule}
                        onChange={(e) =>
                          setRecurrenceRule(e.target.value as "none" | "monthly" | "quarterly" | "biannual")
                        }
                        className="w-full px-3 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      >
                        <option value="none">یک نوبت (بدون تکرار)</option>
                        <option value="monthly">پیگیری ماهانه (ارتودنسی)</option>
                        <option value="quarterly">چکاپ فصلی (هر ۳ ماه)</option>
                        <option value="biannual">چکاپ دوره‌ای (هر ۶ ماه)</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="booking-date" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                      تاریخ مراجعه (شمسی) *
                    </label>
                    <JalaliDatePicker
                      id="booking-date"
                      value={date}
                      onChange={setDate}
                      disablePastDates={true}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                      انتخاب شیفت پذیرش *
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={morningFull}
                        onClick={() => setTimeSlot("morning")}
                        className={`p-2.5 rounded-xl border text-right transition-colors ${
                          morningFull
                            ? "opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                            : timeSlot === "morning"
                            ? "bg-teal-700 text-white border-teal-700"
                            : "bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-extrabold">
                          <Sun className="w-3.5 h-3.5" />
                          <span>{clinicConfig.shiftMorningName || "شیفت صبح"}</span>
                        </div>
                        {availability && (
                          <span className="text-[10px] opacity-85 block mt-0.5 tabular-nums">
                            {morningFull
                              ? "تکمیل"
                              : `${toPersianDigits(availability.morningRemaining)} ظرفیت باقی‌مانده`}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={afternoonFull}
                        onClick={() => setTimeSlot("afternoon")}
                        className={`p-2.5 rounded-xl border text-right transition-colors ${
                          afternoonFull
                            ? "opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                            : timeSlot === "afternoon"
                            ? "bg-teal-700 text-white border-teal-700"
                            : "bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-extrabold">
                          <Moon className="w-3.5 h-3.5" />
                          <span>{clinicConfig.shiftAfternoonName || "شیفت عصر"}</span>
                        </div>
                        {availability && (
                          <span className="text-[10px] opacity-85 block mt-0.5 tabular-nums">
                            {afternoonFull
                              ? "تکمیل"
                              : `${toPersianDigits(availability.afternoonRemaining)} ظرفیت باقی‌مانده`}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="booking-notes" className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                    توضیحات تکمیلی (اختیاری)
                  </label>
                  <textarea
                    id="booking-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="اگر درد فوری، حساسیت دارویی یا درخواست ساعت خاصی دارید بنویسید..."
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال ثبت نوبت...</span>
                    </>
                  ) : (
                    <>
                      <Calendar className="w-4 h-4" />
                      <span>ثبت نهایی درخواست نوبت</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Booking Status Tracker */}
          <div className="lg:col-span-5 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 text-right space-y-5 shadow-sm">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Search className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <span>پیگیری وضعیت نوبت</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                کد رهگیری خود (مثال: b-1 یا DF-XXXXXX) را وارد کنید تا وضعیت تایید پذیرش نمایش داده شود.
              </p>
            </div>

            <form onSubmit={handleTrackBooking} className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="DF-XXXXXX"
                aria-label="کد رهگیری نوبت"
                className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm font-mono text-left text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
              />
              <button
                type="submit"
                disabled={trackingLoading}
                className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-800 text-white text-xs font-extrabold transition-colors"
              >
                {trackingLoading ? "..." : "استعلام"}
              </button>
            </form>

            {trackError && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold">
                {trackError}
              </div>
            )}

            {trackedResult && (
              <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-teal-700 dark:text-teal-400">
                    {trackedResult.id}
                  </span>
                  <StatusBadge status={trackedResult.status} />
                </div>
                <div className="space-y-1.5 text-slate-700 dark:text-slate-300 font-semibold">
                  <div className="flex justify-between">
                    <span className="text-slate-500">خدمت:</span>
                    <span>
                      {services.find((s) => s.id === trackedResult.serviceId)?.title ||
                        trackedResult.serviceId}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">تاریخ و شیفت:</span>
                    <span className="tabular-nums">
                      {toPersianDigits(trackedResult.date)} —{" "}
                      {trackedResult.timeSlot === "morning"
                        ? clinicConfig.shiftMorningName
                        : clinicConfig.shiftAfternoonName}
                    </span>
                  </div>
                  {trackedResult.adminComment && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 block mb-1">یادداشت پذیرش:</span>
                      <p className="text-slate-800 dark:text-slate-200">{trackedResult.adminComment}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>{clinicConfig.workingHours}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
