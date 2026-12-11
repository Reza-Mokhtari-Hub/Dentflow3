import crypto from "node:crypto";
import { Router } from "express";
import {
  patientChatMessageSchema,
  patientProfileUpdateSchema,
  patientRequestOtpSchema,
  patientReviewSchema,
  patientVerifyOtpSchema
} from "../../src/schemas";
import { normalizeIranianPhone, toEnglishDigits } from "../../src/lib/format";
import {
  clearAuthCookie,
  getAuthCookieOptions,
  hashPassword,
  PATIENT_COOKIE_NAME,
  requirePatient,
  signPatientToken,
  verifyPassword,
  type AuthenticatedRequest
} from "../middleware/auth";
import { AppError, asyncHandler } from "../middleware/errors";
import { otpLimiter } from "../middleware/rateLimit";
import { validateBody } from "../middleware/validate";
import { sendMail } from "../services/mailer";
import { sendSms } from "../services/sms";
import {
  createTestimonial,
  deleteOtpRecord,
  findBookingById,
  findPatientById,
  findPatientByIdentifier,
  generateId,
  getOtpRecord,
  getServiceBySlugOrId,
  getSiteSettings,
  incrementOtpAttempts,
  listBookings,
  listInvoices,
  listTestimonials,
  listTransactions,
  saveOtpRecord,
  updateBooking,
  updatePatient
} from "../store";

export const patientRouter = Router();

const OTP_TTL_MS = 2 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function normalizeIdentifier(raw: string): string {
  const trimmed = toEnglishDigits(raw.trim());
  if (trimmed.length === 10 && !trimmed.startsWith("9")) {
    return trimmed;
  }
  return normalizeIranianPhone(trimmed);
}

patientRouter.post(
  "/request-otp",
  otpLimiter,
  validateBody(patientRequestOtpSchema),
  asyncHandler(async (req, res) => {
    const { identifier } = req.body as { identifier: string };
    const cleanId = normalizeIdentifier(identifier);

    const patient = await findPatientByIdentifier(cleanId);
    if (!patient) {
      throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده‌ای با این کد ملی یا شماره موبایل یافت نشد. لطفاً با پذیرش تماس بگیرید.");
    }

    const existingOtp = await getOtpRecord(patient.id);
    if (existingOtp && Date.now() - new Date(existingOtp.lastSentAt).getTime() < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - new Date(existingOtp.lastSentAt).getTime())) / 1000);
      throw new AppError(429, "OTP_COOLDOWN", `لطفاً ${waitSec} ثانیه دیگر برای ارسال مجدد کد صبر کنید.`);
    }

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = await hashPassword(code);

    await saveOtpRecord({
      identifier: patient.id,
      patientId: patient.id,
      codeHash,
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      attempts: 0,
      lastSentAt: new Date()
    });

    const settings = await getSiteSettings();
    const smsText = settings.notificationTemplates.otpMessage.replace(/\{\{?code\}?\}/g, code);
    const smsResult = await sendSms(patient.phone, smsText);

    if (patient.email) {
      await sendMail({
        to: patient.email,
        subject: `کد تایید پورتال بیماران — ${settings.clinicName}`,
        text: smsText,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;padding:20px;">
          <h2>ورود به پورتال بیماران ${settings.clinicName}</h2>
          <p>کد تایید یک‌بارمصرف شما:</p>
          <div style="font-size:24px;font-weight:bold;letter-spacing:6px;padding:12px;background:#f0fdfa;border-radius:10px;text-align:center;">${code}</div>
          <p style="font-size:12px;color:#64748b;">این کد به مدت ۲ دقیقه اعتبار دارد.</p>
        </div>`
      });
    }

    res.json({
      data: {
        sent: smsResult.sent || Boolean(patient.email),
        maskedPhone: `${patient.phone.slice(0, 4)}***${patient.phone.slice(-3)}`,
        cooldownSeconds: 60
      }
    });
  })
);

patientRouter.post(
  "/verify-otp",
  otpLimiter,
  validateBody(patientVerifyOtpSchema),
  asyncHandler(async (req, res) => {
    const { identifier, code } = req.body as { identifier: string; code: string };
    const cleanId = normalizeIdentifier(identifier);

    const patient = await findPatientByIdentifier(cleanId);
    if (!patient) {
      throw new AppError(401, "INVALID_OTP", "کد تایید یا مشخصات نادرست است.");
    }

    const record = await getOtpRecord(patient.id);
    if (!record) {
      throw new AppError(401, "OTP_EXPIRED", "کد تایید منقضی شده یا وجود ندارد. لطفاً کد جدید درخواست کنید.");
    }

    if (new Date(record.expiresAt).getTime() < Date.now()) {
      await deleteOtpRecord(patient.id);
      throw new AppError(401, "OTP_EXPIRED", "مهلت ۲ دقیقه‌ای کد تایید به پایان رسیده است.");
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await deleteOtpRecord(patient.id);
      throw new AppError(429, "OTP_MAX_ATTEMPTS", "تعداد تلاش‌های ناموفق بیش از حد مجاز بود. لطفاً کد جدید درخواست کنید.");
    }

    const valid = await verifyPassword(toEnglishDigits(code), record.codeHash);
    if (!valid) {
      await incrementOtpAttempts(patient.id);
      throw new AppError(401, "INVALID_OTP", "کد تایید واردشده نادرست است.");
    }

    await deleteOtpRecord(patient.id);

    const token = signPatientToken(patient.id);
    res.cookie(PATIENT_COOKIE_NAME, token, getAuthCookieOptions(req));

    res.json({ data: { ok: true } });
  })
);

patientRouter.post(
  "/logout",
  asyncHandler(async (req, res) => {
    clearAuthCookie(res, req, PATIENT_COOKIE_NAME);
    res.json({ data: { ok: true } });
  })
);

patientRouter.get(
  "/me",
  requirePatient,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patientId = req.patientId!;
    const patient = await findPatientById(patientId);
    if (!patient) {
      clearAuthCookie(res, req, PATIENT_COOKIE_NAME);
      throw new AppError(401, "UNAUTHORIZED", "پرونده بیمار یافت نشد.");
    }

    const [allBookings, allTransactions, invoices] = await Promise.all([
      listBookings(),
      listTransactions(),
      listInvoices(patient.id)
    ]);

    const myBookings = allBookings.filter(
      (b) => b.patientId === patient.id || b.phone === patient.phone
    );
    const myTransactions = allTransactions.filter((t) => t.patientId === patient.id);

    res.json({
      data: {
        patient,
        bookings: myBookings,
        transactions: myTransactions,
        invoices,
        zarinpalEnabled: Boolean(process.env.ZARINPAL_MERCHANT_ID?.trim())
      }
    });
  })
);

patientRouter.put(
  "/profile",
  requirePatient,
  validateBody(patientProfileUpdateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patientId = req.patientId!;
    const input = req.body as ReturnType<typeof patientProfileUpdateSchema.parse>;
    const updated = await updatePatient(patientId, {
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {})
    });
    if (!updated) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده یافت نشد.");
    res.json({ data: updated });
  })
);

patientRouter.get(
  "/chat",
  requirePatient,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patient = await findPatientById(req.patientId!);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده یافت نشد.");
    res.json({ data: patient.chat });
  })
);

patientRouter.post(
  "/chat",
  requirePatient,
  validateBody(patientChatMessageSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patient = await findPatientById(req.patientId!);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده یافت نشد.");

    const { text } = req.body as { text: string };
    const msg = {
      id: generateId("ch"),
      sender: "patient" as const,
      text,
      createdAt: new Date().toISOString(),
      read: false
    };
    const nextChat = [...patient.chat, msg];
    await updatePatient(patient.id, { chat: nextChat });
    res.status(201).json({ data: msg });
  })
);

patientRouter.post(
  "/bookings/:id/cancel",
  requirePatient,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patient = await findPatientById(req.patientId!);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده یافت نشد.");

    const booking = await findBookingById(String(req.params.id));
    if (!booking || (booking.patientId !== patient.id && booking.phone !== patient.phone)) {
      throw new AppError(403, "FORBIDDEN", "شما مجاز به لغو این نوبت نیستید.");
    }

    if (booking.status === "cancelled" || booking.status === "completed") {
      throw new AppError(400, "INVALID_STATUS", "امکان لغو این نوبت وجود ندارد.");
    }

    const rawSlot = (booking.timeSlot || "").trim().toLowerCase();
    const hhmm = /^\d{2}:\d{2}$/.test(rawSlot)
      ? rawSlot
      : rawSlot === "afternoon"
        ? "15:00"
        : rawSlot === "evening"
          ? "18:00"
          : "09:00";
    const appointmentDate = new Date(`${booking.dateIso}T${hhmm}:00+03:30`);
    const hoursDiff = Number.isNaN(appointmentDate.getTime())
      ? 0
      : (appointmentDate.getTime() - Date.now()) / (60 * 60 * 1000);
    if (hoursDiff < 24) {
      throw new AppError(400, "CANCEL_WINDOW_PASSED", "لغو نوبت تنها تا ۲۴ ساعت پیش از زمان نوبت امکان‌پذیر است.");
    }

    const updated = await updateBooking(booking.id, { status: "cancelled" });
    res.json({ data: updated });
  })
);

patientRouter.post(
  "/reviews",
  requirePatient,
  validateBody(patientReviewSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patient = await findPatientById(req.patientId!);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده یافت نشد.");

    const { bookingId, rating, comment } = req.body as {
      bookingId: string;
      rating: number;
      comment: string;
    };

    const booking = await findBookingById(bookingId);
    if (!booking || (booking.patientId !== patient.id && booking.phone !== patient.phone)) {
      throw new AppError(403, "FORBIDDEN", "نوبت انتخاب‌شده متعلق به شما نیست.");
    }
    if (booking.status !== "completed") {
      throw new AppError(400, "NOT_COMPLETED", "ثبت نظر فقط پس از اتمام درمان ممکن است.");
    }

    const existingReviews = await listTestimonials(false);
    if (existingReviews.some((r) => r.bookingId === booking.id && r.patientId === patient.id)) {
      throw new AppError(409, "REVIEW_EXISTS", "برای این درمان قبلاً نظر ثبت کرده‌اید.");
    }

    const service = await getServiceBySlugOrId(booking.serviceId);
    const created = await createTestimonial({
      name: patient.fullName,
      treatment: service?.title || "خدمات دندانپزشکی",
      rating,
      comment,
      status: "pending",
      showOnHome: false,
      isDemo: false,
      patientId: patient.id,
      bookingId: booking.id
    });

    res.status(201).json({ data: created });
  })
);
