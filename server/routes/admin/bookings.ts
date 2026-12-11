import { Router } from "express";
import {
  bookingAdminCreateSchema,
  bookingAdminUpdateSchema,
  bookingNotificationSchema
} from "../../../src/schemas";
import { formatDateToJalaliString } from "../../../src/lib/jalali";
import { toPersianDigits } from "../../../src/lib/format";
import { requireStaff, type AuthenticatedRequest } from "../../middleware/auth";
import { AppError, asyncHandler } from "../../middleware/errors";
import { validateBody } from "../../middleware/validate";
import { sendMail } from "../../services/mailer";
import { sendSms } from "../../services/sms";
import {
  createBookingAtomic,
  createPatient,
  deleteBooking,
  findBookingById,
  findPatientByIdentifier,
  getSiteSettings,
  listBookings,
  logActivity,
  updateBooking
} from "../../store";

export const adminBookingsRouter = Router();

adminBookingsRouter.get(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const doctorId = typeof req.query.doctorId === "string" ? req.query.doctorId : "";
    const serviceId = typeof req.query.serviceId === "string" ? req.query.serviceId : "";
    const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : "";
    const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

    const all = await listBookings();
    const forcedDoctorId = req.staffUser?.role === "doctor" ? req.staffUser.doctorId : undefined;

    const filtered = all.filter((b) => {
      if (forcedDoctorId && b.doctorId !== forcedDoctorId) return false;
      if (status && status !== "all" && b.status !== status) return false;
      if (doctorId && doctorId !== "all" && b.doctorId !== doctorId) return false;
      if (serviceId && serviceId !== "all" && b.serviceId !== serviceId) return false;
      if (dateFrom && b.dateIso < dateFrom) return false;
      if (dateTo && b.dateIso > dateTo) return false;
      if (
        search &&
        !b.fullName.toLowerCase().includes(search) &&
        !b.phone.includes(search) &&
        !b.trackingCode.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = filtered.slice((page - 1) * limit, page * limit);

    res.json({ data: { items, total, page, limit, totalPages } });
  })
);

adminBookingsRouter.post(
  "/",
  requireStaff(["admin", "receptionist"]),
  validateBody(bookingAdminCreateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = req.body as ReturnType<typeof bookingAdminCreateSchema.parse>;
    const created = await createBookingAtomic(input);

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "CREATE_BOOKING",
      entity: "booking",
      entityId: created.id,
      details: `${created.trackingCode} - ${created.fullName}`
    });

    res.status(201).json({ data: created });
  })
);

adminBookingsRouter.put(
  "/:id",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(bookingAdminUpdateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const existing = await findBookingById(String(req.params.id));
    if (!existing) throw new AppError(404, "BOOKING_NOT_FOUND", "نوبت یافت نشد.");

    if (req.staffUser?.role === "doctor" && req.staffUser.doctorId && existing.doctorId !== req.staffUser.doctorId) {
      throw new AppError(403, "FORBIDDEN", "شما فقط به نوبت‌های خودتان دسترسی دارید.");
    }

    const patch = req.body as ReturnType<typeof bookingAdminUpdateSchema.parse>;
    const updated = await updateBooking(existing.id, patch);

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "UPDATE_BOOKING",
      entity: "booking",
      entityId: existing.id,
      details: patch.status ? `تغییر وضعیت به ${patch.status}` : "ویرایش نوبت"
    });

    res.json({ data: updated });
  })
);

adminBookingsRouter.delete(
  "/:id",
  requireStaff(["admin", "receptionist"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = await deleteBooking(id);
    if (!ok) throw new AppError(404, "BOOKING_NOT_FOUND", "نوبت یافت نشد.");

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "DELETE_BOOKING",
      entity: "booking",
      entityId: id
    });

    res.json({ data: { deleted: true } });
  })
);

adminBookingsRouter.post(
  "/:id/convert-to-patient",
  requireStaff(["admin", "receptionist"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const booking = await findBookingById(String(req.params.id));
    if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "نوبت یافت نشد.");

    let patient = await findPatientByIdentifier(booking.nationalId || booking.phone);
    if (!patient) {
      patient = await createPatient({
        fullName: booking.fullName,
        phone: booking.phone,
        nationalId: booking.nationalId,
        email: booking.email,
        gender: "female",
        medicalHistory: {
          allergies: "",
          medications: "",
          systemicDiseases: [],
          smoking: false,
          pregnancy: false,
          notes: booking.notes
        }
      });
    }

    await updateBooking(booking.id, { patientId: patient.id });

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "CONVERT_BOOKING_TO_PATIENT",
      entity: "patient",
      entityId: patient.id
    });

    res.json({ data: { patient, bookingId: booking.id } });
  })
);

adminBookingsRouter.post(
  "/:id/notify",
  requireStaff(["admin", "receptionist"]),
  validateBody(bookingNotificationSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const booking = await findBookingById(String(req.params.id));
    if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "نوبت یافت نشد.");

    const { channel, templateKey, customMessage } = req.body as ReturnType<typeof bookingNotificationSchema.parse>;
    const settings = await getSiteSettings();
    const jalaliDate = toPersianDigits(formatDateToJalaliString(new Date(`${booking.dateIso}T12:00:00Z`)));

    const rawTemplate =
      templateKey === "custom"
        ? customMessage || ""
        : settings.notificationTemplates[templateKey];

    const finalText = rawTemplate
      .replace(/\{\{?name\}?\}/g, booking.fullName)
      .replace(/\{\{?date\}?\}/g, jalaliDate)
      .replace(/\{\{?time\}?\}/g, toPersianDigits(booking.timeSlot))
      .replace(/\{\{?code\}?\}/g, booking.trackingCode);

    if (!finalText.trim()) {
      throw new AppError(422, "EMPTY_MESSAGE", "متن پیام نمی‌تواند خالی باشد.");
    }

    let smsSent = false;
    let emailSent = false;

    if (channel === "sms" || channel === "both") {
      const smsRes = await sendSms(booking.phone, finalText);
      smsSent = smsRes.sent;
    }

    if ((channel === "email" || channel === "both") && booking.email) {
      const mailRes = await sendMail({
        to: booking.email,
        subject: `اطلاع‌رسانی نوبت ${booking.trackingCode} — ${settings.clinicName}`,
        text: finalText,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;line-height:1.8;padding:16px;"><p>${finalText}</p></div>`
      });
      emailSent = mailRes.sent;
    }

    res.json({ data: { smsSent, emailSent } });
  })
);
