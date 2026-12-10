import "express-async-errors";
import crypto from "crypto";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import path from "path";
import dotenv from "dotenv";
import nodemailer from "nodemailer";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  type AuthenticatedRequest,
  PATIENT_COOKIE_NAME,
  ROLE_PERMISSIONS,
  clearAuthCookie,
  ensureOwnerStaffSynced,
  extractToken,
  getAdminCredentials,
  hashPassword,
  isCsrfOriginValid,
  isTokenRevoked,
  loadAllStaff,
  recordActiveSession,
  recordAuditLog,
  recordLoginHistory,
  requireAdmin,
  requirePatient,
  requirePermission,
  revokeToken,
  sanitizeStaffForResponse,
  saveAdminCredentials,
  saveStaffMember,
  setAuthCookie,
  signSessionToken,
  staffHasPermission,
  verifyPassword,
  verifySessionSignature,
  verifyTotpCode,
} from "./server/auth";
import {
  DatabaseUnavailableError,
  connectDB,
  ensurePersistenceMode,
  getMemoryStore,
  isDbConfigured,
  isDbConnected,
  isDemoMode,
} from "./server/db";
import {
  BlogPost,
  Booking,
  CashRegisterClosing,
  ClinicBranch,
  ClinicTask,
  CmsPage,
  ConsentDocument,
  ConsentTemplate,
  DoctorProfile,
  EquipmentAsset,
  ImageModel,
  InventoryItem,
  InventoryLedger,
  Invoice,
  LabCase,
  Message,
  NotificationLog,
  OtpChallenge,
  Patient,
  PeriodontalRecordModel,
  PrivateFile,
  PurchaseOrder,
  RoomUnit,
  Service,
  StaffNotification,
  StaffSchedule,
  SterilizationCycle,
  Supplier,
  Testimonial,
  Transaction,
  TreatmentPlan,
  WaitingListEntry,
} from "./server/models";
import { defaultAiConfig, defaultClinicConfig } from "./server/seed";
import { createSignedPrivateFileUrl, listPatientPrivateFiles } from "./server/storage";
import {
  loadAllBlogPosts,
  loadAllBookings,
  loadAllBranches,
  loadAllCashClosings,
  loadAllCmsPages,
  loadAllConsentDocuments,
  loadAllConsentTemplates,
  loadAllDoctors,
  loadAllEquipment,
  loadAllInventory,
  loadAllInventoryLedger,
  loadAllInvoices,
  loadAllLabCases,
  loadAllMessages,
  loadAllPatients,
  loadAllPeriodontal,
  loadAllPurchaseOrders,
  loadAllRooms,
  loadAllSchedules,
  loadAllServices,
  loadAllStaffNotifications,
  loadAllSterilization,
  loadAllSuppliers,
  loadAllTasks,
  loadAllTestimonials,
  loadAllTransactions,
  loadAllTreatmentPlans,
  loadAllWaitingList,
  loadConfigValue,
  saveConfigValue,
} from "./server/storeHelpers";
import { loadAllNotificationLogs } from "./server/notifications";
import operationsRouter, { mapLifecycleToLegacyStatus, releaseSlotAtomic, reserveSlotAtomic, withSlotLock } from "./server/routes/operations";
import clinicalRouter from "./server/routes/clinical";
import financeRouter from "./server/routes/finance";
import publicCmsRouter from "./server/routes/publicCms";
import type {
  BlogPostRecord,
  BookingRecord,
  ClinicConfigRecord,
  ContactMessageRecord,
  InvoiceRecord,
  PatientChatMessage,
  PatientRecord,
  StaffMemberRecord,
  TestimonialRecord,
  TransactionRecord,
} from "./server/types";
import {
  adminCredentialsInputSchema,
  articleSchema,
  bookingCreateSchema,
  bookingUpdateSchema,
  calculateInvoiceTotals,
  escapeHtml,
  invoiceCreateSchema,
  messageCreateSchema,
  normalizeDigits,
  patientSchema,
  sanitizeRichHtml,
  serviceSchema,
  stripNoSqlOperators,
  testimonialCreateSchema,
  transactionSchema,
  validateImageUpload,
} from "./server/validation";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";

app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false,
  })
);

app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ limit: "8mb", extended: true }));

// Strip NoSQL operator keys from JSON request bodies and query params
app.use("/api", (req, _res, next) => {
  if (req.body && typeof req.body === "object") {
    req.body = stripNoSqlOperators(req.body);
  }
  next();
});

const skipInTest = () => isTestEnv;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { ok: false, error: "تعداد تلاش‌های ورود بیش از حد مجاز بود. لطفاً دقایقی دیگر تلاش کنید." },
});

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { ok: false, error: "درخواست‌های کد تایید بیش از حد مجاز است. لطفاً کمی صبر کنید." },
});

const publicSubmitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { ok: false, error: "تعداد درخواست‌ها بیش از حد مجاز است." },
});

const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 35,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { ok: false, error: "سقف استفاده موقت از دستیار هوشمند تکمیل شد. لطفاً دقایقی دیگر پیام دهید." },
});

// Helpers imported from ./server/storeHelpers

function isBlogPostPubliclyVisible(post: BlogPostRecord): boolean {
  if (!post.status || post.status === "published") return true;
  if (post.status === "scheduled" && post.scheduledFor) {
    return new Date(post.scheduledFor).getTime() <= Date.now();
  }
  return false;
}

function redactPatientClinicalFields(patient: PatientRecord): PatientRecord {
  return {
    ...patient,
    history: "[محرمانه — نیازمند مجوز بالینی]",
    dentalChart: {},
    surfaceChart: {},
    medicalAlerts: [],
    clinicalNotes: [],
    prescriptions: [],
    medicalPhotos: [],
  };
}

async function buildPatientPortalPayload(patient: PatientRecord) {
  const [
    allBookings,
    allTransactions,
    allInvoices,
    allPlans,
    allPeriodontal,
    allConsents,
    privateFiles,
  ] = await Promise.all([
    loadAllBookings(),
    loadAllTransactions(),
    loadAllInvoices(),
    loadAllTreatmentPlans(),
    loadAllPeriodontal(),
    loadAllConsentDocuments(),
    listPatientPrivateFiles(patient.id),
  ]);

  const patientBookings = allBookings.filter(
    (b) =>
      b.phone === patient.phone ||
      (patient.email && b.email && b.email.toLowerCase() === patient.email.toLowerCase())
  );
  const patientTransactions = allTransactions.filter((t) => t.patientId === patient.id);
  const patientInvoices = allInvoices.filter((inv) => inv.patientId === patient.id);
  const patientTreatmentPlans = allPlans.filter((tp) => tp.patientId === patient.id && tp.status !== "draft");
  const patientPeriodontal = allPeriodontal.filter((pr) => pr.patientId === patient.id);
  const patientConsents = allConsents.filter((c) => c.patientId === patient.id);
  const signedPrivateFiles = privateFiles.map((f) => ({
    ...f,
    signedUrl: createSignedPrivateFileUrl(f.id, f.patientId, 600),
  }));

  return {
    ...patient,
    bookings: patientBookings,
    transactions: patientTransactions,
    invoices: patientInvoices,
    treatmentPlans: patientTreatmentPlans,
    periodontalRecords: patientPeriodontal,
    consentDocuments: patientConsents,
    privateFiles: signedPrivateFiles,
    chat: Array.isArray(patient.chat) ? patient.chat : [],
  };
}

function getPersianDateAndTime() {
  const now = new Date();
  let date = now.toISOString().slice(0, 10);
  let time = now.toTimeString().slice(0, 5);
  try {
    date = new Intl.DateTimeFormat("fa-IR-u-nu-latn", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    time = new Intl.DateTimeFormat("fa-IR-u-nu-latn", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(now);
  } catch {
    // fallback ISO
  }
  return { date, time };
}

type MailResult = { ok: true; mode: "smtp" | "preview" } | { ok: false; error: string };

async function sendClinicEmail(
  to: string,
  subject: string,
  htmlContent: string,
  plainText: string
): Promise<MailResult> {
  const user = (process.env.GMAIL_USER || "").trim();
  const pass = (process.env.GMAIL_PASS || "").trim();

  if (!user || !pass) {
    if (process.env.NODE_ENV !== "production" || isDemoMode()) {
      return { ok: true, mode: "preview" };
    }
    return {
      ok: false,
      error: "سرویس ارسال ایمیل (GMAIL_USER / GMAIL_PASS) در سرور پیکربندی نشده است.",
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: `"کلینیک دندانپزشکی دنت فلو" <${user}>`,
      to,
      subject,
      text: plainText,
      html: sanitizeRichHtml(htmlContent),
    });
    return { ok: true, mode: "smtp" };
  } catch (err) {
    console.error("Email send failed:", (err as Error).message);
    return { ok: false, error: "ارسال ایمیل با خطا مواجه شد." };
  }
}

// --- Static & SEO Routes ---
app.use("/images", express.static(path.join(process.cwd(), "public", "images")));

app.get("/robots.txt", (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get("host")}`;
  res.type("text/plain").send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get("/sitemap.xml", async (req, res) => {
  const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
  let posts: BlogPostRecord[] = [];
  try {
    posts = await loadAllBlogPosts();
  } catch {
    posts = [];
  }
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/#services`,
    `${baseUrl}/#gallery`,
    `${baseUrl}/#articles`,
    `${baseUrl}/#booking`,
    ...posts.map((p) => `${baseUrl}/#article-${p.id}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((loc) => `  <url><loc>${escapeHtml(loc)}</loc><changefreq>weekly</changefreq></url>`)
    .join("\n")}\n</urlset>`;
  res.type("application/xml").send(xml);
});

app.get("/uploads/:fileName", async (req, res) => {
  const fileName = req.params.fileName;
  if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
    return res.status(400).send("Invalid file name");
  }

  try {
    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      const image = await ImageModel.findOne({ fileName }).lean();
      if (image && image.base64Data) {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader("Content-Type", image.mimeType || "image/jpeg");
        return res.send(Buffer.from(image.base64Data, "base64"));
      }
    } else {
      const memImage = getMemoryStore().images.get(fileName);
      if (memImage) {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader("Content-Type", memImage.mimeType || "image/jpeg");
        return res.send(Buffer.from(memImage.base64Data, "base64"));
      }
    }
  } catch {
    return res.status(503).send("Storage unavailable");
  }

  return res.status(404).send("Not found");
});

// --- Health & Public State ---
app.get("/api/health", async (_req, res) => {
  if (isDbConfigured()) {
    const ok = await connectDB();
    return res.status(ok ? 200 : 503).json({
      ok,
      status: ok ? "ok" : "degraded",
      mode: "mongodb",
      db: ok && isDbConnected() ? "connected" : "disconnected",
    });
  }
  if (isDemoMode()) {
    return res.json({
      ok: true,
      status: "ok",
      mode: "demo-in-memory",
      db: "demo",
    });
  }
  return res.status(503).json({
    ok: false,
    status: "misconfigured",
    mode: "unconfigured",
    db: "missing",
  });
});

app.get("/api/public-state", async (_req, res) => {
  const [clinicConfig, services, testimonials, blogPosts, aiConfig, doctors, branches] = await Promise.all([
    loadConfigValue("clinicConfig", defaultClinicConfig),
    loadAllServices(),
    loadAllTestimonials(),
    loadAllBlogPosts(),
    loadConfigValue("aiConfig", defaultAiConfig),
    loadAllDoctors(),
    loadAllBranches(),
  ]);

  res.json({
    ok: true,
    clinicConfig,
    services,
    testimonials: testimonials.filter((t) => t.status === "approved"),
    blogPosts: blogPosts.filter(isBlogPostPubliclyVisible),
    doctors: doctors.filter((d) => d.active),
    branches: branches.filter((b) => b.active),
    aiConfig: {
      name: aiConfig.name,
      greeting: aiConfig.greeting,
    },
  });
});

// --- Admin / Staff Authentication & Bootstrap (Multi-Role RBAC + Optional TOTP MFA) ---
app.get("/api/admin/session", async (req, res) => {
  const creds = await getAdminCredentials();
  const staffList = await loadAllStaff();
  const needsBootstrap = !creds && staffList.length === 0;

  const { token, viaCookie } = extractToken(req, ADMIN_COOKIE_NAME);
  if (!token) {
    return res.json({ ok: true, authenticated: false, needsBootstrap });
  }
  if (viaCookie && !isCsrfOriginValid(req)) {
    return res.json({ ok: true, authenticated: false, needsBootstrap });
  }

  const payload = verifySessionSignature(token);
  if (!payload || payload.role !== "admin" || (await isTokenRevoked(payload.jti))) {
    return res.json({ ok: true, authenticated: false, needsBootstrap });
  }

  const staff =
    staffList.find((s) => (payload.staffId ? s.id === payload.staffId : s.username === payload.sub)) ||
    (creds && creds.username === payload.sub ? await ensureOwnerStaffSynced(creds) : undefined);

  if (staff && !staff.active) {
    return res.json({ ok: true, authenticated: false, needsBootstrap });
  }

  return res.json({
    ok: true,
    authenticated: true,
    username: staff?.username || payload.sub,
    staffId: staff?.id || payload.staffId || "staff-owner",
    staffRole: staff?.role || payload.staffRole || "owner",
    fullName: staff?.fullName || "مدیر کلینیک",
    permissions: staff?.permissions || payload.permissions || ROLE_PERMISSIONS.owner,
    mfaEnabled: Boolean(staff?.mfaEnabled),
    needsBootstrap: false,
  });
});

app.post("/api/admin/bootstrap", authLimiter, async (req, res) => {
  const existing = await getAdminCredentials();
  if (existing) {
    return res.status(409).json({
      ok: false,
      error: "حساب مدیر کلینیک قبلاً راه‌اندازی شده است. لطفاً از صفحه ورود استفاده کنید.",
    });
  }

  const parsed = adminCredentialsInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات نامعتبر است." });
  }

  const { username, password } = parsed.data;
  const passwordHash = await hashPassword(password);
  const creds = {
    username,
    passwordHash,
    updatedAt: new Date().toISOString(),
  };
  await saveAdminCredentials(creds);
  const owner = await ensureOwnerStaffSynced(creds);

  const ttl = 8 * 60 * 60;
  const token = signSessionToken(
    {
      sub: owner.username,
      role: "admin",
      staffId: owner.id,
      staffRole: owner.role,
      permissions: owner.permissions,
    },
    ttl
  );
  setAuthCookie(req, res, ADMIN_COOKIE_NAME, token, ttl);
  await Promise.all([
    recordActiveSession(token, owner, req),
    recordLoginHistory({
      username: owner.username,
      staffId: owner.id,
      role: owner.role,
      success: true,
      mfaUsed: false,
      ip: String(req.ip || "unknown"),
      userAgent: String(req.headers["user-agent"] || "unknown").slice(0, 180),
    }),
    recordAuditLog({
      actor: owner,
      action: "staff.bootstrap",
      resourceType: "staff",
      resourceId: owner.id,
      summary: `راه‌اندازی حساب مالک کلینیک (${owner.username})`,
      ip: req.ip,
    }),
  ]);

  return res.status(201).json({
    ok: true,
    username: owner.username,
    token,
    staff: sanitizeStaffForResponse(owner),
  });
});

app.post("/api/admin/login", authLimiter, async (req, res) => {
  const schema = z.object({
    username: z.string().trim().min(1, "نام کاربری الزامی است."),
    password: z.string().min(1, "کلمه عبور الزامی است."),
    totpCode: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات ورود ناقص است." });
  }

  const creds = await getAdminCredentials();
  const staffList = await loadAllStaff();
  if (!creds && staffList.length === 0) {
    return res.status(403).json({
      ok: false,
      needsBootstrap: true,
      error: "حساب مدیر هنوز تعریف نشده است. لطفاً ابتدا حساب مدیر را بسازید.",
    });
  }

  const { username, password, totpCode } = parsed.data;
  const ip = String(req.ip || req.socket?.remoteAddress || "unknown");
  const userAgent = String(req.headers["user-agent"] || "unknown").slice(0, 180);

  let staff: StaffMemberRecord | undefined = staffList.find(
    (s) => s.username.toLowerCase() === username.toLowerCase()
  );

  if (!staff && creds && username === creds.username) {
    staff = await ensureOwnerStaffSynced(creds);
  }

  if (!staff) {
    await recordLoginHistory({
      username,
      success: false,
      reason: "user_not_found",
      mfaUsed: false,
      ip,
      userAgent,
    });
    return res.status(401).json({ ok: false, error: "نام کاربری یا کلمه عبور نادرست است." });
  }

  if (!staff.active) {
    await recordLoginHistory({
      username: staff.username,
      staffId: staff.id,
      role: staff.role,
      success: false,
      reason: "account_suspended",
      mfaUsed: false,
      ip,
      userAgent,
    });
    return res.status(403).json({ ok: false, error: "حساب کاربری شما غیرفعال یا مسدود شده است." });
  }

  const check = await verifyPassword(password, staff.passwordHash);
  if (!check.valid) {
    await recordLoginHistory({
      username: staff.username,
      staffId: staff.id,
      role: staff.role,
      success: false,
      reason: "invalid_password",
      mfaUsed: false,
      ip,
      userAgent,
    });
    return res.status(401).json({ ok: false, error: "نام کاربری یا کلمه عبور نادرست است." });
  }

  if (check.needsRehash) {
    const newHash = await hashPassword(password);
    staff = { ...staff, passwordHash: newHash, updatedAt: new Date().toISOString() };
    await saveStaffMember(staff);
    if (staff.role === "owner") {
      await saveAdminCredentials({
        username: staff.username,
        passwordHash: newHash,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  if (staff.mfaEnabled && staff.mfaSecret) {
    if (!totpCode) {
      return res.status(401).json({
        ok: false,
        mfaRequired: true,
        error: "کد ۶ رقمی تایید دومرحله‌ای (TOTP) الزامی است.",
      });
    }
    if (!verifyTotpCode(staff.mfaSecret, totpCode)) {
      await recordLoginHistory({
        username: staff.username,
        staffId: staff.id,
        role: staff.role,
        success: false,
        reason: "invalid_totp",
        mfaUsed: true,
        ip,
        userAgent,
      });
      return res.status(401).json({
        ok: false,
        mfaRequired: true,
        error: "کد تایید دومرحله‌ای نامعتبر یا منقضی شده است.",
      });
    }
  }

  const updatedStaff: StaffMemberRecord = { ...staff, lastLoginAt: new Date().toISOString() };
  await saveStaffMember(updatedStaff);

  const ttl = 8 * 60 * 60;
  const token = signSessionToken(
    {
      sub: updatedStaff.username,
      role: "admin",
      staffId: updatedStaff.id,
      staffRole: updatedStaff.role,
      dentistId: updatedStaff.dentistId,
      permissions: updatedStaff.permissions,
    },
    ttl
  );
  setAuthCookie(req, res, ADMIN_COOKIE_NAME, token, ttl);

  await Promise.all([
    recordActiveSession(token, updatedStaff, req),
    recordLoginHistory({
      username: updatedStaff.username,
      staffId: updatedStaff.id,
      role: updatedStaff.role,
      success: true,
      mfaUsed: Boolean(updatedStaff.mfaEnabled),
      ip,
      userAgent,
    }),
  ]);

  return res.json({
    ok: true,
    token,
    username: updatedStaff.username,
    staff: sanitizeStaffForResponse(updatedStaff),
  });
});

app.post("/api/admin/logout", async (req, res) => {
  const { token } = extractToken(req, ADMIN_COOKIE_NAME);
  if (token) {
    const payload = verifySessionSignature(token);
    if (payload && payload.role === "admin") {
      await revokeToken(payload.jti, payload.exp);
    }
  }
  clearAuthCookie(req, res, ADMIN_COOKIE_NAME);
  res.json({ ok: true });
});

app.post("/api/admin/update-password", requireAdmin, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    currentUsername: z.string().trim().min(1),
    currentPassword: z.string().min(1),
    newUsername: adminCredentialsInputSchema.shape.username,
    newPassword: adminCredentialsInputSchema.shape.password,
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "مقادیر وارد شده معتبر نیستند." });
  }

  const staff = req.staff;
  if (!staff) {
    return res.status(404).json({ ok: false, error: "اطلاعات حساب کاربری یافت نشد." });
  }

  const { currentUsername, currentPassword, newUsername, newPassword } = parsed.data;
  const passCheck =
    currentUsername === staff.username
      ? await verifyPassword(currentPassword, staff.passwordHash)
      : { valid: false, needsRehash: false };

  if (!passCheck.valid) {
    return res.status(401).json({ ok: false, error: "نام کاربری یا رمز عبور فعلی صحیح نیست." });
  }

  const newHash = await hashPassword(newPassword);
  const updatedStaff: StaffMemberRecord = {
    ...staff,
    username: newUsername,
    passwordHash: newHash,
    updatedAt: new Date().toISOString(),
  };
  await saveStaffMember(updatedStaff);

  if (staff.role === "owner") {
    await saveAdminCredentials({
      username: newUsername,
      passwordHash: newHash,
      updatedAt: new Date().toISOString(),
    });
  }

  if (req.auth) {
    await revokeToken(req.auth.jti, req.auth.exp);
  }

  const ttl = 8 * 60 * 60;
  const newToken = signSessionToken(
    {
      sub: updatedStaff.username,
      role: "admin",
      staffId: updatedStaff.id,
      staffRole: updatedStaff.role,
      dentistId: updatedStaff.dentistId,
      permissions: updatedStaff.permissions,
    },
    ttl
  );
  setAuthCookie(req, res, ADMIN_COOKIE_NAME, newToken, ttl);
  await Promise.all([
    recordActiveSession(newToken, updatedStaff, req),
    recordAuditLog({
      actor: updatedStaff,
      action: "staff.password_rotate",
      resourceType: "staff",
      resourceId: updatedStaff.id,
      summary: `تغییر نام کاربری/رمز عبور توسط ${updatedStaff.username}`,
      ip: req.ip,
    }),
  ]);

  return res.json({
    ok: true,
    success: true,
    username: updatedStaff.username,
    token: newToken,
    staff: sanitizeStaffForResponse(updatedStaff),
  });
});

// --- Protected Admin State & Configuration (Permission-Aware) ---
async function handleGetAdminState(req: AuthenticatedRequest, res: express.Response) {
  const staff = req.staff;
  const canPatients = staff ? staffHasPermission(staff, "patients:read") || staffHasPermission(staff, "clinical:read") : false;
  const canClinical = staff ? staffHasPermission(staff, "clinical:read") : false;
  const canBilling = staff ? staffHasPermission(staff, "billing:read") : false;
  const canBookings = staff ? staffHasPermission(staff, "bookings:read") : false;
  const canInventory = staff ? staffHasPermission(staff, "inventory:read") : false;
  const canLab = staff ? staffHasPermission(staff, "lab:read") : false;
  const canTasks = staff ? staffHasPermission(staff, "tasks:read") : false;
  const canStaff = staff ? staffHasPermission(staff, "staff:read") : false;
  const canNotifications = staff ? staffHasPermission(staff, "notifications:read") : false;

  const [
    rawPatients,
    transactions,
    invoices,
    blogPosts,
    testimonials,
    messages,
    services,
    bookings,
    clinicConfig,
    aiConfig,
    branches,
    doctors,
    rooms,
    schedules,
    waitingList,
    tasks,
    staffNotifications,
    treatmentPlans,
    periodontalRecords,
    consentTemplates,
    consentDocuments,
    suppliers,
    inventoryItems,
    inventoryLedger,
    purchaseOrders,
    equipmentAssets,
    sterilizationCycles,
    labCases,
    cashClosings,
    cmsPages,
    notificationLogs,
    staffMembers,
  ] = await Promise.all([
    canPatients ? loadAllPatients() : Promise.resolve([]),
    canBilling ? loadAllTransactions() : Promise.resolve([]),
    canBilling ? loadAllInvoices() : Promise.resolve([]),
    loadAllBlogPosts(),
    loadAllTestimonials(),
    canBookings || (staff && staffHasPermission(staff, "cms:read")) ? loadAllMessages() : Promise.resolve([]),
    loadAllServices(),
    canBookings ? loadAllBookings() : Promise.resolve([]),
    loadConfigValue("clinicConfig", defaultClinicConfig),
    loadConfigValue("aiConfig", defaultAiConfig),
    loadAllBranches(),
    loadAllDoctors(),
    canBookings || canInventory ? loadAllRooms() : Promise.resolve([]),
    canBookings || canStaff ? loadAllSchedules() : Promise.resolve([]),
    canBookings ? loadAllWaitingList() : Promise.resolve([]),
    canTasks ? loadAllTasks() : Promise.resolve([]),
    loadAllStaffNotifications(),
    canClinical || canBilling ? loadAllTreatmentPlans() : Promise.resolve([]),
    canClinical ? loadAllPeriodontal() : Promise.resolve([]),
    canClinical || canPatients ? loadAllConsentTemplates() : Promise.resolve([]),
    canClinical || canPatients ? loadAllConsentDocuments() : Promise.resolve([]),
    canInventory ? loadAllSuppliers() : Promise.resolve([]),
    canInventory ? loadAllInventory() : Promise.resolve([]),
    canInventory ? loadAllInventoryLedger() : Promise.resolve([]),
    canInventory ? loadAllPurchaseOrders() : Promise.resolve([]),
    canInventory ? loadAllEquipment() : Promise.resolve([]),
    canInventory || (staff && staffHasPermission(staff, "sterilization:write")) ? loadAllSterilization() : Promise.resolve([]),
    canLab ? loadAllLabCases() : Promise.resolve([]),
    canBilling ? loadAllCashClosings() : Promise.resolve([]),
    loadAllCmsPages(),
    canNotifications ? loadAllNotificationLogs() : Promise.resolve([]),
    canStaff ? loadAllStaff() : Promise.resolve([]),
  ]);

  const patients = canClinical ? rawPatients : rawPatients.map(redactPatientClinicalFields);

  return res.json({
    ok: true,
    currentStaff: staff ? sanitizeStaffForResponse(staff) : null,
    patients,
    transactions,
    invoices,
    blogPosts,
    testimonials,
    messages,
    services,
    bookings,
    clinicConfig,
    aiConfig,
    branches,
    doctors,
    rooms,
    schedules,
    waitingList,
    tasks,
    staffNotifications,
    treatmentPlans,
    periodontalRecords,
    consentTemplates,
    consentDocuments,
    suppliers,
    inventoryItems,
    inventoryLedger,
    purchaseOrders,
    equipmentAssets,
    sterilizationCycles,
    labCases,
    cashClosings,
    cmsPages,
    notificationLogs,
    staffMembers: staffMembers.map(sanitizeStaffForResponse),
  });
}

app.get("/api/admin/state", requireAdmin, handleGetAdminState);
app.get("/api/clinic-state", requireAdmin, handleGetAdminState);

const clinicConfigUpdateSchema = z
  .object({
    doctorName: z.string().trim().min(2).max(160).optional(),
    doctorTitle: z.string().trim().min(2).max(200).optional(),
    phone: z.string().trim().min(4).max(100).optional(),
    phoneRaw: z.string().trim().min(4).max(30).optional(),
    emergencyPhone: z.string().trim().max(40).optional(),
    telegram: z.string().trim().max(120).optional(),
    instagram: z.string().trim().max(120).optional(),
    email: z.string().trim().max(150).optional(),
    workingHours: z.string().trim().max(300).optional(),
    address: z.string().trim().max(400).optional(),
    aboutDesc: z.string().trim().max(2500).optional(),
    installmentInfo: z.string().trim().max(1000).optional(),
    shiftMorningName: z.string().trim().max(80).optional(),
    shiftMorningCapacity: z.coerce.number().int().min(0).max(200).optional(),
    shiftAfternoonName: z.string().trim().max(80).optional(),
    shiftAfternoonCapacity: z.coerce.number().int().min(0).max(200).optional(),
    defaultSlotDurationMin: z.coerce.number().int().min(5).max(240).optional(),
    currencyLabel: z.string().trim().max(40).optional(),
    defaultTaxRate: z.coerce.number().min(0).max(100).optional(),
    cancellationHoursLimit: z.coerce.number().int().min(0).max(168).optional(),
    holidayDates: z.array(z.string().trim().max(20)).max(200).optional(),
    coordinates: z.object({ lat: z.coerce.number(), lng: z.coerce.number() }).optional(),
    privacyPolicyText: z.string().trim().max(5000).optional(),
    termsOfUseText: z.string().trim().max(5000).optional(),
    cancellationPolicyText: z.string().trim().max(5000).optional(),
    accessibilityText: z.string().trim().max(5000).optional(),
    smileCases: z
      .array(
        z.object({
          id: z.coerce.number(),
          title: z.string().trim().min(2).max(200),
          category: z.string().trim().min(1).max(60),
          beforeUrl: z.string().trim().min(1).max(400),
          afterUrl: z.string().trim().min(1).max(400),
          description: z.string().trim().max(1000),
        })
      )
      .optional(),
  })
  .strict();

app.put("/api/admin/config", requirePermission("settings:write"), async (req: AuthenticatedRequest, res) => {
  const current = await loadConfigValue("clinicConfig", defaultClinicConfig);
  const parsed = clinicConfigUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "مقادیر تنظیمات کلینیک نامعتبر است." });
  }
  const incoming = parsed.data;
  const next: ClinicConfigRecord = {
    ...current,
    ...incoming,
    shiftMorningCapacity: Math.max(0, Math.min(200, Number(incoming.shiftMorningCapacity ?? current.shiftMorningCapacity) || 0)),
    shiftAfternoonCapacity: Math.max(0, Math.min(200, Number(incoming.shiftAfternoonCapacity ?? current.shiftAfternoonCapacity) || 0)),
  };
  await saveConfigValue("clinicConfig", next);
  await recordAuditLog({
    actor: req.staff,
    action: "settings.config_update",
    resourceType: "clinic_config",
    summary: "بروزرسانی تنظیمات کلینیک",
    ip: req.ip,
  });
  return res.json({ ok: true, data: next, clinicConfig: next });
});

app.put("/api/admin/ai-config", requirePermission("settings:write", "cms:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    greeting: z.string().trim().min(5).max(800),
    prompt: z.string().trim().min(10).max(4000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "تنظیمات هوش مصنوعی نامعتبر است." });
  }
  await saveConfigValue("aiConfig", parsed.data);
  return res.json({ ok: true, data: parsed.data, aiConfig: parsed.data });
});

function sanitizeRestoreDocs(list: unknown[]): Record<string, unknown>[] {
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    .map((item) => {
      const cleaned = stripNoSqlOperators(item) as Record<string, unknown>;
      delete cleaned._id;
      delete cleaned.__v;
      return cleaned;
    });
}

app.get("/api/admin/backup", requirePermission("settings:write"), async (_req, res) => {
  const mode = await ensurePersistenceMode();
  const [
    patients,
    transactions,
    invoices,
    cashClosings,
    blogPosts,
    cmsPages,
    testimonials,
    messages,
    services,
    bookings,
    branches,
    doctors,
    rooms,
    schedules,
    waitingList,
    tasks,
    staffNotifications,
    treatmentPlans,
    periodontalRecords,
    consentTemplates,
    consentDocuments,
    suppliers,
    inventoryItems,
    inventoryLedger,
    purchaseOrders,
    equipmentAssets,
    sterilizationCycles,
    labCases,
    notificationLogs,
    clinicConfig,
    aiConfig,
    images,
    privateFiles,
  ] = await Promise.all([
    loadAllPatients(),
    loadAllTransactions(),
    loadAllInvoices(),
    loadAllCashClosings(),
    loadAllBlogPosts(),
    loadAllCmsPages(),
    loadAllTestimonials(),
    loadAllMessages(),
    loadAllServices(),
    loadAllBookings(),
    loadAllBranches(),
    loadAllDoctors(),
    loadAllRooms(),
    loadAllSchedules(),
    loadAllWaitingList(),
    loadAllTasks(),
    loadAllStaffNotifications(),
    loadAllTreatmentPlans(),
    loadAllPeriodontal(),
    loadAllConsentTemplates(),
    loadAllConsentDocuments(),
    loadAllSuppliers(),
    loadAllInventory(),
    loadAllInventoryLedger(),
    loadAllPurchaseOrders(),
    loadAllEquipment(),
    loadAllSterilization(),
    loadAllLabCases(),
    loadAllNotificationLogs(),
    loadConfigValue("clinicConfig", defaultClinicConfig),
    loadConfigValue("aiConfig", defaultAiConfig),
    mode === "mongodb"
      ? ImageModel.find({}, { _id: 0, __v: 0 }).lean()
      : Promise.resolve(Array.from(getMemoryStore().images.values())),
    mode === "mongodb"
      ? PrivateFile.find({}, { _id: 0, __v: 0 }).lean()
      : Promise.resolve(Array.from(getMemoryStore().privateFiles.values())),
  ]);

  return res.json({
    ok: true,
    exportedAt: new Date().toISOString(),
    version: "3.0",
    data: {
      patients,
      transactions,
      invoices,
      cashClosings,
      blogPosts,
      cmsPages,
      testimonials,
      messages,
      services,
      bookings,
      branches,
      doctors,
      rooms,
      schedules,
      waitingList,
      tasks,
      staffNotifications,
      treatmentPlans,
      periodontalRecords,
      consentTemplates,
      consentDocuments,
      suppliers,
      inventoryItems,
      inventoryLedger,
      purchaseOrders,
      equipmentAssets,
      sterilizationCycles,
      labCases,
      notificationLogs,
      clinicConfig,
      aiConfig,
      images,
      privateFiles,
    },
  });
});

app.post("/api/admin/restore", requirePermission("settings:write"), async (req: AuthenticatedRequest, res) => {
  const rawData = req.body?.data || req.body;
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    return res.status(400).json({ ok: false, error: "فایل پشتیبان نامعتبر است." });
  }

  const arrayKeys = [
    "patients",
    "transactions",
    "invoices",
    "cashClosings",
    "blogPosts",
    "cmsPages",
    "testimonials",
    "messages",
    "services",
    "bookings",
    "branches",
    "doctors",
    "rooms",
    "schedules",
    "waitingList",
    "tasks",
    "staffNotifications",
    "treatmentPlans",
    "periodontalRecords",
    "consentTemplates",
    "consentDocuments",
    "suppliers",
    "inventoryItems",
    "inventoryLedger",
    "purchaseOrders",
    "equipmentAssets",
    "sterilizationCycles",
    "labCases",
    "notificationLogs",
    "images",
    "privateFiles",
  ] as const;

  // Validate backup shape before clearing any existing data
  let hasKnownSection = Boolean(rawData.clinicConfig || rawData.aiConfig);
  const sanitized: Record<string, Record<string, unknown>[]> = {};
  for (const key of arrayKeys) {
    if (key in rawData && rawData[key] !== undefined) {
      if (!Array.isArray(rawData[key])) {
        return res.status(400).json({ ok: false, error: `بخش ${key} در فایل پشتیبان باید آرایه معتبر باشد.` });
      }
      sanitized[key] = sanitizeRestoreDocs(rawData[key]);
      hasKnownSection = true;
    }
  }

  if (!hasKnownSection) {
    return res.status(400).json({ ok: false, error: "فایل پشتیبان فاقد داده‌های قابل بازیابی است." });
  }

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const modelMap = [
      ["patients", Patient],
      ["transactions", Transaction],
      ["invoices", Invoice],
      ["cashClosings", CashRegisterClosing],
      ["blogPosts", BlogPost],
      ["cmsPages", CmsPage],
      ["testimonials", Testimonial],
      ["messages", Message],
      ["services", Service],
      ["bookings", Booking],
      ["branches", ClinicBranch],
      ["doctors", DoctorProfile],
      ["rooms", RoomUnit],
      ["schedules", StaffSchedule],
      ["waitingList", WaitingListEntry],
      ["tasks", ClinicTask],
      ["staffNotifications", StaffNotification],
      ["treatmentPlans", TreatmentPlan],
      ["periodontalRecords", PeriodontalRecordModel],
      ["consentTemplates", ConsentTemplate],
      ["consentDocuments", ConsentDocument],
      ["suppliers", Supplier],
      ["inventoryItems", InventoryItem],
      ["inventoryLedger", InventoryLedger],
      ["purchaseOrders", PurchaseOrder],
      ["equipmentAssets", EquipmentAsset],
      ["sterilizationCycles", SterilizationCycle],
      ["labCases", LabCase],
      ["notificationLogs", NotificationLog],
      ["images", ImageModel],
      ["privateFiles", PrivateFile],
    ] as const;

    for (const [key, Model] of modelMap) {
      if (key in sanitized) {
        await Model.deleteMany({});
        if (sanitized[key].length) {
          await Model.insertMany(sanitized[key]);
        }
      }
    }
  } else {
    const mem = getMemoryStore();
    if ("patients" in sanitized) mem.patients = sanitized.patients as unknown as typeof mem.patients;
    if ("transactions" in sanitized) mem.transactions = sanitized.transactions as unknown as typeof mem.transactions;
    if ("invoices" in sanitized) mem.invoices = sanitized.invoices as unknown as typeof mem.invoices;
    if ("cashClosings" in sanitized) mem.cashClosings = sanitized.cashClosings as unknown as typeof mem.cashClosings;
    if ("blogPosts" in sanitized) mem.blogPosts = sanitized.blogPosts as unknown as typeof mem.blogPosts;
    if ("cmsPages" in sanitized) mem.cmsPages = sanitized.cmsPages as unknown as typeof mem.cmsPages;
    if ("testimonials" in sanitized) mem.testimonials = sanitized.testimonials as unknown as typeof mem.testimonials;
    if ("messages" in sanitized) mem.messages = sanitized.messages as unknown as typeof mem.messages;
    if ("services" in sanitized) mem.services = sanitized.services as unknown as typeof mem.services;
    if ("bookings" in sanitized) {
      mem.bookings = sanitized.bookings as unknown as typeof mem.bookings;
      mem.slotCounters.clear();
    }
    if ("branches" in sanitized) mem.branches = sanitized.branches as unknown as typeof mem.branches;
    if ("doctors" in sanitized) mem.doctors = sanitized.doctors as unknown as typeof mem.doctors;
    if ("rooms" in sanitized) mem.rooms = sanitized.rooms as unknown as typeof mem.rooms;
    if ("schedules" in sanitized) mem.schedules = sanitized.schedules as unknown as typeof mem.schedules;
    if ("waitingList" in sanitized) mem.waitingList = sanitized.waitingList as unknown as typeof mem.waitingList;
    if ("tasks" in sanitized) mem.tasks = sanitized.tasks as unknown as typeof mem.tasks;
    if ("staffNotifications" in sanitized) mem.staffNotifications = sanitized.staffNotifications as unknown as typeof mem.staffNotifications;
    if ("treatmentPlans" in sanitized) mem.treatmentPlans = sanitized.treatmentPlans as unknown as typeof mem.treatmentPlans;
    if ("periodontalRecords" in sanitized) mem.periodontalRecords = sanitized.periodontalRecords as unknown as typeof mem.periodontalRecords;
    if ("consentTemplates" in sanitized) mem.consentTemplates = sanitized.consentTemplates as unknown as typeof mem.consentTemplates;
    if ("consentDocuments" in sanitized) mem.consentDocuments = sanitized.consentDocuments as unknown as typeof mem.consentDocuments;
    if ("suppliers" in sanitized) mem.suppliers = sanitized.suppliers as unknown as typeof mem.suppliers;
    if ("inventoryItems" in sanitized) mem.inventoryItems = sanitized.inventoryItems as unknown as typeof mem.inventoryItems;
    if ("inventoryLedger" in sanitized) mem.inventoryLedger = sanitized.inventoryLedger as unknown as typeof mem.inventoryLedger;
    if ("purchaseOrders" in sanitized) mem.purchaseOrders = sanitized.purchaseOrders as unknown as typeof mem.purchaseOrders;
    if ("equipmentAssets" in sanitized) mem.equipmentAssets = sanitized.equipmentAssets as unknown as typeof mem.equipmentAssets;
    if ("sterilizationCycles" in sanitized) mem.sterilizationCycles = sanitized.sterilizationCycles as unknown as typeof mem.sterilizationCycles;
    if ("labCases" in sanitized) mem.labCases = sanitized.labCases as unknown as typeof mem.labCases;
    if ("notificationLogs" in sanitized) mem.notificationLogs = sanitized.notificationLogs as unknown as typeof mem.notificationLogs;
    if ("images" in sanitized) {
      mem.images.clear();
      for (const img of sanitized.images as Array<{ fileName: string; mimeType: string; base64Data: string }>) {
        if (img.fileName) mem.images.set(img.fileName, img);
      }
    }
    if ("privateFiles" in sanitized) {
      mem.privateFiles.clear();
      for (const pf of sanitized.privateFiles as Array<{ id: string }>) {
        if (pf.id) mem.privateFiles.set(pf.id, pf as unknown as ReturnType<typeof getMemoryStore>["privateFiles"] extends Map<string, infer V> ? V : never);
      }
    }
  }

  if (rawData.clinicConfig && typeof rawData.clinicConfig === "object") {
    const parsedCfg = clinicConfigUpdateSchema.safeParse(stripNoSqlOperators(rawData.clinicConfig));
    if (parsedCfg.success) {
      const curCfg = await loadConfigValue("clinicConfig", defaultClinicConfig);
      await saveConfigValue("clinicConfig", { ...curCfg, ...parsedCfg.data });
    }
  }
  if (rawData.aiConfig && typeof rawData.aiConfig === "object") {
    const aiSchema = z.object({ name: z.string().min(1), greeting: z.string().min(1), prompt: z.string().min(1) });
    const parsedAi = aiSchema.safeParse(stripNoSqlOperators(rawData.aiConfig));
    if (parsedAi.success) await saveConfigValue("aiConfig", parsedAi.data);
  }

  await recordAuditLog({
    actor: req.staff,
    action: "settings.restore",
    resourceType: "backup",
    summary: `بازگردانی نسخه پشتیبان سیستم (${Object.keys(sanitized).length} مجموعه)`,
    ip: req.ip,
  });

  return res.json({ ok: true, restoredCollections: Object.keys(sanitized), message: "بازگردانی اطلاعات با موفقیت انجام شد." });
});

// --- Upload Route (Staff with CMS/Settings/Clinical write, Magic-byte validated <= 5MB) ---
app.post("/api/upload", requirePermission("cms:write", "settings:write", "clinical:write"), async (req, res) => {
  const dataUrl = typeof req.body?.file === "string" ? req.body.file : req.body?.image;
  const originalName = typeof req.body?.fileName === "string" ? req.body.fileName : "upload.jpg";

  if (!dataUrl || typeof dataUrl !== "string") {
    return res.status(400).json({ ok: false, error: "فایل تصویر ارسال نشده است." });
  }

  const validated = validateImageUpload(dataUrl, originalName);
  if ("error" in validated) {
    return res.status(400).json({ ok: false, error: validated.error });
  }

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await ImageModel.findOneAndUpdate(
      { fileName: validated.safeFileName },
      {
        fileName: validated.safeFileName,
        mimeType: validated.mimeType,
        base64Data: validated.base64Data,
        createdAt: new Date(),
      },
      { upsert: true }
    );
  } else {
    getMemoryStore().images.set(validated.safeFileName, {
      fileName: validated.safeFileName,
      mimeType: validated.mimeType,
      base64Data: validated.base64Data,
    });
  }

  const url = `/uploads/${validated.safeFileName}`;
  return res.json({ ok: true, success: true, url, fileName: validated.safeFileName });
});

// --- Bookings Routes ---
app.get("/api/bookings/availability", async (req, res) => {
  const rawDate = String(req.query.date || "");
  const date = normalizeDigits(rawDate);
  if (!date) {
    return res.status(400).json({ ok: false, error: "تاریخ مشخص نشده است." });
  }
  const [bookings, clinicConfig] = await Promise.all([
    loadAllBookings(),
    loadConfigValue("clinicConfig", defaultClinicConfig),
  ]);
  const activeOnDate = bookings.filter((b) => b.date === date && b.status !== "cancelled");
  const morningUsed = activeOnDate.filter((b) => b.timeSlot === "morning").length;
  const afternoonUsed = activeOnDate.filter((b) => b.timeSlot === "afternoon").length;
  const morningCapacity = clinicConfig.shiftMorningCapacity ?? 10;
  const afternoonCapacity = clinicConfig.shiftAfternoonCapacity ?? 10;

  return res.json({
    ok: true,
    date,
    morningUsed,
    morningCapacity,
    morningRemaining: Math.max(0, morningCapacity - morningUsed),
    afternoonUsed,
    afternoonCapacity,
    afternoonRemaining: Math.max(0, afternoonCapacity - afternoonUsed),
  });
});

app.get("/api/bookings", requirePermission("bookings:read"), async (_req, res) => {
  const bookings = await loadAllBookings();
  res.json(bookings);
});

app.post("/api/bookings", publicSubmitLimiter, async (req, res) => {
  const parsed = bookingCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات فرم نوبت نامعتبر است." });
  }
  const input = parsed.data;
  const services = await loadAllServices();
  if (!services.some((s) => s.id === input.serviceId)) {
    return res.status(400).json({ ok: false, error: "خدمت انتخاب‌شده معتبر نیست." });
  }

  const slotKey = `${input.date}:${input.timeSlot}`;
  return withSlotLock(slotKey, async () => {
    const [existingBookings, clinicConfig, schedules, doctors] = await Promise.all([
      loadAllBookings(),
      loadConfigValue("clinicConfig", defaultClinicConfig),
      loadAllSchedules(),
      loadAllDoctors(),
    ]);

    if (clinicConfig.holidayDates?.includes(input.date)) {
      return res.status(409).json({
        ok: false,
        error: "این تاریخ به عنوان روز تعطیل کلینیک ثبت شده است. لطفاً تاریخ دیگری انتخاب کنید.",
      });
    }

    const activeSlotBookings = existingBookings.filter(
      (b) => b.date === input.date && b.timeSlot === input.timeSlot && b.status !== "cancelled"
    );

    if (input.doctorId) {
      const docObj = doctors.find((d) => d.id === input.doctorId);
      if (docObj && !docObj.active) {
        return res.status(409).json({ ok: false, error: "پزشک انتخاب‌شده در حال حاضر فعال نیست." });
      }
      const docSchedules = schedules.filter(
        (s) => s.doctorId === input.doctorId || s.staffId === input.doctorId
      );
      const doctorOnVacation = docSchedules.some((s) => s.vacationDates?.includes(input.date));
      if (doctorOnVacation) {
        return res.status(409).json({
          ok: false,
          error: "پزشک انتخاب‌شده در این تاریخ در مرخصی است.",
        });
      }
      const matchingShiftSchedules = docSchedules.filter((s) => s.active && s.shift === input.timeSlot);
      if (matchingShiftSchedules.length > 0) {
        const minShiftCap = Math.min(...matchingShiftSchedules.map((s) => s.maxBookings));
        const activeDocBookings = activeSlotBookings.filter((b) => b.doctorId === input.doctorId).length;
        if (activeDocBookings >= minShiftCap) {
          return res.status(409).json({
            ok: false,
            error: "ظرفیت نوبت‌دهی پزشک انتخاب‌شده در این شیفت تکمیل است.",
          });
        }
      }
    }

    const duplicate = activeSlotBookings.find((b) => b.phone === input.phone);
    if (duplicate) {
      return res.status(409).json({
        ok: false,
        error: "شما قبلاً برای این تاریخ و شیفت نوبت فعال ثبت کرده‌اید.",
        refCode: duplicate.id,
      });
    }

    const capacity =
      input.timeSlot === "morning"
        ? clinicConfig.shiftMorningCapacity ?? 10
        : clinicConfig.shiftAfternoonCapacity ?? 10;

    const reserved = await reserveSlotAtomic(slotKey, capacity, activeSlotBookings.length);
    if (!reserved) {
      return res.status(409).json({
        ok: false,
        error: "متاسفانه ظرفیت این شیفت در تاریخ انتخاب‌شده تکمیل شده است. لطفاً تاریخ یا شیفت دیگری انتخاب کنید.",
      });
    }

    const refCode = `DF-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const created: BookingRecord = {
      id: refCode,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email || "",
      serviceId: input.serviceId,
      date: input.date,
      timeSlot: input.timeSlot,
      notes: input.notes || "",
      status: "pending",
      lifecycleStatus: "requested",
      branchId: input.branchId || "branch-main",
      doctorId: input.doctorId,
      recurrenceRule: input.recurrenceRule || "none",
      createdAt: new Date().toISOString(),
      adminComment: "",
    };

    try {
      const mode = await ensurePersistenceMode();
      if (mode === "mongodb") {
        await new Booking(created).save();
      } else {
        getMemoryStore().bookings.unshift(created);
      }
    } catch (err) {
      await releaseSlotAtomic(slotKey);
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        return res.status(409).json({
          ok: false,
          error: "شما قبلاً برای این تاریخ و شیفت نوبت فعال ثبت کرده‌اید.",
        });
      }
      throw err;
    }

    return res.status(201).json({
      ok: true,
      success: true,
      booking: created,
      id: created.id,
      refCode: created.id,
    });
  });
});

app.get("/api/bookings/track/:code", async (req, res) => {
  const code = String(req.params.code || "").trim();
  if (!code || code.length > 40) {
    return res.status(400).json({ ok: false, error: "کد رهگیری نامعتبر است." });
  }

  const mode = await ensurePersistenceMode();
  let found: BookingRecord | null = null;

  if (mode === "mongodb") {
    found = (await Booking.findOne({ id: code }, { _id: 0, __v: 0 }).lean()) as unknown as BookingRecord | null;
  } else {
    found = getMemoryStore().bookings.find((b) => b.id.toLowerCase() === code.toLowerCase()) || null;
  }

  if (!found) {
    return res.status(404).json({ ok: false, error: "نوبتی با این کد رهگیری یافت نشد. لطفاً دقت فرمایید." });
  }

  const maskedName = found.fullName.length > 2 ? `${found.fullName.slice(0, 2)}***` : "***";
  return res.json({
    ok: true,
    id: found.id,
    fullName: maskedName,
    serviceId: found.serviceId,
    date: found.date,
    timeSlot: found.timeSlot,
    status: found.status,
    lifecycleStatus: found.lifecycleStatus || (found.status === "approved" ? "confirmed" : found.status === "pending" ? "requested" : "cancelled"),
    adminComment: found.adminComment || "",
    createdAt: found.createdAt,
  });
});

app.put("/api/bookings/:id", requirePermission("bookings:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const parsed = bookingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات نامعتبر است." });
  }

  const existing = (await loadAllBookings()).find((b) => b.id === id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: "نوبت مورد نظر یافت نشد." });
  }

  const updates: Partial<BookingRecord> = {
    ...parsed.data,
    ...(parsed.data.status === "approved" && (!existing.lifecycleStatus || existing.lifecycleStatus === "requested")
      ? { lifecycleStatus: "confirmed" }
      : {}),
    ...(parsed.data.status === "cancelled" ? { lifecycleStatus: "cancelled" } : {}),
  };

  if (existing.status !== "cancelled" && updates.status === "cancelled") {
    await releaseSlotAtomic(`${existing.date}:${existing.timeSlot}`);
  }

  const mode = await ensurePersistenceMode();
  let updated: BookingRecord | null = null;

  if (mode === "mongodb") {
    updated = (await Booking.findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as BookingRecord | null;
  } else {
    const idx = getMemoryStore().bookings.findIndex((b) => b.id === id);
    if (idx !== -1) {
      getMemoryStore().bookings[idx] = { ...getMemoryStore().bookings[idx], ...updates };
      updated = getMemoryStore().bookings[idx];
    }
  }

  await recordAuditLog({
    actor: req.staff,
    action: "booking.update",
    resourceType: "booking",
    resourceId: id,
    summary: `بروزرسانی نوبت ${id} (${updated?.status || ""})`,
    ip: req.ip,
  });

  return res.json({ ok: true, data: updated, booking: updated });
});

app.delete("/api/bookings/:id", requirePermission("bookings:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const existing = (await loadAllBookings()).find((b) => b.id === id);
  if (!existing) return res.status(404).json({ ok: false, error: "نوبت یافت نشد." });

  if (existing.status !== "cancelled") {
    await releaseSlotAtomic(`${existing.date}:${existing.timeSlot}`);
  }

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Booking.findOneAndDelete({ id });
  } else {
    const mem = getMemoryStore();
    mem.bookings = mem.bookings.filter((b) => b.id !== id);
  }
  await recordAuditLog({
    actor: req.staff,
    action: "booking.delete",
    resourceType: "booking",
    resourceId: id,
    summary: `حذف نوبت ${id}`,
    ip: req.ip,
  });
  return res.json({ ok: true, id });
});

// --- Patients Routes (RBAC: clinical vs demographic) ---
app.get("/api/patients", requirePermission("patients:read", "clinical:read"), async (req: AuthenticatedRequest, res) => {
  const patients = await loadAllPatients();
  const canClinical = req.staff ? staffHasPermission(req.staff, "clinical:read") : false;
  res.json({ ok: true, data: canClinical ? patients : patients.map(redactPatientClinicalFields) });
});

app.post("/api/patients", requirePermission("patients:write", "clinical:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات بیمار نامعتبر است." });
  }
  const input = parsed.data;
  const mode = await ensurePersistenceMode();
  const id = input.id || `P-${Math.floor(100 + Math.random() * 900)}-${Date.now().toString().slice(-3)}`;

  const existing = await loadAllPatients();
  if (existing.some((p) => p.nationalId === input.nationalId)) {
    return res.status(409).json({ ok: false, error: "پرونده‌ای با این کد ملی قبلاً ثبت شده است." });
  }

  const defaultChart: Record<string, "healthy"> = {};
  for (let i = 1; i <= 32; i++) defaultChart[String(i)] = "healthy";

  const normalizedPlan = (input.treatmentPlan || []).map((t, i) => ({
    id: t.id ?? `TP-${Date.now()}-${i}`,
    title: t.title,
    cost: t.cost,
    status: t.status,
  }));

  const created: PatientRecord = {
    id,
    fullName: input.fullName,
    phone: input.phone,
    email: input.email || "",
    nationalId: input.nationalId,
    age: input.age,
    gender: input.gender,
    history: input.history,
    bloodType: input.bloodType,
    emergencyContactName: input.emergencyContactName,
    emergencyContactPhone: input.emergencyContactPhone,
    insuranceProvider: input.insuranceProvider,
    address: input.address,
    dentalChart: input.dentalChart || defaultChart,
    treatmentPlan: normalizedPlan,
    prescriptions: input.prescriptions || [],
    medicalPhotos: input.medicalPhotos || [],
    chat: [],
    createdAt: new Date().toISOString(),
  };

  if (mode === "mongodb") {
    await new Patient(created).save();
  } else {
    getMemoryStore().patients.push(created);
  }

  await recordAuditLog({
    actor: req.staff,
    action: "patient.create",
    resourceType: "patient",
    resourceId: created.id,
    summary: `ایجاد پرونده بیمار ${created.fullName}`,
    ip: req.ip,
  });

  return res.status(201).json({ ok: true, data: created, patient: created });
});

app.put("/api/patients/:id", requirePermission("patients:write", "clinical:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const parsed = patientSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات بیمار نامعتبر است." });
  }

  const canClinicalWrite = req.staff ? staffHasPermission(req.staff, "clinical:write") : false;
  const canApproveRx = req.staff ? staffHasPermission(req.staff, "prescriptions:approve") : false;

  const { id: _ignoredId, treatmentPlan: rawPlan, dentalChart, prescriptions, medicalPhotos, ...demographicUpdates } =
    parsed.data;

  const updates: Partial<PatientRecord> = {
    ...demographicUpdates,
    ...(canClinicalWrite && dentalChart ? { dentalChart } : {}),
    ...(canClinicalWrite && medicalPhotos ? { medicalPhotos } : {}),
    ...(canClinicalWrite && rawPlan
      ? {
          treatmentPlan: rawPlan.map((t, i) => ({
            id: t.id ?? `TP-${Date.now()}-${i}`,
            title: t.title,
            cost: t.cost,
            status: t.status,
          })),
        }
      : {}),
    ...(canClinicalWrite && prescriptions
      ? {
          prescriptions: prescriptions.map((rx) => ({
            ...rx,
            reviewStatus: canApproveRx ? "clinician_approved" : "draft",
            reviewedBy: canApproveRx ? req.staff?.fullName || req.staff?.username : undefined,
            reviewedAt: canApproveRx ? new Date().toISOString().slice(0, 10) : undefined,
          })),
        }
      : {}),
  };

  const mode = await ensurePersistenceMode();
  let updated: PatientRecord | null = null;
  if (mode === "mongodb") {
    updated = (await Patient.findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as PatientRecord | null;
  } else {
    const idx = getMemoryStore().patients.findIndex((p) => p.id === id);
    if (idx !== -1) {
      getMemoryStore().patients[idx] = { ...getMemoryStore().patients[idx], ...updates };
      updated = getMemoryStore().patients[idx];
    }
  }

  if (!updated) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });
  return res.json({ ok: true, data: updated, patient: updated });
});

app.delete("/api/patients/:id", requirePermission("patients:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const deleted = await Patient.findOneAndDelete({ id });
    if (!deleted) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });
  } else {
    const mem = getMemoryStore();
    const before = mem.patients.length;
    mem.patients = mem.patients.filter((p) => p.id !== id);
    if (mem.patients.length === before) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });
  }
  await recordAuditLog({
    actor: req.staff,
    action: "patient.delete",
    resourceType: "patient",
    resourceId: id,
    summary: `حذف پرونده بیمار ${id}`,
    ip: req.ip,
  });
  return res.json({ ok: true, id });
});

// --- Transactions & Invoices Routes (RBAC: billing:read / billing:write) ---
app.get("/api/transactions", requirePermission("billing:read"), async (_req, res) => {
  const transactions = await loadAllTransactions();
  res.json({ ok: true, data: transactions });
});

app.post("/api/transactions", requirePermission("billing:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = transactionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات تراکنش نامعتبر است." });
  }
  const input = parsed.data;
  const created: TransactionRecord = {
    id: input.id || `T-${Date.now()}`,
    type: input.type,
    amount: Math.round(input.amount),
    category: input.category,
    date: input.date,
    description: input.description,
    patientId: input.patientId || "",
    invoiceId: input.invoiceId,
    paymentMethod: (req.body?.paymentMethod as TransactionRecord["paymentMethod"]) || "card",
    branchId: "branch-main",
  };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new Transaction(created).save();
  } else {
    getMemoryStore().transactions.unshift(created);
  }
  await recordAuditLog({
    actor: req.staff,
    action: "transaction.create",
    resourceType: "transaction",
    resourceId: created.id,
    summary: `ثبت تراکنش ${created.type} به مبلغ ${created.amount}`,
    ip: req.ip,
  });
  return res.status(201).json({ ok: true, data: created, transaction: created });
});

app.delete("/api/transactions/:id", requirePermission("billing:write"), async (req, res) => {
  const { id } = req.params;
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const deleted = await Transaction.findOneAndDelete({ id });
    if (!deleted) return res.status(404).json({ ok: false, error: "تراکنش یافت نشد." });
  } else {
    const mem = getMemoryStore();
    const before = mem.transactions.length;
    mem.transactions = mem.transactions.filter((t) => t.id !== id);
    if (mem.transactions.length === before) return res.status(404).json({ ok: false, error: "تراکنش یافت نشد." });
  }
  return res.json({ ok: true, id });
});

app.get("/api/invoices", requirePermission("billing:read"), async (_req, res) => {
  const invoices = await loadAllInvoices();
  res.json({ ok: true, data: invoices });
});

app.post("/api/invoices", requirePermission("billing:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = invoiceCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات فاکتور نامعتبر است." });
  }
  const input = parsed.data;
  const patients = await loadAllPatients();
  const patient = patients.find((p) => p.id === input.patientId);
  if (!patient) {
    return res.status(404).json({ ok: false, error: "بیمار انتخاب‌شده یافت نشد." });
  }

  const calc = calculateInvoiceTotals(input.items, input.discountPercent, input.taxRate, input.paidAmount);
  const id = input.id || `INV-${Date.now()}`;
  const invoiceNumber = `DF-${id.slice(-6)}`;
  const created: InvoiceRecord = {
    id,
    invoiceNumber,
    patientId: patient.id,
    patientName: patient.fullName,
    patientPhone: patient.phone,
    branchId: "branch-main",
    items: calc.items,
    subtotal: calc.subtotal,
    discountPercent: calc.discountPercent,
    discountAmount: calc.discountAmount,
    taxRate: calc.taxRate,
    taxAmount: calc.taxAmount,
    totalAmount: calc.totalAmount,
    paidAmount: calc.paidAmount,
    refundedAmount: 0,
    remainingAmount: calc.remainingAmount,
    status: calc.status,
    installments: [],
    payments: calc.paidAmount > 0 ? [{ id: `PAY-${Date.now()}`, amount: calc.paidAmount, method: "card", date: input.date, recordedBy: req.staff?.username || "staff" }] : [],
    refunds: [],
    date: input.date,
    notes: input.notes || "",
    createdAt: new Date().toISOString(),
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new Invoice(created).save();
  } else {
    getMemoryStore().invoices.unshift(created);
  }

  return res.status(201).json({ ok: true, data: created, invoice: created });
});

app.put("/api/invoices/:id", requirePermission("billing:write"), async (req, res) => {
  const { id } = req.params;
  const paidAmountRaw = req.body?.paidAmount;
  if (typeof paidAmountRaw !== "number" || paidAmountRaw < 0) {
    return res.status(400).json({ ok: false, error: "مبلغ پرداختی نامعتبر است." });
  }

  const invoices = await loadAllInvoices();
  const target = invoices.find((inv) => inv.id === id);
  if (!target) {
    return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });
  }

  const safePaid = Math.min(target.totalAmount, Math.round(paidAmountRaw));
  const refundedAmount = target.refundedAmount || 0;
  const netPaid = Math.max(0, safePaid - refundedAmount);
  const remainingAmount = Math.max(0, target.totalAmount - netPaid);
  const status: InvoiceRecord["status"] =
    refundedAmount > 0 && netPaid <= 0
      ? "refunded"
      : target.totalAmount > 0 && remainingAmount === 0
      ? "paid"
      : netPaid > 0
      ? "partial"
      : "unpaid";

  const mode = await ensurePersistenceMode();
  let updated: InvoiceRecord | null = null;
  if (mode === "mongodb") {
    updated = (await Invoice.findOneAndUpdate(
      { id },
      { $set: { paidAmount: safePaid, remainingAmount, status } },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as InvoiceRecord | null;
  } else {
    const idx = getMemoryStore().invoices.findIndex((i) => i.id === id);
    if (idx !== -1) {
      getMemoryStore().invoices[idx] = { ...getMemoryStore().invoices[idx], paidAmount: safePaid, remainingAmount, status };
      updated = getMemoryStore().invoices[idx];
    }
  }

  return res.json({ ok: true, data: updated, invoice: updated });
});

app.delete("/api/invoices/:id", requirePermission("billing:write"), async (req, res) => {
  const { id } = req.params;
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const deleted = await Invoice.findOneAndDelete({ id });
    if (!deleted) return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });
  } else {
    const mem = getMemoryStore();
    const before = mem.invoices.length;
    mem.invoices = mem.invoices.filter((inv) => inv.id !== id);
    if (mem.invoices.length === before) return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });
  }
  return res.json({ ok: true, id });
});

// --- Services Catalog Routes ---
app.get("/api/services", async (_req, res) => {
  const services = await loadAllServices();
  res.json(services);
});

app.put("/api/services", requirePermission("cms:write", "settings:write"), async (req, res) => {
  const schema = z.array(serviceSchema).min(1);
  const parsed = schema.safeParse(req.body?.services ?? req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "لیست خدمات نامعتبر است." });
  }

  const list = parsed.data;
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Service.deleteMany({});
    await Service.insertMany(list);
  } else {
    getMemoryStore().services = list;
  }

  return res.json({ ok: true, data: list, services: list });
});

// --- Messages (Contact Inbox) Routes ---
app.get("/api/messages", requirePermission("bookings:read", "cms:read"), async (_req, res) => {
  const messages = await loadAllMessages();
  res.json(messages);
});

app.post("/api/messages", publicSubmitLimiter, async (req, res) => {
  const parsed = messageCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات فرم تماس نامعتبر است." });
  }
  const input = parsed.data;
  const nowIso = new Date().toISOString();
  const created: ContactMessageRecord = {
    id: `M-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    name: input.name,
    phone: input.phone,
    email: input.email || "",
    subject: input.subject || "",
    message: input.message,
    status: "unread",
    createdAt: nowIso,
    date: nowIso,
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new Message(created).save();
  } else {
    getMemoryStore().messages.unshift(created);
  }

  return res.status(201).json({ ok: true, success: true, data: created, message: created });
});

app.put("/api/messages/:id", requirePermission("bookings:write", "cms:write"), async (req, res) => {
  const { id } = req.params;
  const schema = z.object({ status: z.enum(["unread", "read", "replied"]) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: "وضعیت پیام نامعتبر است." });
  }

  const mode = await ensurePersistenceMode();
  let updated: ContactMessageRecord | null = null;
  if (mode === "mongodb") {
    updated = (await Message.findOneAndUpdate(
      { id },
      { $set: { status: parsed.data.status } },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as ContactMessageRecord | null;
  } else {
    const idx = getMemoryStore().messages.findIndex((m) => m.id === id);
    if (idx !== -1) {
      getMemoryStore().messages[idx].status = parsed.data.status;
      updated = getMemoryStore().messages[idx];
    }
  }

  if (!updated) return res.status(404).json({ ok: false, error: "پیام یافت نشد." });
  return res.json({ ok: true, data: updated, message: updated });
});

app.delete("/api/messages/:id", requirePermission("bookings:write", "cms:write"), async (req, res) => {
  const { id } = req.params;
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const deleted = await Message.findOneAndDelete({ id });
    if (!deleted) return res.status(404).json({ ok: false, error: "پیام یافت نشد." });
  } else {
    const mem = getMemoryStore();
    const before = mem.messages.length;
    mem.messages = mem.messages.filter((m) => m.id !== id);
    if (mem.messages.length === before) return res.status(404).json({ ok: false, error: "پیام یافت نشد." });
  }
  return res.json({ ok: true, id });
});

// --- Articles Routes (Public sees published only; CMS staff sees all) ---
app.get("/api/articles", async (req, res) => {
  const articles = await loadAllBlogPosts();
  const { token } = extractToken(req, ADMIN_COOKIE_NAME);
  const payload = token ? verifySessionSignature(token) : null;
  if (payload?.role === "admin" && !(await isTokenRevoked(payload.jti))) {
    return res.json(articles);
  }
  return res.json(articles.filter(isBlogPostPubliclyVisible));
});

app.post("/api/articles", requirePermission("cms:write"), async (req, res) => {
  const parsed = articleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات مقاله نامعتبر است." });
  }
  const input = parsed.data;
  const { date } = getPersianDateAndTime();
  const created: BlogPostRecord = {
    id: input.id || Date.now(),
    slug: input.slug,
    title: input.title,
    excerpt: input.excerpt || input.title,
    category: input.category,
    tags: input.tags || [],
    date: input.date || date,
    readTime: input.readTime,
    imageUrl: input.imageUrl || "/images/service-cosmetic-implant.jpg",
    content: sanitizeRichHtml(input.content),
    status: input.status || "published",
    scheduledFor: input.scheduledFor,
    seoTitle: input.seoTitle,
    seoDescription: input.seoDescription,
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new BlogPost(created).save();
  } else {
    getMemoryStore().blogPosts.unshift(created);
  }
  return res.status(201).json({ ok: true, success: true, data: created, article: created });
});

app.put("/api/articles/:id", requirePermission("cms:write"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ ok: false, error: "شناسه مقاله نامعتبر است." });

  const parsed = articleSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات مقاله نامعتبر است." });
  }

  const updates: Partial<BlogPostRecord> = { ...parsed.data };
  delete updates.id;
  if (typeof updates.content === "string") {
    updates.content = sanitizeRichHtml(updates.content);
  }

  const mode = await ensurePersistenceMode();
  let updated: BlogPostRecord | null = null;
  if (mode === "mongodb") {
    updated = (await BlogPost.findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as BlogPostRecord | null;
  } else {
    const idx = getMemoryStore().blogPosts.findIndex((b) => b.id === id);
    if (idx !== -1) {
      getMemoryStore().blogPosts[idx] = { ...getMemoryStore().blogPosts[idx], ...updates };
      updated = getMemoryStore().blogPosts[idx];
    }
  }

  if (!updated) return res.status(404).json({ ok: false, error: "مقاله یافت نشد." });
  return res.json({ ok: true, success: true, data: updated, article: updated });
});

app.delete("/api/articles/:id", requirePermission("cms:write"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ ok: false, error: "شناسه مقاله نامعتبر است." });

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const deleted = await BlogPost.findOneAndDelete({ id });
    if (!deleted) return res.status(404).json({ ok: false, error: "مقاله یافت نشد." });
  } else {
    const mem = getMemoryStore();
    const before = mem.blogPosts.length;
    mem.blogPosts = mem.blogPosts.filter((b) => b.id !== id);
    if (mem.blogPosts.length === before) return res.status(404).json({ ok: false, error: "مقاله یافت نشد." });
  }
  return res.json({ ok: true, id });
});

// --- Testimonials Routes ---
app.get("/api/testimonials", async (req, res) => {
  const all = await loadAllTestimonials();
  const { token } = extractToken(req, ADMIN_COOKIE_NAME);
  const payload = token ? verifySessionSignature(token) : null;
  if (payload?.role === "admin" && !(await isTokenRevoked(payload.jti))) {
    return res.json(all);
  }
  return res.json(all.filter((t) => t.status === "approved"));
});

app.post("/api/testimonials", publicSubmitLimiter, async (req, res) => {
  const parsed = testimonialCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات دیدگاه نامعتبر است." });
  }
  const input = parsed.data;
  const created: TestimonialRecord = {
    id: Date.now(),
    name: input.name,
    treatment: input.treatment,
    rating: input.rating,
    comment: input.comment,
    avatarUrl: input.avatarUrl && input.avatarUrl.startsWith("/images/") ? input.avatarUrl : "/images/avatar-sara.svg",
    status: "pending",
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new Testimonial(created).save();
  } else {
    getMemoryStore().testimonials.unshift(created);
  }
  return res.status(201).json({ ok: true, success: true, data: created, testimonial: created });
});

app.put("/api/testimonials/:id", requirePermission("cms:write"), async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ status: z.enum(["approved", "pending"]) });
  const parsed = schema.safeParse(req.body);
  if (!Number.isFinite(id) || !parsed.success) {
    return res.status(400).json({ ok: false, error: "اطلاعات نامعتبر است." });
  }

  const mode = await ensurePersistenceMode();
  let updated: TestimonialRecord | null = null;
  if (mode === "mongodb") {
    updated = (await Testimonial.findOneAndUpdate(
      { id },
      { $set: { status: parsed.data.status } },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as TestimonialRecord | null;
  } else {
    const idx = getMemoryStore().testimonials.findIndex((t) => t.id === id);
    if (idx !== -1) {
      getMemoryStore().testimonials[idx].status = parsed.data.status;
      updated = getMemoryStore().testimonials[idx];
    }
  }

  if (!updated) return res.status(404).json({ ok: false, error: "دیدگاه یافت نشد." });
  return res.json({ ok: true, data: updated, testimonial: updated });
});

app.delete("/api/testimonials/:id", requirePermission("cms:write"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ ok: false, error: "شناسه نامعتبر است." });

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const deleted = await Testimonial.findOneAndDelete({ id });
    if (!deleted) return res.status(404).json({ ok: false, error: "دیدگاه یافت نشد." });
  } else {
    const mem = getMemoryStore();
    const before = mem.testimonials.length;
    mem.testimonials = mem.testimonials.filter((t) => t.id !== id);
    if (mem.testimonials.length === before) return res.status(404).json({ ok: false, error: "دیدگاه یافت نشد." });
  }
  return res.json({ ok: true, id });
});

// --- Gemini AI Endpoints ---
app.post("/api/chat", aiLimiter, async (req, res) => {
  const schema = z.object({
    message: z.string().trim().min(1, "متن پیام خالی است.").max(1500),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "model", "assistant"]).optional(),
          text: z.string().max(1500).optional(),
          message: z.string().max(1500).optional(),
        })
      )
      .max(12)
      .optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "پیام نامعتبر است." });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      error: "دستیار هوشمند در حال حاضر فعال نیست (کلید سرویس هوش مصنوعی تنظیم نشده است).",
    });
  }

  const [aiConfig, clinicConfig, services] = await Promise.all([
    loadConfigValue("aiConfig", defaultAiConfig),
    loadConfigValue("clinicConfig", defaultClinicConfig),
    loadAllServices(),
  ]);

  const serviceSummary = services.map((s) => `- ${s.title}: ${s.priceEst}`).join("\n");
  const systemInstruction = [
    aiConfig.prompt,
    `پزشک ارشد: ${clinicConfig.doctorName} (${clinicConfig.doctorTitle})`,
    `تلفن تماس: ${clinicConfig.phone}`,
    `آدرس: ${clinicConfig.address}`,
    `ساعات کاری: ${clinicConfig.workingHours}`,
    `شرایط اقساطی: ${clinicConfig.installmentInfo}`,
    `خدمات و تعرفه پایه کلینیک:\n${serviceSummary}`,
    "نکته مهم: تشخیص قطعی پزشکی صادر نکنید و در موارد اورژانسی مراجعه حضوری فوری را توصیه نمایید.",
  ].join("\n\n");

  try {
    const ai = new GoogleGenAI({ apiKey });
    const historyLines = (parsed.data.history || [])
      .map((h) => `${h.role === "user" ? "بیمار" : aiConfig.name}: ${h.text || h.message || ""}`)
      .join("\n");

    const userPrompt = historyLines
      ? `سوابق مکالمه اخیر:\n${historyLines}\n\nسوال جدید بیمار:\n${parsed.data.message}`
      : parsed.data.message;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: userPrompt,
      config: {
        systemInstruction,
        temperature: 0.65,
      },
    });

    const replyText = response.text || "متاسفانه در تولید پاسخ مشکلی رخ داد. لطفاً مجدداً سوال خود را مطرح کنید.";
    return res.json({ ok: true, text: replyText, reply: replyText });
  } catch (err) {
    console.error("Gemini chat error:", (err as Error).message);
    return res.status(502).json({ ok: false, error: "ارتباط با سرویس هوش مصنوعی موقتاً برقرار نشد." });
  }
});

app.post("/api/articles/generate", requirePermission("cms:write"), aiLimiter, async (req, res) => {
  const schema = z.object({
    topic: z.string().trim().max(300).optional(),
    keywords: z.string().trim().max(300).optional(),
    length: z.string().trim().max(50).optional(),
    mode: z.enum(["generate", "refine", "continue"]).optional().default("generate"),
    tone: z.string().trim().max(60).optional(),
    existingContent: z.string().max(15000).optional(),
    category: z.string().trim().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: "پارامترهای تولید محتوا نامعتبر است." });
  }

  const { topic, keywords, length, mode, tone, existingContent, category } = parsed.data;
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();

  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      error: "کلید GEMINI_API_KEY تنظیم نشده است. امکان تولید مقاله با هوش مصنوعی در این سرور فعال نیست.",
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    if (mode === "refine" || mode === "continue") {
      const prompt =
        mode === "refine"
          ? `شما ویراستار علمی دندانپزشکی هستید. متن زیر را با لحن ${tone || "علمی و تخصصی"} به فارسی ویرایش و روان کنید و فقط HTML تمیز بازگردانید:\n${existingContent || ""}`
          : `شما نویسنده مقالات تخصصی دندانپزشکی هستید. ادامه متن زیر را با لحن ${tone || "علمی و تخصصی"} به فارسی بنویسید و فقط HTML تمیز ادامه متن را بازگردانید:\n${existingContent || ""}`;
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });
      return res.json({ ok: true, content: sanitizeRichHtml(response.text || "") });
    }

    const prompt = `یک مقاله تخصصی و خواندنی دندانپزشکی به زبان فارسی درباره "${topic || "مراقبت‌های دندانپزشکی"}" بنویس.
دسته‌بندی: ${category || "علمی"}
کلمات کلیدی: ${keywords || "کلینیک دنت فلو، سلامت دهان و دندان"}
طول مقاله: ${length || "متوسط"}
خروجی را فقط به صورت یک JSON با فیلدهای زیر برگردان:
{
  "title": "عنوان مقاله",
  "excerpt": "خلاصه دو خطی مقاله",
  "category": "${category || "علمی"}",
  "readTime": "مطالعه ۵ دقیقه",
  "imageUrl": "/images/service-cosmetic-implant.jpg",
  "content": "<h2>...</h2><p>...</p>"
}`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const parsedJson = JSON.parse(response.text || "{}") as Partial<BlogPostRecord>;
    return res.json({
      ok: true,
      title: parsedJson.title || topic || "مقاله دندانپزشکی",
      excerpt: parsedJson.excerpt || "",
      category: parsedJson.category || category || "علمی",
      readTime: parsedJson.readTime || "مطالعه ۵ دقیقه",
      imageUrl: "/images/service-cosmetic-implant.jpg",
      content: sanitizeRichHtml(parsedJson.content || ""),
    });
  } catch (err) {
    console.error("Gemini article error:", (err as Error).message);
    return res.status(502).json({ ok: false, error: "تولید محتوای هوشمند با خطا مواجه شد." });
  }
});

// --- Admin Email Route ---
app.post("/api/send-email", requirePermission("notifications:write", "bookings:write", "cms:write"), async (req, res) => {
  const schema = z.object({
    to: z.string().trim().email("آدرس ایمیل گیرنده معتبر نیست."),
    subject: z.string().trim().min(2, "موضوع ایمیل الزامی است.").max(200),
    body: z.string().max(15000).optional(),
    text: z.string().max(15000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "مقادیر ایمیل نامعتبر است." });
  }

  const rawBody = parsed.data.body || parsed.data.text || "";
  if (!rawBody.trim()) {
    return res.status(400).json({ ok: false, error: "متن ایمیل نمی‌تواند خالی باشد." });
  }

  const safeHtml = sanitizeRichHtml(rawBody);
  const plainText = safeHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const result = await sendClinicEmail(parsed.data.to, parsed.data.subject, safeHtml, plainText);

  if ("error" in result) {
    return res.status(503).json({ ok: false, error: result.error });
  }
  return res.json({ ok: true, success: true, delivery: result.mode });
});

// --- Patient Portal OTP & Session Routes ---
function hashOtpCode(identifier: string, code: string): string {
  return crypto.createHash("sha256").update(`${identifier.toLowerCase()}:${code}`).digest("hex");
}

app.post("/api/patient/request-otp", otpLimiter, async (req, res) => {
  const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawNationalId = typeof req.body?.nationalId === "string" ? normalizeDigits(req.body.nationalId) : "";

  if (!rawEmail && !rawNationalId) {
    return res.status(400).json({ ok: false, error: "لطفاً ایمیل یا کد ملی ثبت‌شده خود را وارد کنید." });
  }

  const patients = await loadAllPatients();
  const patient = patients.find((p) => {
    if (rawEmail && p.email && p.email.toLowerCase() === rawEmail) return true;
    if (rawNationalId && p.nationalId === rawNationalId) return true;
    return false;
  });

  if (!patient || !patient.email) {
    return res.status(404).json({
      ok: false,
      error: "پرونده‌ای با این مشخصات یا ایمیل معتبر در کلینیک یافت نشد.",
    });
  }

  const identifier = patient.email.toLowerCase();
  const now = Date.now();
  const mode = await ensurePersistenceMode();

  // Enforce 30-second cooldown
  if (mode === "mongodb") {
    const existing = await OtpChallenge.findOne({ identifier }).lean();
    if (existing?.lastSentAt && now - new Date(existing.lastSentAt).getTime() < 30_000) {
      return res.status(429).json({ ok: false, error: "لطفاً ۳۰ ثانیه صبر کرده و مجدداً درخواست کد بدهید." });
    }
  } else {
    const existing = getMemoryStore().otpChallenges.get(identifier);
    if (existing && now - existing.lastSentAt < 30_000) {
      return res.status(429).json({ ok: false, error: "لطفاً ۳۰ ثانیه صبر کرده و مجدداً درخواست کد بدهید." });
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtpCode(identifier, otp);
  const expiresAtMs = now + 10 * 60 * 1000;

  if (mode === "mongodb") {
    await OtpChallenge.findOneAndUpdate(
      { identifier },
      {
        identifier,
        patientId: patient.id,
        email: identifier,
        codeHash,
        attempts: 0,
        expiresAt: new Date(expiresAtMs),
        lastSentAt: new Date(now),
      },
      { upsert: true }
    );
  } else {
    getMemoryStore().otpChallenges.set(identifier, {
      identifier,
      patientId: patient.id,
      email: identifier,
      codeHash,
      attempts: 0,
      expiresAt: expiresAtMs,
      lastSentAt: now,
    });
  }

  const htmlMail = `
    <div dir="rtl" style="font-family:tahoma,sans-serif;line-height:1.8;color:#0f172a">
      <h2>کد ورود به پورتال بیمار کلینیک دنت فلو</h2>
      <p>${escapeHtml(patient.fullName)} عزیز، کد تایید یک‌بارمصرف شما:</p>
      <p style="font-size:24px;font-weight:bold;letter-spacing:6px;color:#0f766e">${otp}</p>
      <p>این کد به مدت ۱۰ دقیقه معتبر است و حداکثر ۵ بار قابل بررسی است.</p>
    </div>
  `;

  const mailResult = await sendClinicEmail(
    patient.email,
    "کد تایید ورود به پورتال بیمار دنت فلو",
    htmlMail,
    `کد ورود شما به پورتال دنت فلو: ${otp} (اعتبار ۱۰ دقیقه)`
  );

  if ("error" in mailResult) {
    return res.status(503).json({ ok: false, error: mailResult.error });
  }

  return res.json({
    ok: true,
    success: true,
    delivery: mailResult.mode,
    ...(mailResult.mode === "preview" ? { devOtpPreview: otp } : {}),
  });
});

app.post("/api/patient/verify-otp", authLimiter, async (req, res) => {
  const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawNationalId = typeof req.body?.nationalId === "string" ? normalizeDigits(req.body.nationalId) : "";
  const rawCode = normalizeDigits(String(req.body?.code || ""));

  if (!rawCode || !/^\d{6}$/.test(rawCode)) {
    return res.status(400).json({ ok: false, error: "کد تایید باید ۶ رقم باشد." });
  }

  const patients = await loadAllPatients();
  const patient = patients.find((p) => {
    if (rawEmail && p.email && p.email.toLowerCase() === rawEmail) return true;
    if (rawNationalId && p.nationalId === rawNationalId) return true;
    return false;
  });

  if (!patient || !patient.email) {
    return res.status(401).json({ ok: false, error: "کد وارد شده نامعتبر یا منقضی شده است." });
  }

  const identifier = patient.email.toLowerCase();
  const mode = await ensurePersistenceMode();
  const now = Date.now();

  let challenge: {
    codeHash: string;
    attempts: number;
    expiresAtMs: number;
  } | null = null;

  if (mode === "mongodb") {
    const doc = await OtpChallenge.findOne({ identifier }).lean();
    if (doc) {
      challenge = {
        codeHash: doc.codeHash || "",
        attempts: doc.attempts || 0,
        expiresAtMs: new Date(doc.expiresAt).getTime(),
      };
    }
  } else {
    const mem = getMemoryStore().otpChallenges.get(identifier);
    if (mem) {
      challenge = {
        codeHash: mem.codeHash,
        attempts: mem.attempts,
        expiresAtMs: mem.expiresAt,
      };
    }
  }

  if (!challenge || challenge.expiresAtMs < now) {
    return res.status(401).json({ ok: false, error: "کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید." });
  }

  if (challenge.attempts >= 5) {
    return res.status(429).json({ ok: false, error: "حداکثر دفعات مجاز بررسی کد تمام شد. لطفاً کد جدید درخواست کنید." });
  }

  const providedHash = hashOtpCode(identifier, rawCode);
  const match = crypto.timingSafeEqual(
    Buffer.from(providedHash, "hex"),
    Buffer.from(challenge.codeHash, "hex")
  );

  if (!match) {
    if (mode === "mongodb") {
      await OtpChallenge.findOneAndUpdate({ identifier }, { $inc: { attempts: 1 } });
    } else {
      const mem = getMemoryStore().otpChallenges.get(identifier);
      if (mem) mem.attempts += 1;
    }
    return res.status(401).json({ ok: false, error: "کد تایید نادرست است." });
  }

  // Consume OTP once verified
  if (mode === "mongodb") {
    await OtpChallenge.deleteOne({ identifier });
  } else {
    getMemoryStore().otpChallenges.delete(identifier);
  }

  const ttl = 24 * 60 * 60;
  const token = signSessionToken(
    {
      sub: patient.id,
      role: "patient",
      patientId: patient.id,
      email: identifier,
    },
    ttl
  );
  setAuthCookie(req, res, PATIENT_COOKIE_NAME, token, ttl);

  const fullPatient = await buildPatientPortalPayload(patient);
  return res.json({ ok: true, success: true, token, patient: fullPatient });
});

app.get("/api/patient/me", requirePatient, async (req: AuthenticatedRequest, res) => {
  const patients = await loadAllPatients();
  const patient = patients.find((p) => p.id === req.auth?.patientId);
  if (!patient) {
    return res.status(404).json({ ok: false, error: "پرونده بیمار یافت نشد." });
  }
  const fullPatient = await buildPatientPortalPayload(patient);
  return res.json({ ok: true, patient: fullPatient });
});

app.post("/api/patient/logout", async (req, res) => {
  const { token } = extractToken(req, PATIENT_COOKIE_NAME);
  if (token) {
    const payload = verifySessionSignature(token);
    if (payload && payload.role === "patient") {
      await revokeToken(payload.jti, payload.exp);
    }
  }
  clearAuthCookie(req, res, PATIENT_COOKIE_NAME);
  res.json({ ok: true });
});

// --- Patient-Clinic Chat Routes ---
app.get("/api/patient/chat/:identifier", requirePatient, async (req: AuthenticatedRequest, res) => {
  const identifier = decodeURIComponent(req.params.identifier || "").trim().toLowerCase();
  const isOwner =
    req.auth?.patientId?.toLowerCase() === identifier ||
    req.auth?.email?.toLowerCase() === identifier;

  if (!isOwner) {
    return res.status(403).json({ ok: false, error: "شما مجاز به مشاهده پیام‌های پرونده دیگر نیستید." });
  }

  const patients = await loadAllPatients();
  const patient = patients.find((p) => p.id === req.auth?.patientId);
  if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

  return res.json({ ok: true, chat: Array.isArray(patient.chat) ? patient.chat : [] });
});

app.post("/api/patient/send-message", requirePatient, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    subject: z.string().trim().max(150).optional().default("پیام از پورتال بیمار"),
    message: z.string().trim().min(1, "متن پیام نمی‌تواند خالی باشد.").max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "پیام نامعتبر است." });
  }

  const patients = await loadAllPatients();
  const patient = patients.find((p) => p.id === req.auth?.patientId);
  if (!patient) return res.status(404).json({ ok: false, error: "پرونده بیمار یافت نشد." });

  const { date, time } = getPersianDateAndTime();
  const newMessage: PatientChatMessage = {
    id: `C-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    sender: "patient",
    subject: parsed.data.subject,
    text: parsed.data.message,
    date,
    time,
    read: false,
  };

  const nextChat = [...(patient.chat || []), newMessage];
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Patient.findOneAndUpdate({ id: patient.id }, { $set: { chat: nextChat } });
  } else {
    const idx = getMemoryStore().patients.findIndex((p) => p.id === patient.id);
    if (idx !== -1) {
      getMemoryStore().patients[idx].chat = nextChat;
    }
  }

  return res.status(201).json({ ok: true, success: true, newMessage, message: newMessage });
});

app.post("/api/patient/submit-review", requirePatient, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    treatment: z.string().trim().min(2, "نوع درمان را مشخص کنید.").max(120),
    rating: z.coerce.number().int().min(1).max(5).default(5),
    comment: z.string().trim().min(5, "متن دیدگاه بسیار کوتاه است.").max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات دیدگاه نامعتبر است." });
  }

  const patients = await loadAllPatients();
  const patient = patients.find((p) => p.id === req.auth?.patientId);
  if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

  const created: TestimonialRecord = {
    id: Date.now(),
    name: patient.fullName,
    treatment: parsed.data.treatment,
    rating: parsed.data.rating,
    comment: parsed.data.comment,
    avatarUrl: "/images/avatar-default.svg",
    status: "pending",
    patientId: patient.id,
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new Testimonial(created).save();
  } else {
    getMemoryStore().testimonials.unshift(created);
  }

  return res.status(201).json({ ok: true, success: true, testimonial: created });
});

app.post("/api/admin/send-chat", requirePermission("bookings:write", "clinical:write", "patients:write"), async (req, res) => {
  const schema = z.object({
    patientId: z.string().trim().optional(),
    email: z.string().trim().optional(),
    message: z.string().trim().min(1, "متن پاسخ نمی‌تواند خالی باشد.").max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "پیام نامعتبر است." });
  }

  const patients = await loadAllPatients();
  const patient = patients.find(
    (p) =>
      (parsed.data.patientId && p.id === parsed.data.patientId) ||
      (parsed.data.email && p.email && p.email.toLowerCase() === parsed.data.email.toLowerCase())
  );

  if (!patient) {
    return res.status(404).json({ ok: false, error: "بیمار مورد نظر یافت نشد." });
  }

  const { date, time } = getPersianDateAndTime();
  const newMessage: PatientChatMessage = {
    id: `C-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    sender: "clinic",
    text: parsed.data.message,
    date,
    time,
    read: true,
  };

  const nextChat = [...(patient.chat || []).map((m) => ({ ...m, read: true })), newMessage];
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Patient.findOneAndUpdate({ id: patient.id }, { $set: { chat: nextChat } });
  } else {
    const idx = getMemoryStore().patients.findIndex((p) => p.id === patient.id);
    if (idx !== -1) {
      getMemoryStore().patients[idx].chat = nextChat;
    }
  }

  return res.status(201).json({ ok: true, success: true, newMessage, message: newMessage });
});

app.post("/api/admin/mark-chat-read", requirePermission("bookings:write", "clinical:write", "patients:write"), async (req, res) => {
  const { patientId, email } = req.body || {};
  const patients = await loadAllPatients();
  const patient = patients.find(
    (p) =>
      (patientId && p.id === patientId) ||
      (email && p.email && p.email.toLowerCase() === String(email).toLowerCase())
  );
  if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

  const nextChat = (patient.chat || []).map((m) => ({ ...m, read: true }));
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Patient.findOneAndUpdate({ id: patient.id }, { $set: { chat: nextChat } });
  } else {
    const idx = getMemoryStore().patients.findIndex((p) => p.id === patient.id);
    if (idx !== -1) getMemoryStore().patients[idx].chat = nextChat;
  }

  return res.json({ ok: true, success: true });
});

// --- Patient Portal Phase 2 Self-Service Endpoints ---
app.post("/api/patient/bookings/:id/request-change", requirePatient, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const schema = z.object({
    action: z.enum(["cancel", "reschedule"]),
    requestedDate: z.string().trim().optional(),
    requestedSlot: z.enum(["morning", "afternoon"]).optional(),
    reason: z.string().trim().min(2).max(400),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "درخواست تغییر نوبت نامعتبر است." });

  const [patients, bookings] = await Promise.all([loadAllPatients(), loadAllBookings()]);
  const patient = patients.find((p) => p.id === req.auth?.patientId);
  const booking = bookings.find((b) => b.id === id);
  if (!patient || !booking) return res.status(404).json({ ok: false, error: "نوبت یافت نشد." });

  const ownsBooking =
    booking.phone === patient.phone ||
    (patient.email && booking.email && booking.email.toLowerCase() === patient.email.toLowerCase());
  if (!ownsBooking) {
    return res.status(403).json({ ok: false, error: "این نوبت متعلق به پرونده شما نیست." });
  }

  const updates: Partial<BookingRecord> =
    parsed.data.action === "cancel"
      ? {
          status: "cancelled",
          lifecycleStatus: "cancelled",
          rescheduleReason: parsed.data.reason,
        }
      : {
          lifecycleStatus: "rescheduled",
          rescheduleRequestedDate: parsed.data.requestedDate,
          rescheduleRequestedSlot: parsed.data.requestedSlot,
          rescheduleReason: parsed.data.reason,
        };

  if (parsed.data.action === "cancel" && booking.status !== "cancelled") {
    await releaseSlotAtomic(`${booking.date}:${booking.timeSlot}`);
  }

  const mode = await ensurePersistenceMode();
  let updated: BookingRecord | null = null;
  if (mode === "mongodb") {
    updated = (await Booking.findOneAndUpdate({ id }, { $set: updates }, { new: true, projection: { _id: 0, __v: 0 } }).lean()) as unknown as BookingRecord | null;
  } else {
    const idx = getMemoryStore().bookings.findIndex((b) => b.id === id);
    if (idx !== -1) {
      getMemoryStore().bookings[idx] = { ...getMemoryStore().bookings[idx], ...updates };
      updated = getMemoryStore().bookings[idx];
    }
  }
  return res.json({ ok: true, booking: updated });
});

app.post("/api/patient/treatment-plans/:id/approve", requirePatient, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const plans = await loadAllTreatmentPlans();
  const plan = plans.find((p) => p.id === id);
  if (!plan) return res.status(404).json({ ok: false, error: "طرح درمان یافت نشد." });
  if (plan.patientId !== req.auth?.patientId) {
    return res.status(403).json({ ok: false, error: "این طرح درمان متعلق به شما نیست." });
  }

  const now = new Date().toISOString().slice(0, 10);
  const mode = await ensurePersistenceMode();
  let updated = plan;
  if (mode === "mongodb") {
    updated = (await TreatmentPlan.findOneAndUpdate(
      { id },
      { $set: { status: "approved", patientApprovedAt: now, updatedAt: new Date().toISOString() } },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as typeof plan;
  } else {
    const idx = getMemoryStore().treatmentPlans.findIndex((p) => p.id === id);
    if (idx !== -1) {
      getMemoryStore().treatmentPlans[idx] = {
        ...getMemoryStore().treatmentPlans[idx],
        status: "approved",
        patientApprovedAt: now,
        updatedAt: new Date().toISOString(),
      };
      updated = getMemoryStore().treatmentPlans[idx];
    }
  }
  return res.json({ ok: true, plan: updated });
});

app.post("/api/patient/consents/:id/confirm", requirePatient, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const docs = await loadAllConsentDocuments();
  const doc = docs.find((d) => d.id === id);
  if (!doc) return res.status(404).json({ ok: false, error: "فرم رضایت‌نامه یافت نشد." });
  if (doc.patientId !== req.auth?.patientId) {
    return res.status(403).json({ ok: false, error: "دسترسی غیرمجاز." });
  }

  const now = new Date().toISOString().slice(0, 10);
  const mode = await ensurePersistenceMode();
  let updated = doc;
  if (mode === "mongodb") {
    updated = (await ConsentDocument.findOneAndUpdate(
      { id },
      { $set: { acknowledgedByPatient: true, acknowledgedAt: now, confirmationMethod: "clinic_portal_confirmation" } },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as typeof doc;
  } else {
    const idx = getMemoryStore().consentDocuments.findIndex((d) => d.id === id);
    if (idx !== -1) {
      getMemoryStore().consentDocuments[idx] = {
        ...getMemoryStore().consentDocuments[idx],
        acknowledgedByPatient: true,
        acknowledgedAt: now,
        confirmationMethod: "clinic_portal_confirmation",
      };
      updated = getMemoryStore().consentDocuments[idx];
    }
  }
  return res.json({ ok: true, document: updated });
});

app.put("/api/patient/privacy-preferences", requirePatient, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    allowSmsReminders: z.boolean(),
    allowEmailReminders: z.boolean(),
    allowWhatsappReminders: z.boolean(),
    allowMarketingNews: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "تنظیمات حریم خصوصی نامعتبر است." });

  const prefs = { ...parsed.data, updatedAt: new Date().toISOString() };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Patient.findOneAndUpdate({ id: req.auth?.patientId }, { $set: { privacyPreferences: prefs } });
  } else {
    const idx = getMemoryStore().patients.findIndex((p) => p.id === req.auth?.patientId);
    if (idx !== -1) getMemoryStore().patients[idx].privacyPreferences = prefs;
  }
  return res.json({ ok: true, privacyPreferences: prefs });
});

// Mount Phase 2 modular routers
app.use("/api", operationsRouter);
app.use("/api", clinicalRouter);
app.use("/api", financeRouter);
app.use("/api", publicCmsRouter);

// Unknown API routes return clean JSON 404
app.use("/api", (_req, res) => {
  res.status(404).json({ ok: false, error: "مسیر API مورد نظر یافت نشد." });
});

// Error Handler (Never leaks stack traces; explicitly maps 503 on DB outage)
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof DatabaseUnavailableError) {
    return res.status(503).json({ ok: false, error: err.message });
  }
  const e = err as { name?: string; message?: string };
  if (
    e?.name === "MongooseError" ||
    e?.name === "MongoNetworkError" ||
    e?.message?.includes("buffering timed out")
  ) {
    console.error("Database failure:", e.message);
    return res.status(503).json({ ok: false, error: "ارتباط با پایگاه داده برقرار نیست." });
  }
  console.error("Unhandled server error:", e?.message || err);
  if (req.path.startsWith("/api/")) {
    return res.status(500).json({ ok: false, error: "خطای داخلی سرور رخ داد." });
  }
  return next(err);
});

// Vite Dev Middleware or Static Production Build (skipped during test runner & Vercel)
if (!isTestEnv) {
  if (process.env.NODE_ENV !== "production") {
    createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    }).then((vite) => {
      app.use(vite.middlewares);
      if (process.env.VERCEL !== "1") {
        app.listen(PORT, "0.0.0.0", () => {
          console.log(`DentFlow server running on http://localhost:${PORT}`);
        });
      }
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    if (process.env.VERCEL !== "1") {
      app.listen(PORT, "0.0.0.0", () => {
        console.log(`DentFlow server running on port ${PORT}`);
      });
    }
  }
}

export default app;
