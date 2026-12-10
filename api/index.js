// server/app.ts
import cookieParser from "cookie-parser";
import cors from "cors";
import express2 from "express";
import helmet from "helmet";

// server/db.ts
import mongoose from "mongoose";
mongoose.set("bufferCommands", false);
var globalForMongoose = globalThis;
var cache = globalForMongoose.__dentflowMongooseCache ?? {
  conn: null,
  promise: null,
  lastAttemptAt: 0
};
globalForMongoose.__dentflowMongooseCache = cache;
function isDbConnected() {
  return mongoose.connection.readyState === 1;
}
function isUsingMemoryFallback() {
  return !isDbConnected();
}
function getDbInfo() {
  const ready = mongoose.connection.readyState;
  const isConn = ready === 1;
  return {
    connected: isConn,
    mode: isConn ? "mongodb" : "memory",
    host: isConn ? mongoose.connection.host : void 0,
    dbName: isConn ? mongoose.connection.name : void 0,
    readyState: ready
  };
}
async function connectDB(forceRetry = false) {
  if (isDbConnected()) return true;
  const uri = process.env.MONGODB_URI?.trim();
  const isProdVercel = process.env.NODE_ENV === "production" && process.env.VERCEL === "1";
  if (!uri) {
    if (isProdVercel) {
      console.warn("[DentFlow] MONGODB_URI is not set in environment variables. Running in-memory mode.");
    }
    return false;
  }
  if (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
    console.warn("[DentFlow] Invalid MONGODB_URI scheme. Must start with mongodb:// or mongodb+srv://");
    return false;
  }
  const now = Date.now();
  if (!forceRetry && cache.lastAttemptAt && now - cache.lastAttemptAt < 3e3 && !cache.promise) {
    return false;
  }
  cache.lastAttemptAt = now;
  try {
    if (!cache.promise) {
      cache.promise = mongoose.connect(uri, {
        maxPoolSize: 10,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 1e4,
        socketTimeoutMS: 45e3,
        family: 4
        // Prefer IPv4 for cloud serverless stability
      });
    }
    cache.conn = await cache.promise;
    console.log(`[DentFlow] MongoDB connected successfully to database: "${mongoose.connection.name}" on host: "${mongoose.connection.host}"`);
    return isDbConnected();
  } catch (err) {
    cache.promise = null;
    cache.conn = null;
    console.warn("[DentFlow] MongoDB connection attempt failed; falling back to memory mode:", err.message);
    return false;
  }
}

// server/middleware/errors.ts
var AppError = class extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "AppError";
  }
};
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message
      }
    });
    return;
  }
  if (err && typeof err === "object") {
    const maybeErr = err;
    if (maybeErr.code === 11e3) {
      res.status(409).json({
        error: {
          code: "DUPLICATE_ENTRY",
          message: "\u0627\u06CC\u0646 \u0645\u0648\u0631\u062F \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A (\u062A\u06A9\u0631\u0627\u0631\u06CC)."
        }
      });
      return;
    }
    if (maybeErr.type === "entity.too.large") {
      res.status(413).json({
        error: {
          code: "PAYLOAD_TOO_LARGE",
          message: "\u062D\u062C\u0645 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0627\u0631\u0633\u0627\u0644\u06CC \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A."
        }
      });
      return;
    }
    if (maybeErr.name === "MongooseError" || maybeErr.name === "MongoNetworkError" || maybeErr.message?.includes("buffering timed out")) {
      res.status(503).json({
        error: {
          code: "DATABASE_UNAVAILABLE",
          message: "\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u067E\u0627\u06CC\u06AF\u0627\u0647 \u062F\u0627\u062F\u0647 \u0645\u0648\u0642\u062A\u0627\u064B \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A."
        }
      });
      return;
    }
  }
  console.error(`[DentFlow Error] ${req.method} ${req.path}:`, err);
  if (req.path.startsWith("/api/")) {
    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "\u062E\u0637\u0627\u06CC \u063A\u06CC\u0631\u0645\u0646\u062A\u0638\u0631\u0647\u200C\u0627\u06CC \u062F\u0631 \u0633\u0631\u0648\u0631 \u0631\u062E \u062F\u0627\u062F. \u0644\u0637\u0641\u0627\u064B \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
      }
    });
    return;
  }
  next(err);
}

// server/middleware/rateLimit.ts
import { rateLimit } from "express-rate-limit";
function createLimiter(windowMs, max, message) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message
        }
      });
    }
  });
}
var apiLimiter = createLimiter(
  15 * 60 * 1e3,
  300,
  "\u062A\u0639\u062F\u0627\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A\u200C\u0647\u0627 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u062F\u0642\u0627\u06CC\u0642\u06CC \u062F\u06CC\u06AF\u0631 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
);
var loginLimiter = createLimiter(
  15 * 60 * 1e3,
  10,
  "\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0648\u0631\u0648\u062F \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F."
);
var otpLimiter = createLimiter(
  10 * 60 * 1e3,
  5,
  "\u062F\u0631\u062E\u0648\u0627\u0633\u062A\u200C\u0647\u0627\u06CC \u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06F1\u06F0 \u062F\u0642\u06CC\u0642\u0647 \u062F\u06CC\u06AF\u0631 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
);
var bookingLimiter = createLimiter(
  15 * 60 * 1e3,
  15,
  "\u062A\u0639\u062F\u0627\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A\u200C\u0647\u0627\u06CC \u0631\u0632\u0631\u0648 \u0646\u0648\u0628\u062A \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06A9\u0645\u06CC \u0628\u0639\u062F \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
);
var contactLimiter = createLimiter(
  15 * 60 * 1e3,
  10,
  "\u067E\u06CC\u0627\u0645\u200C\u0647\u0627\u06CC \u0627\u0631\u0633\u0627\u0644\u06CC \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06A9\u0645\u06CC \u0628\u0639\u062F \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
);
var chatLimiter = createLimiter(
  10 * 60 * 1e3,
  30,
  "\u062A\u0639\u062F\u0627\u062F \u067E\u06CC\u0627\u0645\u200C\u0647\u0627 \u0628\u0647 \u062F\u0633\u062A\u06CC\u0627\u0631 \u0647\u0648\u0634\u0645\u0646\u062F \u062F\u0631 \u0627\u06CC\u0646 \u0628\u0627\u0632\u0647 \u0628\u0647 \u0633\u0642\u0641 \u0645\u062C\u0627\u0632 \u0631\u0633\u06CC\u062F. \u0644\u0637\u0641\u0627\u064B \u062F\u0642\u0627\u06CC\u0642\u06CC \u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F."
);

// server/routes/admin/bookings.ts
import { Router } from "express";

// src/schemas.ts
import { z } from "zod";

// src/lib/format.ts
var PERSIAN_DIGITS = ["\u06F0", "\u06F1", "\u06F2", "\u06F3", "\u06F4", "\u06F5", "\u06F6", "\u06F7", "\u06F8", "\u06F9"];
var ARABIC_DIGITS = ["\u0660", "\u0661", "\u0662", "\u0663", "\u0664", "\u0665", "\u0666", "\u0667", "\u0668", "\u0669"];
function toPersianDigits(value) {
  return String(value).replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}
function toEnglishDigits(value) {
  let result = value;
  for (let i = 0; i < 10; i++) {
    result = result.replaceAll(PERSIAN_DIGITS[i], String(i)).replaceAll(ARABIC_DIGITS[i], String(i));
  }
  return result;
}
function formatNumberFa(value) {
  return new Intl.NumberFormat("fa-IR").format(Math.round(value));
}
function formatToman(amount) {
  return `${formatNumberFa(amount)} \u062A\u0648\u0645\u0627\u0646`;
}
var IRAN_PHONE_REGEX = /^09\d{9}$/;
function normalizeIranianPhone(raw) {
  const digits = toEnglishDigits(raw).replace(/[\s\-()+]/g, "");
  if (digits.startsWith("0098") && digits.length === 14) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith("98") && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith("9") && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}
function isValidIranianPhone(raw) {
  return IRAN_PHONE_REGEX.test(normalizeIranianPhone(raw));
}
function isValidIranianNationalId(raw) {
  const code = toEnglishDigits(raw).trim();
  if (!/^\d{10}$/.test(code)) return false;
  if (/^(\d)\1{9}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(code[i]) * (10 - i);
  }
  const remainder = sum % 11;
  const checkDigit = Number(code[9]);
  return remainder < 2 ? checkDigit === remainder : checkDigit === 11 - remainder;
}

// src/schemas.ts
var phoneSchema = z.string().trim().transform((v) => normalizeIranianPhone(v)).refine((v) => isValidIranianPhone(v), {
  message: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A (\u0645\u062B\u0627\u0644: \u06F0\u06F9\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9)."
});
var optionalNationalIdSchema = z.string().trim().optional().transform((v) => v === "" ? void 0 : v).refine((v) => v === void 0 || isValidIranianNationalId(v), {
  message: "\u06A9\u062F \u0645\u0644\u06CC \u06F1\u06F0 \u0631\u0642\u0645\u06CC \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A."
});
var requiredNationalIdSchema = z.string().trim().refine((v) => isValidIranianNationalId(v), {
  message: "\u06A9\u062F \u0645\u0644\u06CC \u06F1\u06F0 \u0631\u0642\u0645\u06CC \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A."
});
var optionalEmailSchema = z.string().trim().optional().transform((v) => v === "" ? void 0 : v).refine((v) => v === void 0 || z.string().email().safeParse(v).success, {
  message: "\u0646\u0634\u0627\u0646\u06CC \u0627\u06CC\u0645\u06CC\u0644 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A."
});
var isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "\u0641\u0631\u0645\u062A \u062A\u0627\u0631\u06CC\u062E \u0628\u0627\u06CC\u062F YYYY-MM-DD \u0628\u0627\u0634\u062F.");
var timeSlotSchema = z.string().regex(/^\d{2}:\d{2}$/, "\u0641\u0631\u0645\u062A \u0633\u0627\u0639\u062A \u0628\u0627\u06CC\u062F HH:mm \u0628\u0627\u0634\u062F.");
var loginSchema = z.object({
  username: z.string().trim().min(2, "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(64),
  password: z.string().min(1, "\u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(128)
});
var changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "\u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u0641\u0639\u0644\u06CC \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A."),
  newPassword: z.string().min(8, "\u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u062C\u062F\u06CC\u062F \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F.").max(128).regex(/[A-Za-z]/, "\u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u0634\u0627\u0645\u0644 \u062D\u0631\u0648\u0641 \u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC \u0628\u0627\u0634\u062F.").regex(/[0-9]/, "\u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u0634\u0627\u0645\u0644 \u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u0639\u062F\u062F \u0628\u0627\u0634\u062F.")
});
var createStaffUserSchema = z.object({
  username: z.string().trim().min(3, "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u062D\u062F\u0627\u0642\u0644 \u06F3 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631").max(50),
  password: z.string().min(8, "\u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631").max(128),
  fullName: z.string().trim().min(2, "\u0646\u0627\u0645 \u0648 \u0646\u0627\u0645 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(100),
  role: z.enum(["admin", "doctor", "receptionist"]),
  doctorId: z.string().trim().optional(),
  active: z.boolean().default(true)
});
var updateStaffUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  role: z.enum(["admin", "doctor", "receptionist"]).optional(),
  doctorId: z.string().trim().optional(),
  active: z.boolean().optional(),
  resetPassword: z.string().min(8).max(128).optional()
});
var bookingCreateSchema = z.object({
  serviceId: z.string().trim().min(1, "\u0627\u0646\u062A\u062E\u0627\u0628 \u062E\u062F\u0645\u062A \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A."),
  doctorId: z.string().trim().min(1, "\u0627\u0646\u062A\u062E\u0627\u0628 \u067E\u0632\u0634\u06A9 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A."),
  dateIso: isoDateSchema,
  timeSlot: timeSlotSchema,
  fullName: z.string().trim().min(2, "\u0646\u0627\u0645 \u0648 \u0646\u0627\u0645 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(100),
  phone: phoneSchema,
  nationalId: optionalNationalIdSchema,
  email: optionalEmailSchema,
  isFirstVisit: z.boolean().default(true),
  notes: z.string().trim().max(1e3).optional(),
  consentAccepted: z.literal(true, {
    message: "\u067E\u0630\u06CC\u0631\u0634 \u0642\u0648\u0627\u0646\u06CC\u0646 \u062D\u0631\u06CC\u0645 \u062E\u0635\u0648\u0635\u06CC \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A."
  })
});
var bookingTrackSchema = z.object({
  trackingCode: z.string().trim().regex(/^DF-\d{6}$/i, "\u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0628\u0627\u06CC\u062F \u0628\u0647 \u0634\u06A9\u0644 DF-123456 \u0628\u0627\u0634\u062F."),
  phone: phoneSchema
});
var bookingCancelSchema = z.object({
  trackingCode: z.string().trim().regex(/^DF-\d{6}$/i, "\u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A."),
  phone: phoneSchema
});
var bookingAdminCreateSchema = z.object({
  serviceId: z.string().trim().min(1),
  doctorId: z.string().trim().min(1),
  dateIso: isoDateSchema,
  timeSlot: timeSlotSchema,
  fullName: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  nationalId: optionalNationalIdSchema,
  email: optionalEmailSchema,
  isFirstVisit: z.boolean().default(false),
  notes: z.string().trim().max(1e3).optional(),
  status: z.enum(["pending", "approved", "cancelled", "completed", "no_show"]).default("approved"),
  adminNote: z.string().trim().max(1e3).optional()
});
var bookingAdminUpdateSchema = z.object({
  status: z.enum(["pending", "approved", "cancelled", "completed", "no_show"]).optional(),
  dateIso: isoDateSchema.optional(),
  timeSlot: timeSlotSchema.optional(),
  doctorId: z.string().trim().min(1).optional(),
  adminNote: z.string().trim().max(1e3).optional(),
  notes: z.string().trim().max(1e3).optional()
});
var bookingNotificationSchema = z.object({
  channel: z.enum(["sms", "email", "both"]),
  templateKey: z.enum(["bookingConfirmed", "bookingReminder", "bookingCancelled", "custom"]),
  customMessage: z.string().trim().max(1e3).optional()
});
var contactMessageSchema = z.object({
  name: z.string().trim().min(2, "\u0646\u0627\u0645 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(100),
  phone: phoneSchema,
  email: optionalEmailSchema,
  subject: z.string().trim().min(2, "\u0645\u0648\u0636\u0648\u0639 \u067E\u06CC\u0627\u0645 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(150),
  message: z.string().trim().min(10, "\u0645\u062A\u0646 \u067E\u06CC\u0627\u0645 \u062D\u062F\u0627\u0642\u0644 \u0628\u0627\u06CC\u062F \u06F1\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F.").max(2e3)
});
var contactAdminUpdateSchema = z.object({
  status: z.enum(["unread", "read", "archived"]).optional(),
  adminReply: z.string().trim().max(2e3).optional(),
  sendEmail: z.boolean().optional()
});
var testimonialCreateSchema = z.object({
  name: z.string().trim().min(2, "\u0646\u0627\u0645 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(80),
  treatment: z.string().trim().min(2, "\u0646\u0648\u0639 \u062F\u0631\u0645\u0627\u0646 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "\u0645\u062A\u0646 \u062F\u06CC\u062F\u06AF\u0627\u0647 \u062D\u062F\u0627\u0642\u0644 \u0628\u0627\u06CC\u062F \u06F1\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F.").max(1e3)
});
var testimonialAdminUpdateSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  showOnHome: z.boolean().optional(),
  comment: z.string().trim().min(5).max(1e3).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  treatment: z.string().trim().min(2).max(100).optional()
});
var chatRequestSchema = z.object({
  message: z.string().trim().min(1, "\u067E\u06CC\u0627\u0645 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062E\u0627\u0644\u06CC \u0628\u0627\u0634\u062F.").max(800, "\u067E\u06CC\u0627\u0645 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0637\u0648\u0644\u0627\u0646\u06CC \u0627\u0633\u062A."),
  history: z.array(
    z.object({
      role: z.enum(["user", "model"]),
      text: z.string().trim().min(1).max(2e3)
    })
  ).max(20).default([])
});
var patientRequestOtpSchema = z.object({
  identifier: z.string().trim().min(10, "\u06A9\u062F \u0645\u0644\u06CC \u06CC\u0627 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0645\u0639\u062A\u0628\u0631 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.").max(20).refine(
    (v) => isValidIranianNationalId(v) || isValidIranianPhone(v),
    "\u0644\u0637\u0641\u0627\u064B \u06A9\u062F \u0645\u0644\u06CC \u06F1\u06F0 \u0631\u0642\u0645\u06CC \u06CC\u0627 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0645\u0639\u062A\u0628\u0631 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F."
  )
});
var patientVerifyOtpSchema = z.object({
  identifier: z.string().trim().min(10).max(20),
  code: z.string().trim().regex(/^\d{6}$/, "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0628\u0627\u06CC\u062F \u06F6 \u0631\u0642\u0645 \u0628\u0627\u0634\u062F.")
});
var patientProfileUpdateSchema = z.object({
  email: optionalEmailSchema,
  phone: phoneSchema.optional()
});
var patientChatMessageSchema = z.object({
  text: z.string().trim().min(1, "\u0645\u062A\u0646 \u067E\u06CC\u0627\u0645 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(1500)
});
var patientReviewSchema = z.object({
  bookingId: z.string().trim().min(1, "\u0627\u0646\u062A\u062E\u0627\u0628 \u0646\u0648\u0628\u062A \u0627\u0646\u062C\u0627\u0645\u200C\u0634\u062F\u0647 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A."),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "\u0645\u062A\u0646 \u0646\u0638\u0631 \u062D\u062F\u0627\u0642\u0644 \u06F1\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F.").max(1e3)
});
var toothStatusEnum = z.enum([
  "healthy",
  "decayed",
  "filled",
  "root_canal",
  "crown",
  "implant",
  "missing",
  "extract_needed"
]);
var toothRecordSchema = z.object({
  status: toothStatusEnum,
  surfaces: z.object({
    M: toothStatusEnum.optional(),
    O: toothStatusEnum.optional(),
    D: toothStatusEnum.optional(),
    B: toothStatusEnum.optional(),
    L: toothStatusEnum.optional()
  }).optional(),
  note: z.string().trim().max(300).optional(),
  updatedAt: z.string().optional()
});
var patientCreateSchema = z.object({
  fullName: z.string().trim().min(2, "\u0646\u0627\u0645 \u0628\u06CC\u0645\u0627\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(100),
  phone: phoneSchema,
  nationalId: optionalNationalIdSchema,
  email: optionalEmailSchema,
  age: z.number().int().min(1).max(120).optional(),
  gender: z.enum(["female", "male"]).default("female"),
  bloodType: z.string().trim().max(10).optional(),
  medicalHistory: z.object({
    allergies: z.string().trim().max(500).default(""),
    medications: z.string().trim().max(500).default(""),
    systemicDiseases: z.array(z.string().trim()).default([]),
    smoking: z.boolean().default(false),
    pregnancy: z.boolean().default(false),
    notes: z.string().trim().max(1e3).optional()
  }).default({
    allergies: "",
    medications: "",
    systemicDiseases: [],
    smoking: false,
    pregnancy: false
  })
});
var patientUpdateSchema = patientCreateSchema.partial();
var odontogramUpdateSchema = z.object({
  dentalChart: z.record(z.string(), toothRecordSchema)
});
var treatmentItemSchema = z.object({
  serviceId: z.string().trim().optional(),
  title: z.string().trim().min(2).max(200),
  toothNumbers: z.array(z.string().trim()).default([]),
  price: z.number().nonnegative(),
  status: z.enum(["planned", "in_progress", "completed"]).default("planned"),
  priority: z.enum(["low", "medium", "high"]).default("medium")
});
var clinicalVisitNoteSchema = z.object({
  dateIso: isoDateSchema,
  doctorName: z.string().trim().min(2).max(100),
  summary: z.string().trim().min(3).max(2e3),
  toothNumbers: z.array(z.string().trim()).optional()
});
var prescriptionCreateSchema = z.object({
  dateIso: isoDateSchema,
  doctorName: z.string().trim().min(2).max(100),
  diagnosis: z.string().trim().min(2).max(300),
  drugs: z.array(
    z.object({
      name: z.string().trim().min(2).max(150),
      dose: z.string().trim().min(1).max(150),
      duration: z.string().trim().min(1).max(100),
      instructions: z.string().trim().max(200).optional()
    })
  ).min(1, "\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u062F\u0627\u0631\u0648 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.")
});
var patientDocumentCreateSchema = z.object({
  title: z.string().trim().min(2).max(150),
  category: z.enum(["xray", "photo", "lab", "other"]),
  url: z.string().trim().min(1).max(500)
});
var transactionCreateSchema = z.object({
  type: z.enum(["income", "expense"]),
  amount: z.number().positive("\u0645\u0628\u0644\u063A \u0628\u0627\u06CC\u062F \u0628\u06CC\u0634\u062A\u0631 \u0627\u0632 \u0635\u0641\u0631 \u0628\u0627\u0634\u062F."),
  category: z.string().trim().min(1).max(80),
  dateIso: isoDateSchema,
  description: z.string().trim().min(2).max(500),
  paymentMethod: z.enum(["cash", "card", "transfer", "cheque"]).default("card"),
  chequeSayad: z.string().trim().max(30).optional(),
  chequeDueDateIso: isoDateSchema.optional(),
  patientId: z.string().trim().optional(),
  invoiceId: z.string().trim().optional()
});
var invoiceCreateSchema = z.object({
  patientId: z.string().trim().min(1),
  items: z.array(
    z.object({
      title: z.string().trim().min(2).max(200),
      quantity: z.number().int().positive(),
      unitPrice: z.number().nonnegative()
    })
  ).min(1),
  discount: z.number().nonnegative().default(0),
  paidAmount: z.number().nonnegative().default(0),
  installments: z.array(
    z.object({
      dueDateIso: isoDateSchema,
      amount: z.number().positive(),
      paid: z.boolean().default(false),
      paymentMethod: z.enum(["cash", "card", "transfer", "cheque"]).optional(),
      chequeSayad: z.string().trim().max(30).optional()
    })
  ).default([])
});
var installmentPaymentSchema = z.object({
  paymentMethod: z.enum(["cash", "card", "transfer", "cheque"]).default("card"),
  chequeSayad: z.string().trim().max(30).optional()
});
var serviceUpsertSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(2).max(120),
  shortDescription: z.string().trim().min(10).max(400),
  fullDescription: z.string().trim().min(20).max(2e4),
  iconName: z.string().trim().min(1).max(50),
  coverImage: z.string().trim().min(1).max(500),
  priceFrom: z.number().nonnegative(),
  priceTo: z.number().nonnegative().optional(),
  durationMinutes: z.number().int().positive(),
  sessionsCount: z.string().trim().min(1).max(80),
  recoveryTime: z.string().trim().min(1).max(150),
  idealFor: z.array(z.string().trim().min(1)).default([]),
  steps: z.array(z.object({ title: z.string().trim().min(1), description: z.string().trim().min(1) })).default([]),
  faqs: z.array(z.object({ question: z.string().trim().min(1), answer: z.string().trim().min(1) })).default([]),
  active: z.boolean().default(true),
  order: z.number().int().default(0)
});
var doctorUpsertSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  fullName: z.string().trim().min(2).max(120),
  specialty: z.string().trim().min(2).max(150),
  medicalCouncilNumber: z.string().trim().min(3).max(40),
  bio: z.string().trim().min(10).max(3e3),
  education: z.string().trim().min(5).max(500),
  experienceYears: z.number().int().nonnegative(),
  avatarUrl: z.string().trim().min(1).max(500),
  serviceIds: z.array(z.string().trim()).default([]),
  weeklySchedule: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      enabled: z.boolean(),
      startTime: timeSlotSchema,
      endTime: timeSlotSchema,
      breakStart: timeSlotSchema.optional(),
      breakEnd: timeSlotSchema.optional(),
      slotDurationMinutes: z.number().int().min(15).max(120)
    })
  ).length(7),
  daysOff: z.array(isoDateSchema).default([]),
  active: z.boolean().default(true)
});
var scheduleSettingsSchema = z.object({
  closedDatesIso: z.array(isoDateSchema),
  bookingWindowDays: z.number().int().min(1).max(180),
  minNoticeHours: z.number().int().min(0).max(72),
  defaultSlotDurationMinutes: z.number().int().min(15).max(120)
});
var galleryCaseUpsertSchema = z.object({
  title: z.string().trim().min(2).max(150),
  category: z.string().trim().min(2).max(80),
  serviceId: z.string().trim().optional(),
  description: z.string().trim().min(5).max(500),
  beforeUrl: z.string().trim().min(1).max(500),
  afterUrl: z.string().trim().min(1).max(500),
  patientConsentConfirmed: z.boolean(),
  isDemo: z.boolean().default(false),
  published: z.boolean().default(true)
}).refine((val) => !val.published || val.patientConsentConfirmed, {
  message: "\u0628\u0631\u0627\u06CC \u0627\u0646\u062A\u0634\u0627\u0631 \u0639\u0645\u0648\u0645\u06CC \u062A\u0635\u0648\u06CC\u0631\u060C \u062A\u0627\u06CC\u06CC\u062F \u0631\u0636\u0627\u06CC\u062A \u06A9\u062A\u0628\u06CC \u0628\u06CC\u0645\u0627\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.",
  path: ["patientConsentConfirmed"]
});
var articleUpsertSchema = z.object({
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(4).max(200),
  excerpt: z.string().trim().min(10).max(600),
  content: z.string().trim().min(20).max(1e5),
  category: z.string().trim().min(2).max(80),
  tags: z.array(z.string().trim()).default([]),
  coverImage: z.string().trim().min(1).max(500),
  readTimeMinutes: z.number().int().min(1).max(60).default(5),
  status: z.enum(["draft", "scheduled", "published"]).default("draft"),
  publishedAt: z.string().min(1),
  authorName: z.string().trim().min(2).max(100),
  seoTitle: z.string().trim().max(160).optional(),
  seoDescription: z.string().trim().max(320).optional(),
  featured: z.boolean().default(false)
});
var articleGenerateSchema = z.object({
  topic: z.string().trim().min(3, "\u0645\u0648\u0636\u0648\u0639 \u0645\u0642\u0627\u0644\u0647 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A.").max(200),
  category: z.string().trim().max(80).default("\u0633\u0644\u0627\u0645\u062A \u062F\u0647\u0627\u0646"),
  keywords: z.string().trim().max(300).optional(),
  tone: z.enum(["specialized", "friendly", "simple"]).default("specialized"),
  length: z.enum(["short", "medium", "long"]).default("medium")
});
var faqUpsertSchema = z.object({
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(5).max(3e3),
  category: z.string().trim().min(2).max(80),
  order: z.number().int().default(0),
  active: z.boolean().default(true)
});
var aiSettingsSchema = z.object({
  enabled: z.boolean(),
  assistantName: z.string().trim().min(2).max(80),
  greeting: z.string().trim().min(5).max(500),
  systemPrompt: z.string().trim().min(10).max(4e3),
  quickReplies: z.array(z.string().trim().min(2).max(120)).max(8)
});
var siteSettingsSchema = z.object({
  clinicName: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(2).max(200),
  logoUrl: z.string().trim().max(500).optional(),
  phone: z.string().trim().min(4).max(60),
  phoneRaw: z.string().trim().min(4).max(30),
  emergencyPhone: z.string().trim().min(4).max(30),
  emergencyBannerEnabled: z.boolean(),
  emergencyBannerText: z.string().trim().max(300),
  email: z.string().trim().email(),
  address: z.string().trim().min(5).max(300),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  workingHoursText: z.string().trim().min(3).max(200),
  workingHoursStructured: z.array(z.object({ days: z.string().trim().min(1), hours: z.string().trim().min(1) })),
  socialLinks: z.object({
    instagram: z.string().trim().max(200).optional(),
    telegram: z.string().trim().max(200).optional(),
    whatsapp: z.string().trim().max(200).optional(),
    bale: z.string().trim().max(200).optional(),
    eitaa: z.string().trim().max(200).optional()
  }),
  heroHeadline: z.string().trim().min(5).max(200),
  heroSubheadline: z.string().trim().min(10).max(500),
  heroBadgeText: z.string().trim().max(120),
  heroRatingText: z.string().trim().max(80),
  aboutStory: z.string().trim().min(10).max(5e3),
  aboutValues: z.array(z.string().trim().min(2)),
  sterilizationProtocol: z.string().trim().min(10).max(3e3),
  equipmentHighlights: z.array(z.string().trim().min(2)),
  trustStats: z.array(z.object({ label: z.string().trim(), value: z.string().trim(), isDemo: z.boolean().optional() })),
  installmentMinDownPaymentPercent: z.number().min(0).max(90),
  installmentMaxMonths: z.number().int().min(1).max(36),
  installmentMonthlyInterestPercent: z.number().min(0).max(15),
  installmentDescription: z.string().trim().max(1e3),
  insurances: z.array(
    z.object({
      id: z.string().trim().min(1),
      name: z.string().trim().min(1),
      coverageNote: z.string().trim(),
      active: z.boolean()
    })
  ),
  legalPages: z.object({
    privacyHtml: z.string(),
    termsHtml: z.string()
  }),
  trustBadgeHtml: z.string().max(4e3),
  notificationTemplates: z.object({
    bookingConfirmed: z.string().max(1e3),
    bookingReminder: z.string().max(1e3),
    bookingCancelled: z.string().max(1e3),
    otpMessage: z.string().max(500)
  })
});

// src/lib/jalali.ts
var JALALI_MONTH_NAMES = [
  "\u0641\u0631\u0648\u0631\u062F\u06CC\u0646",
  "\u0627\u0631\u062F\u06CC\u0628\u0647\u0634\u062A",
  "\u062E\u0631\u062F\u0627\u062F",
  "\u062A\u06CC\u0631",
  "\u0645\u0631\u062F\u0627\u062F",
  "\u0634\u0647\u0631\u06CC\u0648\u0631",
  "\u0645\u0647\u0631",
  "\u0622\u0628\u0627\u0646",
  "\u0622\u0630\u0631",
  "\u062F\u06CC",
  "\u0628\u0647\u0645\u0646",
  "\u0627\u0633\u0641\u0646\u062F"
];
function gregorianToJalali(gy, gm, gd) {
  const g_days_in_month = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const gyCalculated = gy - 1600;
  const gmCalculated = gm - 1;
  const gdCalculated = gd - 1;
  let g_day_no = 365 * gyCalculated + Math.floor((gyCalculated + 3) / 4) - Math.floor((gyCalculated + 99) / 100) + Math.floor((gyCalculated + 399) / 400);
  for (let i = 0; i < gmCalculated; ++i) {
    g_day_no += g_days_in_month[i];
  }
  if (gmCalculated > 1 && (gyCalculated % 4 === 0 && gyCalculated % 100 !== 0 || gyCalculated % 400 === 0)) {
    g_day_no++;
  }
  g_day_no += gdCalculated;
  let j_day_no = g_day_no - 79;
  const j_np = Math.floor(j_day_no / 12053);
  j_day_no %= 12053;
  let jy = 979 + 33 * j_np + 4 * Math.floor(j_day_no / 1461);
  j_day_no %= 1461;
  if (j_day_no >= 366) {
    jy += Math.floor((j_day_no - 1) / 365);
    j_day_no = (j_day_no - 1) % 365;
  }
  let jm = 1;
  for (let i = 0; i < 11 && j_day_no >= (i < 6 ? 31 : 30); ++i) {
    j_day_no -= i < 6 ? 31 : 30;
    jm++;
  }
  const jd = j_day_no + 1;
  return { jy, jm, jd };
}
function formatDateToJalaliString(date) {
  const { jy, jm, jd } = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const mm = jm < 10 ? `0${jm}` : `${jm}`;
  const dd = jd < 10 ? `0${jd}` : `${jd}`;
  return `${jy}/${mm}/${dd}`;
}

// server/middleware/auth.ts
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
var STAFF_COOKIE_NAME = "df_staff_token";
var PATIENT_COOKIE_NAME = "df_patient_token";
var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1e3;
var globalForSecret = globalThis;
function getJwtSecret() {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!globalForSecret.__dentflowJwtFallbackSecret) {
    globalForSecret.__dentflowJwtFallbackSecret = crypto.randomBytes(32).toString("hex");
    if (process.env.NODE_ENV === "production") {
      console.warn("[DentFlow] JWT_SECRET is not set; using ephemeral secret for this instance.");
    }
  }
  return globalForSecret.__dentflowJwtFallbackSecret;
}
async function hashPassword(plain) {
  return bcrypt.hash(plain, 12);
}
async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}
function signStaffToken(payload) {
  return jwt.sign({ ...payload, type: "staff" }, getJwtSecret(), { expiresIn: "7d" });
}
function signPatientToken(patientId) {
  return jwt.sign({ sub: patientId, role: "patient", type: "patient" }, getJwtSecret(), { expiresIn: "7d" });
}
function getAuthCookieOptions(req, maxAgeMs = SEVEN_DAYS_MS) {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeMs
  };
}
function clearAuthCookie(res, req, cookieName) {
  const opts = getAuthCookieOptions(req, 0);
  res.clearCookie(cookieName, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: "/"
  });
}
function verifyStaffTokenFromRequest(req) {
  const cookieToken = req.cookies?.[STAFF_COOKIE_NAME];
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : void 0;
  const token = cookieToken || bearerToken;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.type !== "staff" || !decoded.sub || !decoded.role) return null;
    return decoded;
  } catch {
    return null;
  }
}
function verifyPatientTokenFromRequest(req) {
  const cookieToken = req.cookies?.[PATIENT_COOKIE_NAME];
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : void 0;
  const token = cookieToken || bearerToken;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.type !== "patient" || decoded.role !== "patient" || !decoded.sub) return null;
    return decoded;
  } catch {
    return null;
  }
}
function requireStaff(allowedRoles) {
  return (req, _res, next) => {
    const payload = verifyStaffTokenFromRequest(req);
    if (!payload) {
      next(new AppError(401, "UNAUTHORIZED", "\u0644\u0637\u0641\u0627\u064B \u0627\u0628\u062A\u062F\u0627 \u0648\u0627\u0631\u062F \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0634\u0648\u06CC\u062F."));
      return;
    }
    if (allowedRoles && !allowedRoles.includes(payload.role)) {
      next(new AppError(403, "FORBIDDEN", "\u0634\u0645\u0627 \u062F\u0633\u062A\u0631\u0633\u06CC \u0644\u0627\u0632\u0645 \u0628\u0631\u0627\u06CC \u0627\u0646\u062C\u0627\u0645 \u0627\u06CC\u0646 \u0639\u0645\u0644\u06CC\u0627\u062A \u0631\u0627 \u0646\u062F\u0627\u0631\u06CC\u062F."));
      return;
    }
    req.staffUser = payload;
    next();
  };
}
function requirePatient(req, _res, next) {
  const payload = verifyPatientTokenFromRequest(req);
  if (!payload) {
    next(new AppError(401, "UNAUTHORIZED", "\u0644\u0637\u0641\u0627\u064B \u0627\u0628\u062A\u062F\u0627 \u0648\u0627\u0631\u062F \u067E\u0648\u0631\u062A\u0627\u0644 \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 \u0634\u0648\u06CC\u062F."));
    return;
  }
  req.patientId = payload.sub;
  next();
}

// server/middleware/validate.ts
function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const message = firstIssue?.message || "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0648\u0627\u0631\u062F\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A.";
      next(new AppError(422, "VALIDATION_ERROR", message));
      return;
    }
    req.body = parsed.data;
    next();
  };
}

// server/services/mailer.ts
import nodemailer from "nodemailer";
async function sendMail(input) {
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || "587");
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[DentFlow Dev Mailer] To: ${input.to} | Subject: ${input.subject}`);
      if (input.text) {
        console.info(`[DentFlow Dev Mailer] Text: ${input.text}`);
      }
    }
    return { sent: true, simulated: true };
  }
  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
    await transporter.sendMail({
      from: `"\u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0646\u062A\u200C\u0641\u0644\u0648" <${user}>`,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text
    });
    return { sent: true, simulated: false };
  } catch (err) {
    console.error("[DentFlow Mailer] Failed to send email:", err.message);
    return { sent: false, simulated: false };
  }
}

// server/services/sms.ts
async function sendSms(phone, message) {
  const provider = (process.env.SMS_PROVIDER || "none").trim().toLowerCase();
  const apiKey = process.env.SMS_API_KEY?.trim();
  const sender = process.env.SMS_SENDER?.trim();
  if (provider === "none" || !apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[DentFlow Dev SMS] To: ${phone} | Message: ${message}`);
    }
    return { sent: true, simulated: true };
  }
  try {
    if (provider === "kavenegar") {
      const url = new URL(`https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`);
      url.searchParams.set("receptor", phone);
      url.searchParams.set("message", message);
      if (sender) url.searchParams.set("sender", sender);
      const res = await fetch(url.toString(), { method: "POST" });
      return { sent: res.ok, simulated: false };
    }
    if (provider === "smsir") {
      const res = await fetch("https://api.sms.ir/v1/send/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": apiKey
        },
        body: JSON.stringify({
          lineNumber: sender ? Number(sender) : void 0,
          messageText: message,
          mobiles: [phone]
        })
      });
      return { sent: res.ok, simulated: false };
    }
    return { sent: false, simulated: false };
  } catch (err) {
    console.error("[DentFlow SMS] Failed to send SMS:", err.message);
    return { sent: false, simulated: false };
  }
}

// server/store.ts
import crypto2 from "node:crypto";
import mongoose18 from "mongoose";

// src/types.ts
var UNIVERSAL_TO_FDI_MAP = {
  "1": "18",
  "2": "17",
  "3": "16",
  "4": "15",
  "5": "14",
  "6": "13",
  "7": "12",
  "8": "11",
  "9": "21",
  "10": "22",
  "11": "23",
  "12": "24",
  "13": "25",
  "14": "26",
  "15": "27",
  "16": "28",
  "17": "38",
  "18": "37",
  "19": "36",
  "20": "35",
  "21": "34",
  "22": "33",
  "23": "32",
  "24": "31",
  "25": "41",
  "26": "42",
  "27": "43",
  "28": "44",
  "29": "45",
  "30": "46",
  "31": "47",
  "32": "48"
};
function migrateUniversalToFdi(rawChart) {
  const result = {};
  for (const [key, value] of Object.entries(rawChart)) {
    const fdiKey = UNIVERSAL_TO_FDI_MAP[key] ?? key;
    if (typeof value === "string") {
      result[fdiKey] = { status: value };
    } else if (value && typeof value === "object" && "status" in value) {
      result[fdiKey] = value;
    }
  }
  return result;
}

// server/models/ActivityLog.ts
import mongoose2, { Schema } from "mongoose";
var activityLogSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    actorId: { type: String, required: true, index: true },
    actorUsername: { type: String, required: true },
    actorRole: { type: String, enum: ["admin", "doctor", "receptionist"], required: true },
    action: { type: String, required: true },
    entity: { type: String, required: true, index: true },
    entityId: { type: String },
    details: { type: String }
  },
  { timestamps: true }
);
var ActivityLogModel = mongoose2.models.ActivityLog || mongoose2.model("ActivityLog", activityLogSchema);

// server/models/Article.ts
import mongoose3, { Schema as Schema2 } from "mongoose";
var articleSchema = new Schema2(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    title: { type: String, required: true, trim: true },
    excerpt: { type: String, required: true },
    content: { type: String, required: true },
    category: { type: String, required: true, index: true },
    tags: { type: [String], default: [] },
    coverImage: { type: String, required: true },
    readTimeMinutes: { type: Number, default: 5 },
    status: { type: String, enum: ["draft", "scheduled", "published"], default: "draft", index: true },
    publishedAt: { type: String, required: true, index: true },
    authorName: { type: String, required: true },
    seoTitle: { type: String },
    seoDescription: { type: String },
    featured: { type: Boolean, default: false }
  },
  { timestamps: true }
);
var ArticleModel = mongoose3.models.Article || mongoose3.model("Article", articleSchema);

// server/models/Booking.ts
import mongoose4, { Schema as Schema3 } from "mongoose";
var bookingSchema = new Schema3(
  {
    id: { type: String, required: true, unique: true, index: true },
    trackingCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    serviceId: { type: String, required: true, index: true },
    doctorId: { type: String, required: true, index: true },
    dateIso: { type: String, required: true, index: true },
    timeSlot: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    nationalId: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    isFirstVisit: { type: Boolean, default: true },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "cancelled", "completed", "no_show"],
      default: "pending",
      index: true
    },
    adminNote: { type: String, trim: true },
    patientId: { type: String, index: true }
  },
  { timestamps: true }
);
bookingSchema.index(
  { doctorId: 1, dateIso: 1, timeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $ne: "cancelled" } }
  }
);
var BookingModel = mongoose4.models.Booking || mongoose4.model("Booking", bookingSchema);

// server/models/Config.ts
import mongoose5, { Schema as Schema4 } from "mongoose";
var configSchema = new Schema4(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: { type: Schema4.Types.Mixed, required: true }
  },
  { timestamps: true }
);
var ConfigModel = mongoose5.models.Config || mongoose5.model("Config", configSchema);

// server/models/ContactMessage.ts
import mongoose6, { Schema as Schema5 } from "mongoose";
var contactMessageSchema2 = new Schema5(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    status: { type: String, enum: ["unread", "read", "archived"], default: "unread", index: true },
    adminReply: { type: String }
  },
  { timestamps: true }
);
var ContactMessageModel = mongoose6.models.ContactMessage || mongoose6.model("ContactMessage", contactMessageSchema2);

// server/models/Doctor.ts
import mongoose7, { Schema as Schema6 } from "mongoose";
var doctorSchema = new Schema6(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    specialty: { type: String, required: true, trim: true },
    medicalCouncilNumber: { type: String, required: true, trim: true },
    bio: { type: String, required: true },
    education: { type: String, required: true },
    experienceYears: { type: Number, required: true, default: 5 },
    avatarUrl: { type: String, required: true },
    serviceIds: { type: [String], default: [] },
    weeklySchedule: { type: Schema6.Types.Mixed, default: () => [] },
    daysOff: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);
var DoctorModel = mongoose7.models.Doctor || mongoose7.model("Doctor", doctorSchema);

// server/models/Faq.ts
import mongoose8, { Schema as Schema7 } from "mongoose";
var faqSchema = new Schema7(
  {
    id: { type: String, required: true, unique: true, index: true },
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true },
    category: { type: String, required: true, index: true },
    order: { type: Number, default: 0, index: true },
    active: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);
var FaqModel = mongoose8.models.Faq || mongoose8.model("Faq", faqSchema);

// server/models/GalleryCase.ts
import mongoose9, { Schema as Schema8 } from "mongoose";
var galleryCaseSchema = new Schema8(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    serviceId: { type: String, index: true },
    description: { type: String, required: true },
    beforeUrl: { type: String, required: true },
    afterUrl: { type: String, required: true },
    patientConsentConfirmed: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
    published: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);
var GalleryCaseModel = mongoose9.models.GalleryCase || mongoose9.model("GalleryCase", galleryCaseSchema);

// server/models/ImageAsset.ts
import mongoose10, { Schema as Schema9 } from "mongoose";
var imageAssetSchema = new Schema9(
  {
    fileName: { type: String, required: true, unique: true, index: true },
    mimeType: { type: String, required: true },
    data: { type: Buffer, required: true },
    size: { type: Number, required: true }
  },
  { timestamps: true }
);
var ImageAssetModel = mongoose10.models.ImageAsset || mongoose10.model("ImageAsset", imageAssetSchema);

// server/models/Invoice.ts
import mongoose11, { Schema as Schema10 } from "mongoose";
var invoiceSchema = new Schema10(
  {
    id: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, index: true },
    items: { type: Schema10.Types.Mixed, default: () => [] },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    total: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    status: { type: String, enum: ["unpaid", "partial", "paid"], default: "unpaid", index: true },
    installments: { type: Schema10.Types.Mixed, default: () => [] }
  },
  { timestamps: true }
);
var InvoiceModel = mongoose11.models.Invoice || mongoose11.model("Invoice", invoiceSchema);

// server/models/OtpToken.ts
import mongoose12, { Schema as Schema11 } from "mongoose";
var otpTokenSchema = new Schema11(
  {
    identifier: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 300 } },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true }
  },
  { timestamps: true }
);
var OtpTokenModel = mongoose12.models.OtpToken || mongoose12.model("OtpToken", otpTokenSchema);

// server/models/Patient.ts
import mongoose13, { Schema as Schema12 } from "mongoose";
var patientSchema = new Schema12(
  {
    id: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true, trim: true, index: true },
    phone: { type: String, required: true, trim: true, index: true },
    nationalId: { type: String, trim: true, unique: true, sparse: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    age: { type: Number },
    gender: { type: String, enum: ["female", "male"], default: "female" },
    bloodType: { type: String, trim: true },
    medicalHistory: {
      type: Schema12.Types.Mixed,
      default: { allergies: "", medications: "", systemicDiseases: [], smoking: false, pregnancy: false }
    },
    dentalChart: { type: Schema12.Types.Mixed, default: () => ({}) },
    treatmentPlan: { type: Schema12.Types.Mixed, default: () => [] },
    visitNotes: { type: Schema12.Types.Mixed, default: () => [] },
    prescriptions: { type: Schema12.Types.Mixed, default: () => [] },
    documents: { type: Schema12.Types.Mixed, default: () => [] },
    chat: { type: Schema12.Types.Mixed, default: () => [] }
  },
  { timestamps: true }
);
var PatientModel = mongoose13.models.Patient || mongoose13.model("Patient", patientSchema);

// server/models/Service.ts
import mongoose14, { Schema as Schema13 } from "mongoose";
var serviceSchema = new Schema13(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true },
    shortDescription: { type: String, required: true },
    fullDescription: { type: String, required: true },
    iconName: { type: String, required: true },
    coverImage: { type: String, required: true },
    priceFrom: { type: Number, required: true },
    priceTo: { type: Number },
    durationMinutes: { type: Number, required: true, default: 45 },
    sessionsCount: { type: String, required: true },
    recoveryTime: { type: String, required: true },
    idealFor: { type: [String], default: [] },
    steps: { type: Schema13.Types.Mixed, default: () => [] },
    faqs: { type: Schema13.Types.Mixed, default: () => [] },
    active: { type: Boolean, default: true, index: true },
    order: { type: Number, default: 0, index: true }
  },
  { timestamps: true }
);
var ServiceModel = mongoose14.models.Service || mongoose14.model("Service", serviceSchema);

// server/models/StaffUser.ts
import mongoose15, { Schema as Schema14 } from "mongoose";
var staffUserSchema = new Schema14(
  {
    id: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    role: { type: String, enum: ["admin", "doctor", "receptionist"], required: true, default: "receptionist" },
    doctorId: { type: String, trim: true },
    active: { type: Boolean, default: true, index: true },
    mustChangePassword: { type: Boolean, default: false }
  },
  { timestamps: true }
);
var StaffUserModel = mongoose15.models.StaffUser || mongoose15.model("StaffUser", staffUserSchema);

// server/models/Testimonial.ts
import mongoose16, { Schema as Schema15 } from "mongoose";
var testimonialSchema = new Schema15(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    treatment: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    showOnHome: { type: Boolean, default: false, index: true },
    isDemo: { type: Boolean, default: false },
    patientId: { type: String, index: true },
    bookingId: { type: String, index: true }
  },
  { timestamps: true }
);
var TestimonialModel = mongoose16.models.Testimonial || mongoose16.model("Testimonial", testimonialSchema);

// server/models/Transaction.ts
import mongoose17, { Schema as Schema16 } from "mongoose";
var transactionSchema = new Schema16(
  {
    id: { type: String, required: true, unique: true, index: true },
    type: { type: String, enum: ["income", "expense"], required: true, index: true },
    amount: { type: Number, required: true },
    category: { type: String, required: true, index: true },
    dateIso: { type: String, required: true, index: true },
    description: { type: String, required: true },
    paymentMethod: { type: String, enum: ["cash", "card", "transfer", "cheque"], default: "card" },
    chequeSayad: { type: String },
    chequeDueDateIso: { type: String },
    patientId: { type: String, index: true },
    invoiceId: { type: String, index: true }
  },
  { timestamps: true }
);
var TransactionModel = mongoose17.models.Transaction || mongoose17.model("Transaction", transactionSchema);

// src/lib/images.ts
var CLINIC_IMAGES = {
  heroOffice: "/images/clinic/heroOffice.jpg",
  waitingRoom: "/images/clinic/waitingRoom.jpg",
  consultation: "/images/clinic/consultation.jpg",
  dentalExam: "/images/clinic/dentalExam.jpg",
  teamAtWork: "/images/clinic/teamAtWork.jpg",
  digitalDiagnosis: "/images/clinic/digitalDiagnosis.jpg",
  implantService: "/images/clinic/implantService.jpg",
  implantModel: "/images/clinic/implantModel.jpg",
  implantDemo: "/images/clinic/implantDemo.jpg",
  smileWhite: "/images/clinic/smileWhite.jpg",
  smileComposite: "/images/clinic/smileComposite.jpg",
  smilingWoman: "/images/clinic/smilingWoman.jpg",
  clearAligner: "/images/clinic/clearAligner.jpg",
  alignerCase: "/images/clinic/alignerCase.jpg",
  metalBracesModel: "/images/clinic/metalBracesModel.jpg",
  bracesCloseup: "/images/clinic/bracesCloseup.jpg",
  childBrushing: "/images/clinic/childBrushing.jpg",
  dentalTools: "/images/clinic/dentalTools.jpg",
  dentalMirror: "/images/clinic/dentalMirror.jpg",
  toothbrushesJar: "/images/clinic/toothbrushesJar.jpg",
  toothbrushPaste: "/images/clinic/toothbrushPaste.jpg",
  dentalChair: "/images/clinic/dentalChair.jpg",
  doctorPortrait: "/images/clinic/doctorPortrait.jpg"
};

// server/seed.ts
function createDefaultWeeklySchedule() {
  return [
    { dayOfWeek: 0, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: 30 },
    { dayOfWeek: 1, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: 30 },
    { dayOfWeek: 2, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: 30 },
    { dayOfWeek: 3, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: 30 },
    { dayOfWeek: 4, enabled: true, startTime: "09:00", endTime: "20:00", breakStart: "13:30", breakEnd: "14:30", slotDurationMinutes: 30 },
    { dayOfWeek: 5, enabled: true, startTime: "09:00", endTime: "15:00", slotDurationMinutes: 30 },
    { dayOfWeek: 6, enabled: false, startTime: "09:00", endTime: "13:00", slotDurationMinutes: 30 }
  ];
}
var DEFAULT_SITE_SETTINGS = {
  clinicName: "\u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
  tagline: "\u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644\u060C \u0622\u0631\u0627\u0645 \u0648 \u0645\u0628\u062A\u0646\u06CC \u0628\u0631 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F\u0647\u0627\u06CC \u0631\u0648\u0632",
  logoUrl: "/logo.svg",
  phone: "\u06F0\u06F2\u06F1-\u06F2\u06F2\u06F0\u06F0\u06F0\u06F0\u06F0\u06F0",
  phoneRaw: "02122000000",
  emergencyPhone: "\u06F0\u06F9\u06F1\u06F2\u06F0\u06F0\u06F0\u06F0\u06F0\u06F0\u06F0",
  emergencyBannerEnabled: true,
  emergencyBannerText: "\u067E\u0630\u06CC\u0631\u0634 \u0627\u0648\u0631\u0698\u0627\u0646\u0633 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC (\u062F\u0631\u062F \u062D\u0627\u062F\u060C \u0634\u06A9\u0633\u062A\u06AF\u06CC \u06CC\u0627 \u0622\u0628\u0633\u0647): \u06F0\u06F9\u06F1\u06F2\u06F0\u06F0\u06F0\u06F0\u06F0\u06F0\u06F0",
  email: "info@dentflow.ir",
  address: "\u062A\u0647\u0631\u0627\u0646\u060C \u062E\u06CC\u0627\u0628\u0627\u0646 \u0648\u0644\u06CC\u0639\u0635\u0631\u060C \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0632 \u067E\u0627\u0631\u06A9 \u0633\u0627\u0639\u06CC\u060C \u067E\u0644\u0627\u06A9 \u06F1\u06F2\u06F4\u06F0\u060C \u0637\u0628\u0642\u0647 \u0633\u0648\u0645 (\u0646\u0645\u0648\u0646\u0647 \u2014 \u0627\u0632 \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0648\u06CC\u0631\u0627\u06CC\u0634 \u06A9\u0646\u06CC\u062F)",
  latitude: 35.7448,
  longitude: 51.4105,
  workingHoursText: "\u0634\u0646\u0628\u0647 \u062A\u0627 \u0686\u0647\u0627\u0631\u0634\u0646\u0628\u0647 \u06F9:\u06F0\u06F0 \u0627\u0644\u06CC \u06F2\u06F0:\u06F0\u06F0 | \u067E\u0646\u062C\u0634\u0646\u0628\u0647 \u06F9:\u06F0\u06F0 \u0627\u0644\u06CC \u06F1\u06F5:\u06F0\u06F0",
  workingHoursStructured: [
    { days: "\u0634\u0646\u0628\u0647 \u062A\u0627 \u0686\u0647\u0627\u0631\u0634\u0646\u0628\u0647", hours: "\u06F0\u06F9:\u06F0\u06F0 \u0627\u0644\u06CC \u06F2\u06F0:\u06F0\u06F0" },
    { days: "\u067E\u0646\u062C\u0634\u0646\u0628\u0647", hours: "\u06F0\u06F9:\u06F0\u06F0 \u0627\u0644\u06CC \u06F1\u06F5:\u06F0\u06F0" },
    { days: "\u062C\u0645\u0639\u0647 \u0648 \u062A\u0639\u0637\u06CC\u0644\u0627\u062A \u0631\u0633\u0645\u06CC", hours: "\u062A\u0639\u0637\u06CC\u0644 (\u0627\u0648\u0631\u0698\u0627\u0646\u0633 \u062A\u0644\u0641\u0646\u06CC \u0641\u0639\u0627\u0644)" }
  ],
  socialLinks: {
    instagram: "https://instagram.com",
    telegram: "https://t.me",
    whatsapp: "https://wa.me/989120000000"
  },
  heroHeadline: "\u0644\u0628\u062E\u0646\u062F\u06CC \u0645\u0627\u0646\u062F\u06AF\u0627\u0631 \u0628\u0627 \u062F\u0642\u062A \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u0648 \u0622\u0631\u0627\u0645\u0634 \u0648\u0627\u0642\u0639\u06CC",
  heroSubheadline: "\u062F\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0646\u062A\u200C\u0641\u0644\u0648\u060C \u062F\u0631\u0645\u0627\u0646\u200C\u0647\u0627\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A\u060C \u0637\u0631\u0627\u062D\u06CC \u0644\u0628\u062E\u0646\u062F\u060C \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0648 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u0628\u0627 \u0628\u0647\u0631\u0647\u200C\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0627\u0633\u06A9\u0646 \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0648 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0631\u06CC\u0644\u06CC\u0632\u0627\u0633\u06CC\u0648\u0646 \u06A9\u0644\u0627\u0633 B \u0627\u0631\u0627\u0626\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.",
  heroBadgeText: "\u0646\u0648\u0628\u062A \u0627\u0645\u0631\u0648\u0632 \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0627\u0633\u062A \u2713",
  heroRatingText: "\u06F4\u066B\u06F9 \u0631\u0636\u0627\u06CC\u062A \u0645\u0631\u0627\u062C\u0639\u06CC\u0646 (\u0646\u0645\u0648\u0646\u0647 \u0646\u0645\u0627\u06CC\u0634\u06CC)",
  aboutStory: "\u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0628\u0627 \u0647\u062F\u0641 \u062A\u063A\u06CC\u06CC\u0631 \u062A\u062C\u0631\u0628\u0647 \u0645\u0631\u0627\u062C\u0639\u0647\u200C\u06A9\u0646\u0646\u062F\u06AF\u0627\u0646 \u0627\u0632 \u062F\u0631\u0645\u0627\u0646\u200C\u0647\u0627\u06CC \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u0634\u06A9\u0644 \u06AF\u0631\u0641\u062A. \u0645\u0627 \u0628\u0627\u0648\u0631 \u062F\u0627\u0631\u06CC\u0645 \u0634\u0641\u0627\u0641\u06CC\u062A \u062F\u0631 \u0637\u0631\u062D \u062F\u0631\u0645\u0627\u0646\u060C \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0645\u0648\u0627\u062F \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u062F\u0627\u0631\u0627\u06CC \u062A\u0627\u06CC\u06CC\u062F\u06CC\u0647\u060C \u0631\u0639\u0627\u06CC\u062A \u062F\u0642\u06CC\u0642 \u0632\u0646\u062C\u06CC\u0631\u0647 \u0627\u0633\u062A\u0631\u06CC\u0644\u06CC\u0632\u0627\u0633\u06CC\u0648\u0646 \u0648 \u0627\u062D\u062A\u0631\u0627\u0645 \u0628\u0647 \u0632\u0645\u0627\u0646 \u0628\u06CC\u0645\u0627\u0631\u060C \u067E\u0627\u06CC\u0647 \u0627\u0635\u0644\u06CC \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0633\u062A.",
  aboutValues: [
    "\u0634\u0641\u0627\u0641\u06CC\u062A \u06A9\u0627\u0645\u0644 \u062F\u0631 \u0627\u0639\u0644\u0627\u0645 \u0647\u0632\u06CC\u0646\u0647 \u0648 \u0637\u0631\u062D \u062F\u0631\u0645\u0627\u0646 \u067E\u06CC\u0634 \u0627\u0632 \u0634\u0631\u0648\u0639 \u06A9\u0627\u0631",
    "\u0628\u0647\u0631\u0647\u200C\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0627\u0633\u06A9\u0646\u0631 \u062F\u0627\u062E\u0644 \u062F\u0647\u0627\u0646\u06CC \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0648 \u0631\u0627\u062F\u06CC\u0648\u06AF\u0631\u0627\u0641\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u06A9\u0645\u200C\u062F\u0648\u0632",
    "\u0627\u0633\u062A\u0631\u06CC\u0644\u06CC\u0632\u0627\u0633\u06CC\u0648\u0646 \u0627\u0628\u0632\u0627\u0631\u0647\u0627 \u0628\u0627 \u0627\u062A\u0648\u06A9\u0644\u0627\u0648 \u06A9\u0644\u0627\u0633 B \u0648 \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u062A\u06A9\u200C\u0646\u0641\u0631\u0647 \u0648\u06A9\u06CC\u0648\u0645",
    "\u0645\u062F\u06CC\u0631\u06CC\u062A \u0627\u0636\u0637\u0631\u0627\u0628 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u0628\u0627 \u0628\u06CC\u200C\u062D\u0633\u06CC \u0645\u0648\u0636\u0639\u06CC \u0645\u062F\u0631\u0646 \u0648 \u0645\u062D\u06CC\u0637 \u0622\u0631\u0627\u0645\u0634\u200C\u0628\u062E\u0634"
  ],
  sterilizationProtocol: "\u062A\u0645\u0627\u0645\u06CC \u0627\u06CC\u0646\u0633\u062A\u0631\u0648\u0645\u0646\u062A\u200C\u0647\u0627\u06CC \u063A\u06CC\u0631 \u06CC\u06A9\u200C\u0628\u0627\u0631\u0645\u0635\u0631\u0641 \u067E\u0633 \u0627\u0632 \u0647\u0631 \u0628\u06CC\u0645\u0627\u0631 \u0634\u0633\u062A\u200C\u0648\u0634\u0648\u06CC \u0627\u0648\u0644\u062A\u0631\u0627\u0633\u0648\u0646\u06CC\u06A9 \u0634\u062F\u0647\u060C \u062F\u0631 \u067E\u06A9\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0631\u06CC\u0644 \u062C\u062F\u0627\u06AF\u0627\u0646\u0647 \u0628\u0627 \u0646\u0634\u0627\u0646\u06AF\u0631 \u0634\u06CC\u0645\u06CC\u0627\u06CC\u06CC \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0648 \u062F\u0631 \u0627\u062A\u0648\u06A9\u0644\u0627\u0648 \u06A9\u0644\u0627\u0633 B \u062A\u062D\u062A \u067E\u0627\u06CC\u0634 \u0631\u0648\u0632\u0627\u0646\u0647 \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u0646\u062F.",
  equipmentHighlights: [
    "\u0627\u0633\u06A9\u0646\u0631 \u062F\u0627\u062E\u0644 \u062F\u0647\u0627\u0646\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0628\u0631\u0627\u06CC \u0642\u0627\u0644\u0628\u200C\u06AF\u06CC\u0631\u06CC \u0628\u062F\u0648\u0646 \u062E\u0645\u06CC\u0631",
    "\u0645\u0648\u062A\u0648\u0631 \u0631\u0648\u062A\u0627\u0631\u06CC \u0648 \u0627\u067E\u06A9\u0633 \u0644\u0648\u06A9\u06CC\u062A\u0648\u0631 \u0646\u0633\u0644 \u062C\u062F\u06CC\u062F \u0628\u0631\u0627\u06CC \u062F\u0642\u062A \u0628\u0627\u0644\u0627 \u062F\u0631 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647",
    "\u0633\u0646\u0633\u0648\u0631 \u0631\u0627\u062F\u06CC\u0648\u06AF\u0631\u0627\u0641\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 RVG \u0628\u0627 \u062D\u062F\u0627\u0642\u0644 \u062F\u0648\u0632 \u0627\u0634\u0639\u0647",
    "\u0633\u06CC\u0633\u062A\u0645 \u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF \u0628\u0627 \u06A9\u0646\u062A\u0631\u0644 \u062F\u0645\u0627\u06CC\u06CC \u062C\u0647\u062A \u06A9\u0627\u0647\u0634 \u062D\u0633\u0627\u0633\u06CC\u062A \u062F\u0646\u062F\u0627\u0646\u06CC"
  ],
  trustStats: [
    { label: "\u0633\u0627\u0628\u0642\u0647 \u0641\u0639\u0627\u0644\u06CC\u062A \u062A\u062E\u0635\u0635\u06CC (\u0646\u0645\u0648\u0646\u0647)", value: "+\u06F1\u06F2 \u0633\u0627\u0644", isDemo: true },
    { label: "\u067E\u0631\u0648\u0646\u062F\u0647 \u062F\u0631\u0645\u0627\u0646\u06CC \u062B\u0628\u062A\u200C\u0634\u062F\u0647 (\u0646\u0645\u0648\u0646\u0647)", value: "+\u06F4\u066C\u06F8\u06F0\u06F0", isDemo: true },
    { label: "\u0645\u06CC\u0627\u0646\u06AF\u06CC\u0646 \u0631\u0636\u0627\u06CC\u062A \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 (\u0646\u0645\u0648\u0646\u0647)", value: "\u06F9\u06F8\u066A", isDemo: true },
    { label: "\u0628\u06CC\u0645\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0637\u0631\u0641 \u0642\u0631\u0627\u0631\u062F\u0627\u062F", value: "\u06F6 \u0628\u06CC\u0645\u0647", isDemo: true }
  ],
  installmentMinDownPaymentPercent: 35,
  installmentMaxMonths: 10,
  installmentMonthlyInterestPercent: 0,
  installmentDescription: "\u0627\u0645\u06A9\u0627\u0646 \u067E\u0631\u062F\u0627\u062E\u062A \u0627\u0642\u0633\u0627\u0637\u06CC \u0627\u0632 \u06F3\u06F5\u066A \u067E\u06CC\u0634\u200C\u067E\u0631\u062F\u0627\u062E\u062A \u0648 \u0645\u0627\u0628\u0642\u06CC \u062F\u0631 \u0627\u0642\u0633\u0627\u0637 \u06F2 \u062A\u0627 \u06F1\u06F0 \u0645\u0627\u0647\u0647 \u0628\u062F\u0648\u0646 \u06A9\u0627\u0631\u0645\u0632\u062F \u0628\u0627 \u0686\u06A9 \u0635\u06CC\u0627\u062F\u06CC \u0645\u0639\u062A\u0628\u0631.",
  insurances: [
    { id: "ins-1", name: "\u0628\u06CC\u0645\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0627\u06CC\u0631\u0627\u0646", coverageNote: "\u067E\u0648\u0634\u0634 \u062E\u062F\u0645\u0627\u062A \u062C\u0631\u0627\u062D\u06CC\u060C \u06A9\u0634\u06CC\u062F\u0646\u060C \u067E\u0631\u06A9\u0631\u062F\u0646 \u0648 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u062A\u0627 \u0633\u0642\u0641 \u0642\u0631\u0627\u0631\u062F\u0627\u062F", active: true },
    { id: "ins-2", name: "\u0628\u06CC\u0645\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC \u062F\u0627\u0646\u0627", coverageNote: "\u0627\u0631\u0627\u0626\u0647 \u0645\u0639\u0631\u0641\u06CC\u200C\u0646\u0627\u0645\u0647 \u0622\u0646\u0644\u0627\u06CC\u0646 \u0648 \u0635\u062F\u0648\u0631 \u0641\u0627\u06A9\u062A\u0648\u0631 \u0631\u0633\u0645\u06CC \u0628\u0631\u0627\u06CC \u062E\u062F\u0645\u0627\u062A \u0639\u0645\u0648\u0645\u06CC \u0648 \u062A\u062E\u0635\u0635\u06CC", active: true },
    { id: "ins-3", name: "\u0628\u06CC\u0645\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0622\u062A\u06CC\u0647\u200C\u0633\u0627\u0632\u0627\u0646 \u062D\u0627\u0641\u0638", coverageNote: "\u067E\u0648\u0634\u0634 \u062F\u0631\u0645\u0627\u0646\u200C\u0647\u0627\u06CC \u067E\u0627\u06CC\u0647 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u0645\u0637\u0627\u0628\u0642 \u062A\u0639\u0631\u0641\u0647 \u0645\u0635\u0648\u0628", active: true },
    { id: "ins-4", name: "\u0628\u06CC\u0645\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0622\u0633\u06CC\u0627", coverageNote: "\u0635\u062F\u0648\u0631 \u0635\u0648\u0631\u062A\u062D\u0633\u0627\u0628 \u0645\u0647\u0631\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u062C\u0647\u062A \u062F\u0631\u06CC\u0627\u0641\u062A \u0647\u0632\u06CC\u0646\u0647 \u0627\u0632 \u06A9\u0627\u0631\u06AF\u0632\u0627\u0631\u06CC \u0628\u06CC\u0645\u0647", active: true },
    { id: "ins-5", name: "\u0628\u06CC\u0645\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0633\u0627\u0645\u0627\u0646", coverageNote: "\u067E\u0648\u0634\u0634 \u062E\u062F\u0645\u0627\u062A \u062A\u0631\u0645\u06CC\u0645\u06CC\u060C \u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u0648 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u062F\u0631 \u0633\u0642\u0641 \u062A\u0639\u0647\u062F\u0627\u062A", active: true },
    { id: "ins-6", name: "\u0628\u06CC\u0645\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC SOS (\u06A9\u0645\u06A9\u200C\u0631\u0633\u0627\u0646 \u0627\u06CC\u0631\u0627\u0646)", coverageNote: "\u067E\u0630\u06CC\u0631\u0634 \u0645\u0633\u062A\u0642\u06CC\u0645 \u06CC\u0627 \u0635\u062F\u0648\u0631 \u0641\u0627\u06A9\u062A\u0648\u0631 \u0631\u0633\u0645\u06CC \u062C\u0647\u062A \u0628\u0627\u0632\u067E\u0631\u062F\u0627\u062E\u062A \u0633\u0631\u06CC\u0639", active: true }
  ],
  legalPages: {
    privacyHtml: `<h2>\u062D\u0631\u06CC\u0645 \u062E\u0635\u0648\u0635\u06CC \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 \u062F\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648</h2>
<p>\u062A\u0645\u0627\u0645\u06CC \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0647\u0648\u06CC\u062A\u06CC\u060C \u0634\u0645\u0627\u0631\u0647 \u062A\u0645\u0627\u0633\u060C \u0633\u0648\u0627\u0628\u0642 \u067E\u0632\u0634\u06A9\u06CC \u0648 \u062A\u0635\u0627\u0648\u06CC\u0631 \u0631\u0627\u062F\u06CC\u0648\u06AF\u0631\u0627\u0641\u06CC \u062B\u0628\u062A\u200C\u0634\u062F\u0647 \u062F\u0631 \u0633\u0627\u0645\u0627\u0646\u0647 \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0645\u062D\u0631\u0645\u0627\u0646\u0647 \u062A\u0644\u0642\u06CC \u0634\u062F\u0647 \u0648 \u0635\u0631\u0641\u0627\u064B \u062C\u0647\u062A \u0627\u0631\u0627\u0626\u0647 \u062E\u062F\u0645\u0627\u062A \u062F\u0631\u0645\u0627\u0646\u06CC \u0648 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0646\u0648\u0628\u062A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.</p>
<h3>\u0627\u0635\u0648\u0644 \u062D\u0641\u0627\u0638\u062A \u0627\u0632 \u062F\u0627\u062F\u0647\u200C\u0647\u0627</h3>
<ul>
<li>\u0647\u06CC\u0686\u200C\u06CC\u06A9 \u0627\u0632 \u062A\u0635\u0627\u0648\u06CC\u0631 \u0642\u0628\u0644 \u0648 \u0628\u0639\u062F \u0627\u0632 \u062F\u0631\u0645\u0627\u0646 \u0628\u062F\u0648\u0646 \u0627\u062E\u0630 \u0631\u0636\u0627\u06CC\u062A \u06A9\u062A\u0628\u06CC \u0628\u06CC\u0645\u0627\u0631 \u0645\u0646\u062A\u0634\u0631 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.</li>
<li>\u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0647 \u067E\u0631\u0648\u0646\u062F\u0647 \u067E\u0632\u0634\u06A9\u06CC \u062A\u0646\u0647\u0627 \u0628\u0631\u0627\u06CC \u06A9\u0627\u062F\u0631 \u062F\u0631\u0645\u0627\u0646 \u0645\u062C\u0627\u0632 \u0648 \u062E\u0648\u062F \u0628\u06CC\u0645\u0627\u0631 (\u0627\u0632 \u0637\u0631\u06CC\u0642 \u0627\u062D\u0631\u0627\u0632 \u0647\u0648\u06CC\u062A OTP) \u0627\u0645\u06A9\u0627\u0646\u200C\u067E\u0630\u06CC\u0631 \u0627\u0633\u062A.</li>
<li>\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 \u062F\u0631 \u0627\u062E\u062A\u06CC\u0627\u0631 \u0627\u0634\u062E\u0627\u0635 \u062B\u0627\u0644\u062B \u06CC\u0627 \u0634\u0631\u06A9\u062A\u200C\u0647\u0627\u06CC \u062A\u0628\u0644\u06CC\u063A\u0627\u062A\u06CC \u0642\u0631\u0627\u0631 \u0646\u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F.</li>
</ul>`,
    termsHtml: `<h2>\u0642\u0648\u0627\u0646\u06CC\u0646 \u0648 \u0634\u0631\u0627\u06CC\u0637 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u062E\u062F\u0645\u0627\u062A \u0648 \u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC</h2>
<p>\u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0633\u0627\u0645\u0627\u0646\u0647 \u0631\u0632\u0631\u0648 \u0622\u0646\u0644\u0627\u06CC\u0646 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0628\u0647 \u0645\u0639\u0646\u0627\u06CC \u067E\u0630\u06CC\u0631\u0634 \u0634\u0631\u0627\u06CC\u0637 \u0632\u06CC\u0631 \u0627\u0633\u062A:</p>
<ul>
<li>\u0644\u0637\u0641\u0627\u064B \u062D\u062F\u0627\u0642\u0644 \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u067E\u06CC\u0634 \u0627\u0632 \u0632\u0645\u0627\u0646 \u0646\u0648\u0628\u062A \u062F\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062D\u0636\u0648\u0631 \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u06CC\u062F.</li>
<li>\u062F\u0631 \u0635\u0648\u0631\u062A \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0644\u063A\u0648 \u06CC\u0627 \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u0646\u0648\u0628\u062A\u060C \u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0627 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u067E\u06CC\u0634 \u0627\u0632 \u0632\u0645\u0627\u0646 \u062A\u0639\u06CC\u06CC\u0646\u200C\u0634\u062F\u0647 \u0627\u0632 \u0637\u0631\u06CC\u0642 \u0628\u062E\u0634 \xAB\u0631\u0647\u06AF\u06CC\u0631\u06CC \u0646\u0648\u0628\u062A\xBB \u06CC\u0627 \u062A\u0645\u0627\u0633 \u062A\u0644\u0641\u0646\u06CC \u0627\u0642\u062F\u0627\u0645 \u0641\u0631\u0645\u0627\u06CC\u06CC\u062F.</li>
<li>\u062A\u0639\u0631\u0641\u0647\u200C\u0647\u0627\u06CC \u062F\u0631\u062C\u200C\u0634\u062F\u0647 \u062F\u0631 \u0633\u0627\u06CC\u062A \u0628\u0631\u0622\u0648\u0631\u062F \u067E\u0627\u06CC\u0647 \u0647\u0633\u062A\u0646\u062F \u0648 \u0647\u0632\u06CC\u0646\u0647 \u0646\u0647\u0627\u06CC\u06CC \u067E\u0633 \u0627\u0632 \u0645\u0639\u0627\u06CC\u0646\u0647 \u0628\u0627\u0644\u06CC\u0646\u06CC \u0648 \u0628\u0631\u0631\u0633\u06CC \u0631\u0627\u062F\u06CC\u0648\u06AF\u0631\u0627\u0641\u06CC \u0627\u0639\u0644\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F.</li>
</ul>`
  },
  trustBadgeHtml: "",
  notificationTemplates: {
    bookingConfirmed: "\u0628\u06CC\u0645\u0627\u0631 \u06AF\u0631\u0627\u0645\u06CC {name}\u060C \u0646\u0648\u0628\u062A \u0634\u0645\u0627 \u062F\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0628\u0631\u0627\u06CC \u062A\u0627\u0631\u06CC\u062E {date} \u0633\u0627\u0639\u062A {time} \u062A\u0627\u06CC\u06CC\u062F \u0634\u062F. \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC: {code}",
    bookingReminder: "\u06CC\u0627\u062F\u0622\u0648\u0631\u06CC \u0646\u0648\u0628\u062A \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648: \u0641\u0631\u062F\u0627 \u0633\u0627\u0639\u062A {time} \u0645\u0646\u062A\u0638\u0631 \u062D\u0636\u0648\u0631 \u0634\u0645\u0627 \u0647\u0633\u062A\u06CC\u0645. \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC: {code}",
    bookingCancelled: "\u0628\u06CC\u0645\u0627\u0631 \u06AF\u0631\u0627\u0645\u06CC {name}\u060C \u0646\u0648\u0628\u062A \u0634\u0645\u0627 \u0628\u0627 \u06A9\u062F {code} \u062F\u0631 \u062A\u0627\u0631\u06CC\u062E {date} \u0644\u063A\u0648 \u06AF\u0631\u062F\u06CC\u062F.",
    otpMessage: "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0648\u0631\u062A\u0627\u0644 \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 \u062F\u0646\u062A\u200C\u0641\u0644\u0648: {code} (\u0645\u0639\u062A\u0628\u0631 \u0628\u0647 \u0645\u062F\u062A \u06F2 \u062F\u0642\u06CC\u0642\u0647)"
  }
};
var DEFAULT_AI_SETTINGS = {
  enabled: true,
  assistantName: "\u062F\u0633\u062A\u06CC\u0627\u0631 \u0647\u0648\u0634\u0645\u0646\u062F \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
  greeting: "\u0633\u0644\u0627\u0645! \u0645\u0646 \u062F\u0633\u062A\u06CC\u0627\u0631 \u0647\u0648\u0634\u0645\u0646\u062F \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0647\u0633\u062A\u0645. \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u062F\u0631\u0628\u0627\u0631\u0647 \u062E\u062F\u0645\u0627\u062A\u060C \u0628\u0631\u0622\u0648\u0631\u062F \u0647\u0632\u06CC\u0646\u0647\u060C \u0627\u0642\u0633\u0627\u0637\u060C \u0645\u0631\u0627\u0642\u0628\u062A\u200C\u0647\u0627\u06CC \u0628\u0639\u062F \u0627\u0632 \u062F\u0631\u0645\u0627\u0646 \u06CC\u0627 \u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC \u0627\u0632 \u0645\u0646 \u0628\u067E\u0631\u0633\u06CC\u062F.",
  systemPrompt: "\u0634\u0645\u0627 \u062F\u0633\u062A\u06CC\u0627\u0631 \u0622\u0645\u0648\u0632\u0634\u06CC \u0648 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0645\u0631\u0627\u062C\u0639\u06CC\u0646 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0647\u0633\u062A\u06CC\u062F. \u0628\u0627 \u0644\u062D\u0646 \u06AF\u0631\u0645\u060C \u0634\u0641\u0627\u0641\u060C \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0648 \u0648\u0627\u0642\u0639\u200C\u0628\u06CC\u0646\u0627\u0646\u0647 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u06A9\u0646\u06CC\u062F.",
  quickReplies: [
    "\u0647\u0632\u06CC\u0646\u0647 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0648 \u0634\u0631\u0627\u06CC\u0637 \u0627\u0642\u0633\u0627\u0637 \u0686\u0637\u0648\u0631 \u0627\u0633\u062A\u061F",
    "\u0641\u0631\u0642 \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0648 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0686\u06CC\u0633\u062A\u061F",
    "\u0686\u0637\u0648\u0631 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u0645 \u0646\u0648\u0628\u062A \u0622\u0646\u0644\u0627\u06CC\u0646 \u0631\u0632\u0631\u0648 \u06A9\u0646\u0645\u061F",
    "\u0645\u0631\u0627\u0642\u0628\u062A\u200C\u0647\u0627\u06CC \u0628\u0639\u062F \u0627\u0632 \u0639\u0635\u0628\u200C\u06A9\u0634\u06CC \u0686\u06CC\u0633\u062A\u061F"
  ]
};
var DEFAULT_SCHEDULE_SETTINGS = {
  // Sample Iran official holidays preloaded (editable from Admin -> Schedule Settings)
  closedDatesIso: [
    "2026-03-21",
    "2026-03-22",
    "2026-03-23",
    "2026-03-24",
    "2026-04-01",
    "2026-04-02",
    "2026-06-04",
    "2026-06-05",
    "2027-02-11",
    "2027-03-21",
    "2027-03-22"
  ],
  bookingWindowDays: 45,
  minNoticeHours: 3,
  defaultSlotDurationMinutes: 30
};
var SEED_SERVICES = [
  {
    id: "srv-implant",
    slug: "dental-implant",
    title: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u062F\u0646\u062F\u0627\u0646",
    shortDescription: "\u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646\u06CC \u0631\u06CC\u0634\u0647 \u0648 \u062A\u0627\u062C \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0627\u0632 \u062F\u0633\u062A \u0631\u0641\u062A\u0647 \u0628\u0627 \u0641\u06CC\u06A9\u0633\u0686\u0631\u0647\u0627\u06CC \u0645\u0639\u062A\u0628\u0631 \u0648 \u0628\u0631\u0646\u0627\u0645\u0647\u200C\u0631\u06CC\u0632\u06CC \u0633\u0647\u200C\u0628\u0639\u062F\u06CC CBCT.",
    fullDescription: `<p>\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0627\u0632 \u0646\u0638\u0631 \u0639\u0645\u0644\u06A9\u0631\u062F \u0648 \u0638\u0627\u0647\u0631 \u0628\u0647 \u062F\u0646\u062F\u0627\u0646 \u0637\u0628\u06CC\u0639\u06CC \u0627\u0633\u062A. \u062F\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u067E\u06CC\u0634 \u0627\u0632 \u062C\u0631\u0627\u062D\u06CC\u060C \u0648\u0636\u0639\u06CC\u062A \u062A\u0631\u0627\u06A9\u0645 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0641\u06A9 \u0628\u0627 \u062A\u0635\u0648\u06CC\u0631\u0628\u0631\u062F\u0627\u0631\u06CC \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0628\u0631\u0631\u0633\u06CC \u0634\u062F\u0647 \u0648 \u0645\u0648\u0642\u0639\u06CC\u062A \u062F\u0642\u06CC\u0642 \u067E\u0627\u06CC\u0647 \u0628\u0627 \u06AF\u0627\u06CC\u062F \u062C\u0631\u0627\u062D\u06CC \u0637\u0631\u0627\u062D\u06CC \u0645\u06CC\u200C\u0634\u0648\u062F.</p>
<h3>\u0645\u0632\u0627\u06CC\u0627\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0628\u0627 \u0637\u0631\u0627\u062D\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644</h3>
<ul>
<li>\u062D\u0641\u0638 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0641\u06A9 \u0648 \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u062A\u062D\u0644\u06CC\u0644 \u0644\u062B\u0647</li>
<li>\u0639\u062F\u0645 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u062A\u0631\u0627\u0634 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0633\u0627\u0644\u0645 \u0645\u062C\u0627\u0648\u0631</li>
<li>\u062A\u0648\u0632\u06CC\u0639 \u0645\u062A\u0648\u0627\u0632\u0646 \u0641\u0634\u0627\u0631 \u062C\u0648\u06CC\u062F\u0646 \u0648 \u0637\u0648\u0644 \u0639\u0645\u0631 \u0628\u0627\u0644\u0627 \u062F\u0631 \u0635\u0648\u0631\u062A \u0631\u0639\u0627\u06CC\u062A \u0628\u0647\u062F\u0627\u0634\u062A</li>
</ul>`,
    iconName: "ShieldCheck",
    coverImage: CLINIC_IMAGES.implantService,
    priceFrom: 115e5,
    priceTo: 24e6,
    durationMinutes: 60,
    sessionsCount: "\u06F2 \u062A\u0627 \u06F3 \u062C\u0644\u0633\u0647",
    recoveryTime: "\u06F4\u06F8 \u062A\u0627 \u06F7\u06F2 \u0633\u0627\u0639\u062A \u0646\u0642\u0627\u0647\u062A \u0627\u0648\u0644\u06CC\u0647\u060C \u062C\u0648\u0634 \u062E\u0648\u0631\u062F\u0646 \u067E\u0627\u06CC\u0647 \u06F2 \u062A\u0627 \u06F4 \u0645\u0627\u0647",
    idealFor: [
      "\u0627\u0641\u0631\u0627\u062F \u062F\u0627\u0631\u0627\u06CC \u06CC\u06A9 \u06CC\u0627 \u0686\u0646\u062F \u062F\u0646\u062F\u0627\u0646 \u0627\u0632 \u062F\u0633\u062A \u0631\u0641\u062A\u0647",
      "\u0628\u06CC\u0645\u0627\u0631\u0627\u0646\u06CC \u06A9\u0647 \u0628\u0647 \u062F\u0646\u0628\u0627\u0644 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u062B\u0627\u0628\u062A \u0628\u0647 \u062C\u0627\u06CC \u062F\u0646\u062F\u0627\u0646 \u0645\u0635\u0646\u0648\u0639\u06CC \u0647\u0633\u062A\u0646\u062F",
      "\u0627\u0641\u0631\u0627\u062F\u06CC \u0628\u0627 \u062A\u0631\u0627\u06A9\u0645 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u06A9\u0627\u0641\u06CC \u06CC\u0627 \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u067E\u06CC\u0648\u0646\u062F \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u06A9\u0646\u062A\u0631\u0644\u200C\u0634\u062F\u0647"
    ],
    steps: [
      { title: "\u0645\u0639\u0627\u06CC\u0646\u0647 \u0648 \u0627\u0633\u06A9\u0646 \u0633\u0647\u200C\u0628\u0639\u062F\u06CC", description: "\u0628\u0631\u0631\u0633\u06CC \u0627\u0631\u062A\u0641\u0627\u0639 \u0648 \u0639\u0631\u0636 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0641\u06A9 \u0648 \u0637\u0631\u0627\u062D\u06CC \u0645\u0648\u0642\u0639\u06CC\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A." },
      { title: "\u06A9\u0627\u0634\u062A \u067E\u0627\u06CC\u0647 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645\u06CC", description: "\u0642\u0631\u0627\u0631\u06AF\u06CC\u0631\u06CC \u067E\u0627\u06CC\u0647 \u062A\u062D\u062A \u0628\u06CC\u200C\u062D\u0633\u06CC \u0645\u0648\u0636\u0639\u06CC \u0645\u062F\u0631\u0646 \u0628\u0627 \u06A9\u0645\u062A\u0631\u06CC\u0646 \u062A\u0647\u0627\u062C\u0645." },
      { title: "\u062F\u0648\u0631\u0647 \u0627\u0633\u062A\u0626\u0648\u0627\u06CC\u0646\u062A\u06AF\u0631\u06CC\u0634\u0646", description: "\u0641\u0631\u0635\u062A \u0628\u0631\u0627\u06CC \u062C\u0648\u0634 \u062E\u0648\u0631\u062F\u0646 \u0628\u06CC\u0648\u0644\u0648\u0698\u06CC\u06A9 \u067E\u0627\u06CC\u0647 \u0628\u0627 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0641\u06A9." },
      { title: "\u0642\u0627\u0644\u0628\u200C\u06AF\u06CC\u0631\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u0648 \u0646\u0635\u0628 \u0631\u0648\u06A9\u0634", description: "\u0627\u0633\u06A9\u0646 \u062F\u0642\u06CC\u0642 \u0648 \u0646\u0635\u0628 \u0631\u0648\u06A9\u0634 \u0632\u06CC\u0631\u06A9\u0648\u0646\u06CC\u0627 \u06CC\u0627 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0647\u0645\u0631\u0646\u06AF \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627." }
    ],
    faqs: [
      { question: "\u0622\u06CC\u0627 \u062C\u0631\u0627\u062D\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0631\u062F \u062F\u0627\u0631\u062F\u061F", answer: "\u062D\u06CC\u0646 \u062C\u0631\u0627\u062D\u06CC \u0627\u0632 \u0628\u06CC\u200C\u062D\u0633\u06CC \u0645\u0648\u0636\u0639\u06CC \u06A9\u0627\u0645\u0644 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u062A\u0627 \u062F\u0631\u062F\u06CC \u0627\u062D\u0633\u0627\u0633 \u0646\u06A9\u0646\u06CC\u062F\u061B \u067E\u0633 \u0627\u0632 \u0631\u0641\u0639 \u0628\u06CC\u200C\u062D\u0633\u06CC \u0646\u06CC\u0632 \u062F\u0631\u062F \u062E\u0641\u06CC\u0641 \u0628\u0627 \u0645\u0633\u06A9\u0646\u200C\u0647\u0627\u06CC \u062A\u062C\u0648\u06CC\u0632\u06CC \u06A9\u0646\u062A\u0631\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F." },
      { question: "\u0639\u0645\u0631 \u0645\u0641\u06CC\u062F \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0686\u0642\u062F\u0631 \u0627\u0633\u062A\u061F", answer: "\u062F\u0631 \u0635\u0648\u0631\u062A \u0631\u0639\u0627\u06CC\u062A \u0628\u0647\u062F\u0627\u0634\u062A \u062F\u0642\u06CC\u0642 \u062F\u0647\u0627\u0646\u060C \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0646\u062E \u062F\u0646\u062F\u0627\u0646 \u0645\u062E\u0635\u0648\u0635 \u0648 \u0645\u0639\u0627\u06CC\u0646\u0647 \u0633\u0627\u0644\u0627\u0646\u0647\u060C \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062F\u0647\u0647\u200C\u0647\u0627 \u0628\u062F\u0648\u0646 \u0645\u0634\u06A9\u0644 \u06A9\u0627\u0631 \u06A9\u0646\u062F." }
    ],
    active: true,
    order: 1
  },
  {
    id: "srv-laminate",
    slug: "ceramic-laminate",
    title: "\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC (\u067E\u0631\u0633\u0644\u0646 \u0648\u0646\u06CC\u0631)",
    shortDescription: "\u067E\u0648\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0638\u0631\u06CC\u0641 \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0628\u0627 \u062B\u0628\u0627\u062A \u0631\u0646\u06AF \u0628\u0627\u0644\u0627 \u0628\u0631\u0627\u06CC \u0627\u0635\u0644\u0627\u062D \u0641\u0631\u0645\u060C \u0631\u0646\u06AF \u0648 \u0641\u0648\u0627\u0635\u0644 \u062F\u0646\u062F\u0627\u0646\u06CC.",
    fullDescription: `<p>\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0627\u0632 \u0633\u0631\u0627\u0645\u06CC\u06A9\u200C\u0647\u0627\u06CC \u0645\u0647\u0646\u062F\u0633\u06CC\u200C\u0634\u062F\u0647 \u067E\u0632\u0634\u06A9\u06CC \u0645\u0627\u0646\u0646\u062F E-Max \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u06A9\u0647 \u062F\u0631\u062E\u0634\u0634 \u0648 \u0634\u0641\u0627\u0641\u06CC\u062A \u0628\u0633\u06CC\u0627\u0631 \u0646\u0632\u062F\u06CC\u06A9\u06CC \u0628\u0647 \u0645\u06CC\u0646\u0627\u06CC \u0637\u0628\u06CC\u0639\u06CC \u062F\u0646\u062F\u0627\u0646 \u062F\u0627\u0631\u062F \u0648 \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u0631\u0646\u06AF\u200C\u062F\u0627\u0646\u0647\u200C\u0647\u0627\u06CC \u0686\u0627\u06CC \u0648 \u0642\u0647\u0648\u0647 \u0645\u0642\u0627\u0648\u0645 \u0627\u0633\u062A.</p>
<h3>\u0686\u0647 \u0632\u0645\u0627\u0646\u06CC \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0645\u06CC\u200C\u0634\u0648\u062F\u061F</h3>
<ul>
<li>\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0646\u06AF\u200C\u0647\u0627\u06CC \u0645\u0642\u0627\u0648\u0645 \u0628\u0647 \u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF</li>
<li>\u0641\u0648\u0627\u0635\u0644 \u0628\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646\u06CC \u06CC\u0627 \u0646\u0627\u0647\u0645\u0627\u0647\u0646\u06AF\u06CC\u200C\u0647\u0627\u06CC \u062E\u0641\u06CC\u0641 \u062A\u0627 \u0645\u062A\u0648\u0633\u0637</li>
<li>\u0644\u0628\u200C\u067E\u0631\u06CC\u062F\u06AF\u06CC \u0648 \u0633\u0627\u06CC\u0634 \u0644\u0628\u0647\u200C\u0647\u0627\u06CC \u062F\u0646\u062F\u0627\u0646\u06CC</li>
</ul>`,
    iconName: "Sparkles",
    coverImage: CLINIC_IMAGES.smileWhite,
    priceFrom: 75e5,
    priceTo: 11e6,
    durationMinutes: 60,
    sessionsCount: "\u06F2 \u062A\u0627 \u06F3 \u062C\u0644\u0633\u0647",
    recoveryTime: "\u0628\u062F\u0648\u0646 \u062F\u0648\u0631\u0647 \u0646\u0642\u0627\u0647\u062A\u061B \u0628\u0627\u0632\u06AF\u0634\u062A \u0641\u0648\u0631\u06CC \u0628\u0647 \u0641\u0639\u0627\u0644\u06CC\u062A \u0631\u0648\u0632\u0645\u0631\u0647",
    idealFor: [
      "\u062F\u0627\u0648\u0637\u0644\u0628\u0627\u0646 \u0627\u0635\u0644\u0627\u062D \u0637\u0631\u062D \u0644\u0628\u062E\u0646\u062F \u0628\u0627 \u0645\u0627\u0646\u062F\u06AF\u0627\u0631\u06CC \u0637\u0648\u0644\u0627\u0646\u06CC \u0648 \u062B\u0628\u0627\u062A \u0631\u0646\u06AF",
      "\u0627\u0641\u0631\u0627\u062F \u0628\u0627 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0628\u062F\u0631\u0646\u06AF\u060C \u06A9\u0648\u062A\u0627\u0647 \u06CC\u0627 \u062F\u0627\u0631\u0627\u06CC \u0641\u0627\u0635\u0644\u0647",
      "\u06A9\u0633\u0627\u0646\u06CC \u06A9\u0647 \u0628\u0647 \u062F\u0646\u0628\u0627\u0644 \u0638\u0627\u0647\u0631 \u0634\u0641\u0627\u0641 \u0648 \u0637\u0628\u06CC\u0639\u06CC \u0646\u0632\u062F\u06CC\u06A9 \u0628\u0647 \u0645\u06CC\u0646\u0627\u06CC \u062F\u0646\u062F\u0627\u0646 \u0647\u0633\u062A\u0646\u062F"
    ],
    steps: [
      { title: "\u0637\u0631\u0627\u062D\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u0644\u0628\u062E\u0646\u062F", description: "\u062B\u0628\u062A \u0639\u06A9\u0633\u060C \u0627\u0633\u06A9\u0646 \u0648 \u062A\u0633\u062A \u0645\u0627\u06A9\u0627\u067E \u0631\u0648\u06CC \u062F\u0646\u062F\u0627\u0646 \u067E\u06CC\u0634 \u0627\u0632 \u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC." },
      { title: "\u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0645\u062D\u0627\u0641\u0638\u0647\u200C\u06A9\u0627\u0631\u0627\u0646\u0647 \u0648 \u0627\u0633\u06A9\u0646", description: "\u062A\u0631\u0627\u0634 \u0628\u0633\u06CC\u0627\u0631 \u0638\u0631\u06CC\u0641 \u062F\u0631 \u0644\u0627\u06CC\u0647 \u0633\u0637\u062D\u06CC \u0645\u06CC\u0646\u0627 \u0648 \u0627\u0631\u0633\u0627\u0644 \u0627\u0633\u06A9\u0646 \u0628\u0647 \u0644\u0627\u0628\u0631\u0627\u062A\u0648\u0627\u0631." },
      { title: "\u0628\u0627\u0646\u062F\u06CC\u0646\u06AF \u0646\u0647\u0627\u06CC\u06CC", description: "\u0628\u0631\u0631\u0633\u06CC \u062A\u0637\u0627\u0628\u0642 \u0631\u0646\u06AF \u0648 \u0641\u0631\u0645 \u0648 \u0686\u0633\u0628\u0627\u0646\u062F\u0646 \u0642\u0637\u0639\u06CC \u0628\u0627 \u0633\u0645\u0627\u0646 \u0631\u0632\u06CC\u0646\u06CC." }
    ],
    faqs: [
      { question: "\u0622\u06CC\u0627 \u0644\u0645\u06CC\u0646\u062A \u0628\u0627\u0639\u062B \u0622\u0633\u06CC\u0628 \u0628\u0647 \u062F\u0646\u062F\u0627\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F", answer: "\u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u062A\u0646\u0647\u0627 \u062F\u0631 \u0633\u0637\u062D \u0646\u0627\u0632\u06A9\u06CC \u0627\u0632 \u0645\u06CC\u0646\u0627 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u062F\u0631 \u0645\u0648\u0627\u0631\u062F \u0645\u0646\u0627\u0633\u0628 \u0628\u0627 \u062D\u062F\u0627\u0642\u0644 \u062F\u0633\u062A\u06A9\u0627\u0631\u06CC (\u0646\u0627\u0646\u0648 \u0648\u0646\u06CC\u0631) \u0642\u0627\u0628\u0644 \u0627\u062C\u0631\u0627\u0633\u062A." }
    ],
    active: true,
    order: 2
  },
  {
    id: "srv-composite",
    slug: "composite-veneer",
    title: "\u0648\u0646\u06CC\u0631 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0632\u06CC\u0628\u0627\u06CC\u06CC",
    shortDescription: "\u0627\u0635\u0644\u0627\u062D \u0641\u0631\u0645 \u0648 \u0631\u0646\u06AF \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u062F\u0631 \u06CC\u06A9 \u062C\u0644\u0633\u0647 \u0628\u0627 \u0631\u0632\u06CC\u0646\u200C\u0647\u0627\u06CC \u0646\u0627\u0646\u0648\u0647\u06CC\u0628\u0631\u06CC\u062F \u0628\u062F\u0648\u0646 \u062A\u0631\u0627\u0634 \u06CC\u0627 \u0628\u0627 \u062D\u062F\u0627\u0642\u0644 \u062A\u0631\u0627\u0634.",
    fullDescription: `<p>\u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631 \u0631\u0648\u0634\u06CC \u0645\u062D\u0627\u0641\u0638\u0647\u200C\u06A9\u0627\u0631\u0627\u0646\u0647 \u0648 \u0645\u0646\u0639\u0637\u0641 \u0627\u0633\u062A \u06A9\u0647 \u062F\u0631 \u0622\u0646 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9 \u0632\u06CC\u0628\u0627\u06CC\u06CC \u0644\u0627\u06CC\u0647\u200C\u0647\u0627\u06CC \u0631\u0632\u06CC\u0646 \u0647\u0645\u0631\u0646\u06AF \u062F\u0646\u062F\u0627\u0646 \u0631\u0627 \u0645\u0633\u062A\u0642\u06CC\u0645\u0627\u064B \u0631\u0648\u06CC \u0633\u0637\u062D \u062F\u0646\u062F\u0627\u0646 \u0634\u06A9\u0644\u200C\u062F\u0647\u06CC \u0648 \u067E\u0627\u0644\u06CC\u0634 \u0645\u06CC\u200C\u06A9\u0646\u062F.</p>`,
    iconName: "Smile",
    coverImage: CLINIC_IMAGES.smileComposite,
    priceFrom: 32e5,
    priceTo: 55e5,
    durationMinutes: 90,
    sessionsCount: "\u06F1 \u062A\u0627 \u06F2 \u062C\u0644\u0633\u0647",
    recoveryTime: "\u0628\u062F\u0648\u0646 \u0646\u0642\u0627\u0647\u062A\u061B \u067E\u0627\u0644\u06CC\u0634 \u062F\u0648\u0631\u0647\u200C\u0627\u06CC \u0647\u0631 \u06F6 \u0645\u0627\u0647 \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F",
    idealFor: [
      "\u0627\u0641\u0631\u0627\u062F \u0645\u0627\u06CC\u0644 \u0628\u0647 \u0627\u0635\u0644\u0627\u062D \u0633\u0631\u06CC\u0639 \u0644\u0628\u062E\u0646\u062F \u0628\u062F\u0648\u0646 \u062A\u0631\u0627\u0634 \u062F\u0646\u062F\u0627\u0646",
      "\u062A\u0631\u0645\u06CC\u0645 \u0644\u0628\u200C\u067E\u0631\u06CC\u062F\u06AF\u06CC \u0648 \u0628\u0633\u062A\u0646 \u0641\u0636\u0627\u0647\u0627\u06CC \u0628\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646\u06CC \u062E\u0641\u06CC\u0641",
      "\u06AF\u0632\u06CC\u0646\u0647\u200C\u0627\u06CC \u0627\u0642\u062A\u0635\u0627\u062F\u06CC\u200C\u062A\u0631 \u0648 \u0642\u0627\u0628\u0644 \u062A\u0631\u0645\u06CC\u0645 \u0646\u0633\u0628\u062A \u0628\u0647 \u0644\u0645\u06CC\u0646\u062A"
    ],
    steps: [
      { title: "\u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u06CC\u062F \u0631\u0646\u06AF\u06CC \u0648 \u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC", description: "\u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0633\u0637\u062D \u062F\u0646\u062F\u0627\u0646 \u0648 \u0647\u0645\u0627\u0647\u0646\u06AF\u200C\u0633\u0627\u0632\u06CC \u0631\u0646\u06AF \u0628\u0627 \u0686\u0647\u0631\u0647." },
      { title: "\u0644\u0627\u06CC\u0647\u200C\u06AF\u0630\u0627\u0631\u06CC \u0647\u0646\u0631\u06CC \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A", description: "\u0641\u0631\u0645\u200C\u062F\u0647\u06CC \u062F\u0642\u06CC\u0642 \u0622\u0646\u0627\u062A\u0648\u0645\u06CC\u06A9 \u0648 \u0644\u0627\u06CC\u062A\u200C\u06A9\u06CC\u0648\u0631 \u0647\u0631 \u0648\u0627\u062D\u062F." },
      { title: "\u0641\u06CC\u0646\u06CC\u0634\u06CC\u0646\u06AF \u0648 \u067E\u0627\u0644\u06CC\u0634 \u0622\u06CC\u0646\u0647\u200C\u0627\u06CC", description: "\u0627\u06CC\u062C\u0627\u062F \u0633\u0637\u062D \u0635\u06CC\u0642\u0644\u06CC \u0628\u0631\u0627\u06CC \u06A9\u0627\u0647\u0634 \u0631\u0646\u06AF\u200C\u067E\u0630\u06CC\u0631\u06CC." }
    ],
    faqs: [
      { question: "\u062A\u0641\u0627\u0648\u062A \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0628\u0627 \u0644\u0645\u06CC\u0646\u062A \u0686\u06CC\u0633\u062A\u061F", answer: "\u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u062F\u0631 \u06CC\u06A9 \u062C\u0644\u0633\u0647 \u0628\u062F\u0648\u0646 \u062A\u0631\u0627\u0634 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0642\u0627\u0628\u0644 \u062A\u0631\u0645\u06CC\u0645 \u0627\u0633\u062A\u061B \u0644\u0645\u06CC\u0646\u062A \u0644\u0627\u0628\u0631\u0627\u062A\u0648\u0627\u0631\u06CC \u0627\u0633\u062A \u0648 \u062B\u0628\u0627\u062A \u0631\u0646\u06AF \u0648 \u0645\u0627\u0646\u062F\u06AF\u0627\u0631\u06CC \u0628\u0627\u0644\u0627\u062A\u0631\u06CC \u062F\u0627\u0631\u062F." }
    ],
    active: true,
    order: 3
  },
  {
    id: "srv-orthodontics",
    slug: "orthodontics",
    title: "\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0634\u0641\u0627\u0641 \u0648 \u062B\u0627\u0628\u062A",
    shortDescription: "\u0631\u062F\u06CC\u0641 \u06A9\u0631\u062F\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0648 \u0627\u0635\u0644\u0627\u062D \u0646\u0627\u0647\u0646\u062C\u0627\u0631\u06CC\u200C\u0647\u0627\u06CC \u0641\u06A9\u06CC \u0628\u0627 \u0627\u0644\u0627\u06CC\u0646\u0631\u0647\u0627\u06CC \u0634\u0641\u0627\u0641 \u06CC\u0627 \u0628\u0631\u0627\u06A9\u062A\u200C\u0647\u0627\u06CC \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0648 \u0641\u0644\u0632\u06CC.",
    fullDescription: `<p>\u062F\u0631\u0645\u0627\u0646 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0639\u0644\u0627\u0648\u0647 \u0628\u0631 \u0632\u06CC\u0628\u0627\u06CC\u06CC \u0644\u0628\u062E\u0646\u062F\u060C \u0628\u0627 \u062A\u0646\u0638\u06CC\u0645 \u062C\u0641\u062A\u200C\u0634\u062F\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0633\u0644\u0627\u0645\u062A \u0644\u062B\u0647 \u0648 \u0645\u0641\u0635\u0644 \u0641\u06A9\u06CC \u0631\u0627 \u0628\u0647\u0628\u0648\u062F \u0645\u06CC\u200C\u0628\u062E\u0634\u062F. \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0647\u0631 \u062F\u0648 \u0631\u0648\u0634 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0645\u062A\u062D\u0631\u06A9 \u0634\u0641\u0627\u0641 \u0648 \u062B\u0627\u0628\u062A \u0631\u0627 \u0627\u0631\u0627\u0626\u0647 \u0645\u06CC\u200C\u062F\u0647\u062F.</p>`,
    iconName: "Activity",
    coverImage: CLINIC_IMAGES.clearAligner,
    priceFrom: 24e6,
    priceTo: 52e6,
    durationMinutes: 45,
    sessionsCount: "\u0648\u06CC\u0632\u06CC\u062A\u200C\u0647\u0627\u06CC \u0645\u0627\u0647\u0627\u0646\u0647 (\u06F6 \u062A\u0627 \u06F1\u06F8 \u0645\u0627\u0647)",
    recoveryTime: "\u0627\u062D\u0633\u0627\u0633 \u0641\u0634\u0627\u0631 \u062E\u0641\u06CC\u0641 \u062F\u0631 \u06F2 \u062A\u0627 \u06F3 \u0631\u0648\u0632 \u0627\u0648\u0644 \u0647\u0631 \u062A\u0646\u0638\u06CC\u0645",
    idealFor: [
      "\u0634\u0644\u0648\u063A\u06CC\u060C \u0686\u0631\u062E\u0634 \u06CC\u0627 \u0641\u0627\u0635\u0644\u0647 \u0628\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u062F\u0631 \u0646\u0648\u062C\u0648\u0627\u0646\u0627\u0646 \u0648 \u0628\u0632\u0631\u06AF\u0633\u0627\u0644\u0627\u0646",
      "\u0627\u0641\u0631\u0627\u062F\u06CC \u06A9\u0647 \u0638\u0627\u0647\u0631 \u0646\u0627\u0645\u0631\u0626\u06CC \u0627\u0644\u0627\u06CC\u0646\u0631 \u0634\u0641\u0627\u0641 \u0631\u0627 \u062A\u0631\u062C\u06CC\u062D \u0645\u06CC\u200C\u062F\u0647\u0646\u062F",
      "\u0627\u0635\u0644\u0627\u062D \u062C\u0644\u0648 \u06CC\u0627 \u0639\u0642\u0628 \u0628\u0648\u062F\u0646 \u0631\u0648\u0627\u0628\u0637 \u062F\u0646\u062F\u0627\u0646\u06CC"
    ],
    steps: [
      { title: "\u0641\u0648\u062A\u0648\u06AF\u0631\u0627\u0641\u06CC \u0648 \u0627\u0633\u06A9\u0646 \u0641\u06A9", description: "\u0627\u0631\u0632\u06CC\u0627\u0628\u06CC \u06A9\u0627\u0645\u0644 \u0631\u0648\u0627\u0628\u0637 \u062F\u0646\u062F\u0627\u0646\u06CC \u0648 \u0641\u06A9\u06CC." },
      { title: "\u0634\u0631\u0648\u0639 \u062F\u0631\u0645\u0627\u0646 \u0648 \u0646\u0635\u0628 \u0633\u06CC\u0633\u062A\u0645", description: "\u062A\u062D\u0648\u06CC\u0644 \u067E\u0644\u0627\u06A9\u200C\u0647\u0627\u06CC \u0634\u0641\u0627\u0641 \u06CC\u0627 \u0646\u0635\u0628 \u0628\u0631\u0627\u06A9\u062A\u200C\u0647\u0627." },
      { title: "\u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0645\u0646\u0638\u0645 \u0648 \u0631\u06CC\u062A\u06CC\u0646\u0631", description: "\u06A9\u0646\u062A\u0631\u0644 \u0645\u0627\u0647\u0627\u0646\u0647 \u0648 \u062A\u062D\u0648\u06CC\u0644 \u0646\u06AF\u0647\u062F\u0627\u0631\u0646\u062F\u0647 \u067E\u0633 \u0627\u0632 \u0627\u062A\u0645\u0627\u0645 \u062F\u0631\u0645\u0627\u0646." }
    ],
    faqs: [
      { question: "\u0622\u06CC\u0627 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u062F\u0631 \u0628\u0632\u0631\u06AF\u0633\u0627\u0644\u06CC \u0647\u0645 \u0627\u0645\u06A9\u0627\u0646\u200C\u067E\u0630\u06CC\u0631 \u0627\u0633\u062A\u061F", answer: "\u0628\u0644\u0647\u060C \u062A\u0627 \u0632\u0645\u0627\u0646\u06CC \u06A9\u0647 \u0628\u0627\u0641\u062A \u0644\u062B\u0647 \u0648 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0633\u0627\u0644\u0645 \u0628\u0627\u0634\u062F\u060C \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u0633\u0646\u06CC \u0628\u0631\u0627\u06CC \u062D\u0631\u06A9\u062A \u062F\u0627\u062F\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F." }
    ],
    active: true,
    order: 4
  },
  {
    id: "srv-bleaching",
    slug: "teeth-bleaching",
    title: "\u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF \u0648 \u0633\u0641\u06CC\u062F \u06A9\u0631\u062F\u0646 \u062F\u0646\u062F\u0627\u0646",
    shortDescription: "\u0631\u0648\u0634\u0646\u200C\u0633\u0627\u0632\u06CC \u0627\u06CC\u0645\u0646 \u0631\u0646\u06AF \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0628\u0627 \u0698\u0644\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0645\u0637\u0628\u06CC \u0648 \u06A9\u06CC\u062A\u200C\u0647\u0627\u06CC \u062E\u0627\u0646\u06AF\u06CC \u062A\u062D\u062A \u0646\u0638\u0631 \u067E\u0632\u0634\u06A9.",
    fullDescription: `<p>\u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u062F\u0631 \u0645\u0637\u0628 \u0628\u062F\u0648\u0646 \u0622\u0633\u06CC\u0628 \u0628\u0647 \u0633\u0627\u062E\u062A\u0627\u0631 \u0645\u06CC\u0646\u0627\u06CC \u062F\u0646\u062F\u0627\u0646\u060C \u0631\u0646\u06AF\u200C\u062F\u0627\u0646\u0647\u200C\u0647\u0627\u06CC \u0639\u0645\u0642\u06CC \u0646\u0627\u0634\u06CC \u0627\u0632 \u06AF\u0630\u0631 \u0632\u0645\u0627\u0646\u060C \u0642\u0647\u0648\u0647 \u0648 \u0686\u0627\u06CC \u0631\u0627 \u0628\u0631\u0637\u0631\u0641 \u06A9\u0631\u062F\u0647 \u0648 \u0644\u0628\u062E\u0646\u062F \u0631\u0627 \u0686\u0646\u062F \u062F\u0631\u062C\u0647 \u0631\u0648\u0634\u0646\u200C\u062A\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F.</p>`,
    iconName: "Sun",
    coverImage: CLINIC_IMAGES.smilingWoman,
    priceFrom: 38e5,
    priceTo: 62e5,
    durationMinutes: 60,
    sessionsCount: "\u06F1 \u062C\u0644\u0633\u0647 \u0645\u0637\u0628\u06CC",
    recoveryTime: "\u062D\u0633\u0627\u0633\u06CC\u062A \u06AF\u0630\u0631\u0627 \u062A\u0627 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u06A9\u0647 \u0628\u0627 \u0698\u0644 \u0636\u062F\u062D\u0633\u0627\u0633\u06CC\u062A \u06A9\u0646\u062A\u0631\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F",
    idealFor: [
      "\u0632\u0631\u062F\u0634\u062F\u06AF\u06CC \u06CC\u06A9\u0646\u0648\u0627\u062E\u062A \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0637\u0628\u06CC\u0639\u06CC",
      "\u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u067E\u06CC\u0634 \u0627\u0632 \u0645\u0631\u0627\u0633\u0645 \u06CC\u0627 \u067E\u06CC\u0634 \u0627\u0632 \u0644\u0645\u06CC\u0646\u062A/\u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A",
      "\u0627\u0641\u0631\u0627\u062F \u0628\u062F\u0648\u0646 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u0628\u0627\u0632 \u0648 \u0628\u0627 \u0644\u062B\u0647 \u0633\u0627\u0644\u0645"
    ],
    steps: [
      { title: "\u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u0648 \u0645\u062D\u0627\u0641\u0638\u062A \u0627\u0632 \u0644\u062B\u0647", description: "\u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0633\u0637\u062D \u062F\u0646\u062F\u0627\u0646 \u0648 \u0627\u06CC\u0632\u0648\u0644\u0647 \u06A9\u0631\u062F\u0646 \u06A9\u0627\u0645\u0644 \u0644\u062B\u0647\u200C\u0647\u0627." },
      { title: "\u0627\u0639\u0645\u0627\u0644 \u0698\u0644 \u0633\u0641\u06CC\u062F\u06A9\u0646\u0646\u062F\u0647", description: "\u0627\u062C\u0631\u0627\u06CC \u06F2 \u062A\u0627 \u06F3 \u0633\u06CC\u06A9\u0644 \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647\u200C\u0627\u06CC \u0628\u0627 \u06A9\u0646\u062A\u0631\u0644 \u0645\u062F\u0627\u0648\u0645." },
      { title: "\u0641\u0644\u0648\u0631\u0627\u06CC\u062F\u062A\u0631\u0627\u067E\u06CC \u067E\u0627\u06CC\u0627\u0646\u06CC", description: "\u06A9\u0627\u0647\u0634 \u062D\u0633\u0627\u0633\u06CC\u062A \u0648 \u062A\u062B\u0628\u06CC\u062A \u0646\u062A\u06CC\u062C\u0647." }
    ],
    faqs: [
      { question: "\u0622\u06CC\u0627 \u0631\u0648\u06A9\u0634 \u0648 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0642\u0628\u0644\u06CC \u0647\u0645 \u0633\u0641\u06CC\u062F \u0645\u06CC\u200C\u0634\u0648\u0646\u062F\u061F", answer: "\u062E\u06CC\u0631\u060C \u0698\u0644 \u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF \u062A\u0646\u0647\u0627 \u0631\u0648\u06CC \u0645\u06CC\u0646\u0627\u06CC \u062F\u0646\u062F\u0627\u0646 \u0637\u0628\u06CC\u0639\u06CC \u0627\u062B\u0631 \u0645\u06CC\u200C\u06AF\u0630\u0627\u0631\u062F \u0648 \u0631\u0646\u06AF \u062A\u0631\u0645\u06CC\u0645\u200C\u0647\u0627 \u0631\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u0646\u0645\u06CC\u200C\u062F\u0647\u062F." }
    ],
    active: true,
    order: 5
  },
  {
    id: "srv-pediatric",
    slug: "pediatric-dentistry",
    title: "\u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062A\u062E\u0635\u0635\u06CC \u0627\u0637\u0641\u0627\u0644",
    shortDescription: "\u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC\u060C \u0641\u0644\u0648\u0631\u0627\u06CC\u062F\u062A\u0631\u0627\u067E\u06CC\u060C \u0641\u06CC\u0634\u0648\u0631\u0633\u06CC\u0644\u0627\u0646\u062A \u0648 \u062A\u0631\u0645\u06CC\u0645 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0634\u06CC\u0631\u06CC \u062F\u0631 \u0645\u062D\u06CC\u0637\u06CC \u0622\u0631\u0627\u0645 \u0648 \u062F\u0648\u0633\u062A\u200C\u062F\u0627\u0634\u062A\u0646\u06CC.",
    fullDescription: `<p>\u0646\u06AF\u0647\u062F\u0627\u0631\u06CC \u0627\u0632 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0634\u06CC\u0631\u06CC \u0628\u0631\u0627\u06CC \u062A\u063A\u0630\u06CC\u0647 \u0635\u062D\u06CC\u062D\u060C \u062A\u06A9\u0644\u0645 \u0648 \u062D\u0641\u0638 \u0641\u0636\u0627\u06CC \u0631\u0648\u06CC\u0634 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u062F\u0627\u0626\u0645\u06CC \u062D\u06CC\u0627\u062A\u06CC \u0627\u0633\u062A. \u0631\u0648\u06CC\u06A9\u0631\u062F \u0645\u0627 \u0628\u0627 \u06AF\u0641\u062A\u200C\u0648\u06AF\u0648 \u0648 \u0645\u0639\u0631\u0641\u06CC \u0622\u0631\u0627\u0645 \u0627\u0628\u0632\u0627\u0631\u0647\u0627\u060C \u062E\u0627\u0637\u0631\u0647\u200C\u0627\u06CC \u0645\u062B\u0628\u062A \u0628\u0631\u0627\u06CC \u06A9\u0648\u062F\u06A9 \u0645\u06CC\u200C\u0633\u0627\u0632\u062F.</p>`,
    iconName: "Baby",
    coverImage: CLINIC_IMAGES.childBrushing,
    priceFrom: 14e5,
    priceTo: 35e5,
    durationMinutes: 30,
    sessionsCount: "\u06F1 \u062C\u0644\u0633\u0647 \u06CC\u0627 \u062F\u0648\u0631\u0647\u200C\u0627\u06CC \u0647\u0631 \u06F6 \u0645\u0627\u0647",
    recoveryTime: "\u0628\u0627\u0632\u06AF\u0634\u062A \u0641\u0648\u0631\u06CC \u06A9\u0648\u062F\u06A9 \u0628\u0647 \u0628\u0631\u0646\u0627\u0645\u0647 \u0631\u0648\u0632\u0627\u0646\u0647",
    idealFor: [
      "\u06A9\u0648\u062F\u06A9\u0627\u0646 \u06F1 \u062A\u0627 \u06F1\u06F2 \u0633\u0627\u0644 \u062C\u0647\u062A \u0686\u06A9\u0627\u067E \u0648 \u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC",
      "\u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0622\u0633\u06CC\u0627\u06CC \u0627\u0648\u0644 \u062F\u0627\u0626\u0645\u06CC \u0628\u0627 \u0634\u06CC\u0627\u0631\u067E\u0648\u0634",
      "\u062F\u0631\u0645\u0627\u0646 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0634\u06CC\u0631\u06CC \u0628\u0627 \u0645\u0648\u0627\u062F \u0647\u0645\u0631\u0646\u06AF"
    ],
    steps: [
      { title: "\u0622\u0634\u0646\u0627\u06CC\u06CC \u0648 \u0645\u0639\u0627\u06CC\u0646\u0647 \u0628\u062F\u0648\u0646 \u0627\u0633\u062A\u0631\u0633", description: "\u0627\u06CC\u062C\u0627\u062F \u0627\u0631\u062A\u0628\u0627\u0637 \u0635\u0645\u06CC\u0645\u0627\u0646\u0647 \u0628\u0627 \u06A9\u0648\u062F\u06A9 \u067E\u06CC\u0634 \u0627\u0632 \u0645\u0639\u0627\u06CC\u0646\u0647." },
      { title: "\u0627\u0642\u062F\u0627\u0645 \u067E\u06CC\u0634\u06AF\u06CC\u0631\u0627\u0646\u0647 \u06CC\u0627 \u062A\u0631\u0645\u06CC\u0645", description: "\u0641\u0644\u0648\u0631\u0627\u06CC\u062F\u062A\u0631\u0627\u067E\u06CC\u060C \u0641\u06CC\u0634\u0648\u0631\u0633\u06CC\u0644\u0627\u0646\u062A \u06CC\u0627 \u062A\u0631\u0645\u06CC\u0645 \u062F\u0642\u06CC\u0642 \u062F\u0646\u062F\u0627\u0646 \u0634\u06CC\u0631\u06CC." },
      { title: "\u0622\u0645\u0648\u0632\u0634 \u0628\u0647\u062F\u0627\u0634\u062A \u0628\u0647 \u06A9\u0648\u062F\u06A9 \u0648 \u0648\u0627\u0644\u062F\u06CC\u0646", description: "\u0646\u062D\u0648\u0647 \u0635\u062D\u06CC\u062D \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u0645\u062A\u0646\u0627\u0633\u0628 \u0628\u0627 \u0633\u0646 \u06A9\u0648\u062F\u06A9." }
    ],
    faqs: [
      { question: "\u0627\u0648\u0644\u06CC\u0646 \u0645\u0639\u0627\u06CC\u0646\u0647 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u06A9\u0648\u062F\u06A9 \u0686\u0647 \u0633\u0646\u06CC \u0628\u0627\u06CC\u062F \u0628\u0627\u0634\u062F\u061F", answer: "\u062D\u062F\u0648\u062F \u06F6 \u0645\u0627\u0647 \u067E\u0633 \u0627\u0632 \u0631\u0648\u06CC\u0634 \u0627\u0648\u0644\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646 \u0634\u06CC\u0631\u06CC \u06CC\u0627 \u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0627 \u06CC\u06A9\u200C\u0633\u0627\u0644\u06AF\u06CC \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." }
    ],
    active: true,
    order: 6
  },
  {
    id: "srv-endodontics",
    slug: "root-canal-treatment",
    title: "\u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 (\u0639\u0635\u0628\u200C\u06A9\u0634\u06CC) \u0631\u0648\u062A\u0627\u0631\u06CC",
    shortDescription: "\u062D\u0641\u0638 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0622\u0633\u06CC\u0628\u200C\u062F\u06CC\u062F\u0647 \u0628\u0627 \u062F\u0633\u062A\u06AF\u0627\u0647 \u0631\u0648\u062A\u0627\u0631\u06CC \u0648 \u0627\u067E\u06A9\u0633 \u0644\u0648\u06A9\u06CC\u062A\u0648\u0631 \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644 \u062A\u062D\u062A \u0628\u06CC\u200C\u062D\u0633\u06CC \u0645\u0624\u062B\u0631.",
    fullDescription: `<p>\u0647\u0646\u06AF\u0627\u0645\u06CC \u06A9\u0647 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u0639\u0645\u06CC\u0642 \u0628\u0647 \u067E\u0627\u0644\u067E \u062F\u0646\u062F\u0627\u0646 \u0645\u06CC\u200C\u0631\u0633\u062F\u060C \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u062F\u0642\u06CC\u0642 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0627\u0632 \u06A9\u0634\u06CC\u062F\u0646 \u062F\u0646\u062F\u0627\u0646 \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u06A9\u0646\u062F. \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0631\u0648\u062A\u0627\u0631\u06CC \u0627\u0646\u0639\u0637\u0627\u0641\u200C\u067E\u0630\u06CC\u0631 \u0648 \u0627\u0646\u062F\u0627\u0632\u0647\u200C\u06AF\u06CC\u0631\u06CC \u0627\u0644\u06A9\u062A\u0631\u0648\u0646\u06CC\u06A9\u06CC \u0637\u0648\u0644 \u06A9\u0627\u0646\u0627\u0644 \u062F\u0642\u062A \u06A9\u0627\u0631 \u0631\u0627 \u0627\u0641\u0632\u0627\u06CC\u0634 \u0645\u06CC\u200C\u062F\u0647\u062F.</p>`,
    iconName: "Zap",
    coverImage: CLINIC_IMAGES.digitalDiagnosis,
    priceFrom: 29e5,
    priceTo: 58e5,
    durationMinutes: 60,
    sessionsCount: "\u06F1 \u062A\u0627 \u06F2 \u062C\u0644\u0633\u0647",
    recoveryTime: "\u0627\u062D\u0633\u0627\u0633 \u062D\u0633\u0627\u0633\u06CC\u062A \u062E\u0641\u06CC\u0641 \u0647\u0646\u06AF\u0627\u0645 \u062C\u0648\u06CC\u062F\u0646 \u062A\u0627 \u06F2\u2013\u06F3 \u0631\u0648\u0632 \u0637\u0628\u06CC\u0639\u06CC \u0627\u0633\u062A",
    idealFor: [
      "\u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u062F\u0686\u0627\u0631 \u062F\u0631\u062F \u0634\u0628\u0627\u0646\u0647 \u06CC\u0627 \u062D\u0633\u0627\u0633\u06CC\u062A \u0634\u062F\u06CC\u062F \u0628\u0647 \u06AF\u0631\u0645\u0627 \u0648 \u0633\u0631\u0645\u0627",
      "\u062F\u0631\u0645\u0627\u0646 \u0639\u0641\u0648\u0646\u062A \u06CC\u0627 \u0622\u0628\u0633\u0647 \u0631\u06CC\u0634\u0647 \u062F\u0646\u062F\u0627\u0646",
      "\u062F\u0631\u0645\u0627\u0646 \u0645\u062C\u062F\u062F \u0631\u06CC\u0634\u0647\u200C\u0647\u0627\u06CC\u06CC \u06A9\u0647 \u067E\u0631\u06A9\u0631\u062F\u06AF\u06CC \u0646\u0627\u0642\u0635 \u062F\u0627\u0634\u062A\u0647\u200C\u0627\u0646\u062F"
    ],
    steps: [
      { title: "\u0631\u0627\u062F\u06CC\u0648\u06AF\u0631\u0627\u0641\u06CC \u0648 \u0628\u06CC\u200C\u062D\u0633\u06CC \u0645\u0648\u0636\u0639\u06CC", description: "\u0628\u0631\u0631\u0633\u06CC \u062A\u0639\u062F\u0627\u062F \u0648 \u0627\u0646\u062D\u0646\u0627\u06CC \u06A9\u0627\u0646\u0627\u0644\u200C\u0647\u0627 \u0648 \u0628\u06CC\u200C\u062D\u0633\u06CC \u06A9\u0627\u0645\u0644." },
      { title: "\u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0648 \u0634\u06A9\u0644\u200C\u062F\u0647\u06CC \u0631\u0648\u062A\u0627\u0631\u06CC", description: "\u0634\u0633\u062A\u200C\u0648\u0634\u0648\u06CC \u0636\u062F\u0639\u0641\u0648\u0646\u06CC\u200C\u06A9\u0646\u0646\u062F\u0647 \u0648 \u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u062F\u0642\u06CC\u0642 \u06A9\u0627\u0646\u0627\u0644\u200C\u0647\u0627." },
      { title: "\u067E\u0631\u06A9\u0631\u062F\u0646 \u06A9\u0627\u0646\u0627\u0644 \u0648 \u0627\u0631\u062C\u0627\u0639 \u0628\u0631\u0627\u06CC \u062A\u0631\u0645\u06CC\u0645 \u062A\u0627\u062C", description: "\u0645\u0647\u0631\u0648\u0645\u0648\u0645 \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0631\u06CC\u0634\u0647 \u0628\u0627 \u06AF\u0648\u062A\u0627\u067E\u0631\u06A9\u0627." }
    ],
    faqs: [
      { question: "\u0622\u06CC\u0627 \u0628\u0639\u062F \u0627\u0632 \u0639\u0635\u0628\u200C\u06A9\u0634\u06CC \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0631\u0648\u06A9\u0634 \u0647\u0633\u062A\u061F", answer: "\u062F\u0631 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0628\u06CC \u06CC\u0627 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC\u06CC \u06A9\u0647 \u062F\u06CC\u0648\u0627\u0631\u0647 \u0632\u06CC\u0627\u062F\u06CC \u0627\u0632 \u062F\u0633\u062A \u062F\u0627\u062F\u0647\u200C\u0627\u0646\u062F\u060C \u0628\u0631\u0627\u06CC \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0634\u06A9\u0633\u062A\u0646 \u062A\u0627\u062C \u0631\u0648\u06A9\u0634 \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." }
    ],
    active: true,
    order: 7
  },
  {
    id: "srv-surgery",
    slug: "oral-surgery",
    title: "\u062C\u0631\u0627\u062D\u06CC \u062F\u0646\u062F\u0627\u0646 \u0639\u0642\u0644 \u0648 \u0644\u062B\u0647",
    shortDescription: "\u062E\u0627\u0631\u062C \u06A9\u0631\u062F\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0644 \u0646\u0647\u0641\u062A\u0647\u060C \u0627\u0641\u0632\u0627\u06CC\u0634 \u0637\u0648\u0644 \u062A\u0627\u062C \u0648 \u062C\u0631\u0627\u062D\u06CC\u200C\u0647\u0627\u06CC \u0644\u062B\u0647 \u0628\u0627 \u0645\u0631\u0627\u0642\u0628\u062A \u062F\u0642\u06CC\u0642 \u067E\u0633 \u0627\u0632 \u0639\u0645\u0644.",
    fullDescription: `<p>\u062C\u0631\u0627\u062D\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0644 \u0646\u0647\u0641\u062A\u0647 \u0648 \u0646\u06CC\u0645\u0647\u200C\u0646\u0647\u0641\u062A\u0647 \u062F\u0631 \u0635\u0648\u0631\u062A \u0627\u06CC\u062C\u0627\u062F \u0641\u0634\u0627\u0631 \u0628\u0647 \u062F\u0646\u062F\u0627\u0646 \u06A9\u0646\u0627\u0631\u06CC \u06CC\u0627 \u0627\u0644\u062A\u0647\u0627\u0628 \u0644\u062B\u0647\u060C \u0628\u0627 \u06A9\u0645\u062A\u0631\u06CC\u0646 \u062F\u0633\u062A\u06A9\u0627\u0631\u06CC \u0628\u0627\u0641\u062A\u06CC \u0648 \u0628\u062E\u06CC\u0647\u200C\u0647\u0627\u06CC \u0638\u0631\u06CC\u0641 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F.</p>`,
    iconName: "Scissors",
    coverImage: CLINIC_IMAGES.dentalTools,
    priceFrom: 22e5,
    priceTo: 55e5,
    durationMinutes: 45,
    sessionsCount: "\u06F1 \u062C\u0644\u0633\u0647 \u062C\u0631\u0627\u062D\u06CC + \u06F1 \u062C\u0644\u0633\u0647 \u06A9\u0634\u06CC\u062F\u0646 \u0628\u062E\u06CC\u0647",
    recoveryTime: "\u06F3 \u062A\u0627 \u06F5 \u0631\u0648\u0632 \u0645\u0631\u0627\u0642\u0628\u062A \u063A\u0630\u0627\u06CC\u06CC \u0646\u0631\u0645 \u0648 \u06A9\u0645\u067E\u0631\u0633 \u0633\u0631\u062F \u062F\u0631 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u0627\u0648\u0644",
    idealFor: [
      "\u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0644 \u0646\u0647\u0641\u062A\u0647 \u06CC\u0627 \u06A9\u062C \u0631\u0648\u0626\u06CC\u062F\u0647",
      "\u0646\u06CC\u0627\u0632 \u0628\u0647 \u062C\u0631\u0627\u062D\u06CC \u0627\u0641\u0632\u0627\u06CC\u0634 \u0637\u0648\u0644 \u062A\u0627\u062C \u067E\u06CC\u0634 \u0627\u0632 \u0631\u0648\u06A9\u0634",
      "\u06A9\u06CC\u0633\u062A\u200C\u0647\u0627 \u0648 \u0636\u0627\u06CC\u0639\u0627\u062A \u062E\u0648\u0634\u200C\u062E\u06CC\u0645 \u0646\u0627\u062D\u06CC\u0647 \u062F\u0647\u0627\u0646"
    ],
    steps: [
      { title: "\u0628\u0631\u0631\u0633\u06CC \u0631\u0627\u062F\u06CC\u0648\u06AF\u0631\u0627\u0641\u06CC OPG \u06CC\u0627 CBCT", description: "\u062A\u0634\u062E\u06CC\u0635 \u0645\u062C\u0627\u0648\u0631\u062A \u0631\u06CC\u0634\u0647 \u0628\u0627 \u0639\u0635\u0628 \u0641\u06A9\u06CC \u0648 \u0633\u06CC\u0646\u0648\u0633." },
      { title: "\u062C\u0631\u0627\u062D\u06CC \u06A9\u0646\u062A\u0631\u0644\u200C\u0634\u062F\u0647", description: "\u062E\u0627\u0631\u062C\u200C\u0633\u0627\u0632\u06CC \u0622\u0631\u0627\u0645 \u062F\u0646\u062F\u0627\u0646 \u0648 \u0634\u0633\u062A\u200C\u0648\u0634\u0648\u06CC \u06A9\u0627\u0645\u0644 \u062D\u0641\u0631\u0647." },
      { title: "\u0628\u062E\u06CC\u0647 \u0648 \u062F\u0633\u062A\u0648\u0631\u0627\u0644\u0639\u0645\u0644 \u0645\u0631\u0627\u0642\u0628\u062A\u06CC", description: "\u0627\u0631\u0627\u0626\u0647 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u06A9\u062A\u0628\u06CC \u0645\u0631\u0627\u0642\u0628\u062A \u06F2\u06F4 \u0633\u0627\u0639\u062A \u0627\u0648\u0644 \u0648 \u0646\u0633\u062E\u0647." }
    ],
    faqs: [
      { question: "\u0647\u0645\u0647 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0644 \u0628\u0627\u06CC\u062F \u06A9\u0634\u06CC\u062F\u0647 \u0634\u0648\u0646\u062F\u061F", answer: "\u062E\u06CC\u0631\u060C \u062A\u0646\u0647\u0627 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC\u06CC \u06A9\u0647 \u0646\u0647\u0641\u062A\u0647 \u0628\u0645\u0627\u0646\u0646\u062F\u060C \u0628\u0627\u0639\u062B \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u062F\u0646\u062F\u0627\u0646 \u0645\u062C\u0627\u0648\u0631 \u0634\u0648\u0646\u062F \u06CC\u0627 \u0627\u0644\u062A\u0647\u0627\u0628 \u0645\u06A9\u0631\u0631 \u0644\u062B\u0647 \u0628\u062F\u0647\u0646\u062F \u0646\u06CC\u0627\u0632 \u0628\u0647 \u062C\u0631\u0627\u062D\u06CC \u062F\u0627\u0631\u0646\u062F." }
    ],
    active: true,
    order: 8
  },
  {
    id: "srv-checkup",
    slug: "scaling-and-checkup",
    title: "\u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC\u060C \u0628\u0631\u0648\u0633\u0627\u0698 \u0648 \u0686\u06A9\u0627\u067E \u062F\u0648\u0631\u0647\u200C\u0627\u06CC",
    shortDescription: "\u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u062C\u0631\u0645\u200C\u0647\u0627\u06CC \u0632\u06CC\u0631\u0644\u062B\u0647\u200C\u0627\u06CC \u0648 \u0631\u0646\u06AF\u200C\u062F\u0627\u0646\u0647\u200C\u0647\u0627 \u0628\u0627 \u0642\u0644\u0645 \u0627\u0648\u0644\u062A\u0631\u0627\u0633\u0648\u0646\u06CC\u06A9 \u0648 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0627\u0645\u0644 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC\u200C\u0647\u0627\u06CC \u0627\u0648\u0644\u06CC\u0647.",
    fullDescription: `<p>\u0686\u06A9\u0627\u067E \u0634\u0634\u200C\u0645\u0627\u0647\u0647 \u0648 \u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u0627\u0635\u0648\u0644\u06CC \u0628\u0647\u062A\u0631\u06CC\u0646 \u0631\u0627\u0647 \u0628\u0631\u0627\u06CC \u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0628\u06CC\u0645\u0627\u0631\u06CC\u200C\u0647\u0627\u06CC \u0644\u062B\u0647 \u0648 \u06A9\u0634\u0641 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC\u200C\u0647\u0627 \u067E\u06CC\u0634 \u0627\u0632 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0639\u0635\u0628\u200C\u06A9\u0634\u06CC \u0627\u0633\u062A.</p>`,
    iconName: "Stethoscope",
    coverImage: CLINIC_IMAGES.dentalExam,
    priceFrom: 12e5,
    priceTo: 22e5,
    durationMinutes: 35,
    sessionsCount: "\u06F1 \u062C\u0644\u0633\u0647",
    recoveryTime: "\u0628\u062F\u0648\u0646 \u0646\u0642\u0627\u0647\u062A\u061B \u0645\u0635\u0631\u0641 \u0646\u0648\u0634\u06CC\u062F\u0646\u06CC\u200C\u0647\u0627\u06CC \u0631\u0646\u06AF\u06CC \u062A\u0627 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u0645\u062D\u062F\u0648\u062F \u0634\u0648\u062F",
    idealFor: [
      "\u062A\u0645\u0627\u0645 \u0628\u0632\u0631\u06AF\u0633\u0627\u0644\u0627\u0646 \u062C\u0647\u062A \u0686\u06A9\u0627\u067E \u062F\u0648\u0631\u0647\u200C\u0627\u06CC \u0647\u0631 \u06F6 \u0645\u0627\u0647",
      "\u0627\u0641\u0631\u0627\u062F \u062F\u0627\u0631\u0627\u06CC \u062E\u0648\u0646\u0631\u06CC\u0632\u06CC \u0644\u062B\u0647 \u0647\u0646\u06AF\u0627\u0645 \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646",
      "\u0631\u0641\u0639 \u0644\u06A9\u0647\u200C\u0647\u0627\u06CC \u0633\u0637\u062D\u06CC \u0686\u0627\u06CC\u060C \u0642\u0647\u0648\u0647 \u0648 \u0633\u06CC\u06AF\u0627\u0631"
    ],
    steps: [
      { title: "\u0645\u0639\u0627\u06CC\u0646\u0647 \u06A9\u0627\u0645\u0644 \u0648 \u062A\u0631\u0633\u06CC\u0645 \u0686\u0627\u0631\u062A \u062F\u0646\u062F\u0627\u0646\u06CC", description: "\u0628\u0631\u0631\u0633\u06CC \u062A\u06A9\u200C\u062A\u06A9 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0648 \u0633\u0644\u0627\u0645\u062A \u0644\u062B\u0647." },
      { title: "\u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u0627\u0648\u0644\u062A\u0631\u0627\u0633\u0648\u0646\u06CC\u06A9", description: "\u062D\u0630\u0641 \u062C\u0631\u0645\u200C\u0647\u0627\u06CC \u06A9\u0644\u0633\u06CC\u0641\u06CC\u0647 \u0628\u062F\u0648\u0646 \u0622\u0633\u06CC\u0628 \u0628\u0647 \u0645\u06CC\u0646\u0627\u06CC \u062F\u0646\u062F\u0627\u0646." },
      { title: "\u0628\u0631\u0648\u0633\u0627\u0698 \u0648 \u0641\u0644\u0648\u0631\u0627\u06CC\u062F\u062A\u0631\u0627\u067E\u06CC", description: "\u0635\u06CC\u0642\u0644 \u062F\u0627\u062F\u0646 \u0633\u0637\u062D \u062F\u0646\u062F\u0627\u0646 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0647\u0634 \u062A\u062C\u0645\u0639 \u0645\u062C\u062F\u062F \u067E\u0644\u0627\u06A9." }
    ],
    faqs: [
      { question: "\u0622\u06CC\u0627 \u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u0645\u06CC\u0646\u0627\u06CC \u062F\u0646\u062F\u0627\u0646 \u0631\u0627 \u0627\u0632 \u0628\u06CC\u0646 \u0645\u06CC\u200C\u0628\u0631\u062F\u061F", answer: "\u062E\u06CC\u0631\u060C \u0642\u0644\u0645 \u0627\u0648\u0644\u062A\u0631\u0627\u0633\u0648\u0646\u06CC\u06A9 \u0628\u0627 \u0644\u0631\u0632\u0634 \u0645\u0644\u0627\u06CC\u0645 \u0648 \u067E\u0627\u0634\u0634 \u0622\u0628 \u0641\u0642\u0637 \u0631\u0633\u0648\u0628\u0627\u062A \u0633\u0641\u062A \u062C\u0631\u0645 \u0631\u0627 \u062C\u062F\u0627 \u0645\u06CC\u200C\u06A9\u0646\u062F \u0648 \u0628\u0647 \u0645\u06CC\u0646\u0627\u06CC \u0633\u0627\u0644\u0645 \u0622\u0633\u06CC\u0628\u06CC \u0646\u0645\u06CC\u200C\u0631\u0633\u0627\u0646\u062F." }
    ],
    active: true,
    order: 9
  }
];
var SEED_DOCTORS = [
  {
    id: "doc-1",
    slug: "dr-reza-mokhtari",
    fullName: "\u062F\u06A9\u062A\u0631 \u0631\u0636\u0627 \u0645\u062E\u062A\u0627\u0631\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    specialty: "\u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9 \u0632\u06CC\u0628\u0627\u06CC\u06CC \u0648 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A\u0648\u0644\u0648\u0698\u06CC\u0633\u062A",
    medicalCouncilNumber: "\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6 (\u0646\u0645\u0648\u0646\u0647)",
    bio: "\u0641\u0627\u0631\u063A\u200C\u0627\u0644\u062A\u062D\u0635\u06CC\u0644 \u062F\u06A9\u062A\u0631\u0627\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u0628\u0627 \u062A\u0645\u0631\u06A9\u0632 \u0648\u06CC\u0698\u0647 \u0628\u0631 \u0637\u0631\u0627\u062D\u06CC \u0644\u0628\u062E\u0646\u062F \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644\u060C \u0644\u0645\u06CC\u0646\u062A\u200C\u0647\u0627\u06CC \u0645\u062D\u0627\u0641\u0638\u0647\u200C\u06A9\u0627\u0631\u0627\u0646\u0647 \u0648 \u06A9\u0627\u0634\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0628\u0627 \u06AF\u0627\u06CC\u062F \u062C\u0631\u0627\u062D\u06CC.",
    education: "\u062F\u06A9\u062A\u0631\u0627\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u2014 \u062F\u0648\u0631\u0647 \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A\u0648\u0644\u0648\u0698\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644",
    experienceYears: 11,
    avatarUrl: CLINIC_IMAGES.doctorPortrait,
    serviceIds: ["srv-implant", "srv-laminate", "srv-composite", "srv-bleaching", "srv-surgery", "srv-checkup"],
    weeklySchedule: createDefaultWeeklySchedule(),
    daysOff: [],
    active: true
  },
  {
    id: "doc-2",
    slug: "dr-sara-farhadi",
    fullName: "\u062F\u06A9\u062A\u0631 \u0633\u0627\u0631\u0627 \u0641\u0631\u0647\u0627\u062F\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    specialty: "\u0645\u062A\u062E\u0635\u0635 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u0648 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062A\u0631\u0645\u06CC\u0645\u06CC \u0648 \u0627\u0637\u0641\u0627\u0644",
    medicalCouncilNumber: "\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7 (\u0646\u0645\u0648\u0646\u0647)",
    bio: "\u0645\u062A\u0645\u0631\u06A9\u0632 \u0628\u0631 \u062F\u0631\u0645\u0627\u0646\u200C\u0647\u0627\u06CC \u062F\u0642\u06CC\u0642 \u0631\u06CC\u0634\u0647 \u0628\u0627 \u0631\u0648\u062A\u0627\u0631\u06CC\u060C \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u067E\u06CC\u0634\u06AF\u06CC\u0631\u0627\u0646\u0647\u060C \u062A\u0631\u0645\u06CC\u0645\u200C\u0647\u0627\u06CC \u0647\u0645\u0631\u0646\u06AF \u0648 \u0627\u06CC\u062C\u0627\u062F \u062A\u062C\u0631\u0628\u0647\u200C\u0627\u06CC \u0622\u0631\u0627\u0645 \u0628\u0631\u0627\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0648 \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 \u062F\u0627\u0631\u0627\u06CC \u0627\u0636\u0637\u0631\u0627\u0628.",
    education: "\u062F\u06A9\u062A\u0631\u0627\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u2014 \u0628\u0648\u0631\u062F \u062A\u062E\u0635\u0635\u06CC \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647",
    experienceYears: 8,
    avatarUrl: CLINIC_IMAGES.consultation,
    serviceIds: ["srv-endodontics", "srv-orthodontics", "srv-pediatric", "srv-checkup", "srv-composite"],
    weeklySchedule: createDefaultWeeklySchedule().map(
      (d) => d.dayOfWeek === 4 ? { ...d, enabled: true, startTime: "10:00", endTime: "18:00" } : d
    ),
    daysOff: [],
    active: true
  }
];
var SEED_ARTICLES = [
  {
    id: "art-1",
    slug: "implant-aftercare-guide",
    title: "\u0645\u0631\u0627\u0642\u0628\u062A\u200C\u0647\u0627\u06CC \u062D\u06CC\u0627\u062A\u06CC \u067E\u0633 \u0627\u0632 \u06A9\u0627\u0634\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 \u06A9\u0647 \u0628\u0627\u06CC\u062F \u0628\u062F\u0627\u0646\u06CC\u062F",
    excerpt: "\u0631\u0639\u0627\u06CC\u062A \u0627\u0635\u0648\u0644 \u0645\u0631\u0627\u0642\u0628\u062A\u06CC \u062F\u0631 \u06F4\u06F8 \u0633\u0627\u0639\u062A \u0627\u0648\u0644 \u0648 \u0647\u0641\u062A\u0647\u200C\u0647\u0627\u06CC \u0646\u062E\u0633\u062A \u067E\u0633 \u0627\u0632 \u062C\u0631\u0627\u062D\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0646\u0642\u0634 \u062A\u0639\u06CC\u06CC\u0646\u200C\u06A9\u0646\u0646\u062F\u0647\u200C\u0627\u06CC \u062F\u0631 \u0622\u0631\u0627\u0645\u0634 \u0646\u0642\u0627\u0647\u062A \u0648 \u0645\u0648\u0641\u0642\u06CC\u062A \u062C\u0648\u0634 \u062E\u0648\u0631\u062F\u0646 \u067E\u0627\u06CC\u0647 \u0628\u0647 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u062F\u0627\u0631\u062F.",
    category: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A",
    tags: ["\u0627\u06CC\u0645\u067E\u0644\u0646\u062A", "\u062C\u0631\u0627\u062D\u06CC \u062F\u0646\u062F\u0627\u0646", "\u0645\u0631\u0627\u0642\u0628\u062A \u067E\u0633 \u0627\u0632 \u062F\u0631\u0645\u0627\u0646"],
    coverImage: CLINIC_IMAGES.implantModel,
    readTimeMinutes: 6,
    status: "published",
    publishedAt: "2026-06-15T09:00:00.000Z",
    authorName: "\u062F\u06A9\u062A\u0631 \u0631\u0636\u0627 \u0645\u062E\u062A\u0627\u0631\u06CC",
    seoTitle: "\u0645\u0631\u0627\u0642\u0628\u062A\u200C\u0647\u0627\u06CC \u067E\u0633 \u0627\u0632 \u06A9\u0627\u0634\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 | \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
    seoDescription: "\u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u06AF\u0627\u0645\u200C\u0628\u0647\u200C\u06AF\u0627\u0645 \u062A\u063A\u0630\u06CC\u0647\u060C \u06A9\u0646\u062A\u0631\u0644 \u062A\u0648\u0631\u0645\u060C \u0628\u0647\u062F\u0627\u0634\u062A \u0648 \u062F\u0627\u0631\u0648\u0647\u0627\u06CC \u0628\u0639\u062F \u0627\u0632 \u062C\u0631\u0627\u062D\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646.",
    featured: true,
    content: `<h2>\u0686\u0631\u0627 \u0647\u0641\u062A\u0647\u200C\u0647\u0627\u06CC \u0627\u0648\u0644 \u067E\u0633 \u0627\u0632 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0627\u0647\u0645\u06CC\u062A \u062F\u0627\u0631\u062F\u061F</h2>
<p>\u06A9\u0627\u0634\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 \u0641\u0631\u0622\u06CC\u0646\u062F\u06CC \u062F\u0642\u06CC\u0642 \u0627\u0633\u062A \u06A9\u0647 \u062F\u0631 \u0622\u0646 \u067E\u0627\u06CC\u0647 \u062A\u06CC\u062A\u0627\u0646\u06CC\u0648\u0645\u06CC \u0628\u0627\u06CC\u062F \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u0628\u06CC\u0648\u0644\u0648\u0698\u06CC\u06A9 \u0628\u0627 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0641\u06A9 \u06CC\u06A9\u067E\u0627\u0631\u0686\u0647 \u0634\u0648\u062F. \u0627\u06AF\u0631\u0686\u0647 \u0628\u062E\u0634 \u0627\u0635\u0644\u06CC \u06A9\u0627\u0631 \u062A\u0648\u0633\u0637 \u062C\u0631\u0627\u062D \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0627\u0645\u0627 \u0631\u0639\u0627\u06CC\u062A \u0645\u0631\u0627\u0642\u0628\u062A\u200C\u0647\u0627\u06CC \u062E\u0627\u0646\u06AF\u06CC \u062F\u0631 \u0631\u0648\u0632\u0647\u0627\u06CC \u0627\u0648\u0644 \u062A\u0627\u062B\u06CC\u0631 \u0686\u0634\u0645\u06AF\u06CC\u0631\u06CC \u0628\u0631 \u06A9\u0627\u0647\u0634 \u062A\u0648\u0631\u0645\u060C \u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0639\u0641\u0648\u0646\u062A \u0648 \u062A\u062B\u0628\u06CC\u062A \u067E\u0627\u06CC\u0647 \u062F\u0627\u0631\u062F.</p>
<h3>\u0645\u0631\u0627\u0642\u0628\u062A\u200C\u0647\u0627\u06CC \u06F2\u06F4 \u0633\u0627\u0639\u062A \u0646\u062E\u0633\u062A</h3>
<ul>
<li><strong>\u0641\u0634\u0627\u0631 \u0645\u0644\u0627\u06CC\u0645 \u0631\u0648\u06CC \u06AF\u0627\u0632 \u0627\u0633\u062A\u0631\u06CC\u0644:</strong> \u0628\u0631\u0627\u06CC \u06A9\u0646\u062A\u0631\u0644 \u0646\u0634\u062A \u062E\u0648\u0646 \u0637\u0628\u06CC\u0639\u06CC\u060C \u06AF\u0627\u0632 \u0627\u0633\u062A\u0631\u06CC\u0644 \u0631\u0627 \u0628\u0647 \u0645\u062F\u062A \u06F4\u06F5 \u062A\u0627 \u06F6\u06F0 \u062F\u0642\u06CC\u0642\u0647 \u0628\u0627 \u0641\u0634\u0627\u0631 \u06CC\u06A9\u0646\u0648\u0627\u062E\u062A \u0646\u06AF\u0647 \u062F\u0627\u0631\u06CC\u062F \u0648 \u0627\u0632 \u062A\u0639\u0648\u06CC\u0636 \u0645\u06A9\u0631\u0631 \u0622\u0646 \u062E\u0648\u062F\u062F\u0627\u0631\u06CC \u06A9\u0646\u06CC\u062F.</li>
<li><strong>\u06A9\u0645\u067E\u0631\u0633 \u0633\u0631\u062F \u0627\u0632 \u0628\u06CC\u0631\u0648\u0646 \u0635\u0648\u0631\u062A:</strong> \u062F\u0631 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u0627\u0648\u0644\u060C \u0647\u0631 \u06F2\u06F0 \u062F\u0642\u06CC\u0642\u0647 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u0628\u0647 \u0645\u062F\u062A \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u06A9\u06CC\u0633\u0647 \u06CC\u062E \u067E\u06CC\u0686\u06CC\u062F\u0647\u200C\u0634\u062F\u0647 \u062F\u0631 \u062D\u0648\u0644\u0647 \u0631\u0648\u06CC \u06AF\u0648\u0646\u0647 \u0642\u0631\u0627\u0631 \u062F\u0647\u06CC\u062F \u062A\u0627 \u062A\u0648\u0631\u0645 \u0628\u0647 \u062D\u062F\u0627\u0642\u0644 \u0628\u0631\u0633\u062F.</li>
<li><strong>\u067E\u0631\u0647\u06CC\u0632 \u0627\u0632 \u062A\u0641 \u06A9\u0631\u062F\u0646 \u0648 \u0645\u06A9\u06CC\u062F\u0646:</strong> \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0646\u06CC \u06CC\u0627 \u0634\u0633\u062A\u200C\u0648\u0634\u0648\u06CC \u0634\u062F\u06CC\u062F \u062F\u0647\u0627\u0646 \u062F\u0631 \u0631\u0648\u0632 \u0627\u0648\u0644 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0644\u062E\u062A\u0647 \u0645\u062D\u0627\u0641\u0638\u062A\u06CC \u0631\u0627 \u062C\u0627\u0628\u0647\u200C\u062C\u0627 \u06A9\u0646\u062F.</li>
</ul>
<h3>\u062A\u063A\u0630\u06CC\u0647 \u0645\u0646\u0627\u0633\u0628 \u062F\u0631 \u0647\u0641\u062A\u0647 \u0627\u0648\u0644</h3>
<p>\u062F\u0631 \u0633\u0647 \u0631\u0648\u0632 \u0646\u062E\u0633\u062A \u063A\u0630\u0627\u0647\u0627\u06CC \u0646\u0631\u0645\u060C \u062E\u0646\u06A9 \u062A\u0627 \u0648\u0644\u0631\u0645 \u0645\u0627\u0646\u0646\u062F \u0633\u0648\u067E \u0635\u0627\u0641\u200C\u0634\u062F\u0647\u060C \u067E\u0648\u0631\u0647 \u0633\u06CC\u0628\u200C\u0632\u0645\u06CC\u0646\u06CC\u060C \u0645\u0627\u0633\u062A \u0648 \u0627\u0633\u0645\u0648\u062A\u06CC (\u0628\u062F\u0648\u0646 \u0646\u06CC) \u0645\u0635\u0631\u0641 \u06A9\u0646\u06CC\u062F. \u0627\u0632 \u062E\u0648\u0631\u062F\u0646 \u062E\u0648\u0631\u0627\u06A9\u06CC\u200C\u0647\u0627\u06CC \u062A\u0631\u062F\u060C \u062F\u0627\u0646\u0647\u200C\u062F\u0627\u0631\u060C \u0628\u0633\u06CC\u0627\u0631 \u062F\u0627\u063A \u06CC\u0627 \u062A\u0646\u062F \u062A\u0627 \u0632\u0645\u0627\u0646 \u06A9\u0634\u06CC\u062F\u0646 \u0628\u062E\u06CC\u0647 \u067E\u0631\u0647\u06CC\u0632 \u0646\u0645\u0627\u06CC\u06CC\u062F.</p>
<h3>\u0628\u0647\u062F\u0627\u0634\u062A \u062F\u0647\u0627\u0646 \u0648 \u0645\u0635\u0631\u0641 \u062F\u0627\u0631\u0648\u0647\u0627</h3>
<p>\u0622\u0646\u062A\u06CC\u200C\u0628\u06CC\u0648\u062A\u06CC\u06A9 \u0648 \u0645\u0633\u06A9\u0646 \u062A\u062C\u0648\u06CC\u0632\u0634\u062F\u0647 \u0631\u0627 \u062F\u0642\u06CC\u0642\u0627\u064B \u0633\u0631 \u0633\u0627\u0639\u062A \u0645\u0635\u0631\u0641 \u06A9\u0646\u06CC\u062F. \u0627\u0632 \u0631\u0648\u0632 \u062F\u0648\u0645\u060C \u0634\u0633\u062A\u200C\u0648\u0634\u0648\u06CC \u0622\u0631\u0627\u0645 \u0628\u0627 \u0633\u0631\u0645 \u0634\u0633\u062A\u200C\u0648\u0634\u0648 \u06CC\u0627 \u062F\u0647\u0627\u0646\u200C\u0634\u0648\u06CC\u0647 \u06A9\u0644\u0631\u0647\u06AF\u0632\u06CC\u062F\u06CC\u0646 \u0637\u0628\u0642 \u062F\u0633\u062A\u0648\u0631 \u067E\u0632\u0634\u06A9 \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F. \u0647\u0646\u06AF\u0627\u0645 \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u0633\u0627\u06CC\u0631 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u060C \u0627\u0632 \u0645\u0633\u0648\u0627\u06A9 \u0646\u0631\u0645 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F \u0648 \u0645\u0633\u062A\u0642\u06CC\u0645\u0627\u064B \u0631\u0648\u06CC \u0645\u062D\u0644 \u0628\u062E\u06CC\u0647 \u0641\u0634\u0627\u0631 \u0646\u06CC\u0627\u0648\u0631\u06CC\u062F.</p>
<h3>\u0686\u0647 \u0632\u0645\u0627\u0646\u06CC \u0628\u0627 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062A\u0645\u0627\u0633 \u0628\u06AF\u06CC\u0631\u06CC\u0645\u061F</h3>
<p>\u062A\u0648\u0631\u0645 \u062E\u0641\u06CC\u0641 \u062A\u0627 \u0631\u0648\u0632 \u0633\u0648\u0645 \u0637\u0628\u06CC\u0639\u06CC \u0627\u0633\u062A \u0648 \u0633\u067E\u0633 \u0631\u0648 \u0628\u0647 \u06A9\u0627\u0647\u0634 \u0645\u06CC\u200C\u06AF\u0630\u0627\u0631\u062F. \u062F\u0631 \u0635\u0648\u0631\u062A \u062A\u0628 \u0628\u0627\u0644\u0627\u06CC \u06F3\u06F8 \u062F\u0631\u062C\u0647\u060C \u062E\u0648\u0646\u0631\u06CC\u0632\u06CC \u063A\u06CC\u0631\u0642\u0627\u0628\u0644 \u06A9\u0646\u062A\u0631\u0644 \u067E\u0633 \u0627\u0632 \u06F2\u06F4 \u0633\u0627\u0639\u062A\u060C \u062F\u0631\u062F \u062A\u0634\u062F\u06CC\u062F\u0634\u0648\u0646\u062F\u0647 \u067E\u0633 \u0627\u0632 \u0631\u0648\u0632 \u0686\u0647\u0627\u0631\u0645 \u06CC\u0627 \u0627\u062D\u0633\u0627\u0633 \u0644\u0642 \u0634\u062F\u0646 \u06A9\u0644\u0627\u0647\u06A9 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A\u060C \u062D\u062A\u0645\u0627\u064B \u0628\u0631\u0627\u06CC \u0645\u0639\u0627\u06CC\u0646\u0647 \u0645\u0631\u0627\u062C\u0639\u0647 \u06A9\u0646\u06CC\u062F.</p>`
  },
  {
    id: "art-2",
    slug: "laminate-vs-composite-comparison",
    title: "\u062A\u0641\u0627\u0648\u062A \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0648 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631 \u0686\u06CC\u0633\u062A\u061F \u06A9\u062F\u0627\u0645 \u0628\u0631\u0627\u06CC \u0634\u0645\u0627 \u0645\u0646\u0627\u0633\u0628\u200C\u062A\u0631 \u0627\u0633\u062A\u061F",
    excerpt: "\u0645\u0642\u0627\u06CC\u0633\u0647 \u0639\u0644\u0645\u06CC \u062F\u0648 \u0631\u0648\u0634 \u067E\u0631\u0637\u0631\u0641\u062F\u0627\u0631 \u0627\u0635\u0644\u0627\u062D \u0637\u0631\u062D \u0644\u0628\u062E\u0646\u062F \u0627\u0632 \u0646\u0638\u0631 \u0645\u06CC\u0632\u0627\u0646 \u062A\u0631\u0627\u0634 \u062F\u0646\u062F\u0627\u0646\u060C \u062B\u0628\u0627\u062A \u0631\u0646\u06AF\u060C \u0637\u0648\u0644 \u0639\u0645\u0631\u060C \u0642\u0627\u0628\u0644\u06CC\u062A \u062A\u0631\u0645\u06CC\u0645 \u0648 \u0647\u0632\u06CC\u0646\u0647 \u0646\u0647\u0627\u06CC\u06CC.",
    category: "\u0632\u06CC\u0628\u0627\u06CC\u06CC \u0648 \u0644\u0628\u062E\u0646\u062F",
    tags: ["\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC", "\u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631", "\u0637\u0631\u0627\u062D\u06CC \u0644\u0628\u062E\u0646\u062F"],
    coverImage: CLINIC_IMAGES.smileWhite,
    readTimeMinutes: 7,
    status: "published",
    publishedAt: "2026-06-20T09:00:00.000Z",
    authorName: "\u062F\u06A9\u062A\u0631 \u0631\u0636\u0627 \u0645\u062E\u062A\u0627\u0631\u06CC",
    seoTitle: "\u0645\u0642\u0627\u06CC\u0633\u0647 \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0648 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631 | \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
    seoDescription: "\u0628\u0631\u0631\u0633\u06CC \u062F\u0642\u06CC\u0642 \u0645\u0632\u0627\u06CC\u0627\u060C \u0645\u0639\u0627\u06CC\u0628\u060C \u0645\u0627\u0646\u062F\u06AF\u0627\u0631\u06CC \u0648 \u0647\u0632\u06CC\u0646\u0647 \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u062F\u0631 \u0645\u0642\u0627\u06CC\u0633\u0647 \u0628\u0627 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631.",
    featured: false,
    content: `<h2>\u0627\u0646\u062A\u062E\u0627\u0628 \u0622\u06AF\u0627\u0647\u0627\u0646\u0647 \u0645\u06CC\u0627\u0646 \u062F\u0648 \u0631\u0648\u0634 \u0645\u062D\u0628\u0648\u0628 \u0637\u0631\u0627\u062D\u06CC \u0644\u0628\u062E\u0646\u062F</h2>
<p>\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0648 \u0648\u0646\u06CC\u0631 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0647\u0631 \u062F\u0648 \u0628\u0631\u0627\u06CC \u0627\u0635\u0644\u0627\u062D \u0641\u0631\u0645\u060C \u0631\u0646\u06AF\u060C \u0628\u0633\u062A\u0646 \u0641\u0648\u0627\u0635\u0644 \u062F\u0646\u062F\u0627\u0646\u06CC \u0648 \u0647\u0645\u0627\u0647\u0646\u06AF\u200C\u0633\u0627\u0632\u06CC \u062E\u0637 \u0644\u0628\u062E\u0646\u062F \u0628\u0647 \u06A9\u0627\u0631 \u0645\u06CC\u200C\u0631\u0648\u0646\u062F\u060C \u0627\u0645\u0627 \u062C\u0646\u0633 \u0645\u0627\u062F\u0647\u060C \u0646\u062D\u0648\u0647 \u0627\u062C\u0631\u0627 \u0648 \u0646\u06AF\u0647\u062F\u0627\u0631\u06CC \u0622\u0646\u200C\u0647\u0627 \u0628\u0627 \u06CC\u06A9\u062F\u06CC\u06AF\u0631 \u0645\u062A\u0641\u0627\u0648\u062A \u0627\u0633\u062A.</p>
<h3>\u06F1. \u0646\u062D\u0648\u0647 \u0627\u062C\u0631\u0627 \u0648 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u062A\u0631\u0627\u0634 \u062F\u0646\u062F\u0627\u0646</h3>
<p>\u062F\u0631 <strong>\u0648\u0646\u06CC\u0631 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A</strong>\u060C \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9 \u0631\u0632\u06CC\u0646 \u0647\u0645\u0631\u0646\u06AF \u0631\u0627 \u0645\u0633\u062A\u0642\u06CC\u0645\u0627\u064B \u062F\u0631 \u0645\u0637\u0628 \u0631\u0648\u06CC \u0633\u0637\u062D \u062F\u0646\u062F\u0627\u0646 \u0644\u0627\u06CC\u0647\u200C\u06AF\u0630\u0627\u0631\u06CC \u0648 \u0634\u06A9\u0644\u200C\u062F\u0647\u06CC \u0645\u06CC\u200C\u06A9\u0646\u062F\u061B \u062F\u0631 \u0628\u0633\u06CC\u0627\u0631\u06CC \u0627\u0632 \u0645\u0648\u0627\u0631\u062F \u0646\u06CC\u0627\u0632\u06CC \u0628\u0647 \u062A\u0631\u0627\u0634 \u0645\u06CC\u0646\u0627 \u0646\u06CC\u0633\u062A \u06CC\u0627 \u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u0628\u0633\u06CC\u0627\u0631 \u062C\u0632\u0626\u06CC \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F. \u062F\u0631 \u0645\u0642\u0627\u0628\u0644\u060C <strong>\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC</strong> \u06CC\u06A9 \u067E\u0648\u0633\u062A\u0647 \u0646\u0627\u0632\u06A9 \u0633\u0627\u062E\u062A\u0647\u200C\u0634\u062F\u0647 \u062F\u0631 \u0644\u0627\u0628\u0631\u0627\u062A\u0648\u0627\u0631 \u0627\u0633\u062A \u06A9\u0647 \u0628\u0631\u0627\u06CC \u0627\u06CC\u062C\u0627\u062F \u0636\u062E\u0627\u0645\u062A \u0645\u0646\u0627\u0633\u0628 \u0648 \u0646\u0634\u0633\u062A \u0628\u062F\u0648\u0646 \u0628\u0631\u0622\u0645\u062F\u06AF\u06CC \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u0628\u0647 \u0622\u0645\u0627\u062F\u0647\u200C\u0633\u0627\u0632\u06CC \u06A9\u0646\u062A\u0631\u0644\u200C\u0634\u062F\u0647 \u0645\u06CC\u0646\u0627 \u062F\u0631 \u062D\u062F\u0648\u062F \u06F0\u066B\u06F3 \u062A\u0627 \u06F0\u066B\u06F5 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u0646\u06CC\u0627\u0632 \u062F\u0627\u0631\u062F.</p>
<h3>\u06F2. \u062B\u0628\u0627\u062A \u0631\u0646\u06AF \u0648 \u062F\u0631\u062E\u0634\u0646\u062F\u06AF\u06CC</h3>
<p>\u0633\u0631\u0627\u0645\u06CC\u06A9 E-Max \u0633\u0627\u062E\u062A\u0627\u0631\u06CC \u0634\u06CC\u0634\u0647\u200C\u0627\u06CC \u0648 \u063A\u06CC\u0631\u0645\u062A\u062E\u0644\u062E\u0644 \u062F\u0627\u0631\u062F \u0648 \u062F\u0631 \u0628\u0631\u0627\u0628\u0631 \u0631\u0646\u06AF\u200C\u062F\u0627\u0646\u0647\u200C\u0647\u0627\u06CC \u0642\u0647\u0648\u0647\u060C \u0686\u0627\u06CC \u0648 \u063A\u0630\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u0631\u0646\u06AF \u0646\u0645\u06CC\u200C\u062F\u0647\u062F. \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0631\u0632\u06CC\u0646 \u0628\u0627 \u0648\u062C\u0648\u062F \u067E\u0627\u0644\u06CC\u0634 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC\u060C \u062F\u0631 \u0637\u0648\u0644 \u0633\u0627\u0644\u200C\u0647\u0627 \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u06A9\u0645\u06CC \u062F\u0686\u0627\u0631 \u062C\u0630\u0628 \u0631\u0646\u06AF \u0633\u0637\u062D\u06CC \u0634\u0648\u062F \u0648 \u0628\u0647 \u067E\u0627\u0644\u06CC\u0634 \u062F\u0648\u0631\u0647\u200C\u0627\u06CC \u0633\u0627\u0644\u0627\u0646\u0647 \u0646\u06CC\u0627\u0632 \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u062F.</p>
<h3>\u06F3. \u0637\u0648\u0644 \u0639\u0645\u0631 \u0648 \u0642\u0627\u0628\u0644\u06CC\u062A \u062A\u0631\u0645\u06CC\u0645</h3>
<ul>
<li><strong>\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC:</strong> \u062F\u0631 \u0635\u0648\u0631\u062A \u0631\u0639\u0627\u06CC\u062A \u0628\u0647\u062F\u0627\u0634\u062A \u0648 \u0646\u062F\u0627\u0634\u062A\u0646 \u0639\u0627\u062F\u062A \u062F\u0646\u062F\u0627\u0646\u200C\u0642\u0631\u0648\u0686\u0647 \u062F\u0631\u0645\u0627\u0646\u200C\u0646\u0634\u062F\u0647\u060C \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u06F1\u06F0 \u062A\u0627 \u06F1\u06F5 \u0633\u0627\u0644 \u06CC\u0627 \u0628\u06CC\u0634\u062A\u0631 \u0645\u0627\u0646\u062F\u06AF\u0627\u0631\u06CC \u062F\u0627\u0631\u062F. \u062F\u0631 \u0635\u0648\u0631\u062A \u0634\u06A9\u0633\u062A\u06AF\u06CC \u0634\u062F\u06CC\u062F\u060C \u062A\u0639\u0648\u06CC\u0636 \u06A9\u0644 \u067E\u0648\u0633\u062A\u0647 \u0644\u0627\u0632\u0645 \u0627\u0633\u062A.</li>
<li><strong>\u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631:</strong> \u0628\u0647\u200C\u0637\u0648\u0631 \u0645\u06CC\u0627\u0646\u06AF\u06CC\u0646 \u06F5 \u062A\u0627 \u06F8 \u0633\u0627\u0644 \u0639\u0645\u0631 \u0645\u0641\u06CC\u062F \u062F\u0627\u0631\u062F\u060C \u0627\u0645\u0627 \u0645\u0632\u06CC\u062A \u0628\u0632\u0631\u06AF \u0622\u0646 \u0627\u0645\u06A9\u0627\u0646 \u062A\u0631\u0645\u06CC\u0645 \u0645\u0648\u0636\u0639\u06CC \u0648 \u0633\u0631\u06CC\u0639 \u0644\u0628\u200C\u067E\u0631\u06CC\u062F\u06AF\u06CC\u200C\u0647\u0627 \u062F\u0631 \u0645\u0637\u0628 \u0627\u0633\u062A.</li>
</ul>
<h3>\u062C\u0645\u0639\u200C\u0628\u0646\u062F\u06CC \u0628\u0631\u0627\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u0628\u0647\u062A\u0631</h3>
<p>\u0627\u06AF\u0631 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0633\u0627\u0644\u0645\u06CC \u0628\u0627 \u0628\u0647\u200C\u0647\u0645\u200C\u0631\u06CC\u062E\u062A\u06AF\u06CC \u062E\u0641\u06CC\u0641 \u062F\u0627\u0631\u06CC\u062F \u0648 \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u06CC\u062F \u062F\u0631 \u06CC\u06A9 \u062C\u0644\u0633\u0647 \u0628\u0627 \u0647\u0632\u06CC\u0646\u0647 \u0645\u062A\u0639\u0627\u062F\u0644\u200C\u062A\u0631 \u062A\u063A\u06CC\u06CC\u0631 \u0627\u06CC\u062C\u0627\u062F \u06A9\u0646\u06CC\u062F\u060C \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631 \u06AF\u0632\u06CC\u0646\u0647 \u0645\u0646\u0627\u0633\u0628\u06CC \u0627\u0633\u062A. \u0627\u0645\u0627 \u0627\u06AF\u0631 \u0628\u0647 \u062F\u0646\u0628\u0627\u0644 \u062D\u062F\u0627\u06A9\u062B\u0631 \u062B\u0628\u0627\u062A \u0631\u0646\u06AF\u060C \u0634\u0641\u0627\u0641\u06CC\u062A \u0645\u06CC\u0646\u0627\u06CC\u06CC \u0648 \u0645\u0627\u0646\u062F\u06AF\u0627\u0631\u06CC \u0628\u0644\u0646\u062F\u0645\u062F\u062A \u0647\u0633\u062A\u06CC\u062F\u060C \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u0628\u0631\u062A\u0631\u06CC \u0645\u062D\u0633\u0648\u0628 \u0645\u06CC\u200C\u0634\u0648\u062F.</p>`
  },
  {
    id: "art-3",
    slug: "halitosis-causes-and-treatment",
    title: "\u0639\u0644\u0644 \u0639\u0644\u0645\u06CC \u0628\u0648\u06CC \u0628\u062F \u062F\u0647\u0627\u0646 (\u0647\u0627\u0644\u06CC\u062A\u0648\u0632\u06CC\u0633) \u0648 \u0631\u0648\u0634\u200C\u0647\u0627\u06CC \u0645\u0648\u062B\u0631 \u062F\u0631\u0645\u0627\u0646 \u0622\u0646",
    excerpt: "\u0628\u0648\u06CC \u0628\u062F \u062F\u0647\u0627\u0646 \u0647\u0645\u06CC\u0634\u0647 \u0646\u0627\u0634\u06CC \u0627\u0632 \u0645\u0633\u0648\u0627\u06A9 \u0646\u0632\u062F\u0646 \u0646\u06CC\u0633\u062A\u061B \u0628\u0627 \u0639\u0644\u0644 \u067E\u0646\u0647\u0627\u0646 \u0644\u062B\u0647\u200C\u0627\u06CC\u060C \u0632\u0628\u0627\u0646\u060C \u062E\u0634\u06A9\u06CC \u062F\u0647\u0627\u0646 \u0648 \u0645\u0634\u06A9\u0644\u0627\u062A \u0632\u0645\u06CC\u0646\u0647\u200C\u0627\u06CC \u0648 \u0631\u0627\u0647\u06A9\u0627\u0631\u0647\u0627\u06CC \u0639\u0644\u0645\u06CC \u062F\u0631\u0645\u0627\u0646 \u0622\u0646 \u0622\u0634\u0646\u0627 \u0634\u0648\u06CC\u062F.",
    category: "\u0633\u0644\u0627\u0645\u062A \u062F\u0647\u0627\u0646",
    tags: ["\u0628\u0648\u06CC \u0628\u062F \u062F\u0647\u0627\u0646", "\u0628\u0647\u062F\u0627\u0634\u062A \u062F\u0647\u0627\u0646", "\u0628\u06CC\u0645\u0627\u0631\u06CC \u0644\u062B\u0647"],
    coverImage: CLINIC_IMAGES.dentalMirror,
    readTimeMinutes: 5,
    status: "published",
    publishedAt: "2026-06-25T09:00:00.000Z",
    authorName: "\u062F\u06A9\u062A\u0631 \u0633\u0627\u0631\u0627 \u0641\u0631\u0647\u0627\u062F\u06CC",
    seoTitle: "\u0639\u0644\u0644 \u0648 \u062F\u0631\u0645\u0627\u0646 \u0639\u0644\u0645\u06CC \u0628\u0648\u06CC \u0628\u062F \u062F\u0647\u0627\u0646 | \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
    seoDescription: "\u0686\u0631\u0627 \u0628\u0648\u06CC \u0628\u062F \u062F\u0647\u0627\u0646 \u0627\u06CC\u062C\u0627\u062F \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0686\u06AF\u0648\u0646\u0647 \u0628\u0627 \u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0632\u0628\u0627\u0646\u060C \u062F\u0631\u0645\u0627\u0646 \u0644\u062B\u0647 \u0648 \u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u0628\u0631\u0637\u0631\u0641 \u0645\u06CC\u200C\u06AF\u0631\u062F\u062F\u061F",
    featured: false,
    content: `<h2>\u0645\u0646\u0634\u0623 \u0627\u0635\u0644\u06CC \u0628\u0648\u06CC \u0628\u062F \u062F\u0647\u0627\u0646 \u06A9\u062C\u0627\u0633\u062A\u061F</h2>
<p>\u067E\u0698\u0648\u0647\u0634\u200C\u0647\u0627\u06CC \u0628\u0627\u0644\u06CC\u0646\u06CC \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u0646\u062F \u062F\u0631 \u062D\u062F\u0648\u062F \u06F8\u06F5 \u062A\u0627 \u06F9\u06F0 \u062F\u0631\u0635\u062F \u0645\u0648\u0627\u0631\u062F\u060C \u0645\u0646\u0634\u0623 \u0628\u0648\u06CC \u0628\u062F \u062F\u0647\u0627\u0646 (\u0647\u0627\u0644\u06CC\u062A\u0648\u0632\u06CC\u0633) \u062F\u0631 \u062E\u0648\u062F \u062D\u0641\u0631\u0647 \u062F\u0647\u0627\u0646 \u0627\u0633\u062A \u0648 \u0646\u0647 \u0645\u0639\u062F\u0647. \u0628\u0627\u06A9\u062A\u0631\u06CC\u200C\u0647\u0627\u06CC \u0628\u06CC\u200C\u0647\u0648\u0627\u0632\u06CC \u0647\u0646\u06AF\u0627\u0645 \u062A\u062C\u0632\u06CC\u0647 \u0628\u0642\u0627\u06CC\u0627\u06CC \u067E\u0631\u0648\u062A\u0626\u06CC\u0646\u06CC \u063A\u0630\u0627 \u0648 \u0633\u0644\u0648\u0644\u200C\u0647\u0627\u06CC \u0645\u0631\u062F\u0647\u060C \u062A\u0631\u06A9\u06CC\u0628\u0627\u062A \u06AF\u0648\u06AF\u0631\u062F\u06CC \u0641\u0631\u0651\u0627\u0631 \u062A\u0648\u0644\u06CC\u062F \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F \u06A9\u0647 \u0639\u0627\u0645\u0644 \u0627\u0635\u0644\u06CC \u0628\u0648 \u0647\u0633\u062A\u0646\u062F.</p>
<h3>\u0634\u0627\u06CC\u0639\u200C\u062A\u0631\u06CC\u0646 \u0639\u0648\u0627\u0645\u0644 \u062F\u0647\u0627\u0646\u06CC</h3>
<ul>
<li><strong>\u0628\u0627\u0631 \u0645\u06CC\u06A9\u0631\u0648\u0628\u06CC \u0631\u0648\u06CC \u0633\u0637\u062D \u0632\u0628\u0627\u0646:</strong> \u067E\u0631\u0632\u0647\u0627\u06CC \u0628\u062E\u0634 \u0639\u0642\u0628\u06CC \u0632\u0628\u0627\u0646 \u067E\u0646\u0627\u0647\u06AF\u0627\u0647 \u0627\u0635\u0644\u06CC \u0628\u0627\u06A9\u062A\u0631\u06CC\u200C\u0647\u0627 \u0647\u0633\u062A\u0646\u062F \u06A9\u0647 \u0628\u0633\u06CC\u0627\u0631\u06CC \u0627\u0641\u0631\u0627\u062F \u0647\u0646\u06AF\u0627\u0645 \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u0622\u0646 \u0631\u0627 \u0641\u0631\u0627\u0645\u0648\u0634 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F.</li>
<li><strong>\u062C\u0631\u0645 \u062F\u0646\u062F\u0627\u0646\u06CC \u0648 \u0627\u0644\u062A\u0647\u0627\u0628 \u0644\u062B\u0647:</strong> \u067E\u0627\u06A9\u062A\u200C\u0647\u0627\u06CC \u0644\u062B\u0647\u200C\u0627\u06CC \u0648 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC\u200C\u0647\u0627\u06CC \u067E\u0646\u0647\u0627\u0646 \u0645\u062D\u0644 \u062A\u062C\u0645\u0639 \u0628\u0627\u06A9\u062A\u0631\u06CC\u200C\u0647\u0627\u06CC \u0628\u06CC\u200C\u0647\u0648\u0627\u0632\u06CC\u200C\u0627\u0646\u062F \u0648 \u0628\u0627 \u0622\u062F\u0627\u0645\u0633 \u06CC\u0627 \u062F\u0647\u0627\u0646\u200C\u0634\u0648\u06CC\u0647 \u0628\u0631\u0637\u0631\u0641 \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F.</li>
<li><strong>\u062E\u0634\u06A9\u06CC \u062F\u0647\u0627\u0646 (\u0632\u0631\u0648\u0633\u062A\u0648\u0645\u06CC):</strong> \u0628\u0632\u0627\u0642 \u0646\u0642\u0634 \u0634\u0633\u062A\u200C\u0648\u0634\u0648\u06CC \u0637\u0628\u06CC\u0639\u06CC \u062F\u0647\u0627\u0646 \u0631\u0627 \u062F\u0627\u0631\u062F\u061B \u06A9\u0645\u200C\u0622\u0628\u06CC \u0628\u062F\u0646\u060C \u062A\u0646\u0641\u0633 \u062F\u0647\u0627\u0646\u06CC \u0647\u0646\u06AF\u0627\u0645 \u062E\u0648\u0627\u0628 \u06CC\u0627 \u0628\u0631\u062E\u06CC \u062F\u0627\u0631\u0648\u0647\u0627 \u0628\u0648\u06CC \u062F\u0647\u0627\u0646 \u0631\u0627 \u062A\u0634\u062F\u06CC\u062F \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F.</li>
</ul>
<h3>\u0631\u0627\u0647\u06A9\u0627\u0631\u0647\u0627\u06CC \u0639\u0645\u0644\u06CC \u0648 \u0645\u0627\u0646\u062F\u06AF\u0627\u0631</h3>
<p>\u0628\u0631\u0627\u06CC \u0631\u0641\u0639 \u0631\u06CC\u0634\u0647\u200C\u0627\u06CC \u0645\u0634\u06A9\u0644\u060C \u0639\u0644\u0627\u0648\u0647 \u0628\u0631 \u0645\u0633\u0648\u0627\u06A9 \u062F\u0648 \u0646\u0648\u0628\u062A \u062F\u0631 \u0631\u0648\u0632 \u0648 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u0627\u0632 \u0646\u062E \u062F\u0646\u062F\u0627\u0646\u060C \u062D\u062A\u0645\u0627\u064B \u0631\u0648\u0632\u06CC \u06CC\u06A9\u200C\u0628\u0627\u0631 \u0633\u0637\u062D \u0632\u0628\u0627\u0646 \u0631\u0627 \u0628\u0627 \u0632\u0628\u0627\u0646\u200C\u067E\u0627\u06A9\u200C\u06A9\u0646 \u0645\u0644\u0627\u06CC\u0645 \u062A\u0645\u06CC\u0632 \u06A9\u0646\u06CC\u062F. \u0627\u06AF\u0631 \u062E\u0648\u0646\u0631\u06CC\u0632\u06CC \u0644\u062B\u0647 \u06CC\u0627 \u062C\u0631\u0645 \u0642\u0627\u0628\u0644 \u0645\u0634\u0627\u0647\u062F\u0647 \u062F\u0627\u0631\u06CC\u062F\u060C \u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u062D\u0631\u0641\u0647\u200C\u0627\u06CC \u0648 \u0645\u0639\u0627\u06CC\u0646\u0647 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9 \u0636\u0631\u0648\u0631\u06CC \u0627\u0633\u062A. \u062F\u0631 \u0635\u0648\u0631\u062A \u0633\u0644\u0627\u0645\u062A \u06A9\u0627\u0645\u0644 \u062F\u0647\u0627\u0646 \u0648 \u0627\u062F\u0627\u0645\u0647 \u0628\u0648\u060C \u0628\u0631\u0631\u0633\u06CC \u0633\u06CC\u0646\u0648\u0633\u200C\u0647\u0627\u060C \u0644\u0648\u0632\u0647\u200C\u0647\u0627 \u0648 \u062F\u0633\u062A\u06AF\u0627\u0647 \u06AF\u0648\u0627\u0631\u0634 \u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0645\u06CC\u200C\u0634\u0648\u062F.</p>`
  },
  {
    id: "art-4",
    slug: "invisible-orthodontics-clear-aligners",
    title: "\u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u06A9\u0627\u0645\u0644 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0646\u0627\u0645\u0631\u0626\u06CC \u0628\u0627 \u0627\u0644\u0627\u06CC\u0646\u0631\u0647\u0627\u06CC \u0634\u0641\u0627\u0641\u061B \u0645\u0632\u0627\u06CC\u0627\u060C \u0645\u062D\u062F\u0648\u062F\u06CC\u062A\u200C\u0647\u0627 \u0648 \u0645\u0631\u0627\u062D\u0644",
    excerpt: "\u0622\u06CC\u0627 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0646\u0627\u0645\u0631\u0626\u06CC \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0628\u0631\u0627\u06A9\u062A\u200C\u0647\u0627\u06CC \u0641\u0644\u0632\u06CC \u0634\u0648\u062F\u061F \u062F\u0631 \u0627\u06CC\u0646 \u0645\u0642\u0627\u0644\u0647 \u06A9\u0627\u0631\u0628\u0631\u062F\u060C \u0645\u062F\u062A \u0632\u0645\u0627\u0646 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u0648 \u0646\u06AF\u0647\u062F\u0627\u0631\u06CC \u0627\u0632 \u067E\u0644\u0627\u06A9\u200C\u0647\u0627\u06CC \u0634\u0641\u0627\u0641 \u0631\u0627 \u0628\u062E\u0648\u0627\u0646\u06CC\u062F.",
    category: "\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC",
    tags: ["\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0646\u0627\u0645\u0631\u0626\u06CC", "\u0627\u0644\u0627\u06CC\u0646\u0631 \u0634\u0641\u0627\u0641", "\u0645\u0631\u062A\u0628\u200C\u0633\u0627\u0632\u06CC \u062F\u0646\u062F\u0627\u0646"],
    coverImage: CLINIC_IMAGES.alignerCase,
    readTimeMinutes: 6,
    status: "published",
    publishedAt: "2026-07-01T09:00:00.000Z",
    authorName: "\u062F\u06A9\u062A\u0631 \u0633\u0627\u0631\u0627 \u0641\u0631\u0647\u0627\u062F\u06CC",
    seoTitle: "\u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0646\u0627\u0645\u0631\u0626\u06CC \u0628\u0627 \u0627\u0644\u0627\u06CC\u0646\u0631 \u0634\u0641\u0627\u0641 | \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
    seoDescription: "\u0647\u0645\u0647 \u0686\u06CC\u0632 \u062F\u0631\u0628\u0627\u0631\u0647 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0634\u0641\u0627\u0641\u060C \u0634\u0631\u0627\u06CC\u0637 \u06A9\u0627\u0646\u062F\u06CC\u062F\u0627\u06CC \u0645\u0646\u0627\u0633\u0628 \u0648 \u0645\u0631\u0627\u0642\u0628\u062A \u0627\u0632 \u067E\u0644\u0627\u06A9\u200C\u0647\u0627\u06CC \u0645\u062A\u062D\u0631\u06A9.",
    featured: false,
    content: `<h2>\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0646\u0627\u0645\u0631\u0626\u06CC \u0686\u06AF\u0648\u0646\u0647 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0631\u0627 \u062D\u0631\u06A9\u062A \u0645\u06CC\u200C\u062F\u0647\u062F\u061F</h2>
<p>\u062F\u0631 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0628\u0627 \u0627\u0644\u0627\u06CC\u0646\u0631\u0647\u0627\u06CC \u0634\u0641\u0627\u0641\u060C \u0628\u0647 \u062C\u0627\u06CC \u0633\u06CC\u0645 \u0648 \u0646\u06AF\u06CC\u0646 \u0641\u0644\u0632\u06CC\u060C \u0645\u062C\u0645\u0648\u0639\u0647\u200C\u0627\u06CC \u0627\u0632 \u067E\u0644\u0627\u06A9\u200C\u0647\u0627\u06CC \u067E\u0644\u06CC\u0645\u0631\u06CC \u0634\u0641\u0627\u0641 \u0648 \u062F\u0642\u06CC\u0642 \u0628\u0631 \u0627\u0633\u0627\u0633 \u0627\u0633\u06A9\u0646 \u0633\u0647\u200C\u0628\u0639\u062F\u06CC \u0641\u06A9 \u0628\u06CC\u0645\u0627\u0631 \u0637\u0631\u0627\u062D\u06CC \u0645\u06CC\u200C\u0634\u0648\u062F. \u0647\u0631 \u062C\u0641\u062A \u067E\u0644\u0627\u06A9 \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u0647\u0631 \u06F1 \u062A\u0627 \u06F2 \u0647\u0641\u062A\u0647 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u062A\u0639\u0648\u06CC\u0636 \u0645\u06CC\u200C\u06AF\u0631\u062F\u062F \u062A\u0627 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0628\u0647\u200C\u062A\u062F\u0631\u06CC\u062C \u0628\u0647 \u0645\u0648\u0642\u0639\u06CC\u062A \u0647\u062F\u0641 \u0628\u0631\u0633\u0646\u062F.</p>
<h3>\u0645\u0632\u0627\u06CC\u0627\u06CC \u06A9\u0644\u06CC\u062F\u06CC \u0628\u0631\u0627\u06CC \u0628\u0632\u0631\u06AF\u0633\u0627\u0644\u0627\u0646 \u0648 \u0646\u0648\u062C\u0648\u0627\u0646\u0627\u0646</h3>
<ul>
<li><strong>\u0638\u0627\u0647\u0631 \u0628\u0633\u06CC\u0627\u0631 \u06A9\u0645\u200C\u062F\u06CC\u062F\u0647:</strong> \u062F\u0631 \u0631\u0648\u0627\u0628\u0637 \u0627\u062C\u062A\u0645\u0627\u0639\u06CC \u0648 \u0645\u062D\u06CC\u0637 \u06A9\u0627\u0631 \u0628\u0647 \u0633\u062E\u062A\u06CC \u0642\u0627\u0628\u0644 \u062A\u0634\u062E\u06CC\u0635 \u0627\u0633\u062A.</li>
<li><strong>\u0628\u0647\u062F\u0627\u0634\u062A \u0633\u0627\u062F\u0647\u200C\u062A\u0631:</strong> \u0628\u0647 \u062F\u0644\u06CC\u0644 \u0645\u062A\u062D\u0631\u06A9 \u0628\u0648\u062F\u0646\u060C \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u0648 \u0646\u062E \u062F\u0646\u062F\u0627\u0646 \u06A9\u0634\u06CC\u062F\u0646 \u0628\u062F\u0648\u0646 \u0645\u0627\u0646\u0639 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F.</li>
<li><strong>\u0631\u0627\u062D\u062A\u06CC \u0628\u06CC\u0634\u062A\u0631 \u0628\u0627\u0641\u062A \u0646\u0631\u0645:</strong> \u0646\u0628\u0648\u062F \u0633\u06CC\u0645 \u0648 \u0628\u0631\u0627\u06A9\u062A \u0627\u0632 \u0632\u062E\u0645 \u0634\u062F\u0646 \u06AF\u0648\u0646\u0647 \u0648 \u0644\u0628 \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0645\u06CC\u200C\u06A9\u0646\u062F.</li>
</ul>
<h3>\u0634\u0631\u0637 \u0627\u0635\u0644\u06CC \u0645\u0648\u0641\u0642\u06CC\u062A \u062F\u0631\u0645\u0627\u0646</h3>
<p>\u0627\u0644\u0627\u06CC\u0646\u0631 \u0634\u0641\u0627\u0641 \u062A\u0646\u0647\u0627 \u0632\u0645\u0627\u0646\u06CC \u0645\u0637\u0627\u0628\u0642 \u0634\u0628\u06CC\u0647\u200C\u0633\u0627\u0632\u06CC \u0639\u0645\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F \u06A9\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 <strong>\u06F2\u06F0 \u062A\u0627 \u06F2\u06F2 \u0633\u0627\u0639\u062A</strong> \u062F\u0631 \u062F\u0647\u0627\u0646 \u0642\u0631\u0627\u0631 \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u062F \u0648 \u0641\u0642\u0637 \u0647\u0646\u06AF\u0627\u0645 \u063A\u0630\u0627 \u062E\u0648\u0631\u062F\u0646\u060C \u0646\u0648\u0634\u06CC\u062F\u0646 \u0645\u0627\u06CC\u0639\u0627\u062A \u062F\u0627\u063A \u06CC\u0627 \u0631\u0646\u06AF\u06CC \u0648 \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u062E\u0627\u0631\u062C \u0634\u0648\u062F. \u062F\u0631 \u0646\u0627\u0647\u0646\u062C\u0627\u0631\u06CC\u200C\u0647\u0627\u06CC \u0628\u0633\u06CC\u0627\u0631 \u0634\u062F\u06CC\u062F \u0627\u0633\u06A9\u0644\u062A\u06CC \u06CC\u0627 \u0686\u0631\u062E\u0634\u200C\u0647\u0627\u06CC \u067E\u06CC\u0686\u06CC\u062F\u0647 \u0631\u06CC\u0634\u0647\u060C \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u062B\u0627\u0628\u062A \u06CC\u0627 \u062A\u0631\u06A9\u06CC\u0628 \u0631\u0648\u0634\u200C\u0647\u0627 \u0646\u062A\u06CC\u062C\u0647 \u0642\u0627\u0628\u0644 \u067E\u06CC\u0634\u200C\u0628\u06CC\u0646\u06CC\u200C\u062A\u0631\u06CC \u0627\u0631\u0627\u0626\u0647 \u062F\u0647\u062F.</p>`
  },
  {
    id: "art-5",
    slug: "proper-brushing-and-flossing-guide",
    title: "\u0627\u0635\u0648\u0644 \u0639\u0644\u0645\u06CC \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646\u060C \u0627\u0646\u062A\u062E\u0627\u0628 \u0645\u0633\u0648\u0627\u06A9 \u0645\u0646\u0627\u0633\u0628 \u0648 \u0646\u062D\u0648\u0647 \u0635\u062D\u06CC\u062D \u0646\u062E \u062F\u0646\u062F\u0627\u0646 \u06A9\u0634\u06CC\u062F\u0646",
    excerpt: "\u062D\u062A\u06CC \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u0645\u0646\u0638\u0645 \u0647\u0645 \u0627\u06AF\u0631 \u0628\u0627 \u062A\u06A9\u0646\u06CC\u06A9 \u0627\u0634\u062A\u0628\u0627\u0647 \u06CC\u0627 \u0628\u0631\u0633 \u0632\u0628\u0631 \u0627\u0646\u062C\u0627\u0645 \u0634\u0648\u062F \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0628\u0647 \u0644\u062B\u0647 \u0648 \u0645\u06CC\u0646\u0627 \u0622\u0633\u06CC\u0628 \u0628\u0632\u0646\u062F. \u062A\u06A9\u0646\u06CC\u06A9 \u0627\u0635\u0644\u0627\u062D\u200C\u0634\u062F\u0647 \u0628\u0627\u0633 \u0631\u0627 \u0627\u06CC\u0646\u062C\u0627 \u0628\u06CC\u0627\u0645\u0648\u0632\u06CC\u062F.",
    category: "\u0633\u0644\u0627\u0645\u062A \u062F\u0647\u0627\u0646",
    tags: ["\u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646", "\u0646\u062E \u062F\u0646\u062F\u0627\u0646", "\u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC"],
    coverImage: CLINIC_IMAGES.toothbrushesJar,
    readTimeMinutes: 5,
    status: "published",
    publishedAt: "2026-07-05T09:00:00.000Z",
    authorName: "\u062F\u06A9\u062A\u0631 \u0633\u0627\u0631\u0627 \u0641\u0631\u0647\u0627\u062F\u06CC",
    seoTitle: "\u0622\u0645\u0648\u0632\u0634 \u0635\u062D\u06CC\u062D \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u0648 \u0646\u062E \u062F\u0646\u062F\u0627\u0646 | \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
    seoDescription: "\u0631\u0648\u0634 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0628\u0627\u0633 \u0628\u0631\u0627\u06CC \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646\u060C \u0627\u0646\u062A\u062E\u0627\u0628 \u0645\u0633\u0648\u0627\u06A9 \u0646\u0631\u0645 \u0648 \u0627\u0647\u0645\u06CC\u062A \u0646\u062E \u062F\u0646\u062F\u0627\u0646 \u0634\u0628\u0627\u0646\u0647.",
    featured: false,
    content: `<h2>\u0686\u0631\u0627 \u062A\u06A9\u0646\u06CC\u06A9 \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 \u0627\u0632 \u0634\u062F\u062A \u0641\u0634\u0627\u0631 \u0645\u0647\u0645\u200C\u062A\u0631 \u0627\u0633\u062A\u061F</h2>
<p>\u06CC\u06A9\u06CC \u0627\u0632 \u0627\u0634\u062A\u0628\u0627\u0647\u0627\u062A \u0631\u0627\u06CC\u062C\u060C \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0645\u0633\u0648\u0627\u06A9 \u0632\u0628\u0631 \u0628\u0627 \u0641\u0634\u0627\u0631 \u0632\u06CC\u0627\u062F \u062F\u0631 \u062C\u0647\u062A \u0627\u0641\u0642\u06CC \u0627\u0633\u062A\u061B \u0627\u06CC\u0646 \u0639\u0627\u062F\u062A \u062F\u0631 \u0637\u0648\u0644 \u0632\u0645\u0627\u0646 \u0628\u0627\u0639\u062B \u062A\u062D\u0644\u06CC\u0644 \u0644\u062B\u0647 \u0648 \u0633\u0627\u06CC\u0634 \u0637\u0648\u0642 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0645\u06CC\u200C\u0634\u0648\u062F. \u067E\u0644\u0627\u06A9 \u0645\u06CC\u06A9\u0631\u0648\u0628\u06CC \u0646\u0631\u0645 \u0627\u0633\u062A \u0648 \u0628\u0631\u0627\u06CC \u067E\u0627\u06A9 \u0634\u062F\u0646 \u0628\u0647 \u0641\u0634\u0627\u0631 \u0628\u0627\u0644\u0627 \u0646\u06CC\u0627\u0632 \u0646\u062F\u0627\u0631\u062F\u060C \u0628\u0644\u06A9\u0647 \u0628\u0647 \u062F\u0633\u062A\u0631\u0633\u06CC \u062F\u0642\u06CC\u0642 \u0646\u06CC\u0627\u0632 \u062F\u0627\u0631\u062F.</p>
<h3>\u06AF\u0627\u0645\u200C\u0647\u0627\u06CC \u062A\u06A9\u0646\u06CC\u06A9 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0645\u0633\u0648\u0627\u06A9 \u0632\u062F\u0646 (Modified Bass)</h3>
<ul>
<li><strong>\u0627\u0646\u062A\u062E\u0627\u0628 \u0645\u0633\u0648\u0627\u06A9 \u0646\u0631\u0645 (Soft):</strong> \u0633\u0631 \u0645\u0633\u0648\u0627\u06A9 \u0628\u0627\u06CC\u062F \u06A9\u0648\u0686\u06A9 \u0628\u0627\u0634\u062F \u062A\u0627 \u0628\u0647 \u0631\u0627\u062D\u062A\u06CC \u0628\u0647 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0628\u06CC \u0628\u0631\u0633\u062F.</li>
<li><strong>\u0632\u0627\u0648\u06CC\u0647 \u06F4\u06F5 \u062F\u0631\u062C\u0647 \u0628\u0647 \u0633\u0645\u062A \u0644\u062B\u0647:</strong> \u0645\u0648\u0647\u0627\u06CC \u0645\u0633\u0648\u0627\u06A9 \u0631\u0627 \u062F\u0631 \u0645\u0631\u0632 \u0628\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646 \u0648 \u0644\u062B\u0647 \u0642\u0631\u0627\u0631 \u062F\u0647\u06CC\u062F \u0648 \u0628\u0627 \u062D\u0631\u06A9\u0627\u062A \u0644\u0631\u0632\u0634\u06CC \u06A9\u0648\u062A\u0627\u0647 \u0628\u0647 \u0633\u0645\u062A \u0633\u0637\u062D \u062C\u0648\u06CC\u062F\u0646 \u062C\u0627\u0631\u0648 \u06A9\u0646\u06CC\u062F.</li>
<li><strong>\u0632\u0645\u0627\u0646 \u06F2 \u062F\u0642\u06CC\u0642\u0647 \u06A9\u0627\u0645\u0644:</strong> \u0628\u0631\u0627\u06CC \u0647\u0631 \u0641\u06A9 \u062D\u062F\u0627\u0642\u0644 \u06F6\u06F0 \u062B\u0627\u0646\u06CC\u0647 \u0648\u0642\u062A \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F \u0648 \u0633\u0637\u0648\u062D \u062F\u0627\u062E\u0644\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0631\u0627 \u0641\u0631\u0627\u0645\u0648\u0634 \u0646\u06A9\u0646\u06CC\u062F.</li>
</ul>
<h3>\u0646\u062E \u062F\u0646\u062F\u0627\u0646\u061B \u0645\u06A9\u0645\u0644\u06CC \u06A9\u0647 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0646\u062F\u0627\u0631\u062F</h3>
<p>\u062D\u062F\u0648\u062F \u06F3\u06F5 \u062F\u0631\u0635\u062F \u0633\u0637\u0648\u062D \u062F\u0646\u062F\u0627\u0646 \u0628\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F \u0648 \u0628\u0631\u0633 \u0645\u0633\u0648\u0627\u06A9 \u0628\u0647 \u0622\u0646 \u0646\u0645\u06CC\u200C\u0631\u0633\u062F. \u06A9\u0634\u06CC\u062F\u0646 \u0646\u062E \u062F\u0646\u062F\u0627\u0646 \u067E\u06CC\u0634 \u0627\u0632 \u0645\u0633\u0648\u0627\u06A9 \u0634\u0628\u0627\u0646\u0647 \u0628\u0627\u0639\u062B \u0645\u06CC\u200C\u0634\u0648\u062F \u0641\u0644\u0648\u0631\u0627\u06CC\u062F \u062E\u0645\u06CC\u0631\u062F\u0646\u062F\u0627\u0646 \u0628\u0647 \u0633\u0637\u0648\u062D \u0628\u06CC\u0646\u200C\u062F\u0646\u062F\u0627\u0646\u06CC \u0646\u06CC\u0632 \u0646\u0641\u0648\u0630 \u06A9\u0646\u062F. \u0646\u062E \u0631\u0627 \u0628\u0647 \u0634\u06A9\u0644 \u062D\u0631\u0641 C \u062F\u0648\u0631 \u0647\u0631 \u062F\u0646\u062F\u0627\u0646 \u062E\u0645 \u06A9\u0646\u06CC\u062F \u0648 \u0628\u0647 \u0622\u0631\u0627\u0645\u06CC \u062A\u0627 \u0632\u06CC\u0631 \u0644\u0628\u0647 \u0644\u062B\u0647 \u062D\u0631\u06A9\u062A \u062F\u0647\u06CC\u062F.</p>`
  },
  {
    id: "art-6",
    slug: "child-first-dental-visit-guide",
    title: "\u0646\u062E\u0633\u062A\u06CC\u0646 \u0648\u06CC\u0632\u06CC\u062A \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u06A9\u0648\u062F\u06A9\u061B \u0686\u0647 \u0632\u0645\u0627\u0646\u06CC \u0648 \u0686\u06AF\u0648\u0646\u0647 \u06A9\u0648\u062F\u06A9 \u0631\u0627 \u0622\u0645\u0627\u062F\u0647 \u06A9\u0646\u06CC\u0645\u061F",
    excerpt: "\u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0627\u0636\u0637\u0631\u0627\u0628 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0631 \u0628\u0632\u0631\u06AF\u0633\u0627\u0644\u06CC \u0627\u0632 \u0627\u0648\u0644\u06CC\u0646 \u062A\u062C\u0631\u0628\u0647 \u06A9\u0648\u062F\u06A9\u06CC \u0622\u063A\u0627\u0632 \u0645\u06CC\u200C\u0634\u0648\u062F. \u0628\u0627 \u0632\u0645\u0627\u0646 \u0637\u0644\u0627\u06CC\u06CC \u0645\u0639\u0627\u06CC\u0646\u0647 \u0627\u0648\u0644 \u0648 \u0646\u0642\u0634 \u0648\u0627\u0644\u062F\u06CC\u0646 \u0622\u0634\u0646\u0627 \u0634\u0648\u06CC\u062F.",
    category: "\u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u0627\u0637\u0641\u0627\u0644",
    tags: ["\u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646", "\u0641\u06CC\u0634\u0648\u0631\u0633\u06CC\u0644\u0627\u0646\u062A", "\u0641\u0644\u0648\u0631\u0627\u06CC\u062F\u062A\u0631\u0627\u067E\u06CC"],
    coverImage: CLINIC_IMAGES.childBrushing,
    readTimeMinutes: 5,
    status: "published",
    publishedAt: "2026-07-10T09:00:00.000Z",
    authorName: "\u062F\u06A9\u062A\u0631 \u0633\u0627\u0631\u0627 \u0641\u0631\u0647\u0627\u062F\u06CC",
    seoTitle: "\u0627\u0648\u0644\u06CC\u0646 \u0648\u06CC\u0632\u06CC\u062A \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u06A9\u0648\u062F\u06A9 | \u062F\u0646\u062A\u200C\u0641\u0644\u0648",
    seoDescription: "\u0628\u0647\u062A\u0631\u06CC\u0646 \u0633\u0646 \u0628\u0631\u0627\u06CC \u0627\u0648\u0644\u06CC\u0646 \u0645\u0639\u0627\u06CC\u0646\u0647 \u062F\u0646\u062F\u0627\u0646 \u06A9\u0648\u062F\u06A9 \u0648 \u0631\u0627\u0647\u06A9\u0627\u0631\u0647\u0627\u06CC \u06A9\u0627\u0647\u0634 \u062A\u0631\u0633 \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0627\u0632 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC.",
    featured: false,
    content: `<h2>\u0686\u0647 \u0632\u0645\u0627\u0646\u06CC \u06A9\u0648\u062F\u06A9 \u0631\u0627 \u0628\u0631\u0627\u06CC \u0627\u0648\u0644\u06CC\u0646 \u0628\u0627\u0631 \u0646\u0632\u062F \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9 \u0628\u0628\u0631\u06CC\u0645\u061F</h2>
<p>\u0627\u0646\u062C\u0645\u0646\u200C\u0647\u0627\u06CC \u062A\u062E\u0635\u0635\u06CC \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646 \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F \u0646\u062E\u0633\u062A\u06CC\u0646 \u0648\u06CC\u0632\u06CC\u062A \u0634\u0634 \u0645\u0627\u0647 \u067E\u0633 \u0627\u0632 \u0631\u0648\u06CC\u0634 \u0627\u0648\u0644\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646 \u0634\u06CC\u0631\u06CC \u06CC\u0627 \u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0627 \u062A\u0648\u0644\u062F \u06CC\u06A9\u200C\u0633\u0627\u0644\u06AF\u06CC \u0627\u0646\u062C\u0627\u0645 \u0634\u0648\u062F. \u0647\u062F\u0641 \u0627\u0632 \u0627\u06CC\u0646 \u062C\u0644\u0633\u0647 \u0635\u0631\u0641\u0627\u064B \u0645\u0639\u0627\u06CC\u0646\u0647 \u0633\u0627\u062F\u0647\u060C \u0628\u0631\u0631\u0633\u06CC \u0631\u0648\u0646\u062F \u0631\u0648\u06CC\u0634\u060C \u0622\u0645\u0648\u0632\u0634 \u0646\u062D\u0648\u0647 \u062A\u0645\u06CC\u0632 \u06A9\u0631\u062F\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0634\u06CC\u0631\u06CC \u0648 \u0622\u0634\u0646\u0627\u06CC\u06CC \u0645\u062B\u0628\u062A \u06A9\u0648\u062F\u06A9 \u0628\u0627 \u0645\u062D\u06CC\u0637 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u0627\u0633\u062A\u060C \u0646\u0647 \u0635\u0628\u0631 \u06A9\u0631\u062F\u0646 \u062A\u0627 \u0632\u0645\u0627\u0646 \u062F\u0631\u062F \u062F\u0646\u062F\u0627\u0646.</p>
<h3>\u0646\u0642\u0634 \u0648\u0627\u0644\u062F\u06CC\u0646 \u062F\u0631 \u0634\u06A9\u0644\u200C\u06AF\u06CC\u0631\u06CC \u0622\u0631\u0627\u0645\u0634 \u06A9\u0648\u062F\u06A9</h3>
<ul>
<li><strong>\u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u06A9\u0644\u0645\u0627\u062A \u0645\u062B\u0628\u062A:</strong> \u067E\u06CC\u0634 \u0627\u0632 \u0645\u0631\u0627\u062C\u0639\u0647 \u0627\u0632 \u0648\u0627\u0698\u0647\u200C\u0647\u0627\u06CC\u06CC \u0645\u0627\u0646\u0646\u062F \xAB\u062F\u0631\u062F\xBB\u060C \xAB\u0622\u0645\u067E\u0648\u0644\xBB \u06CC\u0627 \xAB\u0646\u062A\u0631\u0633\u060C \u0686\u06CC\u0632\u06CC \u0646\u06CC\u0633\u062A\xBB \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0646\u06A9\u0646\u06CC\u062F\u061B \u0627\u06CC\u0646 \u062C\u0645\u0644\u0627\u062A \u0630\u0647\u0646 \u06A9\u0648\u062F\u06A9 \u0631\u0627 \u0646\u06AF\u0631\u0627\u0646 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F.</li>
<li><strong>\u062A\u0648\u0636\u06CC\u062D \u0633\u0627\u062F\u0647 \u0648 \u0635\u0627\u062F\u0642\u0627\u0646\u0647:</strong> \u0628\u06AF\u0648\u06CC\u06CC\u062F \u0642\u0631\u0627\u0631 \u0627\u0633\u062A \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0631\u0627 \u0628\u0634\u0645\u0627\u0631\u062F \u0648 \u0628\u0627 \u0622\u06CC\u0646\u0647 \u06A9\u0648\u0686\u06A9 \u0628\u0628\u06CC\u0646\u062F \u0686\u0642\u062F\u0631 \u062A\u0645\u06CC\u0632 \u0647\u0633\u062A\u0646\u062F.</li>
<li><strong>\u0632\u0645\u0627\u0646 \u0645\u0646\u0627\u0633\u0628 \u0646\u0648\u0628\u062A:</strong> \u0646\u0648\u0628\u062A \u0631\u0627 \u062F\u0631 \u0633\u0627\u0639\u062A\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u06A9\u0647 \u06A9\u0648\u062F\u06A9 \u0627\u0633\u062A\u0631\u0627\u062D\u062A \u06A9\u0631\u062F\u0647 \u0648 \u06AF\u0631\u0633\u0646\u0647 \u0646\u0628\u0627\u0634\u062F (\u0645\u0639\u0645\u0648\u0644\u0627\u064B \u0635\u0628\u062D\u200C\u0647\u0627).</li>
</ul>
<h3>\u0627\u0642\u062F\u0627\u0645\u0627\u062A \u067E\u06CC\u0634\u06AF\u06CC\u0631\u0627\u0646\u0647 \u06A9\u0644\u06CC\u062F\u06CC \u062F\u0631 \u0633\u0646\u06CC\u0646 \u0645\u062F\u0631\u0633\u0647</h3>
<p>\u062D\u062F\u0648\u062F \u06F6 \u0633\u0627\u0644\u06AF\u06CC \u0627\u0648\u0644\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646 \u0622\u0633\u06CC\u0627\u06CC \u062F\u0627\u0626\u0645\u06CC \u067E\u0634\u062A \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0634\u06CC\u0631\u06CC \u0645\u06CC\u200C\u0631\u0648\u06CC\u062F \u06A9\u0647 \u0628\u0633\u06CC\u0627\u0631\u06CC \u0648\u0627\u0644\u062F\u06CC\u0646 \u0622\u0646 \u0631\u0627 \u0628\u0627 \u062F\u0646\u062F\u0627\u0646 \u0634\u06CC\u0631\u06CC \u0627\u0634\u062A\u0628\u0627\u0647 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u0646\u062F. \u0627\u0646\u062C\u0627\u0645 <strong>\u0641\u06CC\u0634\u0648\u0631\u0633\u06CC\u0644\u0627\u0646\u062A (\u0634\u06CC\u0627\u0631\u067E\u0648\u0634)</strong> \u0631\u0648\u06CC \u0634\u06CC\u0627\u0631\u0647\u0627\u06CC \u0639\u0645\u06CC\u0642 \u0627\u06CC\u0646 \u062F\u0646\u062F\u0627\u0646 \u0648 \u0641\u0644\u0648\u0631\u0627\u06CC\u062F\u062A\u0631\u0627\u067E\u06CC \u062F\u0648\u0631\u0647\u200C\u0627\u06CC \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062A\u0627 \u062D\u062F \u0628\u0633\u06CC\u0627\u0631 \u0628\u0627\u0644\u0627\u06CC\u06CC \u0627\u0632 \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u0632\u0648\u062F\u0631\u0633 \u062F\u0646\u062F\u0627\u0646 \u062F\u0627\u0626\u0645\u06CC \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u06A9\u0646\u062F.</p>`
  }
];
var SEED_GALLERY = [
  {
    id: "gal-1",
    title: "\u0637\u0631\u0627\u062D\u06CC \u0644\u0628\u062E\u0646\u062F \u0628\u0627 \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0641\u0648\u0642\u200C\u0646\u0627\u0632\u06A9",
    category: "\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC",
    serviceId: "srv-laminate",
    description: "\u0628\u06CC\u0645\u0627\u0631 \u06F3\u06F2 \u0633\u0627\u0644\u0647 \u0628\u0627 \u0634\u06A9\u0627\u06CC\u062A \u0627\u0632 \u0646\u0627\u0647\u0645\u0627\u0647\u0646\u06AF\u06CC \u0648 \u0628\u062F\u0631\u0646\u06AF\u06CC \u0634\u062F\u06CC\u062F \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u06A9\u0647 \u0628\u0627 \u06F1\u06F0 \u0648\u0627\u062D\u062F \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0622\u0644\u0645\u0627\u0646\u06CC \u0627\u0635\u0644\u0627\u062D \u06AF\u0631\u062F\u06CC\u062F.",
    beforeUrl: "/images/laminate-before.jpg",
    afterUrl: "/images/laminate-after.jpg",
    patientConsentConfirmed: true,
    isDemo: false,
    published: true
  },
  {
    id: "gal-2",
    title: "\u0627\u0635\u0644\u0627\u062D \u0641\u0648\u0627\u0635\u0644 \u062F\u0646\u062F\u0627\u0646\u06CC \u0628\u0627 \u0648\u0646\u06CC\u0631 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A IPS",
    category: "\u0648\u0646\u06CC\u0631 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A",
    serviceId: "srv-composite",
    description: "\u0628\u0633\u062A\u0646 \u0641\u0648\u0627\u0635\u0644 \u062F\u0646\u062F\u0627\u0646\u06CC (\u062F\u06CC\u0627\u0633\u062A\u0645) \u062F\u0631 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0642\u062F\u0627\u0645\u06CC \u0628\u0627 \u06F8 \u0648\u0627\u062D\u062F \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0628\u0633\u06CC\u0627\u0631 \u0637\u0628\u06CC\u0639\u06CC \u0628\u0627 \u062D\u0641\u0638 \u0644\u0628\u0647\u200C\u0647\u0627\u06CC \u062A\u0631\u0646\u0633\u0644\u0648\u0633\u0646\u062A \u062F\u0646\u062F\u0627\u0646.",
    beforeUrl: "/images/composite-before.jpg",
    afterUrl: "/images/composite-after.jpg",
    patientConsentConfirmed: true,
    isDemo: false,
    published: true
  },
  {
    id: "gal-3",
    title: "\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0646\u0627\u0645\u0631\u0626\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0641\u06A9 \u0628\u0627\u0644\u0627 \u0648 \u067E\u0627\u06CC\u06CC\u0646",
    category: "\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644",
    serviceId: "srv-orthodontics",
    description: "\u062F\u0631\u0645\u0627\u0646 \u0634\u0644\u0648\u063A\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0628\u0627 \u0627\u0644\u0627\u06CC\u0646\u0631\u0647\u0627\u06CC \u0634\u0641\u0627\u0641 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u062F\u0631 \u0645\u062F\u062A \u0632\u0645\u0627\u0646 \u06A9\u0648\u062A\u0627\u0647 \u06F1\u06F1 \u0645\u0627\u0647 \u0628\u062F\u0648\u0646 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0628\u0631\u0627\u06A9\u062A\u200C\u0647\u0627\u06CC \u0641\u0644\u0632\u06CC.",
    beforeUrl: "/images/ortho-before.jpg",
    afterUrl: "/images/ortho-after.jpg",
    patientConsentConfirmed: true,
    isDemo: false,
    published: true
  },
  {
    id: "gal-4",
    title: "\u0633\u0641\u06CC\u062F \u06A9\u0631\u062F\u0646 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0628\u0627 \u062A\u06A9\u0646\u0648\u0644\u0648\u0698\u06CC \u0644\u06CC\u0632\u0631 \u062F\u0627\u06CC\u0648\u062F",
    category: "\u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF \u0645\u0637\u0628\u06CC",
    serviceId: "srv-bleaching",
    description: "\u062C\u0631\u0645\u200C\u06AF\u06CC\u0631\u06CC \u0639\u0645\u06CC\u0642 \u0647\u0645\u0631\u0627\u0647 \u0628\u0627 \u06CC\u06A9 \u062C\u0644\u0633\u0647 \u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF \u067E\u06CC\u0634\u0631\u0641\u062A\u0647 \u0628\u0627 \u0644\u06CC\u0632\u0631 \u0645\u0637\u0628\u06CC \u06A9\u0647 \u0628\u0627\u0639\u062B \u062A\u063A\u06CC\u06CC\u0631 \u0631\u0646\u06AF \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u062A\u0627 \u06F4 \u062F\u0631\u062C\u0647 \u0631\u0648\u0634\u0646\u200C\u062A\u0631 \u0634\u062F.",
    beforeUrl: "/images/bleaching-before.jpg",
    afterUrl: "/images/bleaching-after.jpg",
    patientConsentConfirmed: true,
    isDemo: false,
    published: true
  }
];
var SEED_TESTIMONIALS = [
  {
    id: "rev-1",
    name: "\u0633\u0627\u0631\u0627 \u06A9\u0631\u06CC\u0645\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    treatment: "\u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC",
    rating: 5,
    comment: "\u062A\u0648\u0636\u06CC\u062D\u0627\u062A \u06A9\u0627\u0645\u0644 \u0642\u0628\u0644 \u0627\u0632 \u0634\u0631\u0648\u0639 \u06A9\u0627\u0631\u060C \u0631\u0639\u0627\u06CC\u062A \u0628\u0647\u062F\u0627\u0634\u062A \u0645\u062D\u06CC\u0637 \u0648 \u0637\u0628\u06CC\u0639\u06CC \u0628\u0648\u062F\u0646 \u0641\u0631\u0645 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627 \u0628\u0627\u0639\u062B \u0634\u062F \u062A\u062C\u0631\u0628\u0647 \u0628\u0633\u06CC\u0627\u0631 \u062E\u0648\u0628\u06CC \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u0645.",
    status: "approved",
    showOnHome: true,
    isDemo: true,
    createdAt: "2026-06-18T10:00:00.000Z"
  },
  {
    id: "rev-2",
    name: "\u0627\u0645\u06CC\u0646 \u0631\u0636\u0627\u06CC\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    treatment: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u06CC\u062C\u06CC\u062A\u0627\u0644",
    rating: 5,
    comment: "\u0628\u0631\u0646\u0627\u0645\u0647\u200C\u0631\u06CC\u0632\u06CC \u062F\u0642\u06CC\u0642 \u0627\u0633\u06A9\u0646 \u0642\u0628\u0644 \u0627\u0632 \u062C\u0631\u0627\u062D\u06CC \u0648 \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0645\u0646\u0638\u0645 \u062A\u06CC\u0645 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0631 \u0631\u0648\u0632\u0647\u0627\u06CC \u0628\u0639\u062F \u0627\u0632 \u0639\u0645\u0644 \u062E\u06CC\u0644\u06CC \u0622\u0631\u0627\u0645\u0634\u200C\u0628\u062E\u0634 \u0628\u0648\u062F.",
    status: "approved",
    showOnHome: true,
    isDemo: true,
    createdAt: "2026-06-24T11:30:00.000Z"
  },
  {
    id: "rev-3",
    name: "\u0646\u06CC\u0644\u0648\u0641\u0631 \u0639\u0628\u0627\u0633\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    treatment: "\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0634\u0641\u0627\u0641",
    rating: 5,
    comment: "\u0646\u0638\u0645 \u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC \u0648 \u0627\u062D\u062A\u0631\u0627\u0645 \u0628\u0647 \u0648\u0642\u062A \u0645\u0631\u0627\u062C\u0639\u06CC\u0646 \u062F\u0631 \u0627\u06CC\u0646 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u0642\u0627\u0628\u0644 \u062A\u062D\u0633\u06CC\u0646 \u0627\u0633\u062A. \u0628\u062F\u0648\u0646 \u0645\u0639\u0637\u0644\u06CC \u0648\u06CC\u0632\u06CC\u062A \u0634\u062F\u0645.",
    status: "approved",
    showOnHome: true,
    isDemo: true,
    createdAt: "2026-07-02T14:15:00.000Z"
  }
];
var SEED_FAQS = [
  { id: "faq-1", category: "\u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC \u0648 \u0647\u0632\u06CC\u0646\u0647\u200C\u0647\u0627", order: 1, active: true, question: "\u0686\u06AF\u0648\u0646\u0647 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u0645 \u0646\u0648\u0628\u062A \u0622\u0646\u0644\u0627\u06CC\u0646 \u0631\u0632\u0631\u0648 \u06A9\u0646\u0645\u061F", answer: "\u0627\u0632 \u0635\u0641\u062D\u0647 \xAB\u0631\u0632\u0631\u0648 \u0646\u0648\u0628\u062A\xBB\u060C \u062E\u062F\u0645\u062A \u0645\u0648\u0631\u062F \u0646\u0638\u0631\u060C \u067E\u0632\u0634\u06A9\u060C \u062A\u0627\u0631\u06CC\u062E \u0634\u0645\u0633\u06CC \u0648 \u0633\u0627\u0639\u062A \u062E\u0627\u0644\u06CC \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F. \u067E\u0633 \u0627\u0632 \u062B\u0628\u062A \u0627\u0637\u0644\u0627\u0639\u0627\u062A\u060C \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0628\u0647 \u0634\u0645\u0627 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { id: "faq-2", category: "\u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC \u0648 \u0647\u0632\u06CC\u0646\u0647\u200C\u0647\u0627", order: 2, active: true, question: "\u0622\u06CC\u0627 \u0627\u0645\u06A9\u0627\u0646 \u067E\u0631\u062F\u0627\u062E\u062A \u0627\u0642\u0633\u0627\u0637\u06CC \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F\u061F", answer: "\u0628\u0644\u0647\u060C \u067E\u0633 \u0627\u0632 \u062A\u0639\u06CC\u06CC\u0646 \u0637\u0631\u062D \u062F\u0631\u0645\u0627\u0646 \u0648 \u0645\u0628\u0644\u063A \u0646\u0647\u0627\u06CC\u06CC\u060C \u0628\u062E\u0634\u06CC \u0628\u0647 \u0639\u0646\u0648\u0627\u0646 \u067E\u06CC\u0634\u200C\u067E\u0631\u062F\u0627\u062E\u062A \u0648 \u0645\u0627\u0628\u0642\u06CC \u062F\u0631 \u0627\u0642\u0633\u0627\u0637 \u0645\u0627\u0647\u0627\u0646\u0647 \u0628\u0627 \u0686\u06A9 \u0635\u06CC\u0627\u062F\u06CC \u0642\u0627\u0628\u0644 \u062A\u0633\u0648\u06CC\u0647 \u0627\u0633\u062A. \u062C\u0632\u0626\u06CC\u0627\u062A \u062F\u0631 \u0635\u0641\u062D\u0647 \xAB\u062A\u0639\u0631\u0641\u0647 \u0648 \u0627\u0642\u0633\u0627\u0637\xBB \u0642\u0627\u0628\u0644 \u0645\u062D\u0627\u0633\u0628\u0647 \u0627\u0633\u062A." },
  { id: "faq-3", category: "\u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC \u0648 \u0647\u0632\u06CC\u0646\u0647\u200C\u0647\u0627", order: 3, active: true, question: "\u0622\u06CC\u0627 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u0628\u0627 \u0628\u06CC\u0645\u0647\u200C\u0647\u0627\u06CC \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0642\u0631\u0627\u0631\u062F\u0627\u062F \u062F\u0627\u0631\u062F\u061F", answer: "\u0628\u0644\u0647\u060C \u0628\u0631\u0627\u06CC \u0628\u06CC\u0645\u0647\u200C\u0647\u0627\u06CC \u0637\u0631\u0641 \u0642\u0631\u0627\u0631\u062F\u0627\u062F \u0648 \u0633\u0627\u06CC\u0631 \u0628\u06CC\u0645\u0647\u200C\u0647\u0627\u06CC \u062A\u06A9\u0645\u06CC\u0644\u06CC \u0641\u0627\u06A9\u062A\u0648\u0631 \u0631\u0633\u0645\u06CC \u0645\u0647\u0631\u0634\u062F\u0647 \u0648 \u06AF\u0648\u0627\u0647\u06CC \u062F\u0631\u0645\u0627\u0646 \u062C\u0647\u062A \u062F\u0631\u06CC\u0627\u0641\u062A \u062E\u0633\u0627\u0631\u062A \u0635\u0627\u062F\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { id: "faq-4", category: "\u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC \u0648 \u0647\u0632\u06CC\u0646\u0647\u200C\u0647\u0627", order: 4, active: true, question: "\u062A\u0627 \u0686\u0647 \u0632\u0645\u0627\u0646\u06CC \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u0645 \u0646\u0648\u0628\u062A \u062E\u0648\u062F \u0631\u0627 \u0644\u063A\u0648 \u06CC\u0627 \u062C\u0627\u0628\u0647\u200C\u062C\u0627 \u06A9\u0646\u0645\u061F", answer: "\u0627\u0632 \u0637\u0631\u06CC\u0642 \u0635\u0641\u062D\u0647 \xAB\u0631\u0647\u06AF\u06CC\u0631\u06CC \u0646\u0648\u0628\u062A\xBB \u0628\u0627 \u0648\u0627\u0631\u062F \u06A9\u0631\u062F\u0646 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u062A\u0627 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u067E\u06CC\u0634 \u0627\u0632 \u0632\u0645\u0627\u0646 \u0646\u0648\u0628\u062A \u0627\u0645\u06A9\u0627\u0646 \u0644\u063A\u0648 \u0622\u0646\u0644\u0627\u06CC\u0646 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F." },
  { id: "faq-5", category: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0648 \u062C\u0631\u0627\u062D\u06CC", order: 5, active: true, question: "\u06A9\u0644 \u0641\u0631\u0622\u06CC\u0646\u062F \u06A9\u0627\u0634\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0686\u0642\u062F\u0631 \u0632\u0645\u0627\u0646 \u0645\u06CC\u200C\u0628\u0631\u062F\u061F", answer: "\u062C\u0644\u0633\u0647 \u062C\u0631\u0627\u062D\u06CC \u062D\u062F\u0648\u062F \u06F4\u06F5 \u062A\u0627 \u06F6\u06F0 \u062F\u0642\u06CC\u0642\u0647 \u0637\u0648\u0644 \u0645\u06CC\u200C\u06A9\u0634\u062F. \u067E\u0633 \u0627\u0632 \u0622\u0646 \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u06F2 \u062A\u0627 \u06F4 \u0645\u0627\u0647 \u0628\u0631\u0627\u06CC \u062C\u0648\u0634 \u062E\u0648\u0631\u062F\u0646 \u067E\u0627\u06CC\u0647 \u0628\u0647 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0632\u0645\u0627\u0646 \u0644\u0627\u0632\u0645 \u0627\u0633\u062A \u0648 \u0633\u067E\u0633 \u0642\u0627\u0644\u0628\u200C\u06AF\u06CC\u0631\u06CC \u0648 \u0646\u0635\u0628 \u0631\u0648\u06A9\u0634 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { id: "faq-6", category: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0648 \u062C\u0631\u0627\u062D\u06CC", order: 6, active: true, question: "\u0627\u06AF\u0631 \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0641\u06A9 \u062A\u062D\u0644\u06CC\u0644 \u0631\u0641\u062A\u0647 \u0628\u0627\u0634\u062F\u060C \u0628\u0627\u0632 \u0647\u0645 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A\u061F", answer: "\u062F\u0631 \u0628\u0633\u06CC\u0627\u0631\u06CC \u0645\u0648\u0627\u0631\u062F \u0628\u0627 \u0628\u0631\u0631\u0633\u06CC \u0627\u0633\u06A9\u0646 CBCT \u0645\u06CC\u200C\u062A\u0648\u0627\u0646 \u0647\u0645\u200C\u0632\u0645\u0627\u0646 \u06CC\u0627 \u067E\u06CC\u0634 \u0627\u0632 \u06A9\u0627\u0634\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0627\u0632 \u067E\u06CC\u0648\u0646\u062F \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u06CC\u0627 \u0644\u06CC\u0641\u062A \u0633\u06CC\u0646\u0648\u0633 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0631\u062F." },
  { id: "faq-7", category: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0648 \u062C\u0631\u0627\u062D\u06CC", order: 7, active: true, question: "\u0622\u06CC\u0627 \u0647\u0645\u0647 \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0644 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u06A9\u0634\u06CC\u062F\u0646 \u062F\u0627\u0631\u0646\u062F\u061F", answer: "\u062E\u06CC\u0631\u061B \u062F\u0646\u062F\u0627\u0646 \u0639\u0642\u0644\u06CC \u06A9\u0647 \u0628\u0647 \u062F\u0631\u0633\u062A\u06CC \u0631\u0648\u0626\u06CC\u062F\u0647\u060C \u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u0646\u062F\u0627\u0631\u062F \u0648 \u0628\u0647 \u062F\u0646\u062F\u0627\u0646 \u0645\u062C\u0627\u0648\u0631 \u0641\u0634\u0627\u0631 \u0646\u0645\u06CC\u200C\u0622\u0648\u0631\u062F \u0646\u06CC\u0627\u0632\u06CC \u0628\u0647 \u062C\u0631\u0627\u062D\u06CC \u0646\u062F\u0627\u0631\u062F. \u062A\u0635\u0645\u06CC\u0645 \u0646\u0647\u0627\u06CC\u06CC \u0628\u0627 \u0645\u0639\u0627\u06CC\u0646\u0647 \u0648 \u0639\u06A9\u0633 OPG \u06AF\u0631\u0641\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { id: "faq-8", category: "\u0632\u06CC\u0628\u0627\u06CC\u06CC \u0648 \u0644\u0645\u06CC\u0646\u062A", order: 8, active: true, question: "\u062A\u0641\u0627\u0648\u062A \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC \u0648 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631 \u0686\u06CC\u0633\u062A\u061F", answer: "\u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u062F\u0631 \u0645\u0637\u0628 \u0648 \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u0628\u062F\u0648\u0646 \u062A\u0631\u0627\u0634 \u062F\u0631 \u06CC\u06A9 \u062C\u0644\u0633\u0647 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0642\u0627\u0628\u0644 \u062A\u0631\u0645\u06CC\u0645 \u0627\u0633\u062A\u061B \u0644\u0645\u06CC\u0646\u062A \u062F\u0631 \u0644\u0627\u0628\u0631\u0627\u062A\u0648\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u062B\u0628\u0627\u062A \u0631\u0646\u06AF \u0628\u0627\u0644\u0627\u062A\u0631\u06CC \u062F\u0627\u0631\u062F \u0648 \u0645\u0627\u0646\u062F\u06AF\u0627\u0631\u06CC \u0628\u06CC\u0634\u062A\u0631\u06CC \u0627\u0631\u0627\u0626\u0647 \u0645\u06CC\u200C\u062F\u0647\u062F." },
  { id: "faq-9", category: "\u0632\u06CC\u0628\u0627\u06CC\u06CC \u0648 \u0644\u0645\u06CC\u0646\u062A", order: 9, active: true, question: "\u0622\u06CC\u0627 \u0628\u0644\u06CC\u0686\u06CC\u0646\u06AF \u0628\u0647 \u0645\u06CC\u0646\u0627\u06CC \u062F\u0646\u062F\u0627\u0646 \u0622\u0633\u06CC\u0628 \u0645\u06CC\u200C\u0632\u0646\u062F\u061F", answer: "\u0627\u06AF\u0631 \u0628\u0627 \u0645\u0648\u0627\u062F \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0648 \u067E\u0633 \u0627\u0632 \u0645\u062D\u0627\u0641\u0638\u062A \u06A9\u0627\u0645\u0644 \u0627\u0632 \u0644\u062B\u0647 \u0632\u06CC\u0631 \u0646\u0638\u0631 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9 \u0627\u0646\u062C\u0627\u0645 \u0634\u0648\u062F\u060C \u0633\u0627\u062E\u062A\u0627\u0631\u06CC \u0627\u0632 \u0645\u06CC\u0646\u0627 \u0628\u0631\u0646\u0645\u06CC\u200C\u062F\u0627\u0631\u062F \u0648 \u062A\u0646\u0647\u0627 \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u062D\u0633\u0627\u0633\u06CC\u062A \u0645\u0648\u0642\u062A \u0627\u06CC\u062C\u0627\u062F \u06A9\u0646\u062F." },
  { id: "faq-10", category: "\u0632\u06CC\u0628\u0627\u06CC\u06CC \u0648 \u0644\u0645\u06CC\u0646\u062A", order: 10, active: true, question: "\u0639\u0645\u0631 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A \u0648\u0646\u06CC\u0631 \u0686\u0642\u062F\u0631 \u0627\u0633\u062A\u061F", answer: "\u0628\u0627 \u0631\u0639\u0627\u06CC\u062A \u0628\u0647\u062F\u0627\u0634\u062A\u060C \u067E\u0631\u0647\u06CC\u0632 \u0627\u0632 \u0634\u06A9\u0633\u062A\u0646 \u062E\u0648\u0631\u0627\u06A9\u06CC\u200C\u0647\u0627\u06CC \u0633\u0641\u062A \u0648 \u067E\u0627\u0644\u06CC\u0634 \u062F\u0648\u0631\u0647\u200C\u0627\u06CC\u060C \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u0628\u06CC\u0646 \u06F5 \u062A\u0627 \u06F8 \u0633\u0627\u0644 \u0632\u06CC\u0628\u0627\u06CC\u06CC \u062E\u0648\u062F \u0631\u0627 \u062D\u0641\u0638 \u0645\u06CC\u200C\u06A9\u0646\u062F." },
  { id: "faq-11", category: "\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC", order: 11, active: true, question: "\u0645\u062F\u062A \u0632\u0645\u0627\u0646 \u062F\u0631\u0645\u0627\u0646 \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0686\u0642\u062F\u0631 \u0627\u0633\u062A\u061F", answer: "\u0628\u0633\u062A\u0647 \u0628\u0647 \u0634\u062F\u062A \u0646\u0627\u0645\u0631\u062A\u0628\u06CC \u0648 \u0646\u0648\u0639 \u0646\u0627\u0647\u0646\u062C\u0627\u0631\u06CC \u0641\u06A9\u06CC\u060C \u0645\u0639\u0645\u0648\u0644\u0627\u064B \u0628\u06CC\u0646 \u06F6 \u062A\u0627 \u06F1\u06F8 \u0645\u0627\u0647 \u0632\u0645\u0627\u0646 \u0645\u06CC\u200C\u0628\u0631\u062F." },
  { id: "faq-12", category: "\u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC", order: 12, active: true, question: "\u0622\u06CC\u0627 \u067E\u0644\u0627\u06A9\u200C\u0647\u0627\u06CC \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0634\u0641\u0627\u0641 \u0647\u0646\u06AF\u0627\u0645 \u0635\u062D\u0628\u062A \u06A9\u0631\u062F\u0646 \u0645\u0634\u062E\u0635 \u0647\u0633\u062A\u0646\u062F\u061F", answer: "\u0627\u0644\u0627\u06CC\u0646\u0631\u0647\u0627 \u0628\u0633\u06CC\u0627\u0631 \u0646\u0627\u0632\u06A9 \u0648 \u0634\u0641\u0627\u0641 \u0647\u0633\u062A\u0646\u062F \u0648 \u0627\u0632 \u0641\u0627\u0635\u0644\u0647 \u0645\u0639\u0645\u0648\u0644 \u06AF\u0641\u062A\u06AF\u0648 \u0628\u0647 \u0633\u062E\u062A\u06CC \u062F\u06CC\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F\u061B \u0647\u0645\u0686\u0646\u06CC\u0646 \u062F\u0631 \u0686\u0646\u062F \u0631\u0648\u0632 \u0627\u0648\u0644 \u062A\u06A9\u0644\u0645 \u0628\u0647 \u0633\u0631\u0639\u062A \u0628\u0647 \u062D\u0627\u0644\u062A \u0639\u0627\u062F\u06CC \u0628\u0631\u0645\u06CC\u200C\u06AF\u0631\u062F\u062F." },
  { id: "faq-13", category: "\u0627\u0637\u0641\u0627\u0644 \u0648 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647", order: 13, active: true, question: "\u0622\u06CC\u0627 \u062F\u0646\u062F\u0627\u0646 \u0634\u06CC\u0631\u06CC \u06A9\u0647 \u0642\u0631\u0627\u0631 \u0627\u0633\u062A \u0628\u06CC\u0641\u062A\u062F \u0647\u0645 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u062A\u0631\u0645\u06CC\u0645 \u062F\u0627\u0631\u062F\u061F", answer: "\u0628\u0644\u0647\u060C \u06A9\u0634\u06CC\u062F\u0646 \u0632\u0648\u062F\u0647\u0646\u06AF\u0627\u0645 \u062F\u0646\u062F\u0627\u0646 \u0634\u06CC\u0631\u06CC \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0628\u0627\u0639\u062B \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0645\u062C\u0627\u0648\u0631 \u0648 \u0628\u06CC\u200C\u0646\u0638\u0645\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u062F\u0627\u0626\u0645\u06CC \u0634\u0648\u062F." },
  { id: "faq-14", category: "\u0627\u0637\u0641\u0627\u0644 \u0648 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647", order: 14, active: true, question: "\u0622\u06CC\u0627 \u062F\u0646\u062F\u0627\u0646 \u0639\u0635\u0628\u200C\u06A9\u0634\u06CC\u200C\u0634\u062F\u0647 \u0647\u0645\u06CC\u0634\u0647 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0631\u0648\u06A9\u0634 \u062F\u0627\u0631\u062F\u061F", answer: "\u0628\u0631\u0627\u06CC \u062F\u0646\u062F\u0627\u0646\u200C\u0647\u0627\u06CC \u0639\u0642\u0628\u06CC \u06A9\u0647 \u0641\u0634\u0627\u0631 \u062C\u0648\u06CC\u062F\u0646 \u0628\u0627\u0644\u0627\u06CC\u06CC \u062A\u062D\u0645\u0644 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F \u06CC\u0627 \u062F\u06CC\u0648\u0627\u0631\u0647 \u0632\u06CC\u0627\u062F\u06CC \u062A\u062E\u0631\u06CC\u0628 \u0634\u062F\u0647\u060C \u0631\u0648\u06A9\u0634 \u0628\u0631\u0627\u06CC \u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u0634\u06A9\u0633\u062A\u0646 \u062F\u0646\u062F\u0627\u0646 \u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." },
  { id: "faq-15", category: "\u0627\u0637\u0641\u0627\u0644 \u0648 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647", order: 15, active: true, question: "\u062F\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u0628\u0631\u0627\u06CC \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 \u0645\u0636\u0637\u0631\u0628 \u0686\u0647 \u062A\u0645\u0647\u06CC\u062F\u0627\u062A\u06CC \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F\u061F", answer: "\u0627\u0632 \u0628\u06CC\u200C\u062D\u0633\u06CC \u0645\u0648\u0636\u0639\u06CC \u0645\u062F\u0631\u0646 \u0628\u0627 \u0698\u0644 \u0628\u06CC\u200C\u062D\u0633\u200C\u06A9\u0646\u0646\u062F\u0647 \u0633\u0637\u062D\u06CC\u060C \u062A\u0648\u0636\u06CC\u062D \u06AF\u0627\u0645\u200C\u0628\u0647\u200C\u06AF\u0627\u0645 \u067E\u06CC\u0634 \u0627\u0632 \u0647\u0631 \u0645\u0631\u062D\u0644\u0647 \u0648 \u0645\u062D\u06CC\u0637\u06CC \u0622\u0631\u0627\u0645 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0647\u0634 \u062A\u0646\u0634 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F." }
];
var SEED_PATIENTS = [
  {
    id: "pat-101",
    fullName: "\u0633\u0627\u0631\u0627 \u0627\u062D\u0645\u062F\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    phone: "09123456789",
    nationalId: "0010000008",
    email: "sara.sample@dentflow.ir",
    age: 29,
    gender: "female",
    bloodType: "A+",
    medicalHistory: {
      allergies: "\u062D\u0633\u0627\u0633\u06CC\u062A \u062E\u0641\u06CC\u0641 \u0628\u0647 \u067E\u0646\u06CC\u200C\u0633\u06CC\u0644\u06CC\u0646",
      medications: "\u0646\u062F\u0627\u0631\u062F",
      systemicDiseases: [],
      smoking: false,
      pregnancy: false,
      notes: "\u0628\u06CC\u0645\u0627\u0631 \u062F\u0627\u0631\u0627\u06CC \u0627\u0636\u0637\u0631\u0627\u0628 \u062E\u0641\u06CC\u0641 \u062F\u0631 \u0648\u06CC\u0632\u06CC\u062A \u0627\u0648\u0644"
    },
    dentalChart: {
      "16": { status: "filled", surfaces: { O: "filled" }, note: "\u062A\u0631\u0645\u06CC\u0645 \u0622\u0645\u0627\u0644\u06AF\u0627\u0645 \u0642\u062F\u06CC\u0645\u06CC" },
      "25": { status: "decayed", surfaces: { M: "decayed", O: "decayed" }, note: "\u067E\u0648\u0633\u06CC\u062F\u06AF\u06CC \u0633\u0637\u062D\u06CC" },
      "36": { status: "implant", note: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0641\u06A9 \u067E\u0627\u06CC\u06CC\u0646 \u0686\u067E" },
      "46": { status: "root_canal", note: "\u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u0648 \u0631\u0648\u06A9\u0634" }
    },
    treatmentPlan: [
      { id: "tp-1", serviceId: "srv-implant", title: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0648 \u0631\u0648\u06A9\u0634 \u062F\u0646\u062F\u0627\u0646 \u06F3\u06F6", toothNumbers: ["36"], price: 145e5, status: "completed", priority: "high" },
      { id: "tp-2", serviceId: "srv-composite", title: "\u062A\u0631\u0645\u06CC\u0645 \u0647\u0645\u0631\u0646\u06AF \u062F\u0646\u062F\u0627\u0646 \u06F2\u06F5", toothNumbers: ["25"], price: 24e5, status: "planned", priority: "medium" }
    ],
    visitNotes: [
      { id: "vn-1", dateIso: "2026-06-20", doctorName: "\u062F\u06A9\u062A\u0631 \u0631\u0636\u0627 \u0645\u062E\u062A\u0627\u0631\u06CC (\u0646\u0645\u0648\u0646\u0647)", summary: "\u0646\u0635\u0628 \u0631\u0648\u06A9\u0634 \u0646\u0647\u0627\u06CC\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 \u06F3\u06F6 \u0648 \u0628\u0631\u0631\u0633\u06CC \u0627\u06A9\u0644\u0648\u0698\u0646.", toothNumbers: ["36"] }
    ],
    prescriptions: [
      {
        id: "rx-101",
        dateIso: "2026-06-10",
        doctorName: "\u062F\u06A9\u062A\u0631 \u0631\u0636\u0627 \u0645\u062E\u062A\u0627\u0631\u06CC (\u0646\u0645\u0648\u0646\u0647)",
        diagnosis: "\u06A9\u0646\u062A\u0631\u0644 \u0627\u0644\u062A\u0647\u0627\u0628 \u0645\u0648\u0636\u0639\u06CC \u067E\u0633 \u0627\u0632 \u0645\u0631\u062D\u0644\u0647 \u067E\u0631\u0648\u062A\u0632",
        drugs: [
          { name: "\u0698\u0644 \u062F\u0647\u0627\u0646\u200C\u0634\u0648\u06CC\u0647 \u06A9\u0644\u0631\u0647\u06AF\u0632\u06CC\u062F\u06CC\u0646 \u06F0\u066B\u06F1\u06F2\u066A", dose: "\u0631\u0648\u0632\u06CC \u06F2 \u0628\u0627\u0631 \u0628\u0639\u062F \u0627\u0632 \u0645\u0633\u0648\u0627\u06A9", duration: "\u06F7 \u0631\u0648\u0632" },
          { name: "\u0627\u06CC\u0628\u0648\u067E\u0631\u0648\u0641\u0646 \u06F4\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u06AF\u0631\u0645", dose: "\u062F\u0631 \u0635\u0648\u0631\u062A \u062F\u0631\u062F \u0647\u0631 \u06F8 \u0633\u0627\u0639\u062A", duration: "\u06F3 \u0631\u0648\u0632" }
        ]
      }
    ],
    documents: [
      { id: "doc-u1", title: "\u06AF\u0631\u0627\u0641\u06CC OPG \u067E\u0627\u06CC\u0647 (\u0646\u0645\u0648\u0646\u0647)", category: "xray", url: CLINIC_IMAGES.digitalDiagnosis, uploadedAt: "2026-06-05T10:00:00.000Z" }
    ],
    chat: [
      { id: "ch-1", sender: "patient", text: "\u0633\u0644\u0627\u0645\u060C \u067E\u0633 \u0627\u0632 \u0646\u0635\u0628 \u0631\u0648\u06A9\u0634 \u0647\u0646\u06AF\u0627\u0645 \u062C\u0648\u06CC\u062F\u0646 \u063A\u0630\u0627\u06CC \u0633\u0641\u062A \u06A9\u0645\u06CC \u0627\u062D\u0633\u0627\u0633 \u0628\u0644\u0646\u062F\u06CC \u062F\u0627\u0631\u0645.", createdAt: "2026-06-21T09:30:00.000Z", read: true },
      { id: "ch-2", sender: "clinic", text: "\u0633\u0644\u0627\u0645 \u0633\u0631\u06A9\u0627\u0631 \u062E\u0627\u0646\u0645 \u0627\u062D\u0645\u062F\u06CC\u060C \u0644\u0637\u0641\u0627\u064B \u0628\u0631\u0627\u06CC \u062A\u0646\u0638\u06CC\u0645 \u0627\u06A9\u0644\u0648\u0698\u0646 \u06A9\u0648\u062A\u0627\u0647 (\u06F5 \u062F\u0642\u06CC\u0642\u0647\u200C\u0627\u06CC) \u0628\u0627 \u067E\u0630\u06CC\u0631\u0634 \u0647\u0645\u0627\u0647\u0646\u06AF \u0628\u0641\u0631\u0645\u0627\u06CC\u06CC\u062F.", createdAt: "2026-06-21T10:05:00.000Z", read: true }
    ]
  },
  {
    id: "pat-102",
    fullName: "\u0645\u062D\u0645\u062F \u0642\u0627\u0633\u0645\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    phone: "09198765432",
    nationalId: "0020000006",
    email: "mohammad.sample@dentflow.ir",
    age: 44,
    gender: "male",
    bloodType: "O+",
    medicalHistory: {
      allergies: "\u0646\u062F\u0627\u0631\u062F",
      medications: "\u0644\u0648\u0632\u0627\u0631\u062A\u0627\u0646 \u06F2\u06F5 \u0631\u0648\u0632\u0627\u0646\u0647",
      systemicDiseases: ["\u0641\u0634\u0627\u0631 \u062E\u0648\u0646 \u06A9\u0646\u062A\u0631\u0644\u200C\u0634\u062F\u0647"],
      smoking: false,
      pregnancy: false
    },
    dentalChart: {
      "14": { status: "missing", note: "\u06A9\u0627\u0646\u062F\u06CC\u062F \u0627\u06CC\u0645\u067E\u0644\u0646\u062A" },
      "15": { status: "missing", note: "\u06A9\u0627\u0646\u062F\u06CC\u062F \u0627\u06CC\u0645\u067E\u0644\u0646\u062A" },
      "46": { status: "decayed", surfaces: { O: "decayed", D: "decayed" } }
    },
    treatmentPlan: [
      { id: "tp-3", serviceId: "srv-implant", title: "\u06A9\u0627\u0634\u062A \u062F\u0648 \u0648\u0627\u062D\u062F \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 \u06F1\u06F4 \u0648 \u06F1\u06F5", toothNumbers: ["14", "15"], price: 24e6, status: "in_progress", priority: "high" },
      { id: "tp-4", serviceId: "srv-endodontics", title: "\u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u062F\u0646\u062F\u0627\u0646 \u06F4\u06F6", toothNumbers: ["46"], price: 42e5, status: "planned", priority: "medium" }
    ],
    visitNotes: [],
    prescriptions: [],
    documents: [],
    chat: []
  }
];
function createSeedBookings(todayIso) {
  const tomorrowIso = new Date((/* @__PURE__ */ new Date(`${todayIso}T00:00:00Z`)).getTime() + 864e5).toISOString().slice(0, 10);
  return [
    {
      id: "bk-1",
      trackingCode: "DF-749210",
      serviceId: "srv-implant",
      doctorId: "doc-1",
      dateIso: tomorrowIso,
      timeSlot: "10:00",
      fullName: "\u0627\u0645\u06CC\u0631\u062D\u0633\u06CC\u0646 \u0631\u0636\u0627\u06CC\u06CC (\u0646\u0645\u0648\u0646\u0647)",
      phone: "09121112233",
      email: "amir.sample@dentflow.ir",
      isFirstVisit: true,
      notes: "\u0645\u0634\u0627\u0648\u0631\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0634\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0641\u06A9 \u0628\u0627\u0644\u0627",
      status: "pending",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    },
    {
      id: "bk-2",
      trackingCode: "DF-183029",
      serviceId: "srv-laminate",
      doctorId: "doc-1",
      dateIso: todayIso,
      timeSlot: "11:30",
      fullName: "\u0633\u0627\u0631\u0627 \u0627\u062D\u0645\u062F\u06CC (\u0646\u0645\u0648\u0646\u0647)",
      phone: "09123456789",
      nationalId: "0010000008",
      email: "sara.sample@dentflow.ir",
      isFirstVisit: false,
      notes: "\u0686\u06A9\u0627\u067E \u0648 \u067E\u0627\u0644\u06CC\u0634 \u0633\u0627\u0644\u0627\u0646\u0647",
      status: "approved",
      adminNote: "\u0647\u0645\u0627\u0647\u0646\u06AF\u200C\u0634\u062F\u0647 \u0628\u0627 \u067E\u0632\u0634\u06A9",
      patientId: "pat-101",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    }
  ];
}
var SEED_TRANSACTIONS = [
  {
    id: "tx-1",
    type: "income",
    amount: 145e5,
    category: "\u062F\u0631\u0645\u0627\u0646 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A",
    dateIso: "2026-06-20",
    description: "\u062A\u0633\u0648\u06CC\u0647 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 \u06F3\u06F6 (\u0646\u0645\u0648\u0646\u0647)",
    paymentMethod: "card",
    patientId: "pat-101",
    invoiceId: "inv-1"
  },
  {
    id: "tx-2",
    type: "income",
    amount: 1e7,
    category: "\u067E\u06CC\u0634\u200C\u067E\u0631\u062F\u0627\u062E\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A",
    dateIso: "2026-07-02",
    description: "\u067E\u06CC\u0634\u200C\u067E\u0631\u062F\u0627\u062E\u062A \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0648 \u0648\u0627\u062D\u062F\u06CC (\u0646\u0645\u0648\u0646\u0647)",
    paymentMethod: "transfer",
    patientId: "pat-102",
    invoiceId: "inv-2"
  },
  {
    id: "tx-3",
    type: "expense",
    amount: 46e5,
    category: "\u062E\u0631\u06CC\u062F \u0645\u0648\u0627\u062F \u0645\u0635\u0631\u0641\u06CC",
    dateIso: "2026-07-04",
    description: "\u062A\u0627\u0645\u06CC\u0646 \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A\u060C \u0628\u0627\u0646\u062F\u06CC\u0646\u06AF \u0648 \u067E\u06A9 \u0627\u0633\u062A\u0631\u06CC\u0644 (\u0646\u0645\u0648\u0646\u0647)",
    paymentMethod: "transfer"
  }
];
var SEED_INVOICES = [
  {
    id: "inv-1",
    patientId: "pat-101",
    items: [{ title: "\u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0648 \u0631\u0648\u06A9\u0634 \u062F\u0646\u062F\u0627\u0646 \u06F3\u06F6", quantity: 1, unitPrice: 145e5 }],
    subtotal: 145e5,
    discount: 0,
    total: 145e5,
    paidAmount: 145e5,
    status: "paid",
    installments: [],
    createdAt: "2026-06-20T10:00:00.000Z"
  },
  {
    id: "inv-2",
    patientId: "pat-102",
    items: [{ title: "\u06A9\u0627\u0634\u062A \u062F\u0648 \u0648\u0627\u062D\u062F \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u062F\u0646\u062F\u0627\u0646 \u06F1\u06F4 \u0648 \u06F1\u06F5", quantity: 2, unitPrice: 12e6 }],
    subtotal: 24e6,
    discount: 0,
    total: 24e6,
    paidAmount: 1e7,
    status: "partial",
    installments: [
      { id: "inst-1", dueDateIso: "2026-08-01", amount: 7e6, paid: false },
      { id: "inst-2", dueDateIso: "2026-09-01", amount: 7e6, paid: false }
    ],
    createdAt: "2026-07-02T12:00:00.000Z"
  }
];
async function createInitialAdminUser() {
  const username = (process.env.ADMIN_USERNAME?.trim() || "admin").toLowerCase();
  const initialPassword = process.env.ADMIN_PASSWORD?.trim() || "DentFlow@2026";
  const passwordHash = await hashPassword(initialPassword);
  if (!process.env.ADMIN_PASSWORD && process.env.NODE_ENV !== "production") {
    console.info(`[DentFlow Seed] Default admin created -> username: "${username}" | password: "${initialPassword}" (password change required on first login)`);
  }
  return {
    id: "staff-admin-1",
    username,
    fullName: "\u0645\u062F\u06CC\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9",
    role: "admin",
    active: true,
    mustChangePassword: true,
    passwordHash
  };
}

// server/services/availability.ts
function parseTimeToMinutes(hhmm) {
  const [hStr, mStr] = hhmm.split(":");
  return Number(hStr) * 60 + Number(mStr);
}
function minutesToHhMm(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h < 10 ? `0${h}` : h}:${m < 10 ? `0${m}` : m}`;
}
function getIranWeekdayFromIso(dateIso) {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (dt.getUTCDay() + 1) % 7;
}
function getTodayIsoTehran() {
  const nowTehran = new Date(Date.now() + 3.5 * 60 * 60 * 1e3);
  return nowTehran.toISOString().slice(0, 10);
}
function getNowMinutesTehran() {
  const nowTehran = new Date(Date.now() + 3.5 * 60 * 60 * 1e3);
  return nowTehran.getUTCHours() * 60 + nowTehran.getUTCMinutes();
}
function computeDayAvailability(params) {
  const { dateIso, doctor, scheduleSettings, existingBookings } = params;
  const todayIso = getTodayIsoTehran();
  if (dateIso < todayIso) {
    return { dateIso, isClosed: true, closedReason: "\u062A\u0627\u0631\u06CC\u062E \u06AF\u0630\u0634\u062A\u0647 \u0642\u0627\u0628\u0644 \u0631\u0632\u0631\u0648 \u0646\u06CC\u0633\u062A.", slots: [] };
  }
  const startDt = /* @__PURE__ */ new Date(`${todayIso}T00:00:00Z`);
  const targetDt = /* @__PURE__ */ new Date(`${dateIso}T00:00:00Z`);
  const diffDays = Math.round((targetDt.getTime() - startDt.getTime()) / (24 * 60 * 60 * 1e3));
  if (diffDays > scheduleSettings.bookingWindowDays) {
    return {
      dateIso,
      isClosed: true,
      closedReason: `\u0631\u0632\u0631\u0648 \u0646\u0648\u0628\u062A \u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0627 ${scheduleSettings.bookingWindowDays} \u0631\u0648\u0632 \u0622\u06CC\u0646\u062F\u0647 \u0627\u0645\u06A9\u0627\u0646\u200C\u067E\u0630\u06CC\u0631 \u0627\u0633\u062A.`,
      slots: []
    };
  }
  if (scheduleSettings.closedDatesIso.includes(dateIso)) {
    return { dateIso, isClosed: true, closedReason: "\u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0631 \u0627\u06CC\u0646 \u062A\u0627\u0631\u06CC\u062E \u062A\u0639\u0637\u06CC\u0644 \u0627\u0633\u062A.", slots: [] };
  }
  if (doctor.daysOff.includes(dateIso)) {
    return { dateIso, isClosed: true, closedReason: "\u067E\u0632\u0634\u06A9 \u062F\u0631 \u0627\u06CC\u0646 \u062A\u0627\u0631\u06CC\u062E \u0645\u0631\u062E\u0635\u06CC \u0647\u0633\u062A\u0646\u062F.", slots: [] };
  }
  const weekday = getIranWeekdayFromIso(dateIso);
  if (weekday === 6) {
    return { dateIso, isClosed: true, closedReason: "\u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u0631\u0648\u0632\u0647\u0627\u06CC \u062C\u0645\u0639\u0647 \u062A\u0639\u0637\u06CC\u0644 \u0627\u0633\u062A.", slots: [] };
  }
  const daySchedule = doctor.weeklySchedule.find((d) => d.dayOfWeek === weekday);
  if (!daySchedule || !daySchedule.enabled) {
    return { dateIso, isClosed: true, closedReason: "\u067E\u0632\u0634\u06A9 \u062F\u0631 \u0627\u06CC\u0646 \u0631\u0648\u0632 \u0646\u0648\u0628\u062A\u200C\u062F\u0647\u06CC \u0646\u062F\u0627\u0631\u0646\u062F.", slots: [] };
  }
  const startMin = parseTimeToMinutes(daySchedule.startTime);
  const endMin = parseTimeToMinutes(daySchedule.endTime);
  const step = daySchedule.slotDurationMinutes || scheduleSettings.defaultSlotDurationMinutes || 30;
  const breakStartMin = daySchedule.breakStart ? parseTimeToMinutes(daySchedule.breakStart) : null;
  const breakEndMin = daySchedule.breakEnd ? parseTimeToMinutes(daySchedule.breakEnd) : null;
  const takenSlots = new Set(
    existingBookings.filter(
      (b) => b.doctorId === doctor.id && b.dateIso === dateIso && b.status !== "cancelled"
    ).map((b) => b.timeSlot)
  );
  const nowMinutes = getNowMinutesTehran();
  const minAllowedMinutesToday = nowMinutes + scheduleSettings.minNoticeHours * 60;
  const slots = [];
  for (let t = startMin; t + step <= endMin; t += step) {
    if (breakStartMin !== null && breakEndMin !== null && t >= breakStartMin && t < breakEndMin) {
      continue;
    }
    const timeStr = minutesToHhMm(t);
    if (takenSlots.has(timeStr)) {
      slots.push({ time: timeStr, available: false, reason: "\u0631\u0632\u0631\u0648 \u0634\u062F\u0647" });
      continue;
    }
    if (dateIso === todayIso && t < minAllowedMinutesToday) {
      slots.push({ time: timeStr, available: false, reason: "\u0632\u0645\u0627\u0646 \u0645\u062C\u0627\u0632 \u06AF\u0630\u0634\u062A\u0647 \u0627\u0633\u062A" });
      continue;
    }
    if (diffDays === 1) {
      const hoursUntil = (24 * 60 - nowMinutes + t) / 60;
      if (hoursUntil < scheduleSettings.minNoticeHours) {
        slots.push({ time: timeStr, available: false, reason: "\u06A9\u0645\u062A\u0631 \u0627\u0632 \u062D\u062F\u0627\u0642\u0644 \u0632\u0645\u0627\u0646 \u0647\u0645\u0627\u0647\u0646\u06AF\u06CC" });
        continue;
      }
    }
    slots.push({ time: timeStr, available: true });
  }
  return {
    dateIso,
    isClosed: slots.length === 0,
    closedReason: slots.length === 0 ? "\u0646\u0648\u0628\u062A \u062E\u0627\u0644\u06CC \u062F\u0631 \u0627\u06CC\u0646 \u0631\u0648\u0632 \u0645\u0648\u062C\u0648\u062F \u0646\u06CC\u0633\u062A." : void 0,
    slots
  };
}

// server/store.ts
var globalForStore = globalThis;
function createEmptyMemoryStore() {
  return {
    seeded: false,
    staffUsers: [],
    services: structuredClone(SEED_SERVICES),
    doctors: structuredClone(SEED_DOCTORS),
    bookings: createSeedBookings(getTodayIsoTehran()),
    patients: structuredClone(SEED_PATIENTS),
    transactions: structuredClone(SEED_TRANSACTIONS),
    invoices: structuredClone(SEED_INVOICES),
    articles: structuredClone(SEED_ARTICLES),
    gallery: structuredClone(SEED_GALLERY),
    testimonials: structuredClone(SEED_TESTIMONIALS),
    faqs: structuredClone(SEED_FAQS),
    messages: [
      {
        id: "msg-1",
        name: "\u062D\u0633\u06CC\u0646 \u0645\u062D\u0645\u062F\u06CC (\u0646\u0645\u0648\u0646\u0647)",
        phone: "09120001122",
        email: "hossein.sample@dentflow.ir",
        subject: "\u0633\u0648\u0627\u0644 \u062F\u0631\u0628\u0627\u0631\u0647 \u0634\u0631\u0627\u06CC\u0637 \u0627\u0642\u0633\u0627\u0637 \u0627\u06CC\u0645\u067E\u0644\u0646\u062A",
        message: "\u0633\u0644\u0627\u0645\u060C \u0644\u0637\u0641\u0627\u064B \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u0628\u0641\u0631\u0645\u0627\u06CC\u06CC\u062F \u067E\u06CC\u0634\u200C\u067E\u0631\u062F\u0627\u062E\u062A \u062F\u0648 \u0648\u0627\u062D\u062F \u0627\u06CC\u0645\u067E\u0644\u0646\u062A \u0628\u0647 \u0686\u0647 \u0635\u0648\u0631\u062A \u0627\u0633\u062A\u061F",
        status: "unread",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      }
    ],
    activityLogs: [],
    otps: /* @__PURE__ */ new Map(),
    images: /* @__PURE__ */ new Map(),
    siteSettings: structuredClone(DEFAULT_SITE_SETTINGS),
    aiSettings: structuredClone(DEFAULT_AI_SETTINGS),
    scheduleSettings: structuredClone(DEFAULT_SCHEDULE_SETTINGS)
  };
}
var mem = globalForStore.__dentflowMemoryStore ?? createEmptyMemoryStore();
globalForStore.__dentflowMemoryStore = mem;
function generateId(prefix) {
  return `${prefix}-${crypto2.randomUUID().slice(0, 8)}`;
}
function stripMongoFields(doc) {
  const copy = { ...doc };
  if (!copy.id && copy._id) {
    copy.id = String(copy._id);
  }
  delete copy._id;
  delete copy.__v;
  return copy;
}
async function migrateLegacyDataIfPresent() {
  if (!isDbConnected() || !mongoose18.connection.db) return;
  const db = mongoose18.connection.db;
  try {
    const modelsToBackfill = [
      PatientModel,
      BookingModel,
      ServiceModel,
      DoctorModel,
      ArticleModel,
      TestimonialModel,
      TransactionModel,
      InvoiceModel,
      FaqModel,
      ContactMessageModel,
      StaffUserModel
    ];
    for (const m of modelsToBackfill) {
      try {
        await m.updateMany({ id: { $exists: false } }, [{ $set: { id: { $toString: "$_id" } } }]);
      } catch {
      }
    }
    const collections = await db.listCollections().toArray();
    const legacyCol = collections.find(
      (c) => /^(clinic_?states?|clinicstate|dentflow_?state)$/i.test(c.name)
    );
    if (legacyCol) {
      const legacyDoc = await db.collection(legacyCol.name).findOne({});
      if (legacyDoc) {
        console.log(`[DentFlow Migration] Detected legacy clinic state in "${legacyCol.name}". Preserving data...`);
        if (Array.isArray(legacyDoc.patients) && legacyDoc.patients.length > 0) {
          for (const rawPat of legacyDoc.patients) {
            const patId = String(rawPat.id || rawPat._id || generateId("pat"));
            const exists = await PatientModel.findOne({ $or: [{ id: patId }, { phone: rawPat.phone }] });
            if (!exists) {
              await PatientModel.create({
                ...rawPat,
                id: patId,
                dentalChart: migrateUniversalToFdi(rawPat.dentalChart || {})
              });
            }
          }
        }
        if (Array.isArray(legacyDoc.bookings) && legacyDoc.bookings.length > 0) {
          for (const rawBk of legacyDoc.bookings) {
            const bkId = String(rawBk.id || rawBk._id || generateId("bk"));
            const exists = await BookingModel.findOne({ $or: [{ id: bkId }, { trackingCode: rawBk.trackingCode }] });
            if (!exists) {
              await BookingModel.create({ ...rawBk, id: bkId });
            }
          }
        }
        if (Array.isArray(legacyDoc.transactions) && legacyDoc.transactions.length > 0) {
          for (const rawTx of legacyDoc.transactions) {
            const txId = String(rawTx.id || rawTx._id || generateId("tx"));
            const exists = await TransactionModel.findOne({ id: txId });
            if (!exists) {
              await TransactionModel.create({ ...rawTx, id: txId });
            }
          }
        }
        if (Array.isArray(legacyDoc.invoices) && legacyDoc.invoices.length > 0) {
          for (const rawInv of legacyDoc.invoices) {
            const invId = String(rawInv.id || rawInv._id || generateId("inv"));
            const exists = await InvoiceModel.findOne({ id: invId });
            if (!exists) {
              await InvoiceModel.create({ ...rawInv, id: invId });
            }
          }
        }
        if (Array.isArray(legacyDoc.messages) && legacyDoc.messages.length > 0) {
          for (const rawMsg of legacyDoc.messages) {
            const msgId = String(rawMsg.id || rawMsg._id || generateId("msg"));
            const exists = await ContactMessageModel.findOne({ id: msgId });
            if (!exists) {
              await ContactMessageModel.create({ ...rawMsg, id: msgId });
            }
          }
        }
        if (legacyDoc.siteSettings) {
          await ConfigModel.updateOne(
            { key: "siteSettings" },
            { $setOnInsert: { key: "siteSettings", value: legacyDoc.siteSettings } },
            { upsert: true }
          );
        }
        console.log(`[DentFlow Migration] Migration from "${legacyCol.name}" completed successfully.`);
      }
    }
  } catch (err) {
    console.error("[DentFlow Migration] Error checking legacy collections:", err);
  }
}
async function ensureSeeded() {
  if (isDbConnected()) {
    if (!globalForStore.__dentflowSeedPromise) {
      globalForStore.__dentflowSeedPromise = (async () => {
        await migrateLegacyDataIfPresent();
        const staffCount = await StaffUserModel.countDocuments();
        if (staffCount === 0) {
          const admin = await createInitialAdminUser();
          await StaffUserModel.create(admin);
        }
        const seededFlag = await ConfigModel.findOne({ key: "seeded" }).lean();
        if (!seededFlag) {
          const [srvCount, docCount, artCount, faqCount] = await Promise.all([
            ServiceModel.countDocuments(),
            DoctorModel.countDocuments(),
            ArticleModel.countDocuments(),
            FaqModel.countDocuments()
          ]);
          if (srvCount === 0) await ServiceModel.insertMany(SEED_SERVICES);
          if (docCount === 0) await DoctorModel.insertMany(SEED_DOCTORS);
          if (artCount === 0) await ArticleModel.insertMany(SEED_ARTICLES);
          if (faqCount === 0) await FaqModel.insertMany(SEED_FAQS);
          if (await GalleryCaseModel.countDocuments() === 0) {
            await GalleryCaseModel.insertMany(SEED_GALLERY);
          }
          if (await TestimonialModel.countDocuments() === 0) {
            await TestimonialModel.insertMany(SEED_TESTIMONIALS);
          }
          if (await PatientModel.countDocuments() === 0) {
            await PatientModel.insertMany(SEED_PATIENTS);
          }
          if (await BookingModel.countDocuments() === 0) {
            await BookingModel.insertMany(createSeedBookings(getTodayIsoTehran()));
          }
          if (await TransactionModel.countDocuments() === 0) {
            await TransactionModel.insertMany(SEED_TRANSACTIONS);
          }
          if (await InvoiceModel.countDocuments() === 0) {
            await InvoiceModel.insertMany(SEED_INVOICES);
          }
          await ConfigModel.updateOne(
            { key: "siteSettings" },
            { $setOnInsert: { key: "siteSettings", value: DEFAULT_SITE_SETTINGS } },
            { upsert: true }
          );
          await ConfigModel.updateOne(
            { key: "aiSettings" },
            { $setOnInsert: { key: "aiSettings", value: DEFAULT_AI_SETTINGS } },
            { upsert: true }
          );
          await ConfigModel.updateOne(
            { key: "scheduleSettings" },
            { $setOnInsert: { key: "scheduleSettings", value: DEFAULT_SCHEDULE_SETTINGS } },
            { upsert: true }
          );
          await ConfigModel.updateOne(
            { key: "seeded" },
            { $set: { key: "seeded", value: true } },
            { upsert: true }
          );
        }
      })().catch((err) => {
        globalForStore.__dentflowSeedPromise = void 0;
        throw err;
      });
    }
    await globalForStore.__dentflowSeedPromise;
    return;
  }
  if (!mem.seeded) {
    const admin = await createInitialAdminUser();
    mem.staffUsers = [admin];
    mem.seeded = true;
  }
}
async function getSiteSettings() {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ConfigModel.findOne({ key: "siteSettings" }).lean();
    if (doc?.value) return doc.value;
  }
  return mem.siteSettings;
}
async function saveSiteSettings(value) {
  await ensureSeeded();
  if (isDbConnected()) {
    await ConfigModel.updateOne({ key: "siteSettings" }, { $set: { value } }, { upsert: true });
    return value;
  }
  mem.siteSettings = value;
  return value;
}
async function getAiSettings() {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ConfigModel.findOne({ key: "aiSettings" }).lean();
    if (doc?.value) return doc.value;
  }
  return mem.aiSettings;
}
async function saveAiSettings(value) {
  await ensureSeeded();
  if (isDbConnected()) {
    await ConfigModel.updateOne({ key: "aiSettings" }, { $set: { value } }, { upsert: true });
    return value;
  }
  mem.aiSettings = value;
  return value;
}
async function getScheduleSettings() {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ConfigModel.findOne({ key: "scheduleSettings" }).lean();
    if (doc?.value) return doc.value;
  }
  return mem.scheduleSettings;
}
async function saveScheduleSettings(value) {
  await ensureSeeded();
  if (isDbConnected()) {
    await ConfigModel.updateOne({ key: "scheduleSettings" }, { $set: { value } }, { upsert: true });
    return value;
  }
  mem.scheduleSettings = value;
  return value;
}
async function findStaffByUsername(username) {
  await ensureSeeded();
  const normalized = username.trim().toLowerCase();
  if (isDbConnected()) {
    const doc = await StaffUserModel.findOne({ username: normalized }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return mem.staffUsers.find((u) => u.username === normalized) ?? null;
}
async function findStaffById(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await StaffUserModel.findOne({ id }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return mem.staffUsers.find((u) => u.id === id) ?? null;
}
async function listStaffUsers() {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await StaffUserModel.find({}).select("-passwordHash").sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.staffUsers.map(({ passwordHash: _ignored, ...rest }) => rest);
}
async function createStaffUser(user) {
  await ensureSeeded();
  if (isDbConnected()) {
    await StaffUserModel.create(user);
    const { passwordHash: _ignored2, ...safe2 } = user;
    return safe2;
  }
  if (mem.staffUsers.some((u) => u.username === user.username)) {
    throw new AppError(409, "DUPLICATE_USERNAME", "\u0627\u06CC\u0646 \u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A.");
  }
  mem.staffUsers.push(user);
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}
async function updateStaffUser(id, patch) {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await StaffUserModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).select("-passwordHash").lean();
    return updated ? stripMongoFields(updated) : null;
  }
  const idx = mem.staffUsers.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  mem.staffUsers[idx] = { ...mem.staffUsers[idx], ...patch };
  const { passwordHash: _ignored, ...safe } = mem.staffUsers[idx];
  return safe;
}
async function deleteStaffUser(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await StaffUserModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.staffUsers.length;
  mem.staffUsers = mem.staffUsers.filter((u) => u.id !== id);
  return mem.staffUsers.length < before;
}
async function listServices(onlyActive = false) {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyActive ? { active: true } : {};
    const docs = await ServiceModel.find(filter).sort({ order: 1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.services.filter((s) => !onlyActive || s.active).slice().sort((a, b) => a.order - b.order);
}
async function getServiceBySlugOrId(slugOrId) {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ServiceModel.findOne({ $or: [{ slug: slugOrId }, { id: slugOrId }] }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return mem.services.find((s) => s.slug === slugOrId || s.id === slugOrId) ?? null;
}
async function upsertService(id, data) {
  await ensureSeeded();
  const targetId = id || generateId("srv");
  const item = { id: targetId, ...data };
  if (isDbConnected()) {
    await ServiceModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.services.findIndex((s) => s.id === targetId);
  if (idx >= 0) mem.services[idx] = item;
  else mem.services.push(item);
  return item;
}
async function deleteService(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await ServiceModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.services.length;
  mem.services = mem.services.filter((s) => s.id !== id);
  return mem.services.length < before;
}
async function reorderServices(orderedIds) {
  await ensureSeeded();
  if (isDbConnected()) {
    await Promise.all(
      orderedIds.map((id, index) => ServiceModel.updateOne({ id }, { $set: { order: index + 1 } }))
    );
    return;
  }
  orderedIds.forEach((id, index) => {
    const item = mem.services.find((s) => s.id === id);
    if (item) item.order = index + 1;
  });
}
async function listDoctors(onlyActive = false) {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyActive ? { active: true } : {};
    const docs = await DoctorModel.find(filter).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.doctors.filter((d) => !onlyActive || d.active);
}
async function getDoctorBySlugOrId(slugOrId) {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await DoctorModel.findOne({ $or: [{ slug: slugOrId }, { id: slugOrId }] }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return mem.doctors.find((d) => d.slug === slugOrId || d.id === slugOrId) ?? null;
}
async function upsertDoctor(id, data) {
  await ensureSeeded();
  const targetId = id || generateId("doc");
  const item = { id: targetId, ...data };
  if (isDbConnected()) {
    await DoctorModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.doctors.findIndex((d) => d.id === targetId);
  if (idx >= 0) mem.doctors[idx] = item;
  else mem.doctors.push(item);
  return item;
}
async function deleteDoctor(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await DoctorModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.doctors.length;
  mem.doctors = mem.doctors.filter((d) => d.id !== id);
  return mem.doctors.length < before;
}
async function listBookings() {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await BookingModel.find({}).sort({ dateIso: -1, timeSlot: 1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.bookings.slice().sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}
async function listBookingsForDay(dateIso) {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await BookingModel.find({ dateIso }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.bookings.filter((b) => b.dateIso === dateIso);
}
async function findBookingByTrackingAndPhone(trackingCode, phone) {
  await ensureSeeded();
  const normalizedCode = trackingCode.trim().toUpperCase();
  if (isDbConnected()) {
    const doc = await BookingModel.findOne({ trackingCode: normalizedCode, phone }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return mem.bookings.find((b) => b.trackingCode === normalizedCode && b.phone === phone) ?? null;
}
async function findBookingById(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await BookingModel.findOne({ id }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return mem.bookings.find((b) => b.id === id) ?? null;
}
async function createBookingAtomic(input) {
  await ensureSeeded();
  const trackingCode = `DF-${Math.floor(1e5 + Math.random() * 9e5)}`;
  const item = {
    ...input,
    id: generateId("bk"),
    trackingCode,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (isDbConnected()) {
    try {
      await BookingModel.create(item);
      return item;
    } catch (err) {
      if (err.code === 11e3) {
        throw new AppError(409, "SLOT_TAKEN", "\u0627\u06CC\u0646 \u0633\u0627\u0639\u062A \u0628\u0647 \u062A\u0627\u0632\u06AF\u06CC \u062A\u0648\u0633\u0637 \u0628\u06CC\u0645\u0627\u0631 \u062F\u06CC\u06AF\u0631\u06CC \u0631\u0632\u0631\u0648 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0632\u0645\u0627\u0646 \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F.");
      }
      throw err;
    }
  }
  const conflict = mem.bookings.some(
    (b) => b.doctorId === item.doctorId && b.dateIso === item.dateIso && b.timeSlot === item.timeSlot && b.status !== "cancelled"
  );
  if (conflict) {
    throw new AppError(409, "SLOT_TAKEN", "\u0627\u06CC\u0646 \u0633\u0627\u0639\u062A \u0628\u0647 \u062A\u0627\u0632\u06AF\u06CC \u062A\u0648\u0633\u0637 \u0628\u06CC\u0645\u0627\u0631 \u062F\u06CC\u06AF\u0631\u06CC \u0631\u0632\u0631\u0648 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0632\u0645\u0627\u0646 \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F.");
  }
  mem.bookings.unshift(item);
  return item;
}
async function updateBooking(id, patch) {
  await ensureSeeded();
  if (isDbConnected()) {
    try {
      const updated = await BookingModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
      return updated ? stripMongoFields(updated) : null;
    } catch (err) {
      if (err.code === 11e3) {
        throw new AppError(409, "SLOT_TAKEN", "\u0633\u0627\u0639\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0642\u0628\u0644\u0627\u064B \u0631\u0632\u0631\u0648 \u0634\u062F\u0647 \u0627\u0633\u062A.");
      }
      throw err;
    }
  }
  const idx = mem.bookings.findIndex((b) => b.id === id);
  if (idx === -1) return null;
  const candidate = { ...mem.bookings[idx], ...patch };
  if (candidate.status !== "cancelled") {
    const conflict = mem.bookings.some(
      (b) => b.id !== id && b.doctorId === candidate.doctorId && b.dateIso === candidate.dateIso && b.timeSlot === candidate.timeSlot && b.status !== "cancelled"
    );
    if (conflict) {
      throw new AppError(409, "SLOT_TAKEN", "\u0633\u0627\u0639\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0642\u0628\u0644\u0627\u064B \u0631\u0632\u0631\u0648 \u0634\u062F\u0647 \u0627\u0633\u062A.");
    }
  }
  mem.bookings[idx] = candidate;
  return candidate;
}
async function deleteBooking(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await BookingModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.bookings.length;
  mem.bookings = mem.bookings.filter((b) => b.id !== id);
  return mem.bookings.length < before;
}
function normalizePatientChart(patient) {
  return {
    ...patient,
    dentalChart: migrateUniversalToFdi(patient.dentalChart)
  };
}
async function listPatients() {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await PatientModel.find({}).sort({ createdAt: -1 }).lean();
    return docs.map((d) => normalizePatientChart(stripMongoFields(d)));
  }
  return mem.patients.map(normalizePatientChart);
}
async function findPatientById(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await PatientModel.findOne({ id }).lean();
    return doc ? normalizePatientChart(stripMongoFields(doc)) : null;
  }
  const found = mem.patients.find((p) => p.id === id);
  return found ? normalizePatientChart(found) : null;
}
async function findPatientByIdentifier(identifier) {
  await ensureSeeded();
  const clean = identifier.trim();
  if (isDbConnected()) {
    const doc = await PatientModel.findOne({ $or: [{ nationalId: clean }, { phone: clean }] }).lean();
    return doc ? normalizePatientChart(stripMongoFields(doc)) : null;
  }
  const found = mem.patients.find((p) => p.nationalId === clean || p.phone === clean);
  return found ? normalizePatientChart(found) : null;
}
async function createPatient(data) {
  await ensureSeeded();
  const patient = {
    ...data,
    id: generateId("pat"),
    dentalChart: {},
    treatmentPlan: [],
    visitNotes: [],
    prescriptions: [],
    documents: [],
    chat: [],
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (isDbConnected()) {
    await PatientModel.create(patient);
    return patient;
  }
  if (patient.nationalId && mem.patients.some((p) => p.nationalId === patient.nationalId)) {
    throw new AppError(409, "DUPLICATE_NATIONAL_ID", "\u0628\u06CC\u0645\u0627\u0631\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u06A9\u062F \u0645\u0644\u06CC \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A.");
  }
  mem.patients.unshift(patient);
  return patient;
}
async function updatePatient(id, patch) {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await PatientModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? normalizePatientChart(stripMongoFields(updated)) : null;
  }
  const idx = mem.patients.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  mem.patients[idx] = { ...mem.patients[idx], ...patch, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  return normalizePatientChart(mem.patients[idx]);
}
async function deletePatient(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await PatientModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.patients.length;
  mem.patients = mem.patients.filter((p) => p.id !== id);
  return mem.patients.length < before;
}
async function getOtpRecord(identifier) {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await OtpTokenModel.findOne({ identifier }).lean();
    return doc ? stripMongoFields(doc) : null;
  }
  return mem.otps.get(identifier) ?? null;
}
async function saveOtpRecord(record) {
  await ensureSeeded();
  if (isDbConnected()) {
    await OtpTokenModel.findOneAndUpdate(
      { identifier: record.identifier },
      { $set: record },
      { upsert: true }
    );
    return;
  }
  mem.otps.set(record.identifier, record);
}
async function incrementOtpAttempts(identifier) {
  await ensureSeeded();
  if (isDbConnected()) {
    await OtpTokenModel.updateOne({ identifier }, { $inc: { attempts: 1 } });
    return;
  }
  const existing = mem.otps.get(identifier);
  if (existing) existing.attempts += 1;
}
async function deleteOtpRecord(identifier) {
  await ensureSeeded();
  if (isDbConnected()) {
    await OtpTokenModel.deleteOne({ identifier });
    return;
  }
  mem.otps.delete(identifier);
}
async function listTransactions() {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await TransactionModel.find({}).sort({ dateIso: -1, createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.transactions.slice().sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}
async function createTransaction(data) {
  await ensureSeeded();
  const item = { id: generateId("tx"), ...data, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
  if (isDbConnected()) {
    await TransactionModel.create(item);
    return item;
  }
  mem.transactions.unshift(item);
  return item;
}
async function deleteTransaction(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await TransactionModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.transactions.length;
  mem.transactions = mem.transactions.filter((t) => t.id !== id);
  return mem.transactions.length < before;
}
async function listInvoices(patientId) {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = patientId ? { patientId } : {};
    const docs = await InvoiceModel.find(filter).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.invoices.filter((i) => !patientId || i.patientId === patientId);
}
async function createInvoice(data) {
  await ensureSeeded();
  const item = { id: generateId("inv"), ...data, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
  if (isDbConnected()) {
    await InvoiceModel.create(item);
    return item;
  }
  mem.invoices.unshift(item);
  return item;
}
async function updateInvoice(id, patch) {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await InvoiceModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? stripMongoFields(updated) : null;
  }
  const idx = mem.invoices.findIndex((i) => i.id === id);
  if (idx === -1) return null;
  mem.invoices[idx] = { ...mem.invoices[idx], ...patch };
  return mem.invoices[idx];
}
async function listArticles(onlyPublished = false) {
  await ensureSeeded();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (isDbConnected()) {
    const docs = await ArticleModel.find({}).sort({ publishedAt: -1 }).lean();
    const mapped = docs.map((d) => stripMongoFields(d));
    if (!onlyPublished) return mapped;
    return mapped.filter((a) => a.status === "published" || a.status === "scheduled" && a.publishedAt <= nowIso);
  }
  const list = mem.articles.slice().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (!onlyPublished) return list;
  return list.filter((a) => a.status === "published" || a.status === "scheduled" && a.publishedAt <= nowIso);
}
async function getArticleBySlugOrId(slugOrId, onlyPublished = false) {
  const articles = await listArticles(onlyPublished);
  return articles.find((a) => a.slug === slugOrId || a.id === slugOrId) ?? null;
}
async function upsertArticle(id, data) {
  await ensureSeeded();
  const targetId = id || generateId("art");
  const item = { id: targetId, ...data };
  if (isDbConnected()) {
    await ArticleModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.articles.findIndex((a) => a.id === targetId);
  if (idx >= 0) mem.articles[idx] = item;
  else mem.articles.unshift(item);
  return item;
}
async function deleteArticle(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await ArticleModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.articles.length;
  mem.articles = mem.articles.filter((a) => a.id !== id);
  return mem.articles.length < before;
}
async function listGalleryCases(onlyPublished = false) {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyPublished ? { published: true, patientConsentConfirmed: true } : {};
    const docs = await GalleryCaseModel.find(filter).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.gallery.filter((g) => !onlyPublished || g.published && g.patientConsentConfirmed);
}
async function upsertGalleryCase(id, data) {
  await ensureSeeded();
  const targetId = id || generateId("gal");
  const item = { id: targetId, ...data };
  if (isDbConnected()) {
    await GalleryCaseModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.gallery.findIndex((g) => g.id === targetId);
  if (idx >= 0) mem.gallery[idx] = item;
  else mem.gallery.unshift(item);
  return item;
}
async function deleteGalleryCase(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await GalleryCaseModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.gallery.length;
  mem.gallery = mem.gallery.filter((g) => g.id !== id);
  return mem.gallery.length < before;
}
async function listTestimonials(onlyApproved = false) {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyApproved ? { status: "approved" } : {};
    const docs = await TestimonialModel.find(filter).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.testimonials.filter((t) => !onlyApproved || t.status === "approved");
}
async function createTestimonial(data) {
  await ensureSeeded();
  const item = { id: generateId("rev"), ...data, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
  if (isDbConnected()) {
    await TestimonialModel.create(item);
    return item;
  }
  mem.testimonials.unshift(item);
  return item;
}
async function updateTestimonial(id, patch) {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await TestimonialModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? stripMongoFields(updated) : null;
  }
  const idx = mem.testimonials.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  mem.testimonials[idx] = { ...mem.testimonials[idx], ...patch };
  return mem.testimonials[idx];
}
async function deleteTestimonial(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await TestimonialModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.testimonials.length;
  mem.testimonials = mem.testimonials.filter((t) => t.id !== id);
  return mem.testimonials.length < before;
}
async function listFaqs(onlyActive = false) {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyActive ? { active: true } : {};
    const docs = await FaqModel.find(filter).sort({ order: 1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.faqs.filter((f) => !onlyActive || f.active).slice().sort((a, b) => a.order - b.order);
}
async function upsertFaq(id, data) {
  await ensureSeeded();
  const targetId = id || generateId("faq");
  const item = { id: targetId, ...data };
  if (isDbConnected()) {
    await FaqModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.faqs.findIndex((f) => f.id === targetId);
  if (idx >= 0) mem.faqs[idx] = item;
  else mem.faqs.push(item);
  return item;
}
async function deleteFaq(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await FaqModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.faqs.length;
  mem.faqs = mem.faqs.filter((f) => f.id !== id);
  return mem.faqs.length < before;
}
async function listMessages() {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await ContactMessageModel.find({}).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.messages.slice();
}
async function createContactMessage(data) {
  await ensureSeeded();
  const item = {
    id: generateId("msg"),
    ...data,
    status: "unread",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (isDbConnected()) {
    await ContactMessageModel.create(item);
    return item;
  }
  mem.messages.unshift(item);
  return item;
}
async function updateContactMessage(id, patch) {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await ContactMessageModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? stripMongoFields(updated) : null;
  }
  const idx = mem.messages.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  mem.messages[idx] = { ...mem.messages[idx], ...patch };
  return mem.messages[idx];
}
async function deleteContactMessage(id) {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await ContactMessageModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.messages.length;
  mem.messages = mem.messages.filter((m) => m.id !== id);
  return mem.messages.length < before;
}
async function saveImageAsset(record) {
  await ensureSeeded();
  if (isDbConnected()) {
    await ImageAssetModel.findOneAndUpdate(
      { fileName: record.fileName },
      { $set: record },
      { upsert: true }
    );
    return;
  }
  mem.images.set(record.fileName, record);
}
async function getImageAsset(fileName) {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ImageAssetModel.findOne({ fileName }).lean();
    if (!doc) return null;
    const rawData = doc.data;
    const buf = Buffer.isBuffer(rawData) ? rawData : Buffer.from(rawData.buffer);
    return {
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      data: buf,
      size: doc.size
    };
  }
  return mem.images.get(fileName) ?? null;
}
async function logActivity(entry) {
  const item = {
    id: generateId("act"),
    ...entry,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (isDbConnected()) {
    await ActivityLogModel.create(item).catch(() => {
    });
    return;
  }
  mem.activityLogs.unshift(item);
  if (mem.activityLogs.length > 500) {
    mem.activityLogs.length = 500;
  }
}
async function listActivityLogs(limit = 100) {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await ActivityLogModel.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    return docs.map((d) => stripMongoFields(d));
  }
  return mem.activityLogs.slice(0, limit);
}
async function exportFullBackup() {
  const [
    services,
    doctors,
    bookings,
    patients,
    transactions,
    invoices,
    articles,
    gallery,
    testimonials,
    faqs,
    messages,
    siteSettings,
    aiSettings,
    scheduleSettings
  ] = await Promise.all([
    listServices(),
    listDoctors(),
    listBookings(),
    listPatients(),
    listTransactions(),
    listInvoices(),
    listArticles(),
    listGalleryCases(),
    listTestimonials(),
    listFaqs(),
    listMessages(),
    getSiteSettings(),
    getAiSettings(),
    getScheduleSettings()
  ]);
  return {
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    version: "1.0.0",
    services,
    doctors,
    bookings,
    patients,
    transactions,
    invoices,
    articles,
    gallery,
    testimonials,
    faqs,
    messages,
    siteSettings,
    aiSettings,
    scheduleSettings
  };
}
async function importFullBackup(payload) {
  await ensureSeeded();
  if (isDbConnected()) {
    await Promise.all([
      ServiceModel.deleteMany({}),
      DoctorModel.deleteMany({}),
      BookingModel.deleteMany({}),
      PatientModel.deleteMany({}),
      TransactionModel.deleteMany({}),
      InvoiceModel.deleteMany({}),
      ArticleModel.deleteMany({}),
      GalleryCaseModel.deleteMany({}),
      TestimonialModel.deleteMany({}),
      FaqModel.deleteMany({}),
      ContactMessageModel.deleteMany({})
    ]);
    if (payload.services.length) await ServiceModel.insertMany(payload.services);
    if (payload.doctors.length) await DoctorModel.insertMany(payload.doctors);
    if (payload.bookings.length) await BookingModel.insertMany(payload.bookings);
    if (payload.patients.length) await PatientModel.insertMany(payload.patients);
    if (payload.transactions.length) await TransactionModel.insertMany(payload.transactions);
    if (payload.invoices.length) await InvoiceModel.insertMany(payload.invoices);
    if (payload.articles.length) await ArticleModel.insertMany(payload.articles);
    if (payload.gallery.length) await GalleryCaseModel.insertMany(payload.gallery);
    if (payload.testimonials.length) await TestimonialModel.insertMany(payload.testimonials);
    if (payload.faqs.length) await FaqModel.insertMany(payload.faqs);
    if (payload.messages.length) await ContactMessageModel.insertMany(payload.messages);
    await saveSiteSettings(payload.siteSettings);
    await saveAiSettings(payload.aiSettings);
    await saveScheduleSettings(payload.scheduleSettings);
    return;
  }
  mem.services = payload.services;
  mem.doctors = payload.doctors;
  mem.bookings = payload.bookings;
  mem.patients = payload.patients;
  mem.transactions = payload.transactions;
  mem.invoices = payload.invoices;
  mem.articles = payload.articles;
  mem.gallery = payload.gallery;
  mem.testimonials = payload.testimonials;
  mem.faqs = payload.faqs;
  mem.messages = payload.messages;
  mem.siteSettings = payload.siteSettings;
  mem.aiSettings = payload.aiSettings;
  mem.scheduleSettings = payload.scheduleSettings;
}
async function getDatabaseCounts() {
  await ensureSeeded();
  if (isDbConnected()) {
    const [
      patients,
      bookings,
      transactions,
      invoices,
      services,
      doctors,
      articles,
      gallery,
      testimonials,
      faqs,
      messages
    ] = await Promise.all([
      PatientModel.countDocuments(),
      BookingModel.countDocuments(),
      TransactionModel.countDocuments(),
      InvoiceModel.countDocuments(),
      ServiceModel.countDocuments(),
      DoctorModel.countDocuments(),
      ArticleModel.countDocuments(),
      GalleryCaseModel.countDocuments(),
      TestimonialModel.countDocuments(),
      FaqModel.countDocuments(),
      ContactMessageModel.countDocuments()
    ]);
    return {
      patients,
      bookings,
      transactions,
      invoices,
      services,
      doctors,
      articles,
      gallery,
      testimonials,
      faqs,
      messages
    };
  }
  return {
    patients: mem.patients.length,
    bookings: mem.bookings.length,
    transactions: mem.transactions.length,
    invoices: mem.invoices.length,
    services: mem.services.length,
    doctors: mem.doctors.length,
    articles: mem.articles.length,
    gallery: mem.gallery.length,
    testimonials: mem.testimonials.length,
    faqs: mem.faqs.length,
    messages: mem.messages.length
  };
}

// server/routes/admin/bookings.ts
var adminBookingsRouter = Router();
adminBookingsRouter.get(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const doctorId = typeof req.query.doctorId === "string" ? req.query.doctorId : "";
    const serviceId = typeof req.query.serviceId === "string" ? req.query.serviceId : "";
    const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : "";
    const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const all = await listBookings();
    const forcedDoctorId = req.staffUser?.role === "doctor" ? req.staffUser.doctorId : void 0;
    const filtered = all.filter((b) => {
      if (forcedDoctorId && b.doctorId !== forcedDoctorId) return false;
      if (status && status !== "all" && b.status !== status) return false;
      if (doctorId && doctorId !== "all" && b.doctorId !== doctorId) return false;
      if (serviceId && serviceId !== "all" && b.serviceId !== serviceId) return false;
      if (dateFrom && b.dateIso < dateFrom) return false;
      if (dateTo && b.dateIso > dateTo) return false;
      if (search && !b.fullName.toLowerCase().includes(search) && !b.phone.includes(search) && !b.trackingCode.toLowerCase().includes(search)) {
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
  asyncHandler(async (req, res) => {
    const input = req.body;
    const created = await createBookingAtomic(input);
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
  asyncHandler(async (req, res) => {
    const existing = await findBookingById(String(req.params.id));
    if (!existing) throw new AppError(404, "BOOKING_NOT_FOUND", "\u0646\u0648\u0628\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    if (req.staffUser?.role === "doctor" && req.staffUser.doctorId && existing.doctorId !== req.staffUser.doctorId) {
      throw new AppError(403, "FORBIDDEN", "\u0634\u0645\u0627 \u0641\u0642\u0637 \u0628\u0647 \u0646\u0648\u0628\u062A\u200C\u0647\u0627\u06CC \u062E\u0648\u062F\u062A\u0627\u0646 \u062F\u0633\u062A\u0631\u0633\u06CC \u062F\u0627\u0631\u06CC\u062F.");
    }
    const patch = req.body;
    const updated = await updateBooking(existing.id, patch);
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
      action: "UPDATE_BOOKING",
      entity: "booking",
      entityId: existing.id,
      details: patch.status ? `\u062A\u063A\u06CC\u06CC\u0631 \u0648\u0636\u0639\u06CC\u062A \u0628\u0647 ${patch.status}` : "\u0648\u06CC\u0631\u0627\u06CC\u0634 \u0646\u0648\u0628\u062A"
    });
    res.json({ data: updated });
  })
);
adminBookingsRouter.delete(
  "/:id",
  requireStaff(["admin", "receptionist"]),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const ok = await deleteBooking(id);
    if (!ok) throw new AppError(404, "BOOKING_NOT_FOUND", "\u0646\u0648\u0628\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
  asyncHandler(async (req, res) => {
    const booking = await findBookingById(String(req.params.id));
    if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "\u0646\u0648\u0628\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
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
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
  asyncHandler(async (req, res) => {
    const booking = await findBookingById(String(req.params.id));
    if (!booking) throw new AppError(404, "BOOKING_NOT_FOUND", "\u0646\u0648\u0628\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const { channel, templateKey, customMessage } = req.body;
    const settings = await getSiteSettings();
    const jalaliDate = toPersianDigits(formatDateToJalaliString(/* @__PURE__ */ new Date(`${booking.dateIso}T12:00:00Z`)));
    const rawTemplate = templateKey === "custom" ? customMessage || "" : settings.notificationTemplates[templateKey];
    const finalText = rawTemplate.replace("{name}", booking.fullName).replace("{date}", jalaliDate).replace("{time}", toPersianDigits(booking.timeSlot)).replace("{code}", booking.trackingCode);
    if (!finalText.trim()) {
      throw new AppError(422, "EMPTY_MESSAGE", "\u0645\u062A\u0646 \u067E\u06CC\u0627\u0645 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062E\u0627\u0644\u06CC \u0628\u0627\u0634\u062F.");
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
        subject: `\u0627\u0637\u0644\u0627\u0639\u200C\u0631\u0633\u0627\u0646\u06CC \u0646\u0648\u0628\u062A ${booking.trackingCode} \u2014 ${settings.clinicName}`,
        text: finalText,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;line-height:1.8;padding:16px;"><p>${finalText}</p></div>`
      });
      emailSent = mailRes.sent;
    }
    res.json({ data: { smsSent, emailSent } });
  })
);

// server/routes/admin/content.ts
import { Router as Router2 } from "express";
import { z as z2 } from "zod";

// server/services/ai.ts
import { GoogleGenAI, Type } from "@google/genai";

// server/services/sanitize.ts
import sanitizeHtml from "sanitize-html";
function sanitizeHtmlContent(dirtyHtml) {
  if (!dirtyHtml) return "";
  return sanitizeHtml(dirtyHtml, {
    allowedTags: [
      "h2",
      "h3",
      "h4",
      "p",
      "br",
      "strong",
      "em",
      "u",
      "s",
      "ul",
      "ol",
      "li",
      "blockquote",
      "a",
      "img",
      "hr",
      "span",
      "div",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td"
    ],
    allowedAttributes: {
      a: ["href", "target", "rel", "class", "dir"],
      img: ["src", "alt", "class"],
      "*": ["class", "dir"]
    },
    allowedSchemes: ["http", "https", "mailto", "tel", "data"],
    disallowedTagsMode: "discard"
  });
}

// server/services/ai.ts
function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function buildRuleBasedReply(message, siteSettings, services) {
  const q = message.trim();
  if (q.includes("\u0642\u06CC\u0645\u062A") || q.includes("\u0647\u0632\u06CC\u0646\u0647") || q.includes("\u062A\u0639\u0631\u0641\u0647") || q.includes("\u0686\u0642\u062F\u0631")) {
    const summary = services.filter((s) => s.active).slice(0, 5).map((s) => `\u2022 ${s.title}: \u0627\u0632 ${formatToman(s.priceFrom)}`).join("\n");
    return `\u062D\u062F\u0648\u062F \u062A\u0639\u0631\u0641\u0647 \u0628\u0631\u062E\u06CC \u0627\u0632 \u062E\u062F\u0645\u0627\u062A \u067E\u0631\u0637\u0631\u0641\u062F\u0627\u0631 ${siteSettings.clinicName}:
${summary}

\u0628\u0631\u0627\u06CC \u0628\u0631\u0622\u0648\u0631\u062F \u062F\u0642\u06CC\u0642 \u067E\u0633 \u0627\u0632 \u0645\u0639\u0627\u06CC\u0646\u0647\u060C \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u0646\u0648\u0628\u062A \u0645\u0634\u0627\u0648\u0631\u0647 \u0631\u0632\u0631\u0648 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u0628\u0627 \u0634\u0645\u0627\u0631\u0647 ${siteSettings.phone} \u062A\u0645\u0627\u0633 \u0628\u06AF\u06CC\u0631\u06CC\u062F.`;
  }
  if (q.includes("\u0642\u0633\u0637") || q.includes("\u0627\u0642\u0633\u0627\u0637") || q.includes("\u067E\u0631\u062F\u0627\u062E\u062A")) {
    return `${siteSettings.installmentDescription}

\u0647\u0645\u0686\u0646\u06CC\u0646 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u062F\u0631 \u0635\u0641\u062D\u0647 \xAB\u062A\u0639\u0631\u0641\u0647 \u0648 \u0627\u0642\u0633\u0627\u0637\xBB \u0645\u0628\u0644\u063A \u0627\u0642\u0633\u0627\u0637 \u0645\u0627\u0647\u0627\u0646\u0647 \u062E\u0648\u062F \u0631\u0627 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u062F\u0642\u06CC\u0642 \u0645\u062D\u0627\u0633\u0628\u0647 \u06A9\u0646\u06CC\u062F.`;
  }
  if (q.includes("\u0622\u062F\u0631\u0633") || q.includes("\u0633\u0627\u0639\u062A") || q.includes("\u06A9\u062C\u0627") || q.includes("\u062A\u0645\u0627\u0633")) {
    return `\u0646\u0634\u0627\u0646\u06CC \u06A9\u0644\u06CC\u0646\u06CC\u06A9: ${siteSettings.address}
\u0633\u0627\u0639\u0627\u062A \u06A9\u0627\u0631\u06CC: ${siteSettings.workingHoursText}
\u0634\u0645\u0627\u0631\u0647 \u062A\u0645\u0627\u0633: ${siteSettings.phone}`;
  }
  if (q.includes("\u0646\u0648\u0628\u062A") || q.includes("\u0631\u0632\u0631\u0648") || q.includes("\u0648\u0642\u062A")) {
    return "\u0628\u0631\u0627\u06CC \u0631\u0632\u0631\u0648 \u0622\u0646\u0644\u0627\u06CC\u0646 \u0646\u0648\u0628\u062A \u06A9\u0627\u0641\u06CC \u0627\u0633\u062A \u0648\u0627\u0631\u062F \u0628\u062E\u0634 \xAB\u0631\u0632\u0631\u0648 \u0646\u0648\u0628\u062A\xBB \u0634\u0648\u06CC\u062F\u060C \u062E\u062F\u0645\u062A \u0648 \u067E\u0632\u0634\u06A9 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u0648 \u0632\u0645\u0627\u0646 \u062F\u0644\u062E\u0648\u0627\u0647 \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u062A\u0627 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0622\u0646\u06CC \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0645\u0627\u06CC\u06CC\u062F.";
  }
  if (q.includes("\u062F\u0631\u062F") || q.includes("\u062A\u0631\u0633") || q.includes("\u0628\u06CC\u0647\u0648\u0634\u06CC") || q.includes("\u0622\u0631\u0627\u0645")) {
    return "\u062F\u0631 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0628\u0627 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0628\u06CC\u200C\u062D\u0633\u06CC \u0645\u0648\u0636\u0639\u06CC \u0645\u062F\u0631\u0646 \u0648 \u062A\u06A9\u0646\u06CC\u06A9\u200C\u0647\u0627\u06CC \u06A9\u0645\u200C\u062A\u0647\u0627\u062C\u0645\u06CC\u060C \u062F\u0631\u0645\u0627\u0646\u200C\u0647\u0627 \u0628\u0627 \u06A9\u0645\u062A\u0631\u06CC\u0646 \u0646\u0627\u0631\u0627\u062D\u062A\u06CC \u0645\u0645\u06A9\u0646 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F. \u0644\u0637\u0641\u0627\u064B \u067E\u06CC\u0634 \u0627\u0632 \u0634\u0631\u0648\u0639 \u062F\u0631\u0645\u0627\u0646 \u0646\u06AF\u0631\u0627\u0646\u06CC \u062E\u0648\u062F \u0631\u0627 \u0628\u0627 \u067E\u0632\u0634\u06A9 \u062F\u0631 \u0645\u06CC\u0627\u0646 \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F.";
  }
  return `\u0645\u0645\u0646\u0648\u0646 \u0627\u0632 \u067E\u06CC\u0627\u0645 \u0634\u0645\u0627. \u062F\u0631 ${siteSettings.clinicName} \u062E\u062F\u0645\u0627\u062A \u062A\u062E\u0635\u0635\u06CC \u0627\u06CC\u0645\u067E\u0644\u0646\u062A\u060C \u0644\u0645\u06CC\u0646\u062A \u0633\u0631\u0627\u0645\u06CC\u06A9\u06CC\u060C \u06A9\u0627\u0645\u067E\u0648\u0632\u06CC\u062A\u060C \u0627\u0631\u062A\u0648\u062F\u0646\u0633\u06CC \u0648 \u062F\u0631\u0645\u0627\u0646 \u0631\u06CC\u0634\u0647 \u0627\u0631\u0627\u0626\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F. \u0628\u0631\u0627\u06CC \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u062F\u0642\u06CC\u0642\u200C\u062A\u0631 \u062F\u0631\u0628\u0627\u0631\u0647 \u062E\u062F\u0645\u062A \u0645\u0648\u0631\u062F \u0646\u0638\u0631\u062A\u0627\u0646 \u0628\u067E\u0631\u0633\u06CC\u062F \u06CC\u0627 \u0627\u0632 \u0628\u062E\u0634 \u0631\u0632\u0631\u0648 \u0646\u0648\u0628\u062A \u0648\u0642\u062A \u0645\u0639\u0627\u06CC\u0646\u0647 \u0628\u06AF\u06CC\u0631\u06CC\u062F.`;
}
async function generateChatReply(params) {
  const ai = createAiClient();
  if (!ai) {
    return {
      reply: buildRuleBasedReply(params.message, params.siteSettings, params.services),
      isFallback: true
    };
  }
  const serviceContext = params.services.filter((s) => s.active).map((s) => `- ${s.title} (\u0634\u0631\u0648\u0639 \u0627\u0632 ${formatToman(s.priceFrom)}\u060C \u0645\u062F\u062A \u062D\u062F\u0648\u062F ${s.durationMinutes} \u062F\u0642\u06CC\u0642\u0647)`).join("\n");
  const systemInstruction = `${params.aiSettings.systemPrompt}

\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0631\u0633\u0645\u06CC \u06A9\u0644\u06CC\u0646\u06CC\u06A9 (\u0641\u0642\u0637 \u0627\u0632 \u0647\u0645\u06CC\u0646 \u062F\u0627\u062F\u0647\u200C\u0647\u0627 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646 \u0648 \u0639\u062F\u062F \u063A\u06CC\u0631\u0648\u0627\u0642\u0639\u06CC \u0646\u0633\u0627\u0632):
- \u0646\u0627\u0645 \u06A9\u0644\u06CC\u0646\u06CC\u06A9: ${params.siteSettings.clinicName}
- \u0646\u0634\u0627\u0646\u06CC: ${params.siteSettings.address}
- \u062A\u0644\u0641\u0646: ${params.siteSettings.phone}
- \u0633\u0627\u0639\u0627\u062A \u06A9\u0627\u0631\u06CC: ${params.siteSettings.workingHoursText}
- \u0634\u0631\u0627\u06CC\u0637 \u0627\u0642\u0633\u0627\u0637: ${params.siteSettings.installmentDescription}
- \u062E\u062F\u0645\u0627\u062A \u0641\u0639\u0627\u0644:
${serviceContext}

\u0642\u0648\u0627\u0646\u06CC\u0646 \u067E\u0627\u0633\u062E\u200C\u06AF\u0648\u06CC\u06CC:
- \u0647\u0645\u06CC\u0634\u0647 \u0628\u0647 \u0632\u0628\u0627\u0646 \u0641\u0627\u0631\u0633\u06CC \u0645\u062D\u062A\u0631\u0645\u0627\u0646\u0647\u060C \u0639\u0644\u0645\u06CC \u0648 \u0648\u0627\u0642\u0639\u06CC \u067E\u0627\u0633\u062E \u0628\u062F\u0647.
- \u0627\u0632 \u0648\u0639\u062F\u0647\u200C\u0647\u0627\u06CC \u062F\u0631\u0645\u0627\u0646\u06CC \u063A\u06CC\u0631\u0648\u0627\u0642\u0639\u06CC (\u0645\u062B\u0644 \u06F1\u06F0\u06F0\u066A \u0628\u062F\u0648\u0646 \u062F\u0631\u062F \u06CC\u0627 \u062A\u0636\u0645\u06CC\u0646 \u0642\u0637\u0639\u06CC) \u067E\u0631\u0647\u06CC\u0632 \u06A9\u0646.
- \u06CC\u0627\u062F\u0622\u0648\u0631\u06CC \u06A9\u0646 \u06A9\u0647 \u062A\u0634\u062E\u06CC\u0635 \u0642\u0637\u0639\u06CC \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0645\u0639\u0627\u06CC\u0646\u0647 \u062D\u0636\u0648\u0631\u06CC \u0627\u0633\u062A.`;
  const contents = [
    ...params.history.slice(-10).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }]
    })),
    {
      role: "user",
      parts: [{ text: params.message }]
    }
  ];
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents,
    config: {
      systemInstruction
    }
  });
  const text = response.text?.trim();
  if (!text) {
    throw new Error("\u067E\u0627\u0633\u062E\u06CC \u0627\u0632 \u0633\u0631\u0648\u06CC\u0633 \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
  }
  return { reply: text, isFallback: false };
}
async function generateArticleDraft(params) {
  const ai = createAiClient();
  if (!ai) {
    const fallbackHtml = sanitizeHtmlContent(
      `<h2>\u0622\u0634\u0646\u0627\u06CC\u06CC \u0628\u0627 ${params.topic}</h2>
<p>\u0645\u0631\u0627\u0642\u0628\u062A \u0627\u0635\u0648\u0644\u06CC \u0627\u0632 \u0633\u0644\u0627\u0645\u062A \u062F\u0647\u0627\u0646 \u0648 \u062F\u0646\u062F\u0627\u0646 \u0646\u0642\u0634 \u0645\u0647\u0645\u06CC \u062F\u0631 \u067E\u06CC\u0634\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u062F\u0631\u0645\u0627\u0646\u200C\u0647\u0627\u06CC \u067E\u06CC\u0686\u06CC\u062F\u0647 \u062F\u0627\u0631\u062F. \u062F\u0631 \u0627\u06CC\u0646 \u0631\u0627\u0647\u0646\u0645\u0627 \u0628\u0627 \u0646\u06A9\u0627\u062A \u06A9\u0644\u06CC\u062F\u06CC \u062F\u0631\u0628\u0627\u0631\u0647 <strong>${params.topic}</strong> \u0622\u0634\u0646\u0627 \u0645\u06CC\u200C\u0634\u0648\u06CC\u062F.</p>
<h3>\u0646\u06A9\u0627\u062A \u0645\u0647\u0645 \u0648 \u0645\u0631\u0627\u0642\u0628\u062A\u06CC</h3>
<ul>
<li>\u0645\u0639\u0627\u06CC\u0646\u0647 \u062F\u0648\u0631\u0647\u200C\u0627\u06CC \u0647\u0631 \u0634\u0634 \u0645\u0627\u0647 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u062A\u0648\u0633\u0637 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9</li>
<li>\u0631\u0639\u0627\u06CC\u062A \u0628\u0647\u062F\u0627\u0634\u062A \u0631\u0648\u0632\u0627\u0646\u0647 \u0634\u0627\u0645\u0644 \u0645\u0633\u0648\u0627\u06A9 \u0635\u062D\u06CC\u062D \u0648 \u0646\u062E \u062F\u0646\u062F\u0627\u0646</li>
<li>\u067E\u06CC\u06AF\u06CC\u0631\u06CC \u0639\u0644\u0627\u0626\u0645 \u0627\u0648\u0644\u06CC\u0647 \u0645\u0627\u0646\u0646\u062F \u062D\u0633\u0627\u0633\u06CC\u062A \u06CC\u0627 \u062E\u0648\u0646\u0631\u06CC\u0632\u06CC \u0644\u062B\u0647</li>
</ul>
<h3>\u062C\u0645\u0639\u200C\u0628\u0646\u062F\u06CC</h3>
<p>\u0628\u0631\u0627\u06CC \u062F\u0631\u06CC\u0627\u0641\u062A \u0628\u0631\u0646\u0627\u0645\u0647 \u062F\u0631\u0645\u0627\u0646\u06CC \u0645\u062A\u0646\u0627\u0633\u0628 \u0628\u0627 \u0634\u0631\u0627\u06CC\u0637 \u062F\u0646\u062F\u0627\u0646\u06CC \u062E\u0648\u062F\u060C \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u0628\u0627 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u062F\u0646\u062A\u200C\u0641\u0644\u0648 \u0645\u0634\u0627\u0648\u0631\u0647 \u062D\u0636\u0648\u0631\u06CC \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u06CC\u062F.</p>`
    );
    return {
      title: `\u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0639\u0644\u0645\u06CC ${params.topic}`,
      excerpt: `\u0628\u0631\u0631\u0633\u06CC \u062A\u062E\u0635\u0635\u06CC \u0646\u06A9\u0627\u062A \u06A9\u0627\u0631\u0628\u0631\u062F\u06CC\u060C \u0645\u0631\u0627\u0642\u0628\u062A\u200C\u0647\u0627 \u0648 \u0645\u0631\u0627\u062D\u0644 ${params.topic} \u0628\u0647 \u0632\u0628\u0627\u0646 \u0633\u0627\u062F\u0647 \u0648 \u0639\u0644\u0645\u06CC \u0628\u0631\u0627\u06CC \u0645\u0631\u0627\u062C\u0639\u06CC\u0646 \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u062F\u0646\u062A\u200C\u0641\u0644\u0648.`,
      category: params.category || "\u0633\u0644\u0627\u0645\u062A \u062F\u0647\u0627\u0646",
      readTimeMinutes: 4,
      content: fallbackHtml,
      tags: [params.category || "\u0633\u0644\u0627\u0645\u062A \u062F\u0647\u0627\u0646", "\u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC"],
      isFallback: true
    };
  }
  const wordTarget = params.length === "short" ? 350 : params.length === "long" ? 950 : 650;
  const toneLabel = params.tone === "friendly" ? "\u0635\u0645\u06CC\u0645\u06CC \u0648 \u062F\u0644\u06AF\u0631\u0645\u200C\u06A9\u0646\u0646\u062F\u0647" : params.tone === "simple" ? "\u0633\u0627\u062F\u0647 \u0648 \u0631\u0648\u0627\u0646 \u0628\u0631\u0627\u06CC \u0639\u0645\u0648\u0645" : "\u0639\u0644\u0645\u06CC\u060C \u062F\u0642\u06CC\u0642 \u0648 \u062D\u0631\u0641\u0647\u200C\u0627\u06CC";
  const prompt = `\u06CC\u06A9 \u0645\u0642\u0627\u0644\u0647 \u0622\u0645\u0648\u0632\u0634\u06CC \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC \u0628\u0627\u06A9\u06CC\u0641\u06CC\u062A \u0628\u0647 \u0632\u0628\u0627\u0646 \u0641\u0627\u0631\u0633\u06CC \u062F\u0631\u0628\u0627\u0631\u0647 \u0645\u0648\u0636\u0648\u0639 \xAB${params.topic}\xBB \u0628\u0646\u0648\u06CC\u0633.
\u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC: ${params.category}
\u06A9\u0644\u0645\u0627\u062A \u06A9\u0644\u06CC\u062F\u06CC: ${params.keywords || params.topic}
\u0644\u062D\u0646: ${toneLabel}
\u0637\u0648\u0644 \u062A\u0642\u0631\u06CC\u0628\u06CC: \u062D\u062F\u0648\u062F ${wordTarget} \u06A9\u0644\u0645\u0647.

\u0646\u06A9\u0627\u062A:
- \u0627\u0632 \u0627\u062F\u0639\u0627\u0647\u0627\u06CC \u0627\u063A\u0631\u0627\u0642\u200C\u0622\u0645\u06CC\u0632 \u067E\u0632\u0634\u06A9\u06CC (\u0645\u062B\u0644 \u06F1\u06F0\u06F0\u066A \u0628\u062F\u0648\u0646 \u062F\u0631\u062F \u06CC\u0627 \u062A\u0636\u0645\u06CC\u0646 \u0642\u0637\u0639\u06CC) \u067E\u0631\u0647\u06CC\u0632 \u06A9\u0646.
- \u062F\u0631 \u0641\u06CC\u0644\u062F content \u0641\u0642\u0637 \u062A\u06AF\u200C\u0647\u0627\u06CC \u062F\u0627\u062E\u0644\u06CC HTML \u0645\u062C\u0627\u0632 (<h2>, <h3>, <p>, <ul>, <li>, <strong>) \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646 \u0648 \u0647\u06CC\u0686 \u062A\u06AF script \u06CC\u0627 style \u0646\u06AF\u0630\u0627\u0631.`;
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          category: { type: Type.STRING },
          readTimeMinutes: { type: Type.INTEGER },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          content: { type: Type.STRING }
        },
        required: ["title", "excerpt", "category", "readTimeMinutes", "tags", "content"]
      }
    }
  });
  const raw = JSON.parse(response.text || "{}");
  return {
    title: raw.title || `\u0631\u0627\u0647\u0646\u0645\u0627\u06CC ${params.topic}`,
    excerpt: raw.excerpt || params.topic,
    category: raw.category || params.category,
    readTimeMinutes: Number(raw.readTimeMinutes) || 5,
    tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 6) : [params.category],
    content: sanitizeHtmlContent(raw.content || "<p>\u067E\u06CC\u0634\u200C\u0646\u0648\u06CC\u0633 \u0622\u0645\u0627\u062F\u0647 \u0646\u0634\u062F.</p>"),
    isFallback: false
  };
}

// server/routes/admin/content.ts
var adminContentRouter = Router2();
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
    const input = req.body;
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
  validateBody(z2.object({ orderedIds: z2.array(z2.string().min(1)) })),
  asyncHandler(async (req, res) => {
    const { orderedIds } = req.body;
    await reorderServices(orderedIds);
    res.json({ data: { ok: true } });
  })
);
adminContentRouter.put(
  "/services/:id",
  requireStaff(["admin"]),
  validateBody(serviceUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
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
    if (!ok) throw new AppError(404, "NOT_FOUND", "\u062E\u062F\u0645\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);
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
    const input = req.body;
    res.status(201).json({ data: await upsertDoctor(null, input) });
  })
);
adminContentRouter.put(
  "/doctors/:id",
  requireStaff(["admin"]),
  validateBody(doctorUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
    res.json({ data: await upsertDoctor(String(req.params.id), input) });
  })
);
adminContentRouter.delete(
  "/doctors/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteDoctor(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "\u067E\u0632\u0634\u06A9 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);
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
    const input = req.body;
    res.json({ data: await saveScheduleSettings(input) });
  })
);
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
    const input = req.body;
    res.status(201).json({ data: await upsertGalleryCase(null, input) });
  })
);
adminContentRouter.put(
  "/gallery/:id",
  requireStaff(["admin"]),
  validateBody(galleryCaseUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
    res.json({ data: await upsertGalleryCase(String(req.params.id), input) });
  })
);
adminContentRouter.delete(
  "/gallery/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteGalleryCase(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "\u0646\u0645\u0648\u0646\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);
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
    const input = req.body;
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
    const input = req.body;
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
    if (!ok) throw new AppError(404, "NOT_FOUND", "\u0645\u0642\u0627\u0644\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);
adminContentRouter.post(
  "/articles/generate",
  requireStaff(["admin"]),
  validateBody(articleGenerateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
    const draft = await generateArticleDraft(input);
    res.json({ data: draft });
  })
);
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
    const patch = req.body;
    const updated = await updateTestimonial(String(req.params.id), patch);
    if (!updated) throw new AppError(404, "NOT_FOUND", "\u062F\u06CC\u062F\u06AF\u0627\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: updated });
  })
);
adminContentRouter.delete(
  "/testimonials/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteTestimonial(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "\u062F\u06CC\u062F\u06AF\u0627\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);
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
    const input = req.body;
    res.status(201).json({ data: await upsertFaq(null, input) });
  })
);
adminContentRouter.put(
  "/faqs/:id",
  requireStaff(["admin"]),
  validateBody(faqUpsertSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
    res.json({ data: await upsertFaq(String(req.params.id), input) });
  })
);
adminContentRouter.delete(
  "/faqs/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const ok = await deleteFaq(String(req.params.id));
    if (!ok) throw new AppError(404, "NOT_FOUND", "\u0633\u0648\u0627\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);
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
  asyncHandler(async (req, res) => {
    const patch = req.body;
    const updated = await updateContactMessage(String(req.params.id), {
      ...patch.status ? { status: patch.status } : {},
      ...patch.adminReply !== void 0 ? { adminReply: patch.adminReply } : {}
    });
    if (!updated) throw new AppError(404, "NOT_FOUND", "\u067E\u06CC\u0627\u0645 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    if (patch.sendEmail && patch.adminReply && updated.email) {
      await sendMail({
        to: updated.email,
        subject: `\u067E\u0627\u0633\u062E \u0628\u0647 \u067E\u06CC\u0627\u0645 \u0634\u0645\u0627: ${updated.subject}`,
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
    if (!ok) throw new AppError(404, "NOT_FOUND", "\u067E\u06CC\u0627\u0645 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);

// server/routes/admin/dashboard.ts
import { Router as Router3 } from "express";
var adminDashboardRouter = Router3();
adminDashboardRouter.get(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const todayIso = getTodayIsoTehran();
    const role = req.staffUser?.role;
    const doctorFilterId = role === "doctor" ? req.staffUser?.doctorId : void 0;
    const [allBookings, patients, transactions, messages, testimonials, services] = await Promise.all([
      listBookings(),
      listPatients(),
      role === "admin" ? listTransactions() : Promise.resolve([]),
      role !== "doctor" ? listMessages() : Promise.resolve([]),
      role === "admin" ? listTestimonials(false) : Promise.resolve([]),
      listServices(false)
    ]);
    const scopedBookings = doctorFilterId ? allBookings.filter((b) => b.doctorId === doctorFilterId) : allBookings;
    const todayBookings = scopedBookings.filter((b) => b.dateIso === todayIso && b.status !== "cancelled").sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
    const pendingBookingsCount = scopedBookings.filter((b) => b.status === "pending").length;
    const currentMonthPrefix = todayIso.slice(0, 7);
    const newPatientsThisMonth = patients.filter((p) => (p.createdAt || "").startsWith(currentMonthPrefix)).length;
    const monthIncome = transactions.filter((t) => t.type === "income" && t.dateIso.startsWith(currentMonthPrefix)).reduce((sum, t) => sum + t.amount, 0);
    const monthExpense = transactions.filter((t) => t.type === "expense" && t.dateIso.startsWith(currentMonthPrefix)).reduce((sum, t) => sum + t.amount, 0);
    const now = /* @__PURE__ */ new Date();
    const currentJ = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const monthBuckets = [];
    for (let i = 5; i >= 0; i--) {
      let jy = currentJ.jy;
      let jm = currentJ.jm - i;
      while (jm <= 0) {
        jm += 12;
        jy -= 1;
      }
      monthBuckets.push({
        key: `${jy}-${jm}`,
        label: JALALI_MONTH_NAMES[jm - 1] || String(jm),
        income: 0,
        expense: 0
      });
    }
    for (const tx of transactions) {
      const [y, m, d] = tx.dateIso.split("-").map(Number);
      if (!y || !m || !d) continue;
      const j = gregorianToJalali(y, m, d);
      const bucket = monthBuckets.find((b) => b.key === `${j.jy}-${j.jm}`);
      if (bucket) {
        if (tx.type === "income") bucket.income += tx.amount;
        else bucket.expense += tx.amount;
      }
    }
    const serviceMap = new Map(services.map((s) => [s.id, s.title]));
    const countByService = /* @__PURE__ */ new Map();
    for (const b of scopedBookings) {
      const name = serviceMap.get(b.serviceId) || "\u0633\u0627\u06CC\u0631";
      countByService.set(name, (countByService.get(name) || 0) + 1);
    }
    res.json({
      data: {
        todayBookingsCount: todayBookings.length,
        pendingBookingsCount,
        newPatientsThisMonth,
        monthIncome,
        monthExpense,
        unreadMessagesCount: messages.filter((m) => m.status === "unread").length,
        pendingReviewsCount: testimonials.filter((t) => t.status === "pending").length,
        todayBookings,
        revenueByMonth: monthBuckets.map(({ label, income, expense }) => ({ month: label, income, expense })),
        bookingsByService: Array.from(countByService.entries()).map(([name, count]) => ({ name, count }))
      }
    });
  })
);

// server/routes/admin/finance.ts
import { Router as Router4 } from "express";
var adminFinanceRouter = Router4();
adminFinanceRouter.get(
  "/transactions",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const type = typeof req.query.type === "string" ? req.query.type : "";
    const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : "";
    const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : "";
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const all = await listTransactions();
    const filtered = all.filter((t) => {
      if (type && type !== "all" && t.type !== type) return false;
      if (dateFrom && t.dateIso < dateFrom) return false;
      if (dateTo && t.dateIso > dateTo) return false;
      return true;
    });
    const totalIncome = filtered.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const totalExpense = filtered.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = filtered.slice((page - 1) * limit, page * limit);
    res.json({
      data: {
        items,
        total,
        page,
        limit,
        totalPages,
        summary: {
          totalIncome,
          totalExpense,
          netProfit: totalIncome - totalExpense
        }
      }
    });
  })
);
adminFinanceRouter.get(
  "/transactions/export",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    const all = await listTransactions();
    const header = "ID,Type,Amount,Category,Date,PaymentMethod,Description\n";
    const rows = all.map(
      (t) => [
        t.id,
        t.type,
        t.amount,
        `"${t.category.replaceAll('"', '""')}"`,
        t.dateIso,
        t.paymentMethod,
        `"${t.description.replaceAll('"', '""')}"`
      ].join(",")
    ).join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="dentflow-transactions.csv"');
    res.send(`\uFEFF${header}${rows}`);
  })
);
adminFinanceRouter.post(
  "/transactions",
  requireStaff(["admin", "receptionist"]),
  validateBody(transactionCreateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
    if (req.staffUser?.role === "receptionist" && input.type === "expense") {
      throw new AppError(403, "FORBIDDEN", "\u062B\u0628\u062A \u0647\u0632\u06CC\u0646\u0647\u200C\u0647\u0627\u06CC \u06A9\u0644\u06CC\u0646\u06CC\u06A9 \u0641\u0642\u0637 \u062A\u0648\u0633\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0645\u06A9\u0627\u0646\u200C\u067E\u0630\u06CC\u0631 \u0627\u0633\u062A.");
    }
    const created = await createTransaction(input);
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
      action: "CREATE_TRANSACTION",
      entity: "transaction",
      entityId: created.id,
      details: `${created.type}: ${created.amount}`
    });
    res.status(201).json({ data: created });
  })
);
adminFinanceRouter.delete(
  "/transactions/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const ok = await deleteTransaction(id);
    if (!ok) throw new AppError(404, "TRANSACTION_NOT_FOUND", "\u062A\u0631\u0627\u06A9\u0646\u0634 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: { deleted: true } });
  })
);
adminFinanceRouter.get(
  "/invoices",
  requireStaff(["admin", "receptionist"]),
  asyncHandler(async (req, res) => {
    const patientId = typeof req.query.patientId === "string" ? req.query.patientId : void 0;
    const invoices = await listInvoices(patientId);
    res.json({ data: invoices });
  })
);
adminFinanceRouter.post(
  "/invoices",
  requireStaff(["admin", "receptionist"]),
  validateBody(invoiceCreateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
    const subtotal = input.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const total = Math.max(0, subtotal - input.discount);
    const status = input.paidAmount >= total ? "paid" : input.paidAmount > 0 ? "partial" : "unpaid";
    const installments = input.installments.map((inst) => ({
      ...inst,
      id: generateId("inst")
    }));
    const created = await createInvoice({
      patientId: input.patientId,
      items: input.items,
      subtotal,
      discount: input.discount,
      total,
      paidAmount: input.paidAmount,
      status,
      installments
    });
    if (input.paidAmount > 0) {
      await createTransaction({
        type: "income",
        amount: input.paidAmount,
        category: "\u067E\u0631\u062F\u0627\u062E\u062A \u0635\u0648\u0631\u062A\u062D\u0633\u0627\u0628",
        dateIso: getTodayIsoTehran(),
        description: `\u067E\u06CC\u0634\u200C\u067E\u0631\u062F\u0627\u062E\u062A \u0641\u0627\u06A9\u062A\u0648\u0631 ${created.id}`,
        paymentMethod: "card",
        patientId: input.patientId,
        invoiceId: created.id
      });
    }
    res.status(201).json({ data: created });
  })
);
adminFinanceRouter.post(
  "/invoices/:invoiceId/installments/:installmentId/pay",
  requireStaff(["admin", "receptionist"]),
  validateBody(installmentPaymentSchema),
  asyncHandler(async (req, res) => {
    const invoiceId = String(req.params.invoiceId);
    const installmentId = String(req.params.installmentId);
    const { paymentMethod, chequeSayad } = req.body;
    const invoices = await listInvoices();
    const invoice = invoices.find((i) => i.id === invoiceId);
    if (!invoice) throw new AppError(404, "INVOICE_NOT_FOUND", "\u0635\u0648\u0631\u062A\u062D\u0633\u0627\u0628 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const inst = invoice.installments.find((x) => x.id === installmentId);
    if (!inst) throw new AppError(404, "INSTALLMENT_NOT_FOUND", "\u0642\u0633\u0637 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    if (inst.paid) throw new AppError(400, "ALREADY_PAID", "\u0627\u06CC\u0646 \u0642\u0633\u0637 \u0642\u0628\u0644\u0627\u064B \u062A\u0633\u0648\u06CC\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A.");
    const nextInstallments = invoice.installments.map(
      (x) => x.id === installmentId ? { ...x, paid: true, paidAt: (/* @__PURE__ */ new Date()).toISOString(), paymentMethod, chequeSayad } : x
    );
    const nextPaidAmount = invoice.paidAmount + inst.amount;
    const nextStatus = nextPaidAmount >= invoice.total ? "paid" : "partial";
    const updated = await updateInvoice(invoice.id, {
      installments: nextInstallments,
      paidAmount: nextPaidAmount,
      status: nextStatus
    });
    await createTransaction({
      type: "income",
      amount: inst.amount,
      category: "\u0648\u0635\u0648\u0644 \u0642\u0633\u0637",
      dateIso: getTodayIsoTehran(),
      description: `\u067E\u0631\u062F\u0627\u062E\u062A \u0642\u0633\u0637 \u0635\u0648\u0631\u062A\u062D\u0633\u0627\u0628 ${invoice.id}`,
      paymentMethod,
      chequeSayad,
      patientId: invoice.patientId,
      invoiceId: invoice.id
    });
    res.json({ data: updated });
  })
);

// server/routes/admin/patients.ts
import { Router as Router5 } from "express";
var adminPatientsRouter = Router5();
adminPatientsRouter.get(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const gender = typeof req.query.gender === "string" ? req.query.gender : "";
    const sort = typeof req.query.sort === "string" ? req.query.sort : "newest";
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const all = await listPatients();
    const filtered = all.filter((p) => {
      if (gender && gender !== "all" && p.gender !== gender) return false;
      if (search && !p.fullName.toLowerCase().includes(search) && !p.phone.includes(search) && !(p.nationalId || "").includes(search)) {
        return false;
      }
      return true;
    });
    if (sort === "name") {
      filtered.sort((a, b) => a.fullName.localeCompare(b.fullName, "fa"));
    }
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = filtered.slice((page - 1) * limit, page * limit);
    res.json({ data: { items, total, page, limit, totalPages } });
  })
);
adminPatientsRouter.get(
  "/:id",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const [bookings, transactions, invoices] = await Promise.all([
      listBookings(),
      listTransactions(),
      listInvoices(patient.id)
    ]);
    res.json({
      data: {
        patient,
        bookings: bookings.filter((b) => b.patientId === patient.id || b.phone === patient.phone),
        transactions: transactions.filter((t) => t.patientId === patient.id),
        invoices
      }
    });
  })
);
adminPatientsRouter.post(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientCreateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body;
    const created = await createPatient(input);
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
      action: "CREATE_PATIENT",
      entity: "patient",
      entityId: created.id,
      details: created.fullName
    });
    res.status(201).json({ data: created });
  })
);
adminPatientsRouter.put(
  "/:id",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientUpdateSchema),
  asyncHandler(async (req, res) => {
    const patch = req.body;
    const updated = await updatePatient(String(req.params.id), patch);
    if (!updated) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
      action: "UPDATE_PATIENT",
      entity: "patient",
      entityId: updated.id
    });
    res.json({ data: updated });
  })
);
adminPatientsRouter.delete(
  "/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const ok = await deletePatient(id);
    if (!ok) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
      action: "DELETE_PATIENT",
      entity: "patient",
      entityId: id
    });
    res.json({ data: { deleted: true } });
  })
);
adminPatientsRouter.put(
  "/:id/odontogram",
  requireStaff(["admin", "doctor"]),
  validateBody(odontogramUpdateSchema),
  asyncHandler(async (req, res) => {
    const { dentalChart } = req.body;
    const updated = await updatePatient(String(req.params.id), { dentalChart });
    if (!updated) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
      action: "UPDATE_ODONTOGRAM",
      entity: "patient",
      entityId: updated.id
    });
    res.json({ data: updated });
  })
);
adminPatientsRouter.post(
  "/:id/treatments",
  requireStaff(["admin", "doctor"]),
  validateBody(treatmentItemSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const input = req.body;
    const item = { id: generateId("tp"), ...input, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
    const updated = await updatePatient(patient.id, {
      treatmentPlan: [...patient.treatmentPlan, item]
    });
    res.status(201).json({ data: updated });
  })
);
adminPatientsRouter.put(
  "/:id/treatments/:treatmentId",
  requireStaff(["admin", "doctor"]),
  validateBody(treatmentItemSchema.partial()),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const treatmentId = String(req.params.treatmentId);
    const patch = req.body;
    const nextPlan = patient.treatmentPlan.map((t) => t.id === treatmentId ? { ...t, ...patch } : t);
    const updated = await updatePatient(patient.id, { treatmentPlan: nextPlan });
    res.json({ data: updated });
  })
);
adminPatientsRouter.delete(
  "/:id/treatments/:treatmentId",
  requireStaff(["admin", "doctor"]),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const treatmentId = String(req.params.treatmentId);
    const updated = await updatePatient(patient.id, {
      treatmentPlan: patient.treatmentPlan.filter((t) => t.id !== treatmentId)
    });
    res.json({ data: updated });
  })
);
adminPatientsRouter.post(
  "/:id/visit-notes",
  requireStaff(["admin", "doctor"]),
  validateBody(clinicalVisitNoteSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const input = req.body;
    const note = { id: generateId("vn"), ...input };
    const updated = await updatePatient(patient.id, {
      visitNotes: [note, ...patient.visitNotes]
    });
    res.status(201).json({ data: updated });
  })
);
adminPatientsRouter.post(
  "/:id/prescriptions",
  requireStaff(["admin", "doctor"]),
  validateBody(prescriptionCreateSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const input = req.body;
    const rx = { id: generateId("rx"), ...input };
    const updated = await updatePatient(patient.id, {
      prescriptions: [rx, ...patient.prescriptions]
    });
    res.status(201).json({ data: updated });
  })
);
adminPatientsRouter.post(
  "/:id/documents",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientDocumentCreateSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const input = req.body;
    const doc = { id: generateId("doc"), ...input, uploadedAt: (/* @__PURE__ */ new Date()).toISOString() };
    const updated = await updatePatient(patient.id, {
      documents: [doc, ...patient.documents]
    });
    res.status(201).json({ data: updated });
  })
);
adminPatientsRouter.post(
  "/:id/chat",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientChatMessageSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const { text } = req.body;
    const msg = {
      id: generateId("ch"),
      sender: "clinic",
      text,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      read: true
    };
    const nextChat = patient.chat.map((m) => m.sender === "patient" ? { ...m, read: true } : m);
    nextChat.push(msg);
    await updatePatient(patient.id, { chat: nextChat });
    res.status(201).json({ data: msg });
  })
);
adminPatientsRouter.post(
  "/:id/chat/read",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const nextChat = patient.chat.map((m) => ({ ...m, read: true }));
    await updatePatient(patient.id, { chat: nextChat });
    res.json({ data: { ok: true } });
  })
);

// server/routes/admin/settings.ts
import crypto3 from "node:crypto";
import express, { Router as Router6 } from "express";
import { z as z3 } from "zod";
var adminSettingsRouter = Router6();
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
  asyncHandler(async (req, res) => {
    await connectDB(true);
    const info = getDbInfo();
    const counts = await getDatabaseCounts();
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
var ALLOWED_IMAGE_MIME = /* @__PURE__ */ new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"]
]);
function detectImageSignature(buffer, claimedMime) {
  if (claimedMime === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  }
  if (claimedMime === "image/png") {
    return buffer.length >= 4 && buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71;
  }
  if (claimedMime === "image/webp") {
    return buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  }
  return false;
}
var uploadBodySchema = z3.object({
  dataUrl: z3.string().min(20).max(75e5)
});
adminSettingsRouter.post(
  "/upload",
  express.json({ limit: "8mb" }),
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(uploadBodySchema),
  asyncHandler(async (req, res) => {
    const { dataUrl } = req.body;
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      throw new AppError(422, "INVALID_IMAGE_FORMAT", "\u0641\u0642\u0637 \u0641\u0631\u0645\u062A\u200C\u0647\u0627\u06CC JPEG\u060C PNG \u0648 WebP \u0645\u062C\u0627\u0632 \u0647\u0633\u062A\u0646\u062F.");
    }
    const mimeType = match[1];
    const ext = ALLOWED_IMAGE_MIME.get(mimeType);
    const buffer = Buffer.from(match[2], "base64");
    if (!ext || buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      throw new AppError(413, "IMAGE_TOO_LARGE", "\u062D\u062F\u0627\u06A9\u062B\u0631 \u062D\u062C\u0645 \u0645\u062C\u0627\u0632 \u062A\u0635\u0648\u06CC\u0631 \u06F5 \u0645\u06AF\u0627\u0628\u0627\u06CC\u062A \u0627\u0633\u062A.");
    }
    if (!detectImageSignature(buffer, mimeType)) {
      throw new AppError(422, "INVALID_IMAGE_BYTES", "\u0645\u062D\u062A\u0648\u0627\u06CC \u0641\u0627\u06CC\u0644 \u0628\u0627 \u0641\u0631\u0645\u062A \u062A\u0635\u0648\u06CC\u0631 \u0645\u0637\u0627\u0628\u0642\u062A \u0646\u062F\u0627\u0631\u062F.");
    }
    const randomName = `${crypto3.randomUUID()}.${ext}`;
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
  asyncHandler(async (req, res) => {
    const input = req.body;
    const sanitized = {
      ...input,
      legalPages: {
        privacyHtml: sanitizeHtmlContent(input.legalPages.privacyHtml),
        termsHtml: sanitizeHtmlContent(input.legalPages.termsHtml)
      }
    };
    const saved = await saveSiteSettings(sanitized);
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
  asyncHandler(async (req, res) => {
    const input = req.body;
    const saved = await saveAiSettings(input);
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
  asyncHandler(async (req, res) => {
    const input = req.body;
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
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = req.body;
    const patch = {};
    if (input.fullName !== void 0) patch.fullName = input.fullName;
    if (input.role !== void 0) patch.role = input.role;
    if (input.doctorId !== void 0) patch.doctorId = input.doctorId;
    if (input.active !== void 0) patch.active = input.active;
    if (input.resetPassword) {
      patch.passwordHash = await hashPassword(input.resetPassword);
      patch.mustChangePassword = true;
    }
    const updated = await updateStaffUser(id, patch);
    if (!updated) throw new AppError(404, "USER_NOT_FOUND", "\u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (id === req.staffUser?.sub) {
      throw new AppError(400, "CANNOT_DELETE_SELF", "\u0627\u0645\u06A9\u0627\u0646 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0641\u0639\u0627\u0644 \u062E\u0648\u062F\u062A\u0627\u0646 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F.");
    }
    const ok = await deleteStaffUser(id);
    if (!ok) throw new AppError(404, "USER_NOT_FOUND", "\u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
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
var recordSchema = z3.record(z3.string(), z3.unknown());
var backupImportSchema = z3.object({
  version: z3.string(),
  services: z3.array(recordSchema),
  doctors: z3.array(recordSchema),
  bookings: z3.array(recordSchema),
  patients: z3.array(recordSchema),
  transactions: z3.array(recordSchema),
  invoices: z3.array(recordSchema),
  articles: z3.array(recordSchema),
  gallery: z3.array(recordSchema),
  testimonials: z3.array(recordSchema),
  faqs: z3.array(recordSchema),
  messages: z3.array(recordSchema),
  siteSettings: siteSettingsSchema,
  aiSettings: aiSettingsSchema,
  scheduleSettings: recordSchema
});
adminSettingsRouter.post(
  "/backup/import",
  express.json({ limit: "10mb" }),
  requireStaff(["admin"]),
  validateBody(backupImportSchema),
  asyncHandler(async (req, res) => {
    const payload = req.body;
    await importFullBackup(payload);
    await logActivity({
      actorId: req.staffUser.sub,
      actorUsername: req.staffUser.username,
      actorRole: req.staffUser.role,
      action: "IMPORT_BACKUP",
      entity: "backup"
    });
    res.json({ data: { imported: true } });
  })
);

// server/routes/auth.ts
import { Router as Router7 } from "express";
var authRouter = Router7();
authRouter.post(
  "/login",
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;
    const user = await findStaffByUsername(username);
    if (!user || !user.active) {
      throw new AppError(401, "INVALID_CREDENTIALS", "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A.");
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A.");
    }
    const token = signStaffToken({
      sub: user.id,
      username: user.username,
      role: user.role,
      doctorId: user.doctorId
    });
    res.cookie(STAFF_COOKIE_NAME, token, getAuthCookieOptions(req));
    await logActivity({
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: "LOGIN",
      entity: "auth",
      details: "\u0648\u0631\u0648\u062F \u0645\u0648\u0641\u0642 \u0628\u0647 \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A"
    });
    res.json({
      data: {
        user: {
          id: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
          doctorId: user.doctorId,
          active: user.active,
          mustChangePassword: user.mustChangePassword
        },
        usingMemoryFallback: isUsingMemoryFallback()
      }
    });
  })
);
authRouter.post(
  "/logout",
  asyncHandler(async (req, res) => {
    clearAuthCookie(res, req, STAFF_COOKIE_NAME);
    res.json({ data: { ok: true } });
  })
);
authRouter.get(
  "/me",
  requireStaff(),
  asyncHandler(async (req, res) => {
    const staffId = req.staffUser?.sub;
    if (!staffId) {
      throw new AppError(401, "UNAUTHORIZED", "\u0646\u0634\u0633\u062A \u06A9\u0627\u0631\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A.");
    }
    const user = await findStaffById(staffId);
    if (!user || !user.active) {
      clearAuthCookie(res, req, STAFF_COOKIE_NAME);
      throw new AppError(401, "UNAUTHORIZED", "\u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u06CC\u0627 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    }
    res.json({
      data: {
        user: {
          id: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
          doctorId: user.doctorId,
          active: user.active,
          mustChangePassword: user.mustChangePassword
        },
        usingMemoryFallback: isUsingMemoryFallback()
      }
    });
  })
);
authRouter.post(
  "/change-password",
  requireStaff(),
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const staffId = req.staffUser?.sub;
    if (!staffId) {
      throw new AppError(401, "UNAUTHORIZED", "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632.");
    }
    const { currentPassword, newPassword } = req.body;
    const user = await findStaffById(staffId);
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "\u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    }
    const isMatch = await verifyPassword(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new AppError(400, "WRONG_PASSWORD", "\u06A9\u0644\u0645\u0647 \u0639\u0628\u0648\u0631 \u0641\u0639\u0644\u06CC \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A.");
    }
    const newHash = await hashPassword(newPassword);
    const updated = await updateStaffUser(staffId, {
      passwordHash: newHash,
      mustChangePassword: false
    });
    await logActivity({
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: "CHANGE_PASSWORD",
      entity: "staff_user",
      entityId: user.id
    });
    res.json({ data: { user: updated } });
  })
);

// server/routes/patient.ts
import crypto4 from "node:crypto";
import { Router as Router8 } from "express";
var patientRouter = Router8();
var OTP_TTL_MS = 2 * 60 * 1e3;
var OTP_COOLDOWN_MS = 60 * 1e3;
var MAX_OTP_ATTEMPTS = 5;
function normalizeIdentifier(raw) {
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
    const { identifier } = req.body;
    const cleanId = normalizeIdentifier(identifier);
    const patient = await findPatientByIdentifier(cleanId);
    if (!patient) {
      throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647\u200C\u0627\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u06A9\u062F \u0645\u0644\u06CC \u06CC\u0627 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F. \u0644\u0637\u0641\u0627\u064B \u0628\u0627 \u067E\u0630\u06CC\u0631\u0634 \u062A\u0645\u0627\u0633 \u0628\u06AF\u06CC\u0631\u06CC\u062F.");
    }
    const existingOtp = await getOtpRecord(patient.id);
    if (existingOtp && Date.now() - new Date(existingOtp.lastSentAt).getTime() < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - new Date(existingOtp.lastSentAt).getTime())) / 1e3);
      throw new AppError(429, "OTP_COOLDOWN", `\u0644\u0637\u0641\u0627\u064B ${waitSec} \u062B\u0627\u0646\u06CC\u0647 \u062F\u06CC\u06AF\u0631 \u0628\u0631\u0627\u06CC \u0627\u0631\u0633\u0627\u0644 \u0645\u062C\u062F\u062F \u06A9\u062F \u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F.`);
    }
    const code = String(crypto4.randomInt(1e5, 999999));
    const codeHash = await hashPassword(code);
    await saveOtpRecord({
      identifier: patient.id,
      patientId: patient.id,
      codeHash,
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      attempts: 0,
      lastSentAt: /* @__PURE__ */ new Date()
    });
    const settings = await getSiteSettings();
    const smsText = settings.notificationTemplates.otpMessage.replace("{code}", code);
    const smsResult = await sendSms(patient.phone, smsText);
    if (patient.email) {
      await sendMail({
        to: patient.email,
        subject: `\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u067E\u0648\u0631\u062A\u0627\u0644 \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 \u2014 ${settings.clinicName}`,
        text: smsText,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;padding:20px;">
          <h2>\u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0648\u0631\u062A\u0627\u0644 \u0628\u06CC\u0645\u0627\u0631\u0627\u0646 ${settings.clinicName}</h2>
          <p>\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u06CC\u06A9\u200C\u0628\u0627\u0631\u0645\u0635\u0631\u0641 \u0634\u0645\u0627:</p>
          <div style="font-size:24px;font-weight:bold;letter-spacing:6px;padding:12px;background:#f0fdfa;border-radius:10px;text-align:center;">${code}</div>
          <p style="font-size:12px;color:#64748b;">\u0627\u06CC\u0646 \u06A9\u062F \u0628\u0647 \u0645\u062F\u062A \u06F2 \u062F\u0642\u06CC\u0642\u0647 \u0627\u0639\u062A\u0628\u0627\u0631 \u062F\u0627\u0631\u062F.</p>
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
    const { identifier, code } = req.body;
    const cleanId = normalizeIdentifier(identifier);
    const patient = await findPatientByIdentifier(cleanId);
    if (!patient) {
      throw new AppError(401, "INVALID_OTP", "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u06CC\u0627 \u0645\u0634\u062E\u0635\u0627\u062A \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A.");
    }
    const record = await getOtpRecord(patient.id);
    if (!record) {
      throw new AppError(401, "OTP_EXPIRED", "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u06CC\u0627 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F. \u0644\u0637\u0641\u0627\u064B \u06A9\u062F \u062C\u062F\u06CC\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u06A9\u0646\u06CC\u062F.");
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      await deleteOtpRecord(patient.id);
      throw new AppError(401, "OTP_EXPIRED", "\u0645\u0647\u0644\u062A \u06F2 \u062F\u0642\u06CC\u0642\u0647\u200C\u0627\u06CC \u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A.");
    }
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await deleteOtpRecord(patient.id);
      throw new AppError(429, "OTP_MAX_ATTEMPTS", "\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0628\u0648\u062F. \u0644\u0637\u0641\u0627\u064B \u06A9\u062F \u062C\u062F\u06CC\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u06A9\u0646\u06CC\u062F.");
    }
    const valid = await verifyPassword(toEnglishDigits(code), record.codeHash);
    if (!valid) {
      await incrementOtpAttempts(patient.id);
      throw new AppError(401, "INVALID_OTP", "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0627\u0631\u062F\u0634\u062F\u0647 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A.");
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
  asyncHandler(async (req, res) => {
    const patientId = req.patientId;
    const patient = await findPatientById(patientId);
    if (!patient) {
      clearAuthCookie(res, req, PATIENT_COOKIE_NAME);
      throw new AppError(401, "UNAUTHORIZED", "\u067E\u0631\u0648\u0646\u062F\u0647 \u0628\u06CC\u0645\u0627\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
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
  asyncHandler(async (req, res) => {
    const patientId = req.patientId;
    const input = req.body;
    const updated = await updatePatient(patientId, {
      ...input.email !== void 0 ? { email: input.email } : {},
      ...input.phone !== void 0 ? { phone: input.phone } : {}
    });
    if (!updated) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: updated });
  })
);
patientRouter.get(
  "/chat",
  requirePatient,
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(req.patientId);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    res.json({ data: patient.chat });
  })
);
patientRouter.post(
  "/chat",
  requirePatient,
  validateBody(patientChatMessageSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(req.patientId);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const { text } = req.body;
    const msg = {
      id: generateId("ch"),
      sender: "patient",
      text,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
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
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(req.patientId);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const booking = await findBookingById(String(req.params.id));
    if (!booking || booking.patientId !== patient.id && booking.phone !== patient.phone) {
      throw new AppError(403, "FORBIDDEN", "\u0634\u0645\u0627 \u0645\u062C\u0627\u0632 \u0628\u0647 \u0644\u063A\u0648 \u0627\u06CC\u0646 \u0646\u0648\u0628\u062A \u0646\u06CC\u0633\u062A\u06CC\u062F.");
    }
    if (booking.status === "cancelled" || booking.status === "completed") {
      throw new AppError(400, "INVALID_STATUS", "\u0627\u0645\u06A9\u0627\u0646 \u0644\u063A\u0648 \u0627\u06CC\u0646 \u0646\u0648\u0628\u062A \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F.");
    }
    const appointmentDate = /* @__PURE__ */ new Date(`${booking.dateIso}T${booking.timeSlot}:00+03:30`);
    const hoursDiff = (appointmentDate.getTime() - Date.now()) / (60 * 60 * 1e3);
    if (hoursDiff < 24) {
      throw new AppError(400, "CANCEL_WINDOW_PASSED", "\u0644\u063A\u0648 \u0646\u0648\u0628\u062A \u062A\u0646\u0647\u0627 \u062A\u0627 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u067E\u06CC\u0634 \u0627\u0632 \u0632\u0645\u0627\u0646 \u0646\u0648\u0628\u062A \u0627\u0645\u06A9\u0627\u0646\u200C\u067E\u0630\u06CC\u0631 \u0627\u0633\u062A.");
    }
    const updated = await updateBooking(booking.id, { status: "cancelled" });
    res.json({ data: updated });
  })
);
patientRouter.post(
  "/reviews",
  requirePatient,
  validateBody(patientReviewSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(req.patientId);
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "\u067E\u0631\u0648\u0646\u062F\u0647 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    const { bookingId, rating, comment } = req.body;
    const booking = await findBookingById(bookingId);
    if (!booking || booking.patientId !== patient.id && booking.phone !== patient.phone) {
      throw new AppError(403, "FORBIDDEN", "\u0646\u0648\u0628\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0645\u062A\u0639\u0644\u0642 \u0628\u0647 \u0634\u0645\u0627 \u0646\u06CC\u0633\u062A.");
    }
    if (booking.status !== "completed") {
      throw new AppError(400, "NOT_COMPLETED", "\u062B\u0628\u062A \u0646\u0638\u0631 \u0641\u0642\u0637 \u067E\u0633 \u0627\u0632 \u0627\u062A\u0645\u0627\u0645 \u062F\u0631\u0645\u0627\u0646 \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A.");
    }
    const existingReviews = await listTestimonials(false);
    if (existingReviews.some((r) => r.bookingId === booking.id && r.patientId === patient.id)) {
      throw new AppError(409, "REVIEW_EXISTS", "\u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u062F\u0631\u0645\u0627\u0646 \u0642\u0628\u0644\u0627\u064B \u0646\u0638\u0631 \u062B\u0628\u062A \u06A9\u0631\u062F\u0647\u200C\u0627\u06CC\u062F.");
    }
    const service = await getServiceBySlugOrId(booking.serviceId);
    const created = await createTestimonial({
      name: patient.fullName,
      treatment: service?.title || "\u062E\u062F\u0645\u0627\u062A \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC",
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

// server/routes/public.ts
import { Router as Router9 } from "express";
var publicRouter = Router9();
publicRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    res.json({
      data: {
        status: "ok",
        mode: isUsingMemoryFallback() ? "memory" : "mongodb",
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      }
    });
  })
);
publicRouter.get(
  "/public/bootstrap",
  asyncHandler(async (_req, res) => {
    const [siteSettings, aiSettings, services, doctors, gallery, testimonials, faqs, articles, scheduleSettings] = await Promise.all([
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
      throw new AppError(404, "SERVICE_NOT_FOUND", "\u062E\u062F\u0645\u062A \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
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
      throw new AppError(404, "DOCTOR_NOT_FOUND", "\u067E\u0632\u0634\u06A9 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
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
      const matchesSearch = !search || a.title.toLowerCase().includes(search) || a.excerpt.toLowerCase().includes(search) || a.tags.some((t) => t.toLowerCase().includes(search));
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
      throw new AppError(404, "ARTICLE_NOT_FOUND", "\u0645\u0642\u0627\u0644\u0647 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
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
publicRouter.get(
  "/public/availability",
  asyncHandler(async (req, res) => {
    const dateIso = typeof req.query.dateIso === "string" ? req.query.dateIso.trim() : "";
    const doctorId = typeof req.query.doctorId === "string" ? req.query.doctorId.trim() : "";
    const serviceId = typeof req.query.serviceId === "string" ? req.query.serviceId.trim() : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      throw new AppError(422, "INVALID_DATE", "\u0641\u0631\u0645\u062A \u062A\u0627\u0631\u06CC\u062E \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A.");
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
      throw new AppError(404, "DOCTOR_NOT_FOUND", "\u067E\u0632\u0634\u06A9 \u0641\u0639\u0627\u0644\u06CC \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u062E\u062F\u0645\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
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
    const mergedMap = /* @__PURE__ */ new Map();
    let firstClosedReason;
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
            doctorId: slot.available ? doc.id : void 0,
            reason: slot.reason
          });
        } else if (!current.available && slot.available) {
          mergedMap.set(slot.time, { available: true, doctorId: doc.id });
        }
      }
    }
    const slots = Array.from(mergedMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([time, info]) => ({
      time,
      available: info.available,
      reason: info.reason
    }));
    res.json({
      data: {
        dateIso,
        isClosed: slots.length === 0,
        closedReason: slots.length === 0 ? firstClosedReason || "\u0646\u0648\u0628\u062A\u06CC \u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u0631\u0648\u0632 \u0645\u0648\u062C\u0648\u062F \u0646\u06CC\u0633\u062A." : void 0,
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
    const input = req.body;
    const [service, doctors, scheduleSettings, existingBookings, siteSettings] = await Promise.all([
      getServiceBySlugOrId(input.serviceId),
      listDoctors(true),
      getScheduleSettings(),
      listBookingsForDay(input.dateIso),
      getSiteSettings()
    ]);
    if (!service || !service.active) {
      throw new AppError(404, "SERVICE_NOT_FOUND", "\u062E\u062F\u0645\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A.");
    }
    let chosenDoctor = doctors.find((d) => d.id === input.doctorId);
    if (input.doctorId === "any") {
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
    if (!chosenDoctor) {
      throw new AppError(409, "SLOT_UNAVAILABLE", "\u062F\u0631 \u0627\u06CC\u0646 \u0632\u0645\u0627\u0646 \u067E\u0632\u0634\u06A9 \u0622\u0632\u0627\u062F\u06CC \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A.");
    }
    const availability = computeDayAvailability({
      dateIso: input.dateIso,
      doctor: chosenDoctor,
      scheduleSettings,
      existingBookings
    });
    if (availability.isClosed) {
      throw new AppError(400, "DAY_CLOSED", availability.closedReason || "\u0627\u0645\u06A9\u0627\u0646 \u062B\u0628\u062A \u0646\u0648\u0628\u062A \u062F\u0631 \u0627\u06CC\u0646 \u062A\u0627\u0631\u06CC\u062E \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F.");
    }
    const slot = availability.slots.find((s) => s.time === input.timeSlot);
    if (!slot || !slot.available) {
      throw new AppError(409, "SLOT_TAKEN", slot?.reason || "\u0633\u0627\u0639\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A.");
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
    const jalaliDate = toPersianDigits(formatDateToJalaliString(/* @__PURE__ */ new Date(`${created.dateIso}T12:00:00Z`)));
    const smsText = siteSettings.notificationTemplates.bookingConfirmed.replace("{name}", created.fullName).replace("{date}", jalaliDate).replace("{time}", toPersianDigits(created.timeSlot)).replace("{code}", created.trackingCode);
    await sendSms(created.phone, smsText);
    if (created.email) {
      await sendMail({
        to: created.email,
        subject: `\u062B\u0628\u062A \u0646\u0648\u0628\u062A ${created.trackingCode} \u2014 ${siteSettings.clinicName}`,
        text: smsText,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;line-height:1.8;padding:20px;">
          <h2>\u0633\u0644\u0627\u0645 ${created.fullName} \u06AF\u0631\u0627\u0645\u06CC</h2>
          <p>\u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0646\u0648\u0628\u062A \u0634\u0645\u0627 \u0628\u0627 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC <strong>${created.trackingCode}</strong> \u062B\u0628\u062A \u0634\u062F.</p>
          <p>\u062E\u062F\u0645\u062A: ${service.title} | \u067E\u0632\u0634\u06A9: ${chosenDoctor.fullName}</p>
          <p>\u062A\u0627\u0631\u06CC\u062E: ${jalaliDate} \u2014 \u0633\u0627\u0639\u062A: ${toPersianDigits(created.timeSlot)}</p>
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
    const { trackingCode, phone } = req.body;
    const booking = await findBookingByTrackingAndPhone(trackingCode, phone);
    if (!booking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "\u0646\u0648\u0628\u062A\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u06A9\u062F \u0631\u0647\u06AF\u06CC\u0631\u06CC \u0648 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    }
    const [service, doctor] = await Promise.all([
      getServiceBySlugOrId(booking.serviceId),
      getDoctorBySlugOrId(booking.doctorId)
    ]);
    res.json({
      data: {
        ...booking,
        serviceTitle: service?.title || "\u062E\u062F\u0645\u062A \u062F\u0646\u062F\u0627\u0646\u067E\u0632\u0634\u06A9\u06CC",
        doctorName: doctor?.fullName || "\u067E\u0632\u0634\u06A9 \u06A9\u0644\u06CC\u0646\u06CC\u06A9"
      }
    });
  })
);
publicRouter.post(
  "/public/bookings/cancel",
  validateBody(bookingCancelSchema),
  asyncHandler(async (req, res) => {
    const { trackingCode, phone } = req.body;
    const booking = await findBookingByTrackingAndPhone(trackingCode, phone);
    if (!booking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "\u0646\u0648\u0628\u062A\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u0645\u0634\u062E\u0635\u0627\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    }
    if (booking.status === "cancelled") {
      throw new AppError(400, "ALREADY_CANCELLED", "\u0627\u06CC\u0646 \u0646\u0648\u0628\u062A \u0642\u0628\u0644\u0627\u064B \u0644\u063A\u0648 \u0634\u062F\u0647 \u0627\u0633\u062A.");
    }
    if (booking.status === "completed") {
      throw new AppError(400, "ALREADY_COMPLETED", "\u0627\u0645\u06A9\u0627\u0646 \u0644\u063A\u0648 \u0646\u0648\u0628\u062A \u0627\u0646\u062C\u0627\u0645\u200C\u0634\u062F\u0647 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F.");
    }
    const appointmentDate = /* @__PURE__ */ new Date(`${booking.dateIso}T${booking.timeSlot}:00+03:30`);
    const hoursDiff = (appointmentDate.getTime() - Date.now()) / (60 * 60 * 1e3);
    if (hoursDiff < 24) {
      throw new AppError(400, "CANCEL_WINDOW_PASSED", "\u0644\u063A\u0648 \u0622\u0646\u0644\u0627\u06CC\u0646 \u0646\u0648\u0628\u062A \u062A\u0646\u0647\u0627 \u062A\u0627 \u06F2\u06F4 \u0633\u0627\u0639\u062A \u067E\u06CC\u0634 \u0627\u0632 \u0632\u0645\u0627\u0646 \u0646\u0648\u0628\u062A \u0627\u0645\u06A9\u0627\u0646\u200C\u067E\u0630\u06CC\u0631 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0628\u0627 \u067E\u0630\u06CC\u0631\u0634 \u062A\u0645\u0627\u0633 \u0628\u06AF\u06CC\u0631\u06CC\u062F.");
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
    const input = req.body;
    const created = await createContactMessage(input);
    const settings = await getSiteSettings();
    await sendMail({
      to: settings.email,
      subject: `\u067E\u06CC\u0627\u0645 \u062C\u062F\u06CC\u062F \u0627\u0632 \u0641\u0631\u0645 \u062A\u0645\u0627\u0633: ${created.subject}`,
      text: `\u0646\u0627\u0645: ${created.name}
\u0645\u0648\u0628\u0627\u06CC\u0644: ${created.phone}
\u067E\u06CC\u0627\u0645: ${created.message}`,
      html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;padding:16px;">
        <h3>\u067E\u06CC\u0627\u0645 \u062C\u062F\u06CC\u062F \u0627\u0632 \u0648\u0628\u200C\u0633\u0627\u06CC\u062A</h3>
        <p><strong>\u0646\u0627\u0645:</strong> ${created.name}</p>
        <p><strong>\u0645\u0648\u0628\u0627\u06CC\u0644:</strong> ${created.phone}</p>
        <p><strong>\u0645\u0648\u0636\u0648\u0639:</strong> ${created.subject}</p>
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
    const input = req.body;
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
    const input = req.body;
    const [aiSettings, siteSettings, services] = await Promise.all([
      getAiSettings(),
      getSiteSettings(),
      listServices(true)
    ]);
    if (!aiSettings.enabled) {
      throw new AppError(503, "AI_DISABLED", "\u062F\u0633\u062A\u06CC\u0627\u0631 \u0647\u0648\u0634\u0645\u0646\u062F \u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A.");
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

// server/services/sitemap.ts
function escapeXml(str) {
  return str.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}
function resolveSiteUrl(req) {
  const configured = process.env.SITE_URL?.trim();
  if (configured && configured !== "http://localhost:3000") {
    return configured.replace(/\/+$/, "");
  }
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}
async function generateSitemapXml(req) {
  const baseUrl = resolveSiteUrl(req);
  const [services, doctors, articles] = await Promise.all([
    listServices(true),
    listDoctors(true),
    listArticles(true)
  ]);
  const staticPaths = [
    "",
    "/services",
    "/doctors",
    "/gallery",
    "/booking",
    "/booking/track",
    "/blog",
    "/faq",
    "/about",
    "/contact",
    "/pricing",
    "/insurance",
    "/assistant",
    "/privacy",
    "/terms"
  ];
  const urls = staticPaths.map((p) => ({
    loc: `${baseUrl}${p || "/"}`,
    priority: p === "" ? "1.0" : "0.8"
  }));
  for (const srv of services) {
    urls.push({
      loc: `${baseUrl}/services/${encodeURIComponent(srv.slug)}`,
      priority: "0.8"
    });
  }
  for (const doc of doctors) {
    urls.push({
      loc: `${baseUrl}/doctors/${encodeURIComponent(doc.slug)}`,
      priority: "0.7"
    });
  }
  for (const art of articles) {
    urls.push({
      loc: `${baseUrl}/blog/${encodeURIComponent(art.slug)}`,
      lastmod: art.updatedAt || art.publishedAt,
      priority: "0.7"
    });
  }
  const entries = urls.map((u) => {
    const lastmodTag = u.lastmod ? `
    <lastmod>${escapeXml(u.lastmod.slice(0, 10))}</lastmod>` : "";
    return `  <url>
    <loc>${escapeXml(u.loc)}</loc>${lastmodTag}
    <priority>${u.priority}</priority>
  </url>`;
  }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`;
}
function generateRobotsTxt(req) {
  const baseUrl = resolveSiteUrl(req);
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /portal",
    "Disallow: /api",
    `Sitemap: ${baseUrl}/sitemap.xml`
  ].join("\n");
}

// server/app.ts
var app = express2();
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false
  })
);
function isOriginAllowed(origin, reqHost) {
  if (!origin) return true;
  const siteUrl = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (siteUrl && origin === siteUrl) return true;
  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host === reqHost) return true;
    if (process.env.NODE_ENV !== "production" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
app.use((req, res, next) => {
  const reqHost = req.headers["x-forwarded-host"] || req.get("host");
  return cors({
    credentials: true,
    origin: (origin, callback) => {
      if (isOriginAllowed(origin, reqHost)) {
        callback(null, true);
      } else {
        callback(new AppError(403, "CORS_FORBIDDEN", "\u062F\u0633\u062A\u0631\u0633\u06CC \u0627\u0632 \u0627\u06CC\u0646 \u062F\u0627\u0645\u0646\u0647 \u0645\u062C\u0627\u0632 \u0646\u06CC\u0633\u062A."));
      }
    }
  })(req, res, next);
});
app.use(cookieParser());
var defaultJsonParser = express2.json({ limit: "1mb" });
var defaultUrlEncodedParser = express2.urlencoded({ extended: true, limit: "1mb" });
app.use((req, res, next) => {
  if (req.path === "/api/admin/settings/upload" || req.path === "/api/admin/settings/backup/import") {
    return next();
  }
  return defaultJsonParser(req, res, next);
});
app.use(defaultUrlEncodedParser);
app.use(
  asyncHandler(async (_req, _res, next) => {
    await connectDB();
    next();
  })
);
app.get(
  "/sitemap.xml",
  asyncHandler(async (req, res) => {
    const xml = await generateSitemapXml(req);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(xml);
  })
);
app.get("/robots.txt", (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(generateRobotsTxt(req));
});
app.get(
  "/uploads/:fileName",
  asyncHandler(async (req, res) => {
    const fileName = String(req.params.fileName || "");
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
      throw new AppError(400, "INVALID_FILE_NAME", "\u0646\u0627\u0645 \u0641\u0627\u06CC\u0644 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A.");
    }
    const asset = await getImageAsset(fileName);
    if (!asset) {
      throw new AppError(404, "IMAGE_NOT_FOUND", "\u062A\u0635\u0648\u06CC\u0631 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
    }
    res.setHeader("Content-Type", asset.mimeType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(asset.data);
  })
);
app.use("/api", apiLimiter);
app.use("/api", publicRouter);
app.use("/api/auth", authRouter);
app.use("/api/patient", patientRouter);
app.use("/api/admin/dashboard", adminDashboardRouter);
app.use("/api/admin/bookings", adminBookingsRouter);
app.use("/api/admin/patients", adminPatientsRouter);
app.use("/api/admin/finance", adminFinanceRouter);
app.use("/api/admin/content", adminContentRouter);
app.use("/api/admin/settings", adminSettingsRouter);
app.use("/api", (_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "\u0645\u0633\u06CC\u0631 \u062F\u0631\u062E\u0648\u0627\u0633\u062A\u06CC \u062F\u0631 \u0633\u0631\u0648\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F."));
});
app.use(errorHandler);

// server/vercel.ts
var initPromise = null;
function ensureInit() {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await connectDB();
        await ensureSeeded();
      } catch (err) {
        console.error("[DentFlow] Database initialization error on Vercel:", err);
      }
    })();
  }
  return initPromise;
}
async function handler(req, res) {
  await ensureInit();
  return app(req, res);
}
export {
  app,
  handler as default
};
