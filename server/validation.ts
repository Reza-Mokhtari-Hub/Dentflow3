import { z } from "zod";
import sanitizeHtml from "dompurify";
import { JSDOM } from "jsdom";
import type { InvoiceItemRecord } from "./types";

const domWindow = new JSDOM("").window;
const purify = sanitizeHtml(domWindow as unknown as Parameters<typeof sanitizeHtml>[0]);

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

export function normalizeDigits(input: string): string {
  if (!input) return "";
  let out = String(input);
  for (let i = 0; i < 10; i++) {
    out = out.replaceAll(PERSIAN_DIGITS[i], String(i)).replaceAll(ARABIC_DIGITS[i], String(i));
  }
  return out.trim();
}

export function isValidIranianPhone(value: string): boolean {
  const normalized = normalizeDigits(value);
  return /^09\d{9}$/.test(normalized);
}

export function isValidNationalId(value: string): boolean {
  const normalized = normalizeDigits(value);
  if (!/^\d{10}$/.test(normalized)) return false;
  if (/^(\d)\1{9}$/.test(normalized)) return false;
  return true;
}

export function isValidJalaliDate(value: string): boolean {
  const normalized = normalizeDigits(value);
  const match = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(normalized);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1390 || year > 1450) return false;
  if (month < 1 || month > 12) return false;
  const maxDay = month <= 6 ? 31 : month <= 11 ? 30 : 30;
  return day >= 1 && day <= maxDay;
}

export function stripNoSqlOperators<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripNoSqlOperators(item)) as unknown as T;
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith("$") || key.includes(".") || key === "__proto__" || key === "constructor") {
        continue;
      }
      clean[key] = stripNoSqlOperators(val);
    }
    return clean as T;
  }
  return value;
}

export function sanitizeRichHtml(html: string): string {
  if (!html) return "";
  return purify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus", "onblur"],
  });
}

export function escapeHtml(text: string): string {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function calculateInvoiceTotals(
  items: Array<{ id?: string; title: string; quantity: number; unitPrice: number }>,
  discountPercent = 0,
  taxRate = 9,
  paidAmount = 0
): {
  items: InvoiceItemRecord[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: "paid" | "partial" | "unpaid";
} {
  const safeDiscountPct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const safeTaxRate = Math.min(30, Math.max(0, Number(taxRate) || 0));

  const normalizedItems: InvoiceItemRecord[] = items.map((item, idx) => {
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    const unitPrice = Math.max(0, Math.round(Number(item.unitPrice) || 0));
    return {
      id: item.id || `item-${idx + 1}`,
      title: String(item.title || "").trim(),
      quantity,
      unitPrice,
      total: quantity * unitPrice,
    };
  });

  const subtotal = normalizedItems.reduce((sum, item) => sum + item.total, 0);
  const discountAmount = Math.round((subtotal * safeDiscountPct) / 100);
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round((taxableBase * safeTaxRate) / 100);
  const totalAmount = taxableBase + taxAmount;
  const safePaidAmount = Math.min(totalAmount, Math.max(0, Math.round(Number(paidAmount) || 0)));
  const remainingAmount = Math.max(0, totalAmount - safePaidAmount);
  const status: "paid" | "partial" | "unpaid" =
    totalAmount > 0 && remainingAmount === 0
      ? "paid"
      : safePaidAmount > 0
      ? "partial"
      : "unpaid";

  return {
    items: normalizedItems,
    subtotal,
    discountPercent: safeDiscountPct,
    discountAmount,
    taxRate: safeTaxRate,
    taxAmount,
    totalAmount,
    paidAmount: safePaidAmount,
    remainingAmount,
    status,
  };
}

export function validateImageUpload(
  dataUrl: string,
  originalName: string
): { ok: true; mimeType: string; ext: string; base64Data: string; safeFileName: string } | { ok: false; error: string } {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) {
    return { ok: false, error: "فرمت تصویر مجاز نیست. فقط PNG، JPG و WEBP پشتیبانی می‌شوند." };
  }

  const rawMime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const base64Clean = match[2].replace(/\s+/g, "");
  const buffer = Buffer.from(base64Clean, "base64");

  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    return { ok: false, error: "حجم فایل تصویر باید بین ۱ بایت تا ۵ مگابایت باشد." };
  }

  // Magic-byte verification
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";

  if ((rawMime === "image/png" && !isPng) || (rawMime === "image/jpeg" && !isJpeg) || (rawMime === "image/webp" && !isWebp)) {
    return { ok: false, error: "محتوای فایل با پسوند و فرمت تصویر هم‌خوانی ندارد." };
  }

  const ext = rawMime === "image/png" ? "png" : rawMime === "image/webp" ? "webp" : "jpg";
  const baseSlug = originalName
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 24) || "img";
  const safeFileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${baseSlug}.${ext}`;

  return {
    ok: true,
    mimeType: rawMime,
    ext,
    base64Data: base64Clean,
    safeFileName,
  };
}

export const bookingCreateSchema = z.object({
  fullName: z.string().trim().min(2, "نام و نام خانوادگی الزامی است.").max(120),
  phone: z
    .string()
    .transform((v) => normalizeDigits(v))
    .refine(isValidIranianPhone, "شماره موبایل معتبر وارد کنید (مثال: 09123456789)."),
  email: z
    .string()
    .trim()
    .email("ایمیل وارد شده معتبر نیست.")
    .optional()
    .or(z.literal("")),
  serviceId: z.string().trim().min(1, "انتخاب خدمت الزامی است.").max(64),
  date: z
    .string()
    .transform((v) => normalizeDigits(v))
    .refine(isValidJalaliDate, "تاریخ انتخاب‌شده معتبر نیست."),
  timeSlot: z.enum(["morning", "afternoon"]),
  notes: z.string().trim().max(1000).optional().default(""),
  branchId: z.string().trim().max(64).optional(),
  doctorId: z.string().trim().max(64).optional(),
  recurrenceRule: z.enum(["none", "monthly", "quarterly", "biannual"]).optional().default("none"),
});

export const bookingUpdateSchema = z.object({
  status: z.enum(["pending", "approved", "cancelled"]).optional(),
  adminComment: z.string().trim().max(500).optional(),
  date: z
    .string()
    .transform((v) => normalizeDigits(v))
    .refine(isValidJalaliDate, "تاریخ معتبر نیست.")
    .optional(),
  timeSlot: z.enum(["morning", "afternoon"]).optional(),
});

export const messageCreateSchema = z.object({
  name: z.string().trim().min(2, "نام الزامی است.").max(120),
  phone: z
    .string()
    .transform((v) => normalizeDigits(v))
    .refine((v) => /^0\d{9,10}$/.test(v), "شماره تماس معتبر وارد کنید."),
  email: z.string().trim().email("ایمیل معتبر نیست.").optional().or(z.literal("")),
  subject: z.string().trim().max(200).optional().default(""),
  message: z.string().trim().min(3, "متن پیام بسیار کوتاه است.").max(2000),
});

export const testimonialCreateSchema = z.object({
  name: z.string().trim().min(2, "نام الزامی است.").max(100),
  treatment: z.string().trim().max(120).optional().default("مراجعه حضوری"),
  rating: z.coerce.number().int().min(1).max(5).default(5),
  comment: z.string().trim().min(5, "متن دیدگاه بسیار کوتاه است.").max(1500),
  avatarUrl: z.string().trim().max(300).optional(),
});

export const patientSchema = z.object({
  id: z.string().trim().min(1).max(40).optional(),
  fullName: z.string().trim().min(2, "نام بیمار الزامی است.").max(120),
  phone: z
    .string()
    .transform((v) => normalizeDigits(v))
    .refine(isValidIranianPhone, "شماره موبایل معتبر وارد کنید."),
  email: z.string().trim().email("ایمیل معتبر نیست.").optional().or(z.literal("")),
  nationalId: z
    .string()
    .transform((v) => normalizeDigits(v))
    .refine(isValidNationalId, "کد ملی ۱۰ رقمی معتبر وارد کنید."),
  age: z.coerce.number().int().min(1).max(120).default(30),
  gender: z.enum(["male", "female"]).default("female"),
  history: z.string().trim().max(2000).optional().default(""),
  bloodType: z.string().trim().max(10).optional().default("O+"),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z.string().trim().max(25).optional(),
  insuranceProvider: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  dentalChart: z.record(z.string(), z.enum(["healthy", "filled", "decayed", "missing", "crowned"])).optional(),
  treatmentPlan: z
    .array(
      z.object({
        id: z.union([z.number(), z.string()]),
        title: z.string().trim().min(1).max(200),
        cost: z.coerce.number().min(0),
        status: z.enum(["planned", "in_progress", "completed"]),
      })
    )
    .optional(),
  prescriptions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        date: z.string().trim().max(40),
        diagnosis: z.string().trim().max(300),
        drugs: z.array(
          z.object({
            name: z.string().trim().min(1).max(200),
            dose: z.string().trim().max(200),
            duration: z.string().trim().max(100),
          })
        ),
      })
    )
    .optional(),
  medicalPhotos: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        title: z.string().trim().max(200),
        date: z.string().trim().max(40),
        imageUrl: z.string().trim().min(1).max(500),
      })
    )
    .optional(),
});

export const transactionSchema = z.object({
  id: z.string().trim().min(1).max(40).optional(),
  type: z.enum(["income", "expense"]),
  amount: z.coerce.number().positive("مبلغ باید بیشتر از صفر باشد."),
  category: z.string().trim().min(1).max(80),
  date: z.string().trim().min(4).max(30),
  description: z.string().trim().min(1).max(400),
  patientId: z.string().trim().max(40).optional().default(""),
  invoiceId: z.string().trim().max(40).optional(),
});

export const invoiceCreateSchema = z.object({
  id: z.string().trim().max(40).optional(),
  patientId: z.string().trim().min(1, "انتخاب بیمار الزامی است."),
  items: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().trim().min(1, "عنوان ردیف الزامی است.").max(200),
        quantity: z.coerce.number().int().min(1).max(100),
        unitPrice: z.coerce.number().min(0),
      })
    )
    .min(1, "حداقل یک آیتم در فاکتور ثبت کنید."),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
  taxRate: z.coerce.number().min(0).max(30).default(9),
  paidAmount: z.coerce.number().min(0).default(0),
  date: z.string().trim().min(4).max(30),
  notes: z.string().trim().max(500).optional().default(""),
});

export const articleSchema = z.object({
  id: z.coerce.number().optional(),
  slug: z.string().trim().max(120).optional(),
  title: z.string().trim().min(3, "عنوان مقاله الزامی است.").max(250),
  excerpt: z.string().trim().max(600).optional().default(""),
  category: z.string().trim().min(1).max(80).default("علمی"),
  tags: z.array(z.string().trim().max(40)).optional().default([]),
  date: z.string().trim().max(40).optional(),
  readTime: z.string().trim().max(40).optional().default("مطالعه ۵ دقیقه"),
  imageUrl: z.string().trim().max(400).optional().default("/images/service-cosmetic-implant.jpg"),
  content: z.string().min(10, "متن مقاله الزامی است."),
  status: z.enum(["published", "draft", "scheduled"]).optional().default("published"),
  scheduledFor: z.string().trim().max(30).optional(),
  seoTitle: z.string().trim().max(180).optional(),
  seoDescription: z.string().trim().max(340).optional(),
});

export const serviceSchema = z.object({
  id: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/, "شناسه خدمت باید حروف کوچک انگلیسی، عدد یا خط تیره باشد."),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().min(5).max(800),
  iconName: z.string().trim().min(2).max(40).default("Stethoscope"),
  details: z.array(z.string().trim().min(1).max(300)).min(1),
  priceEst: z.string().trim().min(2).max(120),
  imageUrl: z.string().trim().max(400).optional(),
  durationMinutes: z.coerce.number().int().min(10).max(360).optional(),
  preparationNotes: z.string().trim().max(600).optional(),
  recoveryNotes: z.string().trim().max(600).optional(),
  faqs: z.array(z.object({ q: z.string().trim().min(1), a: z.string().trim().min(1) })).optional(),
  doctorIds: z.array(z.string()).optional(),
});

export const adminCredentialsInputSchema = z.object({
  username: z.string().trim().min(3, "نام کاربری حداقل ۳ کاراکتر باشد.").max(60).regex(/^[a-zA-Z0-9._-]+$/, "نام کاربری فقط شامل حروف انگلیسی، عدد، نقطه و خط تیره باشد."),
  password: z.string().min(8, "کلمه عبور باید حداقل ۸ کاراکتر باشد.").max(128),
});
