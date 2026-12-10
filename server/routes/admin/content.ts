import { Router } from "express";
import { z } from "zod";
import {
  articleGenerateSchema,
  articleUpsertSchema,
  contactAdminUpdateSchema,
  doctorUpsertSchema,
  faqUpsertSchema,
  galleryCaseUpsertSchema,
  scheduleSettingsSchema,
  serviceUpsertSchema,
  testimonialAdminUpdateSchema
} from "../../../src/schemas";
import { requireStaff, type AuthenticatedRequest } from "../../middleware/auth";
import { AppError, asyncHandler } from "../../middleware/errors";
import { validateBody } from "../../middleware/validate";
import { generateArticleDraft } from "../../services/ai";
import { sendMail } from "../../services/mailer";
import { sanitizeHtmlContent } from "../../services/sanitize";
import {
  deleteArticle,
  deleteContactMessage,
  deleteDoctor,
  deleteFaq,
  deleteGalleryCase,
  deleteService,
  deleteTestimonial,
  getScheduleSettings,
  listArticles,
  listDoctors,
  listFaqs,
  listGalleryCases,
  listMessages,
  listServices,
  listTestimonials,
  reorderServices,
  saveScheduleSettings,
  updateContactMessage,
  updateTestimonial,
  upsertArticle,
  upsertDoctor,
  upsertFaq,
  upsertGalleryCase,
  upsertService
} from "../../store";

export const adminContentRouter = Router();

// --- Services ---
adminContentRouter.get(
  "/services",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    const items = await listServices(false);
    res.json({ data: items });
  })
);

adminContentRouter.post(
  "/services",
  requireStaff(["admin"]),
  validateBody(serviceUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof serviceUpsertSchema.parse>;
    const created = await upsertService(null, {
      ...input,
      fullDescription: sanitizeHtmlContent(input.fullDescription)
    });
    res.status(201).json({ data: created });
  })
);

adminContentRouter.put(
  "/services/reorder",
  requireStaff(["admin"]),
  validateBody(z.object({ orderedIds: z.array(z.string().min(1)) })),
  asyncHandler(async (req, res) => {
    const { orderedIds } = req.body as { orderedIds: string[] };
    await reorderServices(orderedIds);
    res.json({ data: { ok: true } });
  })
);

adminContentRouter.put(
  "/services/:id",
  requireStaff(["admin"]),
  validateBody(serviceUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof serviceUpsertSchema.parse>;
    const updated = await upsertService(String(req.params.id), {
      ...input,
      fullDescription: sanitizeHtmlContent(input.fullDescription)
    });
    res.json({ data: updated });
  })
);

adminContentRouter.delete(
  "/services/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteService(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "خدمت یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);

// --- Doctors ---
adminContentRouter.get(
  "/doctors",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listDoctors(false) });
  })
);

adminContentRouter.post(
  "/doctors",
  requireStaff(["admin"]),
  validateBody(doctorUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof doctorUpsertSchema.parse>;
    res.status(201).json({ data: await upsertDoctor(null, input) });
  })
);

adminContentRouter.put(
  "/doctors/:id",
  requireStaff(["admin"]),
  validateBody(doctorUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof doctorUpsertSchema.parse>;
    res.json({ data: await upsertDoctor(String(req.params.id), input) });
  })
);

adminContentRouter.delete(
  "/doctors/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteDoctor(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "پزشک یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);

// --- Schedule Settings ---
adminContentRouter.get(
  "/schedule",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await getScheduleSettings() });
  })
);

adminContentRouter.put(
  "/schedule",
  requireStaff(["admin"]),
  validateBody(scheduleSettingsSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof scheduleSettingsSchema.parse>;
    res.json({ data: await saveScheduleSettings(input) });
  })
);

// --- Gallery ---
adminContentRouter.get(
  "/gallery",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listGalleryCases(false) });
  })
);

adminContentRouter.post(
  "/gallery",
  requireStaff(["admin"]),
  validateBody(galleryCaseUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof galleryCaseUpsertSchema.parse>;
    res.status(201).json({ data: await upsertGalleryCase(null, input) });
  })
);

adminContentRouter.put(
  "/gallery/:id",
  requireStaff(["admin"]),
  validateBody(galleryCaseUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof galleryCaseUpsertSchema.parse>;
    res.json({ data: await upsertGalleryCase(String(req.params.id), input) });
  })
);

adminContentRouter.delete(
  "/gallery/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteGalleryCase(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "نمونه یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);

// --- Articles ---
adminContentRouter.get(
  "/articles",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listArticles(false) });
  })
);

adminContentRouter.post(
  "/articles",
  requireStaff(["admin"]),
  validateBody(articleUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof articleUpsertSchema.parse>;
    const saved = await upsertArticle(null, {
      ...input,
      content: sanitizeHtmlContent(input.content)
    });
    res.status(201).json({ data: saved });
  })
);

adminContentRouter.put(
  "/articles/:id",
  requireStaff(["admin"]),
  validateBody(articleUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof articleUpsertSchema.parse>;
    const saved = await upsertArticle(String(req.params.id), {
      ...input,
      content: sanitizeHtmlContent(input.content)
    });
    res.json({ data: saved });
  })
);

adminContentRouter.delete(
  "/articles/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteArticle(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "مقاله یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);

adminContentRouter.post(
  "/articles/generate",
  requireStaff(["admin"]),
  validateBody(articleGenerateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof articleGenerateSchema.parse>;
    const draft = await generateArticleDraft(input);
    res.json({ data: draft });
  })
);

// --- Testimonials ---
adminContentRouter.get(
  "/testimonials",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listTestimonials(false) });
  })
);

adminContentRouter.put(
  "/testimonials/:id",
  requireStaff(["admin"]),
  validateBody(testimonialAdminUpdateSchema),
  asyncHandler(async (req, res) => {
    const patch = req.body as ReturnType<typeof testimonialAdminUpdateSchema.parse>;
    const updated = await updateTestimonial(String(req.params.id), patch);
    if (!updated) throw new AppError(404, "NOT_FOUND", "دیدگاه یافت نشد.");
    res.json({ data: updated });
  })
);

adminContentRouter.delete(
  "/testimonials/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteTestimonial(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "دیدگاه یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);

// --- FAQs ---
adminContentRouter.get(
  "/faqs",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listFaqs(false) });
  })
);

adminContentRouter.post(
  "/faqs",
  requireStaff(["admin"]),
  validateBody(faqUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof faqUpsertSchema.parse>;
    res.status(201).json({ data: await upsertFaq(null, input) });
  })
);

adminContentRouter.put(
  "/faqs/:id",
  requireStaff(["admin"]),
  validateBody(faqUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as ReturnType<typeof faqUpsertSchema.parse>;
    res.json({ data: await upsertFaq(String(req.params.id), input) });
  })
);

adminContentRouter.delete(
  "/faqs/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteFaq(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "سوال یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);

// --- Contact Messages Inbox ---
adminContentRouter.get(
  "/messages",
  requireStaff(["admin", "receptionist"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listMessages() });
  })
);

adminContentRouter.put(
  "/messages/:id",
  requireStaff(["admin", "receptionist"]),
  validateBody(contactAdminUpdateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patch = req.body as ReturnType<typeof contactAdminUpdateSchema.parse>;
    const updated = await updateContactMessage(String(req.params.id), {
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.adminReply !== undefined ? { adminReply: patch.adminReply } : {})
    });
    if (!updated) throw new AppError(404, "NOT_FOUND", "پیام یافت نشد.");

    if (patch.sendEmail && patch.adminReply && updated.email) {
      await sendMail({
        to: updated.email,
        subject: `پاسخ به پیام شما: ${updated.subject}`,
        text: patch.adminReply,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;line-height:1.8;padding:16px;"><p>${patch.adminReply}</p></div>`
      });
    }

    res.json({ data: updated });
  })
);

adminContentRouter.delete(
  "/messages/:id",
  requireStaff(["admin", "receptionist"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteContactMessage(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "پیام یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);
