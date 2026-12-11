import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileImage,
  FileText,
  HeartPulse,
  KeyRound,
  Loader2,
  LogOut,
  MessageSquare,
  Phone,
  Pill,
  RefreshCw,
  Send,
  ShieldCheck,
  Star,
  Stethoscope,
  User,
  X
} from "lucide-react";
import Link from "../components/common/Link";
import SmartImage from "../components/common/SmartImage";
import OdontogramChart from "../components/portal/OdontogramChart";
import { useClinic } from "../context/ClinicContext";
import { apiGet, apiPost, apiPut, ApiClientError } from "../lib/api";
import {
  formatTimeSlotLabel,
  formatToman,
  normalizeIranianPhone,
  toEnglishDigits,
  toPersianDigits
} from "../lib/format";
import { formatIsoDateTimeToJalali, formatIsoDateToJalali } from "../lib/jalali";
import { toast } from "../lib/toast";
import {
  patientChatMessageSchema,
  patientProfileUpdateSchema,
  patientRequestOtpSchema,
  patientReviewSchema,
  patientVerifyOtpSchema
} from "../schemas";
import type {
  BookingItem,
  BookingStatus,
  PatientChatMessage,
  PatientDocument,
  PatientPortalData,
  PaymentMethod,
  TreatmentPriority,
  TreatmentStatus
} from "../types";

type PortalTab = "overview" | "bookings" | "chart" | "records" | "billing" | "chat";

const BOOKING_STATUS_META: Record<BookingStatus, { label: string; className: string }> = {
  pending: {
    label: "در انتظار تایید",
    className: "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
  },
  approved: {
    label: "تایید‌شده",
    className: "bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800"
  },
  completed: {
    label: "انجام‌شده",
    className: "bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800"
  },
  cancelled: {
    label: "لغو‌شده",
    className: "bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800"
  },
  no_show: {
    label: "عدم حضور",
    className: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
  }
};

const TREATMENT_STATUS_META: Record<TreatmentStatus, { label: string; className: string }> = {
  planned: {
    label: "برنامه‌ریزی‌شده",
    className: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
  },
  in_progress: {
    label: "در حال انجام",
    className: "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
  },
  completed: {
    label: "تکمیل‌شده",
    className: "bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800"
  }
};

const PRIORITY_LABELS: Record<TreatmentPriority, string> = {
  high: "اولویت بالا",
  medium: "اولویت متوسط",
  low: "اولویت عادی"
};

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "نقدی",
  card: "کارتخوان",
  transfer: "کارت به کارت / حواله",
  cheque: "چک صیادی"
};

const DOCUMENT_CATEGORY_LABELS: Record<PatientDocument["category"], string> = {
  xray: "رادیوگرافی / OPG",
  photo: "فوتوگرافی",
  lab: "گزارش آزمایش",
  other: "سایر مدارک"
};

export default function PatientPortalPage() {
  const { data: clinicData } = useClinic();

  // Session & Portal data
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);
  const [portalData, setPortalData] = useState<PatientPortalData | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>("overview");

  // OTP Login State
  const [otpStep, setOtpStep] = useState<"identifier" | "verify">("identifier");
  const [identifier, setIdentifier] = useState<string>("");
  const [maskedPhone, setMaskedPhone] = useState<string>("");
  const [otpCode, setOtpCode] = useState<string>("");
  const [cooldown, setCooldown] = useState<number>(0);
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Profile Edit State
  const [profilePhone, setProfilePhone] = useState<string>("");
  const [profileEmail, setProfileEmail] = useState<string>("");
  const [profileSaving, setProfileSaving] = useState<boolean>(false);

  // Booking Cancel & Review State
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);
  const [submittedReviewBookingIds, setSubmittedReviewBookingIds] = useState<Record<string, boolean>>({});

  // Document Lightbox
  const [previewDoc, setPreviewDoc] = useState<PatientDocument | null>(null);

  // Chat State
  const [chatInput, setChatInput] = useState<string>("");
  const [chatSending, setChatSending] = useState<boolean>(false);
  const [chatRefreshing, setChatRefreshing] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Lookup maps
  const serviceMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of clinicData?.services ?? []) {
      map.set(s.id, s.title);
    }
    return map;
  }, [clinicData?.services]);

  const doctorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of clinicData?.doctors ?? []) {
      map.set(d.id, d.fullName);
    }
    return map;
  }, [clinicData?.doctors]);

  const loadPortalSession = useCallback(async () => {
    setCheckingAuth(true);
    try {
      const res = await apiGet<PatientPortalData>("/api/patient/me");
      setPortalData(res);
      setProfilePhone(res.patient.phone);
      setProfileEmail(res.patient.email ?? "");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setPortalData(null);
      } else {
        toast.error(err instanceof Error ? err.message : "خطا در دریافت اطلاعات پرونده.");
      }
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalSession();
  }, [loadPortalSession]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (activeTab === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [activeTab, portalData?.patient.chat.length]);

  const handleRequestOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    if (authSubmitting) return;
    const cleaned = toEnglishDigits(identifier).trim();
    const normalized =
      cleaned.length === 10 && !cleaned.startsWith("9") ? cleaned : normalizeIranianPhone(cleaned);

    const parsed = patientRequestOtpSchema.safeParse({ identifier: normalized });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "لطفاً کد ملی یا شماره موبایل معتبر وارد کنید.";
      setAuthError(msg);
      toast.error(msg);
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const result = await apiPost<{ sent: boolean; maskedPhone: string; cooldownSeconds: number }>(
        "/api/patient/request-otp",
        parsed.data
      );
      setMaskedPhone(result.maskedPhone);
      setCooldown(result.cooldownSeconds || 60);
      setOtpStep("verify");
      setOtpCode("");
      toast.success(`کد تایید به شماره ${toPersianDigits(result.maskedPhone)} ارسال شد.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "خطا در ارسال کد تایید.";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;
    const cleanedId = toEnglishDigits(identifier).trim();
    const normalizedId =
      cleanedId.length === 10 && !cleanedId.startsWith("9")
        ? cleanedId
        : normalizeIranianPhone(cleanedId);
    const cleanedCode = toEnglishDigits(otpCode).trim();

    const parsed = patientVerifyOtpSchema.safeParse({
      identifier: normalizedId,
      code: cleanedCode
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "کد تایید باید ۶ رقم باشد.";
      setAuthError(msg);
      toast.error(msg);
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      await apiPost<{ ok: boolean }>("/api/patient/verify-otp", parsed.data);
      toast.success("ورود با موفقیت انجام شد.");
      await loadPortalSession();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "کد تایید نامعتبر است.";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiPost<{ ok: boolean }>("/api/patient/logout");
      setPortalData(null);
      setOtpStep("identifier");
      setOtpCode("");
      setAuthError(null);
      toast.info("از پورتال بیماران خارج شدید.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در خروج از حساب.");
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (profileSaving) return;
    const parsed = patientProfileUpdateSchema.safeParse({
      phone: profilePhone.trim() ? normalizeIranianPhone(profilePhone) : undefined,
      email: profileEmail.trim()
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "اطلاعات تماس معتبر نیست.");
      return;
    }

    setProfileSaving(true);
    try {
      const updatedPatient = await apiPut<PatientPortalData["patient"]>(
        "/api/patient/profile",
        parsed.data
      );
      setPortalData((prev) => (prev ? { ...prev, patient: updatedPatient } : prev));
      setProfilePhone(updatedPatient.phone);
      setProfileEmail(updatedPatient.email ?? "");
      toast.success("اطلاعات تماس پرونده با موفقیت به‌روزرسانی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تغییرات پروفایل.");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (cancellingId) return;
    setCancellingId(bookingId);
    try {
      const updated = await apiPost<BookingItem>(`/api/patient/bookings/${bookingId}/cancel`);
      setPortalData((prev) =>
        prev
          ? {
              ...prev,
              bookings: prev.bookings.map((b) => (b.id === updated.id ? updated : b))
            }
          : prev
      );
      setCancelTargetId(null);
      toast.success("نوبت مورد نظر با موفقیت لغو شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "امکان لغو این نوبت وجود ندارد.");
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId || reviewSubmitting) return;
    const parsed = patientReviewSchema.safeParse({
      bookingId: reviewBookingId,
      rating: reviewRating,
      comment: reviewComment
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "اطلاعات دیدگاه معتبر نیست.");
      return;
    }

    setReviewSubmitting(true);
    try {
      await apiPost("/api/patient/reviews", parsed.data);
      setSubmittedReviewBookingIds((prev) => ({ ...prev, [reviewBookingId]: true }));
      setReviewBookingId(null);
      setReviewComment("");
      setReviewRating(5);
      toast.success("دیدگاه تاییدشده شما ثبت شد و پس از بررسی کلینیک منتشر می‌شود.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت دیدگاه.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleRefreshChat = async () => {
    if (chatRefreshing) return;
    setChatRefreshing(true);
    try {
      const chatList = await apiGet<PatientChatMessage[]>("/api/patient/chat");
      setPortalData((prev) =>
        prev ? { ...prev, patient: { ...prev.patient, chat: chatList } } : prev
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت پیام‌ها.");
    } finally {
      setChatRefreshing(false);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (chatSending) return;
    const parsed = patientChatMessageSchema.safeParse({ text: chatInput });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "متن پیام را وارد کنید.");
      return;
    }

    setChatSending(true);
    try {
      const created = await apiPost<PatientChatMessage>("/api/patient/chat", parsed.data);
      setPortalData((prev) =>
        prev
          ? {
              ...prev,
              patient: { ...prev.patient, chat: [...prev.patient.chat, created] }
            }
          : prev
      );
      setChatInput("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال پیام.");
    } finally {
      setChatSending(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" aria-hidden="true" />
          <p className="text-sm font-medium">در حال بررسی وضعیت ورود به پورتال بیماران...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated OTP Login Gate
  if (!portalData) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            پورتال اختصاصی بیماران
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            مشاهده پرونده بالینی، چارت دندانپزشکی، نسخه‌ها، فاکتورها و گفتگو با کلینیک با احراز هویت کد یک‌بارمصرف
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 space-y-5">
          {otpStep === "identifier" ? (
            <form onSubmit={(e) => void handleRequestOtp(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="portal-identifier"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  شماره موبایل یا کد ملی ثبت‌شده در پرونده
                </label>
                <input
                  id="portal-identifier"
                  type="text"
                  dir="ltr"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="09123456789 / 0010000008"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-600 text-left"
                />
              </div>

              {authError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={authSubmitting || !identifier.trim()}
                className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {authSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                )}
                <span>دریافت کد تایید یک‌بارمصرف</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 px-4 py-3 text-xs sm:text-sm text-teal-900 dark:text-teal-200 space-y-1">
                <p>
                  کد تایید ۶ رقمی به شماره <span dir="ltr" className="font-bold tabular-nums">{toPersianDigits(maskedPhone)}</span> ارسال شد.
                </p>
                <p className="text-[11px] opacity-80">اعتبار کد: ۲ دقیقه (حداکثر ۵ تلاش)</p>
              </div>

              <div>
                <label
                  htmlFor="portal-otp-code"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  کد تایید ۶ رقمی
                </label>
                <input
                  id="portal-otp-code"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="------"
                  className="w-full h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-center text-lg tracking-[0.5em] font-bold text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>

              {authError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={authSubmitting || otpCode.trim().length < 6}
                className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {authSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                <span>تایید و ورود به پرونده</span>
              </button>

              <div className="flex items-center justify-between gap-3 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep("identifier");
                    setAuthError(null);
                  }}
                  className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium"
                >
                  ویرایش شماره / کد ملی
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || authSubmitting}
                  onClick={() => void handleRequestOtp()}
                  className="text-teal-700 dark:text-teal-400 disabled:text-slate-400 font-semibold tabular-nums"
                >
                  {cooldown > 0
                    ? `ارسال مجدد تا ${toPersianDigits(cooldown)} ثانیه دیگر`
                    : "ارسال مجدد کد"}
                </button>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1.5 leading-relaxed">
            <p>هنوز در کلینیک پرونده ندارید؟ هنگام ثبت اولین نوبت آنلاین، پرونده شما ایجاد خواهد شد.</p>
            <Link
              to="/booking"
              className="inline-block font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              رزرو نوبت آنلاین و تشکیل پرونده
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Authenticated calculations
  const { patient, bookings, transactions, invoices } = portalData;
  const upcomingBookingsCount = bookings.filter(
    (b) => b.status === "pending" || b.status === "approved"
  ).length;
  const activeTreatmentCount = patient.treatmentPlan.filter(
    (t) => t.status !== "completed"
  ).length;
  const totalInvoiced = invoices.reduce((acc, inv) => acc + inv.total, 0);
  const totalPaid = invoices.reduce((acc, inv) => acc + inv.paidAmount, 0);
  const remainingBalance = Math.max(0, totalInvoiced - totalPaid);
  const unreadClinicMessages = patient.chat.filter(
    (m) => m.sender === "clinic" && !m.read
  ).length;

  const totalPlanCost = patient.treatmentPlan.reduce((sum, item) => sum + item.price, 0);
  const completedPlanCost = patient.treatmentPlan
    .filter((item) => item.status === "completed")
    .reduce((sum, item) => sum + item.price, 0);
  const planProgressPct = totalPlanCost > 0 ? Math.round((completedPlanCost / totalPlanCost) * 100) : 0;

  const tabs: Array<{ id: PortalTab; label: string; count?: number }> = [
    { id: "overview", label: "نمای کلی و پزشکی" },
    { id: "bookings", label: "نوبت‌های من", count: bookings.length },
    { id: "chart", label: "چارت دندان و طرح درمان" },
    { id: "records", label: "سوابق، نسخه‌ها و گرافی" },
    { id: "billing", label: "فاکتورها و اقساط" },
    { id: "chat", label: "گفتگو با کلینیک", count: unreadClinicMessages || undefined }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Patient Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
            <User className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {patient.fullName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              <span>موبایل: {toPersianDigits(patient.phone)}</span>
              {patient.nationalId ? <span>کد ملی: {toPersianDigits(patient.nationalId)}</span> : null}
              {patient.age ? <span>سن: {toPersianDigits(patient.age)} سال</span> : null}
              {patient.bloodType ? <span>گروه خونی: {patient.bloodType}</span> : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/booking"
            className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>رزرو نوبت جدید</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-rose-500 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-2 transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="overflow-x-auto pb-1">
        <div
          role="tablist"
          aria-label="بخش‌های پورتال بیمار"
          className="inline-flex min-w-full sm:min-w-0 gap-2 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a]"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2 transition-colors ${
                  selected
                    ? "bg-teal-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${
                      selected
                        ? "bg-teal-700 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {toPersianDigits(tab.count)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Overview & Medical Profile */}
      {activeTab === "overview" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">نوبت‌های پیش‌رو</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {toPersianDigits(upcomingBookingsCount)} نوبت
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">مراحل باقیمانده طرح درمان</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {toPersianDigits(activeTreatmentCount)} مورد
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">مانده حساب فاکتورها</p>
              <p className="text-2xl font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
                {formatToman(remainingBalance)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">پیام‌های دریافتی کلینیک</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {toPersianDigits(patient.chat.filter((m) => m.sender === "clinic").length)} پیام
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Medical History */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <HeartPulse className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h2 className="text-lg font-bold">شرح حال پزشکی و هشدارهای پرونده</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">حساسیت‌های دارویی</p>
                  <p className="text-slate-900 dark:text-white font-medium">
                    {patient.medicalHistory.allergies || "ثبت نشده"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">داروهای مصرفی</p>
                  <p className="text-slate-900 dark:text-white font-medium">
                    {patient.medicalHistory.medications || "ندارد"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">بیماری‌های زمینه‌ای</p>
                  <p className="text-slate-900 dark:text-white font-medium">
                    {patient.medicalHistory.systemicDiseases.length > 0
                      ? patient.medicalHistory.systemicDiseases.join("، ")
                      : "موردی ثبت نشده"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">وضعیت عمومی</p>
                  <p className="text-slate-900 dark:text-white font-medium">
                    مصرف دخانیات: {patient.medicalHistory.smoking ? "بله" : "خیر"} · بارداری:{" "}
                    {patient.medicalHistory.pregnancy ? "بله" : "خیر"}
                  </p>
                </div>
              </div>

              {patient.medicalHistory.notes ? (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  یادداشت بالینی: {patient.medicalHistory.notes}
                </div>
              ) : null}
            </div>

            {/* Contact Profile Update */}
            <form
              onSubmit={(e) => void handleProfileSave(e)}
              className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <Phone className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h2 className="text-lg font-bold">اطلاعات تماس پرونده</h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                برای دریافت پیامک یادآوری نوبت و کد ورود، اطلاعات تماس خود را به‌روز نگه دارید.
              </p>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  شماره موبایل
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  dir="ltr"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white text-left focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  نشانی ایمیل (اختیاری)
                </label>
                <input
                  id="profile-email"
                  type="email"
                  dir="ltr"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white text-left focus:outline-none focus:border-teal-600"
                />
              </div>

              <button
                type="submit"
                disabled={profileSaving}
                className="w-full h-10 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {profileSaving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                <span>ذخیره اطلاعات تماس</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* Tab 2: My Bookings */}
      {activeTab === "bookings" ? (
        <div className="space-y-4">
          {bookings.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                هنوز نوبتی در پرونده شما ثبت نشده است.
              </p>
              <Link
                to="/booking"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold"
              >
                رزرو اولین نوبت
              </Link>
            </div>
          ) : (
            bookings.map((bk) => {
              const statusMeta = BOOKING_STATUS_META[bk.status];
              const canCancel = bk.status === "pending" || bk.status === "approved";
              const canReview = bk.status === "completed" && !submittedReviewBookingIds[bk.id];

              return (
                <div
                  key={bk.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {serviceMap.get(bk.serviceId) || "خدمات دندانپزشکی"}
                        </h3>
                        <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        پزشک معالج: {doctorMap.get(bk.doctorId) || "پزشک کلینیک"} · کد رهگیری:{" "}
                        <span dir="ltr" className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {bk.trackingCode}
                        </span>
                      </p>
                    </div>

                    <div className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatIsoDateToJalali(bk.dateIso)} · {formatTimeSlotLabel(bk.timeSlot)}
                    </div>
                  </div>

                  {bk.adminNote ? (
                    <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                      توضیح پذیرش: {bk.adminNote}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3">
                    {canCancel ? (
                      cancelTargetId === bk.id ? (
                        <div className="flex flex-wrap items-center gap-2 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-xl px-3 py-2 text-xs">
                          <span className="text-rose-800 dark:text-rose-300 font-medium">
                            آیا از لغو این نوبت مطمئن هستید؟
                          </span>
                          <button
                            type="button"
                            disabled={cancellingId === bk.id}
                            onClick={() => void handleCancelBooking(bk.id)}
                            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-50"
                          >
                            {cancellingId === bk.id ? "در حال لغو..." : "تایید لغو"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelTargetId(null)}
                            className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                          >
                            انصراف
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setCancelTargetId(bk.id)}
                          className="px-3.5 py-2 rounded-lg border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        >
                          لغو آنلاین نوبت
                        </button>
                      )
                    ) : null}

                    {canReview ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewBookingId(reviewBookingId === bk.id ? null : bk.id);
                          setReviewComment("");
                          setReviewRating(5);
                        }}
                        className="px-3.5 py-2 rounded-lg border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ثبت نظر تایید‌شده درباره این درمان</span>
                      </button>
                    ) : null}

                    {submittedReviewBookingIds[bk.id] ? (
                      <span className="inline-flex items-center gap-1 text-xs text-teal-700 dark:text-teal-400 font-medium">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>دیدگاه شما برای این نوبت ثبت شد</span>
                      </span>
                    ) : null}
                  </div>

                  {reviewBookingId === bk.id ? (
                    <form
                      onSubmit={(e) => void handleSubmitReview(e)}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          امتیاز و تجربه شما از درمان
                        </span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setReviewRating(star)}
                              aria-label={`${toPersianDigits(star)} ستاره`}
                              className="p-0.5"
                            >
                              <Star
                                className={`h-5 w-5 ${
                                  star <= reviewRating
                                    ? "fill-amber-400 text-amber-400"
                                    : "text-slate-300 dark:text-slate-600"
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        rows={3}
                        required
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="تجربه خود از کیفیت درمان، برخورد پزشک و محیط کلینیک را بنویسید (حداقل ۱۰ کاراکتر)..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={reviewSubmitting}
                          className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                          {reviewSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          <span>ثبت دیدگاه</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewBookingId(null)}
                          className="px-3 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-400"
                        >
                          بستن
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      ) : null}

      {/* Tab 3: Dental Chart & Treatment Plan */}
      {activeTab === "chart" ? (
        <div className="space-y-8">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                نقشه وضعیت دندان‌ها (چارت استاندارد FDI)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                برای مشاهده جزئیات، سطوح درگیر و یادداشت پزشک، روی هر دندان کلیک کنید.
              </p>
            </div>
            <OdontogramChart dentalChart={patient.dentalChart} />
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">طرح درمان پیشنهادی</h2>
              </div>
              {totalPlanCost > 0 ? (
                <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                  پیشرفت درمان: <span className="font-bold text-teal-700 dark:text-teal-400">{toPersianDigits(planProgressPct)}٪</span> · مجموع برآورد:{" "}
                  <span className="font-bold">{formatToman(totalPlanCost)}</span>
                </div>
              ) : null}
            </div>

            {totalPlanCost > 0 ? (
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-all"
                  style={{ width: `${planProgressPct}%` }}
                />
              </div>
            ) : null}

            {patient.treatmentPlan.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                موردی در طرح درمان ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-3">
                {patient.treatmentPlan.map((item) => {
                  const st = TREATMENT_STATUS_META[item.status];
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                          <span className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${st.className}`}>
                            {st.label}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            ({PRIORITY_LABELS[item.priority]})
                          </span>
                        </div>
                        {item.toothNumbers.length > 0 ? (
                          <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                            دندان‌های مرتبط: {item.toothNumbers.map((t) => toPersianDigits(t)).join("، ")}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {formatToman(item.price)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Tab 4: Visit Notes, Prescriptions & Documents */}
      {activeTab === "records" ? (
        <div className="space-y-6">
          {/* Visit Notes */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">گزارش جلسات و معاینات</h2>
            </div>
            {patient.visitNotes.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">یادداشت ویزیتی ثبت نشده است.</p>
            ) : (
              <div className="space-y-3">
                {patient.visitNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{note.doctorName}</span>
                      <span className="tabular-nums">{formatIsoDateToJalali(note.dateIso)}</span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{note.summary}</p>
                    {note.toothNumbers && note.toothNumbers.length > 0 ? (
                      <p className="text-xs text-teal-700 dark:text-teal-400 tabular-nums">
                        دندان‌های درمان‌شده: {note.toothNumbers.map((t) => toPersianDigits(t)).join("، ")}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Prescriptions */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Pill className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">نسخه‌های دارویی</h2>
              </div>
              {patient.prescriptions.length > 0 ? (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 print:hidden"
                >
                  چاپ صفحه نسخه‌ها
                </button>
              ) : null}
            </div>
            {patient.prescriptions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">نسخه دارویی ثبت نشده است.</p>
            ) : (
              <div className="space-y-4">
                {patient.prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">{rx.diagnosis}</span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {rx.doctorName} · {formatIsoDateToJalali(rx.dateIso)}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {rx.drugs.map((drug, idx) => (
                        <div key={`${rx.id}-${idx}`} className="py-2 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">{drug.name}</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {toPersianDigits(drug.dose)} · مدت: {toPersianDigits(drug.duration)}
                            {drug.instructions ? ` (${drug.instructions})` : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Documents & X-rays */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileImage className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">تصاویر رادیوگرافی و مدارک</h2>
            </div>
            {patient.documents.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">تصویر یا مدرکی ثبت نشده است.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {patient.documents.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="group text-right rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 overflow-hidden hover:border-teal-600 transition-colors"
                  >
                    <div className="aspect-video w-full overflow-hidden border-b border-slate-200 dark:border-slate-800">
                      <SmartImage
                        src={doc.url}
                        alt={doc.title}
                        fallbackTitle={doc.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      />
                    </div>
                    <div className="p-3.5 space-y-1">
                      <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                        {DOCUMENT_CATEGORY_LABELS[doc.category]}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{doc.title}</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatIsoDateTimeToJalali(doc.uploadedAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Tab 5: Billing, Invoices & Installments */}
      {activeTab === "billing" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">جمع کل صورتحساب‌ها</p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {formatToman(totalInvoiced)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">مجموع مبالغ پرداخت‌شده</p>
              <p className="text-xl font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
                {formatToman(totalPaid)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">مانده قابل پرداخت</p>
              <p className="text-xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                {formatToman(remainingBalance)}
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">فاکتورها و جدول اقساط</h2>
            </div>

            {invoices.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">صورتحسابی ثبت نشده است.</p>
            ) : (
              <div className="space-y-5">
                {invoices.map((inv) => {
                  const invBadge =
                    inv.status === "paid"
                      ? { label: "تسویه‌شده", cls: "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800" }
                      : inv.status === "partial"
                        ? { label: "پرداخت جزئی / اقساطی", cls: "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800" }
                        : { label: "در انتظار پرداخت", cls: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800" };

                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            فاکتور {formatIsoDateToJalali(inv.createdAt)}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${invBadge.cls}`}>
                            {invBadge.label}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          مبلغ نهایی: {formatToman(inv.total)}
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                        {inv.items.map((item, idx) => (
                          <div key={`${inv.id}-item-${idx}`} className="py-2 flex items-center justify-between gap-3">
                            <span className="text-slate-700 dark:text-slate-200">
                              {item.title} (×{toPersianDigits(item.quantity)})
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                              {formatToman(item.unitPrice * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {inv.installments.length > 0 ? (
                        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">اقساط ماهانه:</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {inv.installments.map((inst, idx) => (
                              <div
                                key={inst.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-3 py-2.5 flex items-center justify-between text-xs"
                              >
                                <div className="space-y-0.5">
                                  <p className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                    قسط {toPersianDigits(idx + 1)} — سررسید {formatIsoDateToJalali(inst.dueDateIso)}
                                  </p>
                                  <p className="text-slate-500 dark:text-slate-400 tabular-nums">
                                    {formatToman(inst.amount)}
                                  </p>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    inst.paid
                                      ? "bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-300"
                                      : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"
                                  }`}
                                >
                                  {inst.paid ? "پرداخت‌شده" : "در انتظار"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">تاریخچه پرداخت‌ها</h2>
            </div>
            {transactions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">تراکنشی ثبت نشده است.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-slate-900 dark:text-white">{tx.description}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatIsoDateToJalali(tx.dateIso)} · روش پرداخت: {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                      </p>
                    </div>
                    <span className="font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                      {formatToman(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Tab 6: Clinic Chat */}
      {activeTab === "chat" ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  پیام مستقیم با پذیرش و تیم درمان
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  پیام‌های پرونده شما به‌صورت محرمانه در کلینیک بررسی و پاسخ داده می‌شوند.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleRefreshChat()}
              disabled={chatRefreshing}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${chatRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>به‌روزرسانی</span>
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-4 min-h-[320px] max-h-[480px] overflow-y-auto bg-slate-50/60 dark:bg-[#0b111c]/50">
            {patient.chat.length === 0 ? (
              <p className="text-sm text-center text-slate-500 dark:text-slate-400 py-10">
                هنوز پیامی ثبت نشده است. اگر سوالی درباره مراقبت‌های پس از درمان یا نوبت خود دارید بنویسید.
              </p>
            ) : (
              patient.chat.map((msg) => {
                const isPatient = msg.sender === "patient";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isPatient ? "items-start" : "items-end"}`}
                  >
                    <div
                      className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-3 space-y-1.5 ${
                        isPatient
                          ? "bg-teal-600 text-white rounded-tr-sm"
                          : "bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-sm"
                      }`}
                    >
                      <p className="text-xs font-bold opacity-85">
                        {isPatient ? "شما" : "تیم کلینیک دنت‌فلو"}
                      </p>
                      <p className="text-sm leading-relaxed whitespace-pre-line">{msg.text}</p>
                      <p
                        className={`text-[11px] tabular-nums ${
                          isPatient ? "text-teal-100" : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {formatIsoDateTimeToJalali(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => void handleSendChat(e)}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3"
          >
            <label htmlFor="patient-chat-input" className="sr-only">
              پیام به کلینیک
            </label>
            <input
              id="patient-chat-input"
              type="text"
              maxLength={1500}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={chatSending}
              placeholder="پیام خود را برای کلینیک بنویسید..."
              className="flex-1 h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={chatSending || !chatInput.trim()}
              className="h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors shrink-0"
            >
              {chatSending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>ارسال</span>
            </button>
          </form>
        </div>
      ) : null}

      {/* Document Lightbox Modal */}
      {previewDoc ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.title}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl border border-slate-700 bg-white dark:bg-[#0f172a] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {previewDoc.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {DOCUMENT_CATEGORY_LABELS[previewDoc.category]} · {formatIsoDateTimeToJalali(previewDoc.uploadedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="بستن پیش‌نمایش"
                className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
              <SmartImage
                src={previewDoc.url}
                alt={previewDoc.title}
                fallbackTitle={previewDoc.title}
                className="max-w-full max-h-[72vh] object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
