import { Router } from "express";
import {
  bookingCancelSchema,
  bookingCreateSchema,
  bookingTrackSchema,
  chatRequestSchema,
  contactMessageSchema,
  testimonialCreateSchema
} from "../../src/schemas";
import { formatDateToJalaliString } from "../../src/lib/jalali";
import { toPersianDigits } from "../../src/lib/format";
import { isUsingMemoryFallback } from "../db";
import { AppError, asyncHandler } from "../middleware/errors";
import { bookingLimiter, chatLimiter, contactLimiter } from "../middleware/rateLimit";
import { validateBody } from "../middleware/validate";
import { generateChatReply } from "../services/ai";
import { computeDayAvailability } from "../services/availability";
import { sendMail } from "../services/mailer";
import { sendSms } from "../services/sms";
import {
  createBookingAtomic,
  createContactMessage,
  createTestimonial,
  findBookingByTrackingAndPhone,
  getAiSettings,
  getArticleBySlugOrId,
  getDoctorBySlugOrId,
  getScheduleSettings,
  getServiceBySlugOrId,
  getSiteSettings,
  listArticles,
  listBookingsForDay,
  listDoctors,
  listFaqs,
  listGalleryCases,
  listServices,
  listTestimonials,
  updateBooking
} from "../store";

export const publicRouter = Router();

publicRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    res.json({
      data: {
        status: "ok",
        mode: isUsingMemoryFallback() ? "memory" : "mongodb",
        timestamp: new Date().toISOString()
      }
    });
  })
);

publicRouter.get(
  "/public/bootstrap",
  asyncHandler(async (_req, res) => {
    const [siteSettings, aiSettings, services, doctors, gallery, testimonials, faqs, articles, scheduleSettings] =
      await Promise.all([
        getSiteSettings(),
        getAiSettings(),
        listServices(true),
        listDoctors(true),
        listGalleryCases(true),
        listTestimonials(true),
        listFaqs(true),
        listArticles(true),
        getScheduleSettings()
      ]);

    res.json({
      data: {
        siteSettings,
        aiPublic: {
          enabled: aiSettings.enabled,
          assistantName: aiSettings.assistantName,
          greeting: aiSettings.greeting,
          quickReplies: aiSettings.quickReplies
        },
        services,
        doctors,
        gallery,
        testimonials,
        faqs,
        recentArticles: articles.slice(0, 3),
        scheduleSettings,
        zarinpalEnabled: Boolean(process.env.ZARINPAL_MERCHANT_ID?.trim())
      }
    });
  })
);

publicRouter.get(
  "/public/services",
  asyncHandler(async (_req, res) => {
    const services = await listServices(true);
    res.json({ data: services });
  })
);

publicRouter.get(
  "/public/services/:slug",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const service = await getServiceBySlugOrId(slug);
    if (!service || !service.active) {
      throw new AppError(404, "SERVICE_NOT_FOUND", "خدمت مورد نظر یافت نشد.");
    }
    res.json({ data: service });
  })
);

publicRouter.get(
  "/public/doctors",
  asyncHandler(async (_req, res) => {
    const doctors = await listDoctors(true);
    res.json({ data: doctors });
  })
);

publicRouter.get(
  "/public/doctors/:slug",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const doctor = await getDoctorBySlugOrId(slug);
    if (!doctor || !doctor.active) {
      throw new AppError(404, "DOCTOR_NOT_FOUND", "پزشک مورد نظر یافت نشد.");
    }
    res.json({ data: doctor });
  })
);

publicRouter.get(
  "/public/gallery",
  asyncHandler(async (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const cases = await listGalleryCases(true);
    const filtered = category && category !== "all" ? cases.filter((c) => c.category === category) : cases;
    res.json({ data: filtered });
  })
);

publicRouter.get(
  "/public/articles",
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(24, Math.max(1, Number(req.query.limit || 9)));

    const all = await listArticles(true);
    const filtered = all.filter((a) => {
      const matchesCat = !category || category === "all" || a.category === category;
      const matchesSearch =
        !search ||
        a.title.toLowerCase().includes(search) ||
        a.excerpt.toLowerCase().includes(search) ||
        a.tags.some((t) => t.toLowerCase().includes(search));
      return matchesCat && matchesSearch;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = filtered.slice((page - 1) * limit, page * limit);

    res.json({
      data: {
        items,
        total,
        page,
        limit,
        totalPages
      }
    });
  })
);

publicRouter.get(
  "/public/articles/:slug",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const article = await getArticleBySlugOrId(slug, true);
    if (!article) {
      throw new AppError(404, "ARTICLE_NOT_FOUND", "مقاله مورد نظر یافت نشد.");
    }
    res.json({ data: article });
  })
);

publicRouter.get(
  "/public/faqs",
  asyncHandler(async (_req, res) => {
    const faqs = await listFaqs(true);
    res.json({ data: faqs });
  })
);

publicRouter.get(
  "/public/testimonials",
  asyncHandler(async (_req, res) => {
    const list = await listTestimonials(true);
    res.json({ data: list });
  })
);

function createClinicFallbackDoctor(defaultSlotMinutes: number) {
  const step = defaultSlotMinutes || 30;
  return {
    id: "any",
    slug: "any",
    fullName: "پذیرش کلینیک",
    specialty: "نوبت عمومی کلینیک",
    medicalCouncilNumber: "",
    bio: "",
    education: "",
    experienceYears: 0,
    avatarUrl: "",
    serviceIds: [],
    weeklySchedule: [
      { dayOfWeek: 0, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: step },
      { dayOfWeek: 1, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: step },
      { dayOfWeek: 2, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: step },
      { dayOfWeek: 3, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: step },
      { dayOfWeek: 4, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: step },
      { dayOfWeek: 5, enabled: true, startTime: "09:00", endTime: "15:00", slotDurationMinutes: step },
      { dayOfWeek: 6, enabled: false, startTime: "09:00", endTime: "13:00", slotDurationMinutes: step }
    ],
    daysOff: [],
    active: true
  };
}

function normalizeSlotTimeForCompare(timeSlot: string): string {
  const s = (timeSlot || "").trim().toLowerCase();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  if (s === "morning") return "09:00";
  if (s === "afternoon") return "15:00";
  if (s === "evening") return "18:00";
  return "09:00";
}

publicRouter.get(
  "/public/availability",
  asyncHandler(async (req, res) => {
    const dateIso = typeof req.query.dateIso === "string" ? req.query.dateIso.trim() : "";
    const doctorId = typeof req.query.doctorId === "string" ? req.query.doctorId.trim() : "";
    const serviceId = typeof req.query.serviceId === "string" ? req.query.serviceId.trim() : "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      throw new AppError(422, "INVALID_DATE", "فرمت تاریخ معتبر نیست.");
    }

    const [doctors, scheduleSettings, existingBookings] = await Promise.all([
      listDoctors(true),
      getScheduleSettings(),
      listBookingsForDay(dateIso)
    ]);

    let candidateDoctors = doctors;
    if (doctorId && doctorId !== "any") {
      candidateDoctors = doctors.filter((d) => d.id === doctorId);
    } else if (serviceId) {
      const byService = doctors.filter((d) => d.serviceIds.includes(serviceId));
      if (byService.length > 0) candidateDoctors = byService;
    }

    if (candidateDoctors.length === 0) {
      if (!doctorId || doctorId === "any") {
        const fallbackDoc = createClinicFallbackDoctor(scheduleSettings.defaultSlotDurationMinutes);
        const availability = computeDayAvailability({
          dateIso,
          doctor: fallbackDoc,
          scheduleSettings,
          existingBookings
        });
        res.json({ data: { ...availability, resolvedDoctorId: "any" } });
        return;
      }
      throw new AppError(404, "DOCTOR_NOT_FOUND", "پزشک فعالی برای این خدمت یافت نشد.");
    }

    if (doctorId && doctorId !== "any") {
      const availability = computeDayAvailability({
        dateIso,
        doctor: candidateDoctors[0],
        scheduleSettings,
        existingBookings
      });
      res.json({ data: { ...availability, resolvedDoctorId: candidateDoctors[0].id } });
      return;
    }

    // "Any doctor": merge slots, available if at least one candidate doctor has that slot free
    const mergedMap = new Map<string, { available: boolean; doctorId?: string; reason?: string }>();
    let firstClosedReason: string | undefined;

    for (const doc of candidateDoctors) {
      const av = computeDayAvailability({
        dateIso,
        doctor: doc,
        scheduleSettings,
        existingBookings
      });
      if (av.isClosed && !firstClosedReason) {
        firstClosedReason = av.closedReason;
      }
      for (const slot of av.slots) {
        const current = mergedMap.get(slot.time);
        if (!current) {
          mergedMap.set(slot.time, {
            available: slot.available,
            doctorId: slot.available ? doc.id : undefined,
            reason: slot.reason
          });
        } else if (!current.available && slot.available) {
          mergedMap.set(slot.time, { available: true, doctorId: doc.id });
        }
      }
    }

    const slots = Array.from(mergedMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([time, info]) => ({
        time,
        available: info.available,
        reason: info.reason
      }));

    res.json({
      data: {
        dateIso,
        isClosed: slots.length === 0,
        closedReason: slots.length === 0 ? firstClosedReason || "نوبتی برای این روز موجود نیست." : undefined,
        slots
      }
    });
  })
);

publicRouter.post(
  "/public/bookings",
  bookingLimiter,
  validateBody(bookingCreateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof bookingCreateSchema.parse>;

    const [service, doctors, scheduleSettings, existingBookings, siteSettings] = await Promise.all([
      getServiceBySlugOrId(input.serviceId),
      listDoctors(true),
      getScheduleSettings(),
      listBookingsForDay(input.dateIso),
      getSiteSettings()
    ]);

    if (!service || !service.active) {
      throw new AppError(404, "SERVICE_NOT_FOUND", "خدمت انتخاب‌شده معتبر نیست.");
    }

    let chosenDoctor = doctors.find((d) => d.id === input.doctorId);
    if (input.doctorId === "any") {
      if (doctors.length === 0) {
        chosenDoctor = createClinicFallbackDoctor(scheduleSettings.defaultSlotDurationMinutes);
      } else {
        const eligible = doctors.filter((d) => d.serviceIds.includes(service.id));
        const pool = eligible.length > 0 ? eligible : doctors;
        chosenDoctor = pool.find((doc) => {
          const av = computeDayAvailability({
            dateIso: input.dateIso,
            doctor: doc,
            scheduleSettings,
            existingBookings
          });
          return av.slots.some((s) => s.time === input.timeSlot && s.available);
        });
      }
    }

    if (!chosenDoctor) {
      throw new AppError(409, "SLOT_UNAVAILABLE", "در این زمان پزشک آزادی در دسترس نیست.");
    }

    const availability = computeDayAvailability({
      dateIso: input.dateIso,
      doctor: chosenDoctor,
      scheduleSettings,
      existingBookings
    });

    if (availability.isClosed) {
      throw new AppError(400, "DAY_CLOSED", availability.closedReason || "امکان ثبت نوبت در این تاریخ وجود ندارد.");
    }

    const slot = availability.slots.find((s) => s.time === input.timeSlot);
    if (!slot || !slot.available) {
      throw new AppError(409, "SLOT_TAKEN", slot?.reason || "ساعت انتخاب‌شده در دسترس نیست.");
    }

    const created = await createBookingAtomic({
      serviceId: service.id,
      doctorId: chosenDoctor.id,
      dateIso: input.dateIso,
      timeSlot: input.timeSlot,
      fullName: input.fullName,
      phone: input.phone,
      nationalId: input.nationalId,
      email: input.email,
      isFirstVisit: input.isFirstVisit,
      notes: input.notes,
      status: "pending"
    });

    const jalaliDate = toPersianDigits(formatDateToJalaliString(new Date(`${created.dateIso}T12:00:00Z`)));
    const smsText = siteSettings.notificationTemplates.bookingConfirmed
      .replace(/\{\{?name\}?\}/g, created.fullName)
      .replace(/\{\{?date\}?\}/g, jalaliDate)
      .replace(/\{\{?time\}?\}/g, toPersianDigits(created.timeSlot))
      .replace(/\{\{?code\}?\}/g, created.trackingCode);

    await sendSms(created.phone, smsText);

    if (created.email) {
      await sendMail({
        to: created.email,
        subject: `ثبت نوبت ${created.trackingCode} — ${siteSettings.clinicName}`,
        text: smsText,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;line-height:1.8;padding:20px;">
          <h2>سلام ${created.fullName} گرامی</h2>
          <p>درخواست نوبت شما با کد رهگیری <strong>${created.trackingCode}</strong> ثبت شد.</p>
          <p>خدمت: ${service.title} | پزشک: ${chosenDoctor.fullName}</p>
          <p>تاریخ: ${jalaliDate} — ساعت: ${toPersianDigits(created.timeSlot)}</p>
        </div>`
      });
    }

    res.status(201).json({ data: created });
  })
);

publicRouter.post(
  "/public/bookings/track",
  validateBody(bookingTrackSchema),
  asyncHandler(async (req, res) => {
    const { trackingCode, phone } = req.body as ReturnType<typeof bookingTrackSchema.parse>;
    const booking = await findBookingByTrackingAndPhone(trackingCode, phone);
    if (!booking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "نوبتی با این کد رهگیری و شماره موبایل یافت نشد.");
    }
    const [service, doctor] = await Promise.all([
      getServiceBySlugOrId(booking.serviceId),
      booking.doctorId === "any" ? Promise.resolve(null) : getDoctorBySlugOrId(booking.doctorId)
    ]);
    res.json({
      data: {
        ...booking,
        serviceTitle: service?.title || "خدمت دندانپزشکی",
        doctorName: doctor?.fullName || "پذیرش کلینیک"
      }
    });
  })
);

publicRouter.post(
  "/public/bookings/cancel",
  validateBody(bookingCancelSchema),
  asyncHandler(async (req, res) => {
    const { trackingCode, phone } = req.body as ReturnType<typeof bookingCancelSchema.parse>;
    const booking = await findBookingByTrackingAndPhone(trackingCode, phone);
    if (!booking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "نوبتی با این مشخصات یافت نشد.");
    }
    if (booking.status === "cancelled") {
      throw new AppError(400, "ALREADY_CANCELLED", "این نوبت قبلاً لغو شده است.");
    }
    if (booking.status === "completed") {
      throw new AppError(400, "ALREADY_COMPLETED", "امکان لغو نوبت انجام‌شده وجود ندارد.");
    }

    const hhmm = normalizeSlotTimeForCompare(booking.timeSlot);
    const appointmentDate = new Date(`${booking.dateIso}T${hhmm}:00+03:30`);
    const hoursDiff = Number.isNaN(appointmentDate.getTime())
      ? 0
      : (appointmentDate.getTime() - Date.now()) / (60 * 60 * 1000);
    if (hoursDiff < 24) {
      throw new AppError(400, "CANCEL_WINDOW_PASSED", "لغو آنلاین نوبت تنها تا ۲۴ ساعت پیش از زمان نوبت امکان‌پذیر است. لطفاً با پذیرش تماس بگیرید.");
    }

    const updated = await updateBooking(booking.id, { status: "cancelled" });
    res.json({ data: updated });
  })
);

publicRouter.post(
  "/public/contact",
  contactLimiter,
  validateBody(contactMessageSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof contactMessageSchema.parse>;
    const created = await createContactMessage(input);
    const settings = await getSiteSettings();
    await sendMail({
      to: settings.email,
      subject: `پیام جدید از فرم تماس: ${created.subject}`,
      text: `نام: ${created.name}\nموبایل: ${created.phone}\nپیام: ${created.message}`,
      html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;padding:16px;">
        <h3>پیام جدید از وب‌سایت</h3>
        <p><strong>نام:</strong> ${created.name}</p>
        <p><strong>موبایل:</strong> ${created.phone}</p>
        <p><strong>موضوع:</strong> ${created.subject}</p>
        <p>${created.message}</p>
      </div>`
    });
    res.status(201).json({ data: created });
  })
);

publicRouter.post(
  "/public/testimonials",
  contactLimiter,
  validateBody(testimonialCreateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof testimonialCreateSchema.parse>;
    const created = await createTestimonial({
      name: input.name,
      treatment: input.treatment,
      rating: input.rating,
      comment: input.comment,
      status: "pending",
      showOnHome: false,
      isDemo: false
    });
    res.status(201).json({ data: created });
  })
);

publicRouter.post(
  "/public/chat",
  chatLimiter,
  validateBody(chatRequestSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof chatRequestSchema.parse>;
    const [aiSettings, siteSettings, services] = await Promise.all([
      getAiSettings(),
      getSiteSettings(),
      listServices(true)
    ]);

    if (!aiSettings.enabled) {
      throw new AppError(503, "AI_DISABLED", "دستیار هوشمند در حال حاضر غیرفعال است.");
    }

    const result = await generateChatReply({
      message: input.message,
      history: input.history,
      aiSettings,
      siteSettings,
      services
    });

    res.json({ data: result });
  })
);
