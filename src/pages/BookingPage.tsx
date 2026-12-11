import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Printer,
  UserCheck
} from "lucide-react";
import JalaliCalendar from "../components/booking/JalaliCalendar";
import Link from "../components/common/Link";
import ServiceIcon from "../components/common/ServiceIcon";
import SmartImage from "../components/common/SmartImage";
import { useClinic } from "../context/ClinicContext";
import { ApiClientError, apiGet, apiPost } from "../lib/api";
import {
  formatToman,
  normalizeIranianPhone,
  toEnglishDigits,
  toPersianDigits
} from "../lib/format";
import { formatDateToJalaliString } from "../lib/jalali";
import { useRouter } from "../lib/router";
import { toast } from "../lib/toast";
import { bookingCreateSchema } from "../schemas";
import type { BookingItem, DayAvailability } from "../types";

function getTodayIsoTehranClient(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export default function BookingPage() {
  const { data, loading: bootstrapLoading } = useClinic();
  const { query } = useRouter();

  const initialServiceId = query.get("service") || "";
  const initialDoctorId = query.get("doctor") || "";

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [serviceId, setServiceId] = useState<string>(initialServiceId);
  const [doctorId, setDoctorId] = useState<string>(initialDoctorId || "any");
  const [dateIso, setDateIso] = useState<string>(() => getTodayIsoTehranClient());
  const [timeSlot, setTimeSlot] = useState<string>("");

  const [availability, setAvailability] = useState<DayAvailability | null>(null);
  const [availLoading, setAvailLoading] = useState<boolean>(false);
  const [availError, setAvailError] = useState<string | null>(null);

  const [fullName, setFullName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [nationalId, setNationalId] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [isFirstVisit, setIsFirstVisit] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>("");
  const [consentAccepted, setConsentAccepted] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);

  const services = data?.services ?? [];
  const doctors = data?.doctors ?? [];
  const scheduleSettings = data?.scheduleSettings;
  const clinicName = data?.siteSettings.clinicName || "کلینیک دندانپزشکی دنت‌فلو";

  // Sync URL pre-selections once clinic bootstrap resolves
  useEffect(() => {
    if (!services.length) return;
    if (!serviceId) {
      if (initialDoctorId) {
        const doc = doctors.find((d) => d.id === initialDoctorId);
        const firstDocService = doc ? services.find((s) => doc.serviceIds.includes(s.id)) : undefined;
        setServiceId(firstDocService?.id || services[0].id);
      } else {
        setServiceId(services[0].id);
      }
    }
  }, [services, doctors, initialDoctorId, serviceId]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) ?? null,
    [services, serviceId]
  );

  const eligibleDoctors = useMemo(() => {
    if (!serviceId) return doctors;
    const filtered = doctors.filter((d) => d.serviceIds.includes(serviceId));
    return filtered.length > 0 ? filtered : doctors;
  }, [doctors, serviceId]);

  // Reset doctor to "any" if chosen doctor doesn't match service
  useEffect(() => {
    if (doctorId !== "any" && eligibleDoctors.length > 0 && !eligibleDoctors.some((d) => d.id === doctorId)) {
      setDoctorId("any");
    }
  }, [doctorId, eligibleDoctors]);

  const selectedDoctor = useMemo(
    () => (doctorId === "any" ? null : doctors.find((d) => d.id === doctorId) ?? null),
    [doctors, doctorId]
  );

  const disabledWeekdays = useMemo(() => {
    if (!selectedDoctor) return [];
    return selectedDoctor.weeklySchedule.filter((w) => !w.enabled).map((w) => w.dayOfWeek);
  }, [selectedDoctor]);

  const closedDatesForCalendar = useMemo(() => {
    const clinicClosed = scheduleSettings?.closedDatesIso ?? [];
    const doctorClosed = selectedDoctor?.daysOff ?? [];
    return Array.from(new Set([...clinicClosed, ...doctorClosed]));
  }, [scheduleSettings?.closedDatesIso, selectedDoctor]);

  // Fetch real-time day availability when entering step 2 or changing date/doctor/service
  const fetchAvailability = async (targetDate: string, targetDoctor: string, targetService: string) => {
    if (!targetDate || !targetService) return;
    setAvailLoading(true);
    setAvailError(null);
    setTimeSlot("");
    try {
      const params = new URLSearchParams({
        dateIso: targetDate,
        doctorId: targetDoctor || "any",
        serviceId: targetService
      });
      const res = await apiGet<DayAvailability>(`/api/public/availability?${params.toString()}`);
      setAvailability(res);
    } catch (err) {
      setAvailability(null);
      setAvailError(err instanceof Error ? err.message : "خطا در دریافت ساعت‌های آزاد");
    } finally {
      setAvailLoading(false);
    }
  };

  useEffect(() => {
    if (step === 2 && dateIso && serviceId) {
      void fetchAvailability(dateIso, doctorId, serviceId);
    }
  }, [step, dateIso, doctorId, serviceId]);

  const morningSlots = useMemo(
    () => (availability?.slots ?? []).filter((s) => s.time < "13:30"),
    [availability]
  );

  const afternoonSlots = useMemo(
    () => (availability?.slots ?? []).filter((s) => s.time >= "13:30"),
    [availability]
  );

  const handleConfirmBooking = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizeIranianPhone(phone);
    const cleanNational = nationalId.trim() ? toEnglishDigits(nationalId.trim()) : undefined;

    const parsed = bookingCreateSchema.safeParse({
      serviceId,
      doctorId,
      dateIso,
      timeSlot,
      fullName,
      phone: cleanPhone,
      nationalId: cleanNational,
      email: email.trim() || undefined,
      isFirstVisit,
      notes: notes.trim() || undefined,
      consentAccepted
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "لطفاً تمام فیلدها را با فرمت صحیح تکمیل کنید.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiPost<BookingItem>("/api/public/bookings", parsed.data);
      setConfirmedBooking(created);
      setStep(4);
      toast.success("نوبت شما با موفقیت ثبت شد.");
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "SLOT_TAKEN") {
        toast.error(err.message);
        setStep(2);
        void fetchAvailability(dateIso, doctorId, serviceId);
      } else {
        toast.error(err instanceof Error ? err.message : "ثبت نوبت با خطا مواجه شد.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (bootstrapLoading && !data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 space-y-6">
        <div className="h-10 w-60 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-96 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  const confirmedDoctor = confirmedBooking
    ? doctors.find((d) => d.id === confirmedBooking.doctorId)
    : null;
  const confirmedService = confirmedBooking
    ? services.find((s) => s.id === confirmedBooking.serviceId)
    : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            رزرو آنلاین نوبت کلینیک
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            ساعت‌های نمایش‌داده‌شده به‌صورت لحظه‌ای بر اساس برنامه پزشک و ظرفیت کلینیک محاسبه می‌شوند.
          </p>
        </div>

        <Link
          to="/booking/track"
          className="text-xs sm:text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
        >
          قبلاً نوبت گرفته‌اید؟ پیگیری یا لغو نوبت
        </Link>
      </div>

      {/* Stepper Indicator */}
      <div className="grid grid-cols-4 gap-2 sm:gap-4" aria-label="مراحل رزرو">
        {[
          { num: 1, label: "خدمت و پزشک" },
          { num: 2, label: "تاریخ و ساعت" },
          { num: 3, label: "مشخصات بیمار" },
          { num: 4, label: "کد رهگیری" }
        ].map((item) => {
          const isCurrent = step === item.num;
          const isCompleted = step > item.num;
          return (
            <div
              key={item.num}
              className={`rounded-xl border px-3 py-2.5 text-center transition-colors ${
                isCurrent
                  ? "border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300"
                  : isCompleted
                    ? "border-teal-200 dark:border-teal-900 bg-white dark:bg-[#0f172a] text-teal-700 dark:text-teal-400"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-400 dark:text-slate-500"
              }`}
            >
              <div className="text-[11px] font-mono tabular-nums">مرحله {toPersianDigits(item.num)}</div>
              <div className="text-xs sm:text-sm font-semibold truncate mt-0.5">{item.label}</div>
            </div>
          );
        })}
      </div>

      {/* Step 1: Service & Doctor */}
      {step === 1 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 space-y-8">
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">۱. انتخاب خدمت مورد نظر</h2>
            {services.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
                در حال حاضر خدمتی برای رزرو آنلاین ثبت نشده است. لطفاً با پذیرش کلینیک تماس بگیرید.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {services.map((srv) => {
                  const active = srv.id === serviceId;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => setServiceId(srv.id)}
                      className={`text-right rounded-xl border p-4 transition-colors flex flex-col justify-between gap-3 ${
                        active
                          ? "border-teal-600 bg-teal-50/60 dark:bg-teal-950/30"
                          : "border-slate-200 dark:border-slate-800 hover:border-teal-400"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-teal-700 dark:text-teal-400">
                            <ServiceIcon name={srv.iconName} className="h-5 w-5" />
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {toPersianDigits(srv.durationMinutes)} دقیقه
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{srv.title}</div>
                      </div>
                      <div className="text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                        از {formatToman(srv.priceFrom)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">۲. انتخاب پزشک معالج</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setDoctorId("any")}
                className={`text-right rounded-xl border p-4 transition-colors flex flex-col justify-center gap-1.5 ${
                  doctorId === "any"
                    ? "border-teal-600 bg-teal-50/60 dark:bg-teal-950/30"
                    : "border-slate-200 dark:border-slate-800 hover:border-teal-400"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                  <UserCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>اولین پزشک آزاد کلینیک</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  نمایش بیشترین ساعت‌های خالی در روز انتخابی شما
                </p>
              </button>

              {eligibleDoctors.map((doc) => {
                const active = doctorId === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setDoctorId(doc.id)}
                    className={`text-right rounded-xl border p-4 transition-colors flex items-center gap-3.5 ${
                      active
                        ? "border-teal-600 bg-teal-50/60 dark:bg-teal-950/30"
                        : "border-slate-200 dark:border-slate-800 hover:border-teal-400"
                    }`}
                  >
                    <div className="h-14 w-14 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                      <SmartImage src={doc.avatarUrl} alt={doc.fullName} fallbackTitle={doc.fullName} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{doc.fullName}</div>
                      <div className="text-xs text-teal-700 dark:text-teal-400 truncate mt-0.5">{doc.specialty}</div>
                      {doc.medicalCouncilNumber ? (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          نظام پزشکی: {toPersianDigits(doc.medicalCouncilNumber)}
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={!serviceId}
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              <span>انتخاب تاریخ و ساعت</span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Step 2: Jalali Date & Time Slot */}
      {step === 2 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800 text-sm">
            <div className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">{selectedService?.title}</span>
              <span className="mx-2 text-slate-400">·</span>
              <span>{selectedDoctor ? selectedDoctor.fullName : "اولین پزشک آزاد"}</span>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              تغییر خدمت یا پزشک
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6">
              <JalaliCalendar
                selectedDateIso={dateIso}
                onSelectDate={(iso) => setDateIso(iso)}
                closedDatesIso={closedDatesForCalendar}
                bookingWindowDays={scheduleSettings?.bookingWindowDays ?? 45}
                disabledWeekdays={disabledWeekdays}
              />
            </div>

            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>ساعت‌های آزاد روز {toPersianDigits(formatDateToJalaliString(new Date(`${dateIso}T12:00:00Z`)))}</span>
                </h2>
              </div>

              {availLoading ? (
                <div className="h-56 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-teal-600" aria-hidden="true" />
                  <span>در حال بررسی ظرفیت پزشکان...</span>
                </div>
              ) : availError ? (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 p-6 text-center space-y-3">
                  <p className="text-sm text-rose-600 dark:text-rose-400">{availError}</p>
                  <button
                    type="button"
                    onClick={() => void fetchAvailability(dateIso, doctorId, serviceId)}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    تلاش مجدد
                  </button>
                </div>
              ) : !availability || availability.isClosed || availability.slots.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {availability?.closedReason || "در این تاریخ نوبت آزادی وجود ندارد."}
                  </p>
                  <p className="text-xs text-slate-500">لطفاً تاریخ دیگری از تقویم انتخاب کنید.</p>
                </div>
              ) : (
                <div className="space-y-5">
                  {morningSlots.length > 0 ? (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">نوبت‌های شیفت صبح</h3>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {morningSlots.map((slot) => {
                          const selected = timeSlot === slot.time;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available}
                              title={slot.reason}
                              onClick={() => setTimeSlot(slot.time)}
                              className={`py-2.5 px-2 rounded-lg text-xs sm:text-sm font-semibold tabular-nums border transition-colors ${
                                selected
                                  ? "border-teal-600 bg-teal-600 text-white"
                                  : slot.available
                                    ? "border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-teal-500"
                                    : "border-slate-100 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-600 cursor-not-allowed line-through"
                              }`}
                            >
                              {toPersianDigits(slot.time)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {afternoonSlots.length > 0 ? (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">نوبت‌های شیفت عصر</h3>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {afternoonSlots.map((slot) => {
                          const selected = timeSlot === slot.time;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available}
                              title={slot.reason}
                              onClick={() => setTimeSlot(slot.time)}
                              className={`py-2.5 px-2 rounded-lg text-xs sm:text-sm font-semibold tabular-nums border transition-colors ${
                                selected
                                  ? "border-teal-600 bg-teal-600 text-white"
                                  : slot.available
                                    ? "border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-teal-500"
                                    : "border-slate-100 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-600 cursor-not-allowed line-through"
                              }`}
                            >
                              {toPersianDigits(slot.time)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              <span>مرحله قبل</span>
            </button>

            <button
              type="button"
              disabled={!timeSlot}
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              <span>ورود مشخصات بیمار</span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Step 3: Patient Form */}
      {step === 3 ? (
        <form
          onSubmit={handleConfirmBooking}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 space-y-6"
        >
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <Calendar className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <span className="font-semibold text-slate-900 dark:text-white">{selectedService?.title}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedDoctor?.fullName || "اولین پزشک آزاد"}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-teal-700 dark:text-teal-400">
                {toPersianDigits(formatDateToJalaliString(new Date(`${dateIso}T12:00:00Z`)))} ساعت{" "}
                {toPersianDigits(timeSlot)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              تغییر زمان
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bk-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                نام و نام خانوادگی بیمار *
              </label>
              <input
                id="bk-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً: رضا مختاری"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label htmlFor="bk-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                شماره موبایل (جهت ارسال کد رهگیری) *
              </label>
              <input
                id="bk-phone"
                type="tel"
                dir="ltr"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09123456789"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label htmlFor="bk-nid" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                کد ملی ۱۰ رقمی (اختیاری)
              </label>
              <input
                id="bk-nid"
                type="text"
                dir="ltr"
                maxLength={10}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="0012345678"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label htmlFor="bk-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                ایمیل (اختیاری)
              </label>
              <input
                id="bk-email"
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="patient@example.com"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-left focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isFirstVisit}
              onChange={(e) => setIsFirstVisit(e.target.checked)}
              className="h-4 w-4 rounded accent-teal-600"
            />
            <span>این اولین مراجعه من به {clinicName} است</span>
          </label>

          <div>
            <label htmlFor="bk-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              توضیحات یا شکایت اصلی (اختیاری)
            </label>
            <textarea
              id="bk-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="در صورت وجود درد، حساسیت، بارداری یا مصرف داروی خاص یادداشت کنید..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="h-4 w-4 rounded accent-teal-600 mt-0.5 shrink-0"
            />
            <span>
              <Link to="/privacy" className="text-teal-700 dark:text-teal-400 underline">قوانین حریم خصوصی</Link>{" "}
              و{" "}
              <Link to="/terms" className="text-teal-700 dark:text-teal-400 underline">شرایط نوبت‌دهی</Link>{" "}
              را مطالعه کرده و می‌پذیرم.
            </span>
          </label>

          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              <span>مرحله قبل</span>
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>{submitting ? "در حال ثبت نوبت..." : "تایید و ثبت نهایی نوبت"}</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* Step 4: Confirmed Receipt */}
      {step === 4 && confirmedBooking ? (
        <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-[#0f172a] p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">نوبت شما با موفقیت ثبت شد</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  لطفاً کد رهگیری زیر را برای پیگیری یا لغو نوبت نزد خود نگه دارید.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-5 py-3 text-center">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">کد رهگیری نوبت</div>
              <div className="text-lg font-mono font-bold text-teal-700 dark:text-teal-400 tracking-wider mt-0.5" dir="ltr">
                {confirmedBooking.trackingCode}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">نام بیمار</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{confirmedBooking.fullName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">شماره تماس</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums" dir="ltr">
                {toPersianDigits(confirmedBooking.phone)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">خدمت انتخاب‌شده</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {confirmedService?.title || "خدمت دندانپزشکی"}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">پزشک معالج</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {confirmedDoctor?.fullName || "پذیرش کلینیک"}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">تاریخ و ساعت</div>
              <div className="font-semibold text-teal-700 dark:text-teal-400 mt-0.5 tabular-nums">
                {toPersianDigits(formatDateToJalaliString(new Date(`${confirmedBooking.dateIso}T12:00:00Z`)))} — ساعت{" "}
                {toPersianDigits(confirmedBooking.timeSlot)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">وضعیت فعلی</div>
              <div className="font-semibold text-amber-700 dark:text-amber-400 mt-0.5">در انتظار تایید پذیرش</div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>چاپ رسید نوبت</span>
            </button>

            <div className="flex flex-wrap gap-3">
              <Link
                to={`/booking/track?code=${encodeURIComponent(confirmedBooking.trackingCode)}&phone=${encodeURIComponent(confirmedBooking.phone)}`}
                className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
              >
                پیگیری وضعیت نوبت
              </Link>
              <button
                type="button"
                onClick={() => {
                  setConfirmedBooking(null);
                  setTimeSlot("");
                  setStep(1);
                }}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                ثبت نوبت جدید
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
