import express from "express";
import { z } from "zod";
import { type AuthenticatedRequest, recordAuditLog, requirePermission } from "../auth";
import { ensurePersistenceMode, getMemoryStore, isDbConfigured, isDbConnected, isDemoMode } from "../db";
import { CmsPage } from "../models";
import { dispatchNotification, loadAllNotificationLogs, retryNotificationById } from "../notifications";
import { loadIntegrationsConfig, maskIntegrationSecrets, saveIntegrationsConfig } from "../storage";
import {
  loadAllBookings,
  loadAllBranches,
  loadAllCmsPages,
  loadAllDoctors,
  loadAllEquipment,
  loadAllInventory,
  loadAllInvoices,
  loadAllLabCases,
  loadAllPatients,
  loadAllServices,
  loadAllStaffNotifications,
  loadAllTransactions,
  loadAllTreatmentPlans,
} from "../storeHelpers";
import type { CmsPageRecord } from "../types";
import { sanitizeRichHtml } from "../validation";

const router = express.Router();

// --- Public Doctors, Branches & CMS Pages ---
router.get("/public/doctors", async (_req, res) => {
  const [doctors, branches] = await Promise.all([loadAllDoctors(), loadAllBranches()]);
  return res.json({
    ok: true,
    doctors: doctors.filter((d) => d.active),
    branches: branches.filter((b) => b.active),
  });
});

router.get("/public/cms/:slug", async (req, res) => {
  const pages = await loadAllCmsPages();
  const page = pages.find((p) => p.slug === req.params.slug && p.status === "published");
  if (!page) return res.status(404).json({ ok: false, error: "صفحه مورد نظر یافت نشد." });
  return res.json({ ok: true, page });
});

router.get("/cms/pages", requirePermission("cms:read"), async (_req, res) => {
  const pages = await loadAllCmsPages();
  return res.json({ ok: true, pages });
});

router.post("/cms/pages", requirePermission("cms:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    id: z.string().trim().optional(),
    slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
    title: z.string().trim().min(2).max(200),
    category: z.string().trim().min(2).max(80).default("general"),
    status: z.enum(["published", "draft"]).default("published"),
    metaTitle: z.string().trim().max(160).optional(),
    metaDescription: z.string().trim().max(320).optional(),
    content: z.string().trim().min(5).max(30000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات صفحه CMS نامعتبر است." });

  const page: CmsPageRecord = {
    id: parsed.data.id || `CMS-${Date.now()}`,
    ...parsed.data,
    content: sanitizeRichHtml(parsed.data.content),
    updatedAt: new Date().toISOString(),
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await CmsPage.findOneAndUpdate({ id: page.id }, page, { upsert: true });
  } else {
    const list = getMemoryStore().cmsPages;
    const idx = list.findIndex((p) => p.id === page.id || p.slug === page.slug);
    if (idx !== -1) list[idx] = page;
    else list.unshift(page);
  }

  await recordAuditLog({
    actor: req.staff,
    action: "cms.page_upsert",
    resourceType: "cms_page",
    resourceId: page.id,
    summary: `ویرایش صفحه CMS با اسلاگ ${page.slug}`,
  });

  return res.status(201).json({ ok: true, page });
});

// --- Executive Business Intelligence (BI) Dashboard Metrics ---
router.get("/admin/bi", requirePermission("bi:read"), async (req, res) => {
  const dentistId = typeof req.query.dentistId === "string" && req.query.dentistId ? req.query.dentistId : undefined;
  const serviceId = typeof req.query.serviceId === "string" && req.query.serviceId ? req.query.serviceId : undefined;
  const statusFilter = typeof req.query.status === "string" && req.query.status ? req.query.status : undefined;
  const paymentMethodFilter =
    typeof req.query.paymentMethod === "string" && req.query.paymentMethod ? req.query.paymentMethod : undefined;
  const fromDate = typeof req.query.fromDate === "string" && req.query.fromDate ? req.query.fromDate : undefined;
  const toDate = typeof req.query.toDate === "string" && req.query.toDate ? req.query.toDate : undefined;

  const [
    bookings,
    invoices,
    transactions,
    services,
    doctors,
    treatmentPlans,
    inventory,
    equipment,
    labCases,
    staffNotifications,
  ] = await Promise.all([
    loadAllBookings(),
    loadAllInvoices(),
    loadAllTransactions(),
    loadAllServices(),
    loadAllDoctors(),
    loadAllTreatmentPlans(),
    loadAllInventory(),
    loadAllEquipment(),
    loadAllLabCases(),
    loadAllStaffNotifications(),
  ]);

  const inRange = (d?: string) => {
    if (!d) return true;
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const filteredBookings = bookings.filter((b) => {
    if (!inRange(b.date)) return false;
    if (dentistId && b.doctorId !== dentistId) return false;
    if (serviceId && b.serviceId !== serviceId) return false;
    if (statusFilter && (b.lifecycleStatus || b.status) !== statusFilter) return false;
    return true;
  });

  const filteredInvoices = invoices.filter((inv) => {
    if (!inRange(inv.date)) return false;
    if (dentistId && inv.dentistId !== dentistId) return false;
    return true;
  });

  const filteredTransactions = transactions.filter((t) => {
    if (!inRange(t.date)) return false;
    if (paymentMethodFilter && t.paymentMethod !== paymentMethodFilter) return false;
    return true;
  });

  const revenueTotal = filteredTransactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expenseTotal = filteredTransactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const netProfit = revenueTotal - expenseTotal;

  const totalInvoiced = filteredInvoices.reduce((s, inv) => s + inv.totalAmount, 0);
  const totalCollected = filteredInvoices.reduce((s, inv) => s + inv.paidAmount, 0);
  const unpaidBalance = filteredInvoices.reduce((s, inv) => s + inv.remainingAmount, 0);
  const refundedTotal = filteredInvoices.reduce((s, inv) => s + (inv.refundedAmount || 0), 0);

  const totalB = filteredBookings.length;
  const cancelledCount = filteredBookings.filter(
    (b) => b.status === "cancelled" || b.lifecycleStatus === "cancelled"
  ).length;
  const noShowCount = filteredBookings.filter((b) => b.lifecycleStatus === "no_show").length;

  const bookingsByLifecycle: Record<string, number> = {};
  for (const b of filteredBookings) {
    const st = b.lifecycleStatus || (b.status === "approved" ? "confirmed" : b.status === "pending" ? "requested" : "cancelled");
    bookingsByLifecycle[st] = (bookingsByLifecycle[st] || 0) + 1;
  }

  const serviceBreakdownMap = new Map<string, { serviceId: string; title: string; bookings: number }>();
  for (const srv of services) {
    serviceBreakdownMap.set(srv.id, { serviceId: srv.id, title: srv.title, bookings: 0 });
  }
  for (const b of filteredBookings) {
    const existing = serviceBreakdownMap.get(b.serviceId);
    if (existing) existing.bookings += 1;
  }

  const dentistBreakdown = doctors.map((doc) => {
    const docBookings = filteredBookings.filter((b) => b.doctorId === doc.id).length;
    const docRevenue = filteredInvoices
      .filter((inv) => inv.dentistId === doc.id)
      .reduce((s, inv) => s + inv.paidAmount, 0);
    return {
      doctorId: doc.id,
      fullName: doc.fullName,
      bookings: docBookings,
      revenue: docRevenue,
    };
  });

  const paymentMethodMap: Record<string, number> = {};
  for (const t of filteredTransactions) {
    if (t.type !== "income") continue;
    const m = t.paymentMethod || "card";
    paymentMethodMap[m] = (paymentMethodMap[m] || 0) + t.amount;
  }

  return res.json({
    ok: true,
    metrics: {
      revenueTotal,
      expenseTotal,
      netProfit,
      totalInvoiced,
      totalCollected,
      unpaidBalance,
      refundedTotal,
      bookingsCount: totalB,
      noShowRatePercent: totalB > 0 ? Math.round((noShowCount / totalB) * 100) : 0,
      cancellationRatePercent: totalB > 0 ? Math.round((cancelledCount / totalB) * 100) : 0,
      bookingsByLifecycle,
      revenueByService: Array.from(serviceBreakdownMap.values()),
      revenueByDentist: dentistBreakdown,
      paymentMethodBreakdown: Object.entries(paymentMethodMap).map(([method, amount]) => ({ method, amount })),
      operationalSnapshot: {
        waitingCount: bookings.filter((b) => b.lifecycleStatus === "waiting" || b.lifecycleStatus === "checked_in").length,
        inTreatmentCount: bookings.filter((b) => b.lifecycleStatus === "in_treatment").length,
        pendingApprovalPlans: treatmentPlans.filter((tp) => tp.status === "awaiting_approval" || tp.status === "proposed").length,
        lowStockCount: inventory.filter((i) => i.quantityOnHand <= i.minThreshold).length,
        maintenanceDueCount: equipment.filter((e) => e.status !== "operational").length,
        overdueLabCasesCount: labCases.filter((l) => !["received", "fitted"].includes(l.status)).length,
        unreadStaffNotifications: staffNotifications.length,
      },
    },
  });
});

// --- Outbound Notification Center ---
router.get("/admin/notifications", requirePermission("notifications:read"), async (_req, res) => {
  const logs = await loadAllNotificationLogs();
  return res.json({ ok: true, logs });
});

router.post("/admin/notifications/send", requirePermission("notifications:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    channel: z.enum(["email", "sms", "whatsapp"]),
    recipient: z.string().trim().min(3).max(150),
    patientId: z.string().trim().optional(),
    bookingId: z.string().trim().optional(),
    templateKey: z.string().trim().min(2).max(80).default("custom_notice"),
    subject: z.string().trim().max(200).optional(),
    messageText: z.string().trim().min(2).max(2000),
    isReminder: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات اعلان نامعتبر است." });

  const patients = await loadAllPatients();
  const patient = parsed.data.patientId ? patients.find((p) => p.id === parsed.data.patientId) : undefined;

  const log = await dispatchNotification({
    ...parsed.data,
    patient,
  });

  await recordAuditLog({
    actor: req.staff,
    action: "notification.send",
    resourceType: "notification",
    resourceId: log.id,
    summary: `ارسال اعلان ${log.channel} به ${log.recipient} (وضعیت: ${log.status})`,
    ip: req.ip,
  });

  return res.status(201).json({ ok: true, log });
});

router.post(
  "/admin/notifications/:id/retry",
  requirePermission("notifications:write"),
  async (req: AuthenticatedRequest, res) => {
    const updated = await retryNotificationById(req.params.id);
    if (!updated) return res.status(404).json({ ok: false, error: "رکورد اعلان یافت نشد." });
    return res.json({ ok: true, log: updated });
  }
);

// --- Integrations & Storage Provider Settings ---
router.get("/admin/integrations", requirePermission("integrations:write"), async (_req, res) => {
  const cfg = await loadIntegrationsConfig();
  return res.json({ ok: true, integrations: maskIntegrationSecrets(cfg) });
});

router.put("/admin/integrations", requirePermission("integrations:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    emailEnabled: z.boolean().optional(),
    smsProvider: z.enum(["disabled", "kavenegar_webhook", "custom_webhook"]).optional(),
    smsWebhookUrl: z.string().trim().max(400).optional(),
    smsApiKey: z.string().trim().max(300).optional(),
    whatsappProvider: z.enum(["disabled", "meta_cloud_webhook", "custom_webhook"]).optional(),
    whatsappWebhookUrl: z.string().trim().max(400).optional(),
    whatsappToken: z.string().trim().max(300).optional(),
    storageProvider: z.enum(["local_private", "s3_compatible", "cloudinary"]).optional(),
    storageBucket: z.string().trim().max(200).optional(),
    storageEndpoint: z.string().trim().max(400).optional(),
    storageAccessKey: z.string().trim().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "تنظیمات یکپارچه‌سازی نامعتبر است." });

  const current = await loadIntegrationsConfig();
  const next = {
    ...current,
    ...parsed.data,
    smsApiKey: parsed.data.smsApiKey || current.smsApiKey,
    whatsappToken: parsed.data.whatsappToken || current.whatsappToken,
    storageAccessKey: parsed.data.storageAccessKey || current.storageAccessKey,
  };

  const saved = await saveIntegrationsConfig(next);
  await recordAuditLog({
    actor: req.staff,
    action: "integrations.update",
    resourceType: "integrations",
    summary: "بروزرسانی تنظیمات درگاه‌های پیام‌رسان و فضای ذخیره‌سازی",
    ip: req.ip,
  });

  return res.json({ ok: true, integrations: maskIntegrationSecrets(saved) });
});

router.post("/admin/integrations/health-check", requirePermission("integrations:write"), async (_req, res) => {
  const cfg = await loadIntegrationsConfig();
  const masked = maskIntegrationSecrets(cfg);
  return res.json({
    ok: true,
    health: {
      database: isDbConfigured() ? (isDbConnected() ? "mongodb_connected" : "mongodb_disconnected") : isDemoMode() ? "demo_in_memory" : "unconfigured",
      emailSmtp: Boolean(process.env.GMAIL_USER && process.env.GMAIL_PASS) ? "configured" : "unconfigured",
      sms: cfg.smsProvider !== "disabled" && Boolean(cfg.smsWebhookUrl) ? "configured" : "not_configured",
      whatsapp: cfg.whatsappProvider !== "disabled" && Boolean(cfg.whatsappWebhookUrl) ? "configured" : "not_configured",
      storage: {
        provider: masked.storageProvider,
        ready: masked.storageProvider === "local_private" || Boolean(masked.storageBucket && masked.storageAccessKeySet),
      },
      geminiAi: Boolean((process.env.GEMINI_API_KEY || "").trim()) ? "configured" : "unconfigured",
    },
  });
});

export default router;
