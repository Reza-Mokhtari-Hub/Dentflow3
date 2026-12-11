import crypto from "node:crypto";
import express, { Router } from "express";
import { z } from "zod";
import {
  aiSettingsSchema,
  createStaffUserSchema,
  siteSettingsSchema,
  updateStaffUserSchema
} from "../../../src/schemas";
import type { BackupPayload } from "../../../src/types";
import { hashPassword, requireStaff, type AuthenticatedRequest } from "../../middleware/auth";
import { AppError, asyncHandler } from "../../middleware/errors";
import { validateBody } from "../../middleware/validate";
import { sanitizeHtmlContent } from "../../services/sanitize";
import { connectDB, getDbInfo } from "../../db";
import {
  createStaffUser,
  deleteStaffUser,
  exportFullBackup,
  generateId,
  getAiSettings,
  getDatabaseCounts,
  getSiteSettings,
  importFullBackup,
  listActivityLogs,
  listStaffUsers,
  logActivity,
  repairAndCleanDatabase,
  resetSeedCache,
  saveAiSettings,
  saveImageAsset,
  saveSiteSettings,
  updateStaffUser
} from "../../store";

export const adminSettingsRouter = Router();

adminSettingsRouter.get(
  "/database",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    const info = getDbInfo();
    const counts = await getDatabaseCounts();
    res.json({
      data: {
        info,
        counts
      }
    });
  })
);

adminSettingsRouter.post(
  "/database/reconnect",
  requireStaff(["admin"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    resetSeedCache();
    await connectDB(true);
    const info = getDbInfo();
    const counts = await getDatabaseCounts();

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "RECONNECT_DATABASE",
      entity: "database",
      details: `mode=${info.mode}, connected=${info.connected}`
    });

    res.json({
      data: {
        info,
        counts
      }
    });
  })
);

adminSettingsRouter.post(
  "/database/repair",
  requireStaff(["admin"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const report = await repairAndCleanDatabase();
    const info = getDbInfo();
    const counts = await getDatabaseCounts();

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "REPAIR_DATABASE",
      entity: "database",
      details: `dedup=${report.removedDuplicates}, images=${report.repairedImages}, refs=${report.repairedReferences}`
    });

    res.json({
      data: {
        report,
        info,
        counts
      }
    });
  })
);

const ALLOWED_IMAGE_MIME = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"]
]);

function detectImageSignature(buffer: Buffer, claimedMime: string): boolean {
  if (claimedMime === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (claimedMime === "image/png") {
    return buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (claimedMime === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

const uploadBodySchema = z.object({
  dataUrl: z.string().min(20).max(7_500_000)
});

adminSettingsRouter.post(
  "/upload",
  express.json({ limit: "8mb" }),
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(uploadBodySchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { dataUrl } = req.body as { dataUrl: string };
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      throw new AppError(422, "INVALID_IMAGE_FORMAT", "فقط فرمت‌های JPEG، PNG و WebP مجاز هستند.");
    }

    const mimeType = match[1];
    const ext = ALLOWED_IMAGE_MIME.get(mimeType);
    const buffer = Buffer.from(match[2], "base64");

    if (!ext || buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      throw new AppError(413, "IMAGE_TOO_LARGE", "حداکثر حجم مجاز تصویر ۵ مگابایت است.");
    }

    if (!detectImageSignature(buffer, mimeType)) {
      throw new AppError(422, "INVALID_IMAGE_BYTES", "محتوای فایل با فرمت تصویر مطابقت ندارد.");
    }

    const randomName = `${crypto.randomUUID()}.${ext}`;
    await saveImageAsset({
      fileName: randomName,
      mimeType,
      data: buffer,
      size: buffer.length
    });

    res.status(201).json({
      data: {
        url: `/uploads/${randomName}`,
        fileName: randomName,
        size: buffer.length
      }
    });
  })
);

adminSettingsRouter.get(
  "/site",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await getSiteSettings() });
  })
);

adminSettingsRouter.put(
  "/site",
  requireStaff(["admin"]),
  validateBody(siteSettingsSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = req.body as ReturnType<typeof siteSettingsSchema.parse>;
    const sanitized = {
      ...input,
      legalPages: {
        privacyHtml: sanitizeHtmlContent(input.legalPages.privacyHtml),
        termsHtml: sanitizeHtmlContent(input.legalPages.termsHtml)
      }
    };
    const saved = await saveSiteSettings(sanitized);

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "UPDATE_SITE_SETTINGS",
      entity: "settings"
    });

    res.json({ data: saved });
  })
);

adminSettingsRouter.get(
  "/ai",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await getAiSettings() });
  })
);

adminSettingsRouter.put(
  "/ai",
  requireStaff(["admin"]),
  validateBody(aiSettingsSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = req.body as ReturnType<typeof aiSettingsSchema.parse>;
    const saved = await saveAiSettings(input);

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "UPDATE_AI_SETTINGS",
      entity: "ai_settings"
    });

    res.json({ data: saved });
  })
);

adminSettingsRouter.get(
  "/users",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listStaffUsers() });
  })
);

adminSettingsRouter.post(
  "/users",
  requireStaff(["admin"]),
  validateBody(createStaffUserSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = req.body as ReturnType<typeof createStaffUserSchema.parse>;
    const passwordHash = await hashPassword(input.password);
    const created = await createStaffUser({
      id: generateId("staff"),
      username: input.username.toLowerCase(),
      passwordHash,
      fullName: input.fullName,
      role: input.role,
      doctorId: input.doctorId,
      active: input.active,
      mustChangePassword: true
    });

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "CREATE_STAFF_USER",
      entity: "staff_user",
      entityId: created.id,
      details: `${created.username} (${created.role})`
    });

    res.status(201).json({ data: created });
  })
);

adminSettingsRouter.put(
  "/users/:id",
  requireStaff(["admin"]),
  validateBody(updateStaffUserSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const input = req.body as ReturnType<typeof updateStaffUserSchema.parse>;
    const patch: Record<string, unknown> = {};
    if (input.fullName !== undefined) patch.fullName = input.fullName;
    if (input.role !== undefined) patch.role = input.role;
    if (input.doctorId !== undefined) patch.doctorId = input.doctorId;
    if (input.active !== undefined) patch.active = input.active;
    if (input.resetPassword) {
      patch.passwordHash = await hashPassword(input.resetPassword);
      patch.mustChangePassword = true;
    }

    const updated = await updateStaffUser(id, patch);
    if (!updated) throw new AppError(404, "USER_NOT_FOUND", "کاربر یافت نشد.");

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "UPDATE_STAFF_USER",
      entity: "staff_user",
      entityId: id
    });

    res.json({ data: updated });
  })
);

adminSettingsRouter.delete(
  "/users/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    if (id === req.staffUser?.sub) {
      throw new AppError(400, "CANNOT_DELETE_SELF", "امکان حذف حساب کاربری فعال خودتان وجود ندارد.");
    }
    const ok = await deleteStaffUser(id);
    if (!ok) throw new AppError(404, "USER_NOT_FOUND", "کاربر یافت نشد.");

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "DELETE_STAFF_USER",
      entity: "staff_user",
      entityId: id
    });

    res.json({ data: { deleted: true } });
  })
);

adminSettingsRouter.get(
  "/activity-logs",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    res.json({ data: await listActivityLogs(100) });
  })
);

adminSettingsRouter.get(
  "/backup/export",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    const backup = await exportFullBackup();
    res.json({ data: backup });
  })
);

const recordSchema = z.record(z.string(), z.unknown());

const backupImportSchema = z.object({
  version: z.string(),
  services: z.array(recordSchema),
  doctors: z.array(recordSchema),
  bookings: z.array(recordSchema),
  patients: z.array(recordSchema),
  transactions: z.array(recordSchema),
  invoices: z.array(recordSchema),
  articles: z.array(recordSchema),
  gallery: z.array(recordSchema),
  testimonials: z.array(recordSchema),
  faqs: z.array(recordSchema),
  messages: z.array(recordSchema),
  siteSettings: siteSettingsSchema,
  aiSettings: aiSettingsSchema,
  scheduleSettings: recordSchema
});

adminSettingsRouter.post(
  "/backup/import",
  express.json({ limit: "10mb" }),
  requireStaff(["admin"]),
  validateBody(backupImportSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const payload = req.body as BackupPayload;
    await importFullBackup(payload);

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "IMPORT_BACKUP",
      entity: "backup"
    });

    res.json({ data: { imported: true } });
  })
);
