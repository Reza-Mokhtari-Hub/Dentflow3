import { z } from "zod";
import { isValidIranianNationalId, isValidIranianPhone, normalizeIranianPhone } from "./lib/format";

const phoneSchema = z
  .string()
  .trim()
  .transform((v) => normalizeIranianPhone(v))
  .refine((v) => isValidIranianPhone(v), {
    message: "شماره موبایل معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹)."
  });

const optionalNationalIdSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === "" ? undefined : v))
  .refine((v) => v === undefined || isValidIranianNationalId(v), {
    message: "کد ملی ۱۰ رقمی معتبر نیست."
  });

const requiredNationalIdSchema = z
  .string()
  .trim()
  .refine((v) => isValidIranianNationalId(v), {
    message: "کد ملی ۱۰ رقمی معتبر نیست."
  });

const optionalEmailSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === "" ? undefined : v))
  .refine((v) => v === undefined || z.string().email().safeParse(v).success, {
    message: "نشانی ایمیل معتبر نیست."
  });

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "فرمت تاریخ باید YYYY-MM-DD باشد.");

const timeSlotSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "فرمت ساعت باید HH:mm باشد.");

export const loginSchema = z.object({
  username: z.string().trim().min(2, "نام کاربری الزامی است.").max(64),
  password: z.string().min(1, "کلمه عبور الزامی است.").max(128)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "کلمه عبور فعلی الزامی است."),
  newPassword: z
    .string()
    .min(8, "کلمه عبور جدید باید حداقل ۸ کاراکتر باشد.")
    .max(128)
    .regex(/[A-Za-z]/, "کلمه عبور باید شامل حروف انگلیسی باشد.")
    .regex(/[0-9]/, "کلمه عبور باید شامل حداقل یک عدد باشد.")
});

export const createStaffUserSchema = z.object({
  username: z.string().trim().min(3, "نام کاربری حداقل ۳ کاراکتر").max(50),
  password: z.string().min(8, "کلمه عبور حداقل ۸ کاراکتر").max(128),
  fullName: z.string().trim().min(2, "نام و نام خانوادگی الزامی است.").max(100),
  role: z.enum(["admin", "doctor", "receptionist"]),
  doctorId: z.string().trim().optional(),
  active: z.boolean().default(true)
});

export const updateStaffUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  role: z.enum(["admin", "doctor", "receptionist"]).optional(),
  doctorId: z.string().trim().optional(),
  active: z.boolean().optional(),
  resetPassword: z.string().min(8).max(128).optional()
});

export const bookingCreateSchema = z.object({
  serviceId: z.string().trim().min(1, "انتخاب خدمت الزامی است."),
  doctorId: z.string().trim().min(1, "انتخاب پزشک الزامی است."),
  dateIso: isoDateSchema,
  timeSlot: timeSlotSchema,
  fullName: z.string().trim().min(2, "نام و نام خانوادگی الزامی است.").max(100),
  phone: phoneSchema,
  nationalId: optionalNationalIdSchema,
  email: optionalEmailSchema,
  isFirstVisit: z.boolean().default(true),
  notes: z.string().trim().max(1000).optional(),
  consentAccepted: z.literal(true, {
    message: "پذیرش قوانین حریم خصوصی الزامی است."
  })
});

export const bookingTrackSchema = z.object({
  trackingCode: z.string().trim().regex(/^[A-Z0-9-]{4,24}$/i, "کد رهگیری معتبر نیست."),
  phone: phoneSchema
});

export const bookingCancelSchema = z.object({
  trackingCode: z.string().trim().regex(/^[A-Z0-9-]{4,24}$/i, "کد رهگیری معتبر نیست."),
  phone: phoneSchema
});

export const bookingAdminCreateSchema = z.object({
  serviceId: z.string().trim().min(1),
  doctorId: z.string().trim().min(1),
  dateIso: isoDateSchema,
  timeSlot: timeSlotSchema,
  fullName: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  nationalId: optionalNationalIdSchema,
  email: optionalEmailSchema,
  isFirstVisit: z.boolean().default(false),
  notes: z.string().trim().max(1000).optional(),
  status: z.enum(["pending", "approved", "cancelled", "completed", "no_show"]).default("approved"),
  adminNote: z.string().trim().max(1000).optional()
});

export const bookingAdminUpdateSchema = z.object({
  status: z.enum(["pending", "approved", "cancelled", "completed", "no_show"]).optional(),
  dateIso: isoDateSchema.optional(),
  timeSlot: timeSlotSchema.optional(),
  doctorId: z.string().trim().min(1).optional(),
  adminNote: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(1000).optional()
});

export const bookingNotificationSchema = z.object({
  channel: z.enum(["sms", "email", "both"]),
  templateKey: z.enum(["bookingConfirmed", "bookingReminder", "bookingCancelled", "custom"]),
  customMessage: z.string().trim().max(1000).optional()
});

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2, "نام الزامی است.").max(100),
  phone: phoneSchema,
  email: optionalEmailSchema,
  subject: z.string().trim().min(2, "موضوع پیام الزامی است.").max(150),
  message: z.string().trim().min(10, "متن پیام حداقل باید ۱۰ کاراکتر باشد.").max(2000)
});

export const contactAdminUpdateSchema = z.object({
  status: z.enum(["unread", "read", "archived"]).optional(),
  adminReply: z.string().trim().max(2000).optional(),
  sendEmail: z.boolean().optional()
});

export const testimonialCreateSchema = z.object({
  name: z.string().trim().min(2, "نام الزامی است.").max(80),
  treatment: z.string().trim().min(2, "نوع درمان الزامی است.").max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "متن دیدگاه حداقل باید ۱۰ کاراکتر باشد.").max(1000)
});

export const testimonialAdminUpdateSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  showOnHome: z.boolean().optional(),
  comment: z.string().trim().min(5).max(1000).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  treatment: z.string().trim().min(2).max(100).optional()
});

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, "پیام نمی‌تواند خالی باشد.").max(800, "پیام بیش از حد طولانی است."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().trim().min(1).max(2000)
      })
    )
    .max(20)
    .default([])
});

export const patientRequestOtpSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(10, "کد ملی یا شماره موبایل معتبر وارد کنید.")
    .max(20)
    .refine(
      (v) => isValidIranianNationalId(v) || isValidIranianPhone(v),
      "لطفاً کد ملی ۱۰ رقمی یا شماره موبایل معتبر وارد کنید."
    )
});

export const patientVerifyOtpSchema = z.object({
  identifier: z.string().trim().min(10).max(20),
  code: z.string().trim().regex(/^\d{6}$/, "کد تایید باید ۶ رقم باشد.")
});

export const patientProfileUpdateSchema = z.object({
  email: optionalEmailSchema,
  phone: phoneSchema.optional()
});

export const patientChatMessageSchema = z.object({
  text: z.string().trim().min(1, "متن پیام الزامی است.").max(1500)
});

export const patientReviewSchema = z.object({
  bookingId: z.string().trim().min(1, "انتخاب نوبت انجام‌شده الزامی است."),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "متن نظر حداقل ۱۰ کاراکتر باشد.").max(1000)
});

const toothStatusEnum = z.enum([
  "healthy",
  "decayed",
  "filled",
  "root_canal",
  "crown",
  "implant",
  "missing",
  "extract_needed"
]);

const toothRecordSchema = z.object({
  status: toothStatusEnum,
  surfaces: z
    .object({
      M: toothStatusEnum.optional(),
      O: toothStatusEnum.optional(),
      D: toothStatusEnum.optional(),
      B: toothStatusEnum.optional(),
      L: toothStatusEnum.optional()
    })
    .optional(),
  note: z.string().trim().max(300).optional(),
  updatedAt: z.string().optional()
});

export const patientCreateSchema = z.object({
  fullName: z.string().trim().min(2, "نام بیمار الزامی است.").max(100),
  phone: phoneSchema,
  nationalId: optionalNationalIdSchema,
  email: optionalEmailSchema,
  age: z.number().int().min(1).max(120).optional(),
  gender: z.enum(["female", "male", "other"]).default("female"),
  bloodType: z.string().trim().max(10).optional(),
  medicalHistory: z
    .object({
      allergies: z.string().trim().max(500).default(""),
      medications: z.string().trim().max(500).default(""),
      systemicDiseases: z.array(z.string().trim()).default([]),
      smoking: z.boolean().default(false),
      pregnancy: z.boolean().default(false),
      notes: z.string().trim().max(1000).optional()
    })
    .default({
      allergies: "",
      medications: "",
      systemicDiseases: [],
      smoking: false,
      pregnancy: false
    })
});

export const patientUpdateSchema = patientCreateSchema.partial();

export const odontogramUpdateSchema = z.object({
  dentalChart: z.record(z.string(), toothRecordSchema)
});

export const treatmentItemSchema = z.object({
  serviceId: z.string().trim().optional(),
  title: z.string().trim().min(2).max(200),
  toothNumbers: z.array(z.string().trim()).default([]),
  price: z.number().nonnegative(),
  status: z.enum(["planned", "in_progress", "completed"]).default("planned"),
  priority: z.enum(["low", "medium", "high"]).default("medium")
});

export const clinicalVisitNoteSchema = z.object({
  dateIso: isoDateSchema,
  doctorName: z.string().trim().min(2).max(100),
  summary: z.string().trim().min(3).max(2000),
  toothNumbers: z.array(z.string().trim()).optional()
});

export const prescriptionCreateSchema = z.object({
  dateIso: isoDateSchema,
  doctorName: z.string().trim().min(2).max(100),
  diagnosis: z.string().trim().min(2).max(300),
  drugs: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(150),
        dose: z.string().trim().min(1).max(150),
        duration: z.string().trim().min(1).max(100),
        instructions: z.string().trim().max(200).optional()
      })
    )
    .min(1, "حداقل یک دارو وارد کنید.")
});

export const patientDocumentCreateSchema = z.object({
  title: z.string().trim().min(2).max(150),
  category: z.enum(["xray", "photo", "lab", "other"]),
  url: z.string().trim().min(1).max(500)
});

export const transactionCreateSchema = z.object({
  type: z.enum(["income", "expense"]),
  amount: z.number().positive("مبلغ باید بیشتر از صفر باشد."),
  category: z.string().trim().min(1).max(80),
  dateIso: isoDateSchema,
  description: z.string().trim().min(2).max(500),
  paymentMethod: z.enum(["cash", "card", "transfer", "cheque"]).default("card"),
  chequeSayad: z.string().trim().max(30).optional(),
  chequeDueDateIso: isoDateSchema.optional(),
  patientId: z.string().trim().optional(),
  invoiceId: z.string().trim().optional()
});

export const invoiceCreateSchema = z.object({
  patientId: z.string().trim().min(1),
  items: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        quantity: z.number().int().positive(),
        unitPrice: z.number().nonnegative()
      })
    )
    .min(1),
  discount: z.number().nonnegative().default(0),
  paidAmount: z.number().nonnegative().default(0),
  installments: z
    .array(
      z.object({
        dueDateIso: isoDateSchema,
        amount: z.number().positive(),
        paid: z.boolean().default(false),
        paymentMethod: z.enum(["cash", "card", "transfer", "cheque"]).optional(),
        chequeSayad: z.string().trim().max(30).optional()
      })
    )
    .default([])
});

export const installmentPaymentSchema = z.object({
  paymentMethod: z.enum(["cash", "card", "transfer", "cheque"]).default("card"),
  chequeSayad: z.string().trim().max(30).optional()
});

export const serviceUpsertSchema = z.object({
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9\u0600-\u06FF_-]+$/i),
  title: z.string().trim().min(2).max(120),
  shortDescription: z.string().trim().max(400).default(""),
  fullDescription: z.string().trim().max(20000).default(""),
  iconName: z.string().trim().min(1).max(50).default("Sparkles"),
  coverImage: z.string().trim().max(500).default(""),
  priceFrom: z.number().nonnegative(),
  priceTo: z.number().nonnegative().optional(),
  durationMinutes: z.number().int().positive(),
  sessionsCount: z.string().trim().max(80).default("طبق معاینه"),
  recoveryTime: z.string().trim().max(150).default("مطابق دستور پزشک"),
  idealFor: z.array(z.string().trim().min(1)).default([]),
  steps: z.array(z.object({ title: z.string().trim().min(1), description: z.string().trim().min(1) })).default([]),
  faqs: z.array(z.object({ question: z.string().trim().min(1), answer: z.string().trim().min(1) })).default([]),
  active: z.boolean().default(true),
  order: z.number().int().default(0)
});

export const doctorUpsertSchema = z.object({
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9\u0600-\u06FF_-]+$/i),
  fullName: z.string().trim().min(2).max(120),
  specialty: z.string().trim().min(2).max(150),
  medicalCouncilNumber: z.string().trim().max(40).default(""),
  bio: z.string().trim().max(3000).default(""),
  education: z.string().trim().max(500).default(""),
  experienceYears: z.number().int().nonnegative().default(0),
  avatarUrl: z.string().trim().max(500).default(""),
  serviceIds: z.array(z.string().trim()).default([]),
  weeklySchedule: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        enabled: z.boolean(),
        startTime: timeSlotSchema,
        endTime: timeSlotSchema,
        breakStart: timeSlotSchema.optional(),
        breakEnd: timeSlotSchema.optional(),
        slotDurationMinutes: z.number().int().min(15).max(120)
      })
    )
    .length(7),
  daysOff: z.array(isoDateSchema).default([]),
  active: z.boolean().default(true)
});

export const scheduleSettingsSchema = z.object({
  closedDatesIso: z.array(isoDateSchema),
  bookingWindowDays: z.number().int().min(1).max(180),
  minNoticeHours: z.number().int().min(0).max(72),
  defaultSlotDurationMinutes: z.number().int().min(15).max(120)
});

export const galleryCaseUpsertSchema = z.object({
  title: z.string().trim().min(2).max(150),
  category: z.string().trim().min(2).max(80),
  serviceId: z.string().trim().optional(),
  description: z.string().trim().max(500).default(""),
  beforeUrl: z.string().trim().min(1).max(500),
  afterUrl: z.string().trim().min(1).max(500),
  patientConsentConfirmed: z.boolean(),
  isDemo: z.boolean().default(false),
  published: z.boolean().default(true)
}).refine((val) => !val.published || val.patientConsentConfirmed, {
  message: "برای انتشار عمومی تصویر، تایید رضایت کتبی بیمار الزامی است.",
  path: ["patientConsentConfirmed"]
});

export const articleUpsertSchema = z.object({
  slug: z.string().trim().min(1).max(120).regex(/^[a-z0-9\u0600-\u06FF_-]+$/i),
  title: z.string().trim().min(2).max(200),
  excerpt: z.string().trim().max(600).default(""),
  content: z.string().trim().min(2).max(100000),
  category: z.string().trim().min(1).max(80),
  tags: z.array(z.string().trim()).default([]),
  coverImage: z.string().trim().max(500).default(""),
  readTimeMinutes: z.number().int().min(1).max(60).default(5),
  status: z.enum(["draft", "scheduled", "published"]).default("draft"),
  publishedAt: z.string().min(1),
  authorName: z.string().trim().max(100).default("تیم علمی کلینیک"),
  seoTitle: z.string().trim().max(160).optional(),
  seoDescription: z.string().trim().max(320).optional(),
  featured: z.boolean().default(false)
});

export const articleGenerateSchema = z.object({
  topic: z.string().trim().min(3, "موضوع مقاله الزامی است.").max(200),
  category: z.string().trim().max(80).default("سلامت دهان"),
  keywords: z.string().trim().max(300).optional(),
  tone: z.enum(["specialized", "friendly", "simple"]).default("specialized"),
  length: z.enum(["short", "medium", "long"]).default("medium")
});

export const faqUpsertSchema = z.object({
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(5).max(3000),
  category: z.string().trim().min(2).max(80),
  order: z.number().int().default(0),
  active: z.boolean().default(true)
});

export const aiSettingsSchema = z.object({
  enabled: z.boolean(),
  assistantName: z.string().trim().min(2).max(80),
  greeting: z.string().trim().min(5).max(500),
  systemPrompt: z.string().trim().min(10).max(4000),
  quickReplies: z.array(z.string().trim().min(2).max(120)).max(8)
});

export const siteSettingsSchema = z.object({
  clinicName: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(2).max(200),
  logoUrl: z.string().trim().max(500).optional(),
  phone: z.string().trim().min(4).max(60),
  phoneRaw: z.string().trim().min(4).max(30),
  emergencyPhone: z.string().trim().max(30).default(""),
  emergencyBannerEnabled: z.boolean(),
  emergencyBannerText: z.string().trim().max(300),
  email: z.string().trim().email(),
  address: z.string().trim().min(2).max(300),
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
  heroHeadline: z.string().trim().min(2).max(200),
  heroSubheadline: z.string().trim().min(2).max(500),
  heroBadgeText: z.string().trim().max(120),
  heroRatingText: z.string().trim().max(80),
  aboutStory: z.string().trim().min(2).max(5000),
  aboutValues: z.array(z.string().trim().min(1)).default([]),
  sterilizationProtocol: z.string().trim().min(2).max(3000),
  equipmentHighlights: z.array(z.string().trim().min(1)).default([]),
  trustStats: z.array(z.object({ label: z.string().trim(), value: z.string().trim(), isDemo: z.boolean().optional() })),
  installmentMinDownPaymentPercent: z.number().min(0).max(90),
  installmentMaxMonths: z.number().int().min(1).max(36),
  installmentMonthlyInterestPercent: z.number().min(0).max(15),
  installmentDescription: z.string().trim().max(1000),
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
  trustBadgeHtml: z.string().max(4000),
  notificationTemplates: z.object({
    bookingConfirmed: z.string().max(1000),
    bookingReminder: z.string().max(1000),
    bookingCancelled: z.string().max(1000),
    otpMessage: z.string().max(500)
  })
});

export const requiredNationalIdValidator = requiredNationalIdSchema;
