import React, { useState, useEffect } from "react";
import {
  User,
  Calendar,
  ClipboardList,
  Pill,
  Wallet,
  MessageSquare,
  Star,
  LogOut,
  Send,
  ShieldCheck,
  Loader2,
  Eye,
  FileText,
  KeyRound,
  CheckCircle2,
  FileCheck2,
  Lock,
  Bell,
} from "lucide-react";
import type { ClinicConfig, PatientPortalProfile, PatientPrivacyPreferences, Service } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import { formatToman } from "../lib/finance";
import { toPersianDigits } from "../lib/jalali";
import DentalOdontogram from "./DentalOdontogram";
import StatusBadge from "./ui/StatusBadge";
import StatCard from "./ui/StatCard";
import ImageLightbox from "./ui/ImageLightbox";
import ImageWithFallback from "./ui/ImageWithFallback";
import Modal from "./ui/Modal";

interface PatientPortalProps {
  services: Service[];
  clinicConfig: ClinicConfig;
  onExitToPublic: () => void;
}

type PortalTab = "overview" | "records" | "billing" | "messages" | "review";

export default function PatientPortal({
  services,
  clinicConfig,
  onExitToPublic,
}: PatientPortalProps) {
  const [checkingSession, setCheckingSession] = useState(true);
  const [patient, setPatient] = useState<PatientPortalProfile | null>(null);
  const [patientToken, setPatientToken] = useState<string | null>(null);

  const [step, setStep] = useState<"identify" | "verify">("identify");
  const [identifier, setIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<PortalTab>("overview");
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  // Reschedule / Cancel Request Modal
  const [changeBookingId, setChangeBookingId] = useState<string | null>(null);
  const [changeAction, setChangeAction] = useState<"reschedule" | "cancel">("reschedule");
  const [changeDate, setChangeDate] = useState("1405/04/28");
  const [changeSlot, setChangeSlot] = useState<"morning" | "afternoon">("morning");
  const [changeReason, setChangeReason] = useState("");

  // Privacy Preferences
  const [prefs, setPrefs] = useState<PatientPrivacyPreferences>({
    allowSmsReminders: true,
    allowEmailReminders: true,
    allowWhatsappReminders: false,
    allowMarketingNews: false,
  });

  const [msgSubject, setMsgSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const [reviewTreatment, setReviewTreatment] = useState(services[0]?.title || "ایمپلنت دیجیتال");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSent, setReviewSent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ patient: PatientPortalProfile }>("/api/patient/me")
      .then((res) => {
        if (!cancelled && res.patient) {
          setPatient(res.patient);
          if (res.patient.privacyPreferences) setPrefs(res.patient.privacyPreferences);
        }
      })
      .catch(() => {
        // not logged in
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const buildIdentifierBody = () => {
    const clean = identifier.trim();
    return clean.includes("@") ? { email: clean } : { nationalId: clean };
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      toast.error("لطفاً ایمیل یا کد ملی ثبت‌شده خود را وارد کنید.");
      return;
    }
    setAuthBusy(true);
    setDevPreviewCode(null);
    try {
      const res = await apiFetch<{ delivery: string; devOtpPreview?: string }>(
        "/api/patient/request-otp",
        {
          method: "POST",
          body: JSON.stringify(buildIdentifierBody()),
        }
      );
      if (res.devOtpPreview) {
        setDevPreviewCode(res.devOtpPreview);
      }
      setStep("verify");
      toast.success("کد تایید یک‌بارمصرف صادر شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال کد تایید.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; patient: PatientPortalProfile }>(
        "/api/patient/verify-otp",
        {
          method: "POST",
          body: JSON.stringify({
            ...buildIdentifierBody(),
            code: otpCode.trim(),
          }),
        }
      );
      setPatientToken(res.token);
      setPatient(res.patient);
      if (res.patient.privacyPreferences) setPrefs(res.patient.privacyPreferences);
      setOtpCode("");
      setDevPreviewCode(null);
      toast.success(`خوش آمدید ${res.patient.fullName} عزیز!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "کد تایید نادرست یا منقضی شده است.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/patient/logout", { method: "POST", token: patientToken });
    } catch {
      // ignore
    }
    setPatient(null);
    setPatientToken(null);
    setStep("identify");
    onExitToPublic();
  };

  const handleBookingChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeBookingId || !changeReason.trim()) return;
    try {
      const res = await apiFetch<{ booking: PatientPortalProfile["bookings"][number] }>(
        `/api/patient/bookings/${encodeURIComponent(changeBookingId)}/request-change`,
        {
          method: "POST",
          token: patientToken,
          body: JSON.stringify({
            action: changeAction,
            ...(changeAction === "reschedule"
              ? { requestedDate: changeDate.trim(), requestedSlot: changeSlot }
              : {}),
            reason: changeReason.trim(),
          }),
        }
      );
      setPatient((prev) =>
        prev
          ? {
              ...prev,
              bookings: prev.bookings.map((b) => (b.id === changeBookingId ? res.booking : b)),
            }
          : prev
      );
      setChangeBookingId(null);
      setChangeReason("");
      toast.success(
        changeAction === "cancel"
          ? "نوبت شما لغو شد."
          : "درخواست تغییر زمان نوبت برای پذیرش ارسال شد."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت تغییر نوبت.");
    }
  };

  const handleApprovePlan = async (planId: string) => {
    try {
      const res = await apiFetch<{ plan: NonNullable<PatientPortalProfile["treatmentPlans"]>[number] }>(
        `/api/patient/treatment-plans/${encodeURIComponent(planId)}/approve`,
        { method: "POST", token: patientToken }
      );
      setPatient((prev) =>
        prev
          ? {
              ...prev,
              treatmentPlans: (prev.treatmentPlans || []).map((tp) =>
                tp.id === planId ? res.plan : tp
              ),
            }
          : prev
      );
      toast.success("طرح درمان توسط شما تایید شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تایید طرح درمان.");
    }
  };

  const handleConfirmConsent = async (docId: string) => {
    try {
      const res = await apiFetch<{ document: NonNullable<PatientPortalProfile["consentDocuments"]>[number] }>(
        `/api/patient/consents/${encodeURIComponent(docId)}/confirm`,
        { method: "POST", token: patientToken }
      );
      setPatient((prev) =>
        prev
          ? {
              ...prev,
              consentDocuments: (prev.consentDocuments || []).map((d) =>
                d.id === docId ? res.document : d
              ),
            }
          : prev
      );
      toast.success("تاییدیه آگاهی فرم رضایت‌نامه در پورتال ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت تایید رضایت‌نامه.");
    }
  };

  const handleSavePrivacyPrefs = async () => {
    try {
      const res = await apiFetch<{ privacyPreferences: PatientPrivacyPreferences }>(
        "/api/patient/privacy-preferences",
        {
          method: "PUT",
          token: patientToken,
          body: JSON.stringify(prefs),
        }
      );
      setPrefs(res.privacyPreferences);
      toast.success("تنظیمات یادآور و حریم خصوصی ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات.");
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !msgBody.trim()) return;
    setSendingMsg(true);
    try {
      const res = await apiFetch<{ newMessage: PatientPortalProfile["chat"][number] }>(
        "/api/patient/send-message",
        {
          method: "POST",
          token: patientToken,
          body: JSON.stringify({
            subject: msgSubject.trim() || "پیام از پورتال بیمار",
            message: msgBody.trim(),
          }),
        }
      );
      setPatient((prev) =>
        prev ? { ...prev, chat: [...(prev.chat || []), res.newMessage] } : prev
      );
      setMsgSubject("");
      setMsgBody("");
      toast.success("پیام شما برای کلینیک ارسال شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال پیام.");
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    setSubmittingReview(true);
    try {
      await apiFetch("/api/patient/submit-review", {
        method: "POST",
        token: patientToken,
        body: JSON.stringify({
          treatment: reviewTreatment,
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      });
      setReviewSent(true);
      setReviewComment("");
      toast.success("دیدگاه شما ثبت شد و پس از تایید کلینیک منتشر می‌شود.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت دیدگاه.");
    } finally {
      setSubmittingReview(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-teal-700 dark:text-teal-400" />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="max-w-md mx-auto my-12 px-4 text-right">
        <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                پورتال الکترونیک بیمار دنت فلو
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                مشاهده پرونده بالینی، نقشه دندان‌ها، نسخه‌ها و نوبت‌های شما
              </p>
            </div>
          </div>

          {step === "identify" ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                  ایمیل یا کد ملی ثبت‌شده در پرونده
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="sara.ahmadi@example.com یا 0012345678"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-left"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-extrabold flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                <span>{authBusy ? "در حال ارسال..." : "دریافت کد تایید یک‌بارمصرف"}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              {devPreviewCode && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs space-y-1">
                  <p className="font-extrabold">کد یک‌بارمصرف (محیط پیش‌نمایش بدون SMTP):</p>
                  <p className="font-mono text-base font-black tracking-widest" dir="ltr">
                    {devPreviewCode}
                  </p>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                  کد ۶ رقمی تایید
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="------"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center font-mono text-lg tracking-widest font-black"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep("identify");
                    setOtpCode("");
                    setDevPreviewCode(null);
                  }}
                  className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  تغییر ایمیل/کدملی
                </button>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="flex-1 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-extrabold"
                >
                  {authBusy ? "در حال تایید..." : "ورود به پرونده من"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  const paidSum = (patient.transactions || [])
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-right space-y-6">
      {/* Header Card */}
      <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {patient.fullName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              شماره پرونده: <span className="font-mono font-bold">{patient.id}</span> • گروه خونی:{" "}
              {patient.bloodType}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center gap-1.5 self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>خروج از پورتال</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "overview", label: "نمای کلی و نوبت‌ها", icon: Calendar },
          { id: "records", label: "پرونده دندان، طرح درمان و رضایت‌نامه", icon: ClipboardList },
          { id: "billing", label: "مالی و صورتحساب‌ها", icon: Wallet },
          { id: "messages", label: "گفتگو با کلینیک", icon: MessageSquare },
          { id: "review", label: "ثبت دیدگاه درمانی", icon: Star },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as PortalTab)}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border ${
                activeTab === t.id
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="تعداد نوبت‌های ثبت‌شده"
              value={toPersianDigits(patient.bookings.length)}
              unit="نوبت"
              icon={<Calendar className="w-5 h-5" />}
            />
            <StatCard
              label="موارد طرح درمان"
              value={toPersianDigits((patient.treatmentPlans?.length || 0) + patient.treatmentPlan.length)}
              unit="درمان"
              tone="teal"
              icon={<ClipboardList className="w-5 h-5" />}
            />
            <StatCard
              label="کل پرداختی‌های ثبت‌شده"
              value={formatToman(paidSum)}
              unit="تومان"
              icon={<Wallet className="w-5 h-5" />}
            />
          </div>

          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              نوبت‌های فعال و گذشته شما
            </h3>
            {patient.bookings.length === 0 ? (
              <p className="text-xs text-slate-500">نوبتی با مشخصات پرونده شما ثبت نشده است.</p>
            ) : (
              <div className="space-y-2.5">
                {patient.bookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-black text-teal-700 dark:text-teal-400 ml-2">
                        {b.id}
                      </span>
                      <span className="font-bold">
                        {services.find((s) => s.id === b.serviceId)?.title || b.serviceId}
                      </span>
                      <span className="text-slate-500 mr-2 tabular-nums">
                        ({toPersianDigits(b.date)} —{" "}
                        {b.timeSlot === "morning"
                          ? clinicConfig.shiftMorningName
                          : clinicConfig.shiftAfternoonName}
                        )
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={b.status} />
                      {b.status !== "cancelled" && b.lifecycleStatus !== "completed" && (
                        <button
                          type="button"
                          onClick={() => {
                            setChangeBookingId(b.id);
                            setChangeAction("reschedule");
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold text-[11px]"
                        >
                          جابجایی / لغو
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notification & Privacy Preferences */}
          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>تنظیمات یادآوری و حریم خصوصی</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { key: "allowSmsReminders", label: "یادآوری پیامکی نوبت" },
                { key: "allowEmailReminders", label: "یادآوری و فاکتور ایمیلی" },
                { key: "allowWhatsappReminders", label: "اطلاع‌رسانی واتساپ" },
                { key: "allowMarketingNews", label: "اخبار و مقالات آموزشی" },
              ].map((item) => {
                const k = item.key as keyof PatientPrivacyPreferences;
                return (
                  <label key={k} className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[k])}
                      onChange={(e) => setPrefs((p) => ({ ...p, [k]: e.target.checked }))}
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleSavePrivacyPrefs()}
                className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold"
              >
                ذخیره تنظیمات حریم خصوصی
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "records" && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              وضعیت ۳۲ دندان پرونده شما
            </h3>
            <DentalOdontogram dentalChart={patient.dentalChart || {}} editable={false} />
          </div>

          {/* Structured Treatment Plans with Patient Approval */}
          {(patient.treatmentPlans || []).length > 0 && (
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                طرح درمان‌های پیشنهادی پزشک (نیازمند بررسی و تایید شما)
              </h3>
              {(patient.treatmentPlans || []).map((tp) => (
                <div key={tp.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-slate-900 dark:text-white">{tp.title}</p>
                    <span className="text-teal-700 dark:text-teal-400 font-bold tabular-nums">
                      برآورد هزینه: {formatToman(tp.totalCost)} تومان • وضعیت: {tp.status}
                    </span>
                  </div>
                  {tp.status === "awaiting_approval" || tp.status === "proposed" ? (
                    <button
                      type="button"
                      onClick={() => void handleApprovePlan(tp.id)}
                      className="px-3.5 py-2 rounded-xl bg-teal-700 text-white font-extrabold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>تایید طرح درمان</span>
                    </button>
                  ) : (
                    <span className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                      {tp.patientApprovedAt ? `تایید شده در ${tp.patientApprovedAt}` : tp.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Consents */}
          {(patient.consentDocuments || []).length > 0 && (
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>فرم‌های آگاهی و رضایت‌نامه درمانی</span>
              </h3>
              {(patient.consentDocuments || []).map((doc) => (
                <div key={doc.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex justify-between items-center font-extrabold">
                    <span>{doc.title} (نسخه {doc.version})</span>
                    {doc.acknowledgedByPatient ? (
                      <span className="text-emerald-600">تایید شده در پورتال ({doc.acknowledgedAt})</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleConfirmConsent(doc.id)}
                        className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-extrabold"
                      >
                        تایید مطالعه و آگاهی در پورتال
                      </button>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{doc.bodySnapshot}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>موارد درمان ثبت‌شده</span>
              </h3>
              {patient.treatmentPlan.map((tp) => (
                <div
                  key={tp.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-extrabold">{tp.title}</p>
                    <span className="text-teal-700 dark:text-teal-400 font-bold tabular-nums">
                      {formatToman(tp.cost)} تومان
                    </span>
                  </div>
                  <StatusBadge status={tp.status} />
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Pill className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>نسخه‌های دارویی تجویز شده</span>
              </h3>
              {patient.prescriptions.length === 0 ? (
                <p className="text-xs text-slate-500">نسخه‌ای ثبت نشده است.</p>
              ) : (
                patient.prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs"
                  >
                    <div className="flex justify-between font-extrabold">
                      <span>{rx.diagnosis}</span>
                      <span className="font-mono text-slate-400">{rx.date}</span>
                    </div>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                      {rx.drugs.map((d, i) => (
                        <li key={i}>
                          {d.name} — {d.dose} ({d.duration})
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>

          {(patient.privateFiles || []).length > 0 && (
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>فایل‌های محرمانه و رادیوگرافی‌های خصوصی</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(patient.privateFiles || []).map((pf) => (
                  <div key={pf.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold">{pf.fileName}</span>
                    <button
                      type="button"
                      onClick={() => setLightbox({ url: pf.signedUrl, title: pf.fileName })}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-bold flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>مشاهده امن</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(patient.medicalPhotos || []).length > 0 && (
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                تصاویر رادیوگرافی و کلینیکی
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(patient.medicalPhotos || []).map((photo) => (
                  <div
                    key={photo.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                  >
                    <ImageWithFallback
                      src={photo.imageUrl}
                      alt={photo.title}
                      className="w-full aspect-video object-cover"
                    />
                    <div className="p-3 flex items-center justify-between text-xs">
                      <span className="font-bold">{photo.title}</span>
                      <button
                        type="button"
                        onClick={() => setLightbox({ url: photo.imageUrl, title: photo.title })}
                        className="text-teal-700 dark:text-teal-400 font-bold flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>مشاهده</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "billing" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>صورتحساب‌های صادر شده</span>
            </h3>
            {patient.invoices.length === 0 ? (
              <p className="text-xs text-slate-500">صورتحسابی ثبت نشده است.</p>
            ) : (
              patient.invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-black text-teal-700 dark:text-teal-400">
                      {inv.invoiceNumber}
                    </span>
                    <StatusBadge status={inv.status} />
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>جمع کل: {formatToman(inv.totalAmount)} تومان</span>
                    <span>مانده: {formatToman(inv.remainingAmount)} تومان</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              سوابق پرداخت
            </h3>
            {patient.transactions.length === 0 ? (
              <p className="text-xs text-slate-500">تراکنش پرداختی ثبت نشده است.</p>
            ) : (
              patient.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold">{tx.description}</p>
                    <span className="text-slate-400">{tx.date}</span>
                  </div>
                  <span className="font-black text-teal-700 dark:text-teal-400 tabular-nums">
                    {formatToman(tx.amount)} تومان
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === "messages" && (
        <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            گفتگوی مستقیم با پزشک و پذیرش کلینیک
          </h3>

          <div className="space-y-2.5 max-h-72 overflow-y-auto p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
            {(patient.chat || []).length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                هنوز پیامی ثبت نشده است. اولین سوال خود را ارسال کنید.
              </p>
            ) : (
              patient.chat.map((c) => (
                <div
                  key={c.id}
                  className={`p-3 rounded-xl text-xs max-w-[85%] ${
                    c.sender === "patient"
                      ? "bg-teal-700 text-white mr-auto"
                      : "bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 ml-auto"
                  }`}
                >
                  {c.subject && <p className="font-black opacity-85 mb-1">{c.subject}</p>}
                  <p className="leading-relaxed">{c.text}</p>
                  <span className="text-[10px] opacity-75 block mt-1">
                    {c.date} • {c.time}
                  </span>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendMessage} className="space-y-2.5">
            <input
              type="text"
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              placeholder="موضوع پیام (اختیاری)"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="پیام خود را برای کلینیک بنویسید..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button
                type="submit"
                disabled={sendingMsg}
                className="px-4 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingMsg ? "..." : "ارسال"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "review" && (
        <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-xl space-y-4">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            ثبت بازخورد درمان در کلینیک دنت فلو
          </h3>
          {reviewSent ? (
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 p-4 rounded-xl">
              سپاسگزاریم! نظر شما ثبت شد و پس از تایید مدیر نمایش داده می‌شود.
            </p>
          ) : (
            <form onSubmit={handleSubmitReview} className="space-y-3.5">
              <select
                value={reviewTreatment}
                onChange={(e) => setReviewTreatment(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.title}>
                    {s.title}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} type="button" onClick={() => setReviewRating(star)}>
                    <Star
                      className={`w-5 h-5 ${
                        star <= reviewRating ? "text-amber-400 fill-current" : "text-slate-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={4}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="تجربه خود را بنویسید..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs resize-none"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold"
              >
                {submittingReview ? "در حال ثبت..." : "ثبت دیدگاه"}
              </button>
            </form>
          )}
        </div>
      )}

      <Modal
        open={Boolean(changeBookingId)}
        onClose={() => setChangeBookingId(null)}
        title={`درخواست تغییر نوبت ${changeBookingId || ""}`}
      >
        <form onSubmit={handleBookingChangeSubmit} className="space-y-3 text-right text-xs">
          <select
            value={changeAction}
            onChange={(e) => setChangeAction(e.target.value as "reschedule" | "cancel")}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
          >
            <option value="reschedule">درخواست جابجایی زمان نوبت</option>
            <option value="cancel">لغو نوبت</option>
          </select>
          {changeAction === "reschedule" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={changeDate}
                onChange={(e) => setChangeDate(e.target.value)}
                placeholder="تاریخ پیشنهادی (1405/04/28)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <select
                value={changeSlot}
                onChange={(e) => setChangeSlot(e.target.value as "morning" | "afternoon")}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="morning">{clinicConfig.shiftMorningName}</option>
                <option value="afternoon">{clinicConfig.shiftAfternoonName}</option>
              </select>
            </div>
          )}
          <textarea
            rows={2}
            required
            value={changeReason}
            onChange={(e) => setChangeReason(e.target.value)}
            placeholder="توضیح یا علت جابجایی / لغو..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setChangeBookingId(null)} className="px-4 py-2 rounded-xl border border-slate-200">
              انصراف
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
              ثبت درخواست
            </button>
          </div>
        </form>
      </Modal>

      <ImageLightbox
        open={Boolean(lightbox)}
        onClose={() => setLightbox(null)}
        imageUrl={lightbox?.url || ""}
        title={lightbox?.title}
      />
    </div>
  );
}
