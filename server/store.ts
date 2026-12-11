import crypto from "node:crypto";
import mongoose from "mongoose";
import type {
  ActivityLogItem,
  AiSettings,
  ArticleItem,
  BackupPayload,
  BookingItem,
  ContactMessageItem,
  DoctorItem,
  FaqItem,
  GalleryCase,
  InvoiceItem,
  PatientRecord,
  ScheduleSettings,
  ServiceItem,
  SiteSettings,
  StaffUser,
  TestimonialItem,
  TransactionItem
} from "../src/types";
import { migrateUniversalToFdi } from "../src/types";
import { isDbConnected } from "./db";
import { AppError } from "./middleware/errors";
import { ActivityLogModel } from "./models/ActivityLog";
import { ArticleModel } from "./models/Article";
import { BookingModel } from "./models/Booking";
import { ConfigModel } from "./models/Config";
import { ContactMessageModel } from "./models/ContactMessage";
import { DoctorModel } from "./models/Doctor";
import { FaqModel } from "./models/Faq";
import { GalleryCaseModel } from "./models/GalleryCase";
import { ImageAssetModel } from "./models/ImageAsset";
import { InvoiceModel } from "./models/Invoice";
import { OtpTokenModel } from "./models/OtpToken";
import { PatientModel } from "./models/Patient";
import { ServiceModel } from "./models/Service";
import { StaffUserModel } from "./models/StaffUser";
import { TestimonialModel } from "./models/Testimonial";
import { TransactionModel } from "./models/Transaction";
import { CLINIC_IMAGES } from "../src/lib/images";
import { toEnglishDigits, normalizeIranianPhone } from "../src/lib/format";
import { parseFlexibleDateToIso, parseFlexibleDateToIsoTimestamp } from "../src/lib/jalali";
import {
  createInitialAdminUser,
  DEFAULT_AI_SETTINGS,
  DEFAULT_SCHEDULE_SETTINGS,
  DEFAULT_SITE_SETTINGS
} from "./seed";
import { getTodayIsoTehran } from "./services/availability";

export type StaffUserWithHash = StaffUser & { passwordHash: string };

interface OtpMemoryRecord {
  identifier: string;
  patientId: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  lastSentAt: Date;
}

interface ImageMemoryRecord {
  fileName: string;
  mimeType: string;
  data: Buffer;
  size: number;
}

interface MemoryDatabase {
  seeded: boolean;
  staffUsers: StaffUserWithHash[];
  services: ServiceItem[];
  doctors: DoctorItem[];
  bookings: BookingItem[];
  patients: PatientRecord[];
  transactions: TransactionItem[];
  invoices: InvoiceItem[];
  articles: ArticleItem[];
  gallery: GalleryCase[];
  testimonials: TestimonialItem[];
  faqs: FaqItem[];
  messages: ContactMessageItem[];
  activityLogs: ActivityLogItem[];
  otps: Map<string, OtpMemoryRecord>;
  images: Map<string, ImageMemoryRecord>;
  siteSettings: SiteSettings;
  aiSettings: AiSettings;
  scheduleSettings: ScheduleSettings;
}

const globalForStore = globalThis as typeof globalThis & {
  __dentflowMemoryStore?: MemoryDatabase;
  __dentflowSeedPromise?: Promise<void>;
  __dentflowMemSeedPromise?: Promise<void>;
};

function createEmptyMemoryStore(): MemoryDatabase {
  return {
    seeded: false,
    staffUsers: [],
    services: [],
    doctors: [],
    bookings: [],
    patients: [],
    transactions: [],
    invoices: [],
    articles: [],
    gallery: [],
    testimonials: [],
    faqs: [],
    messages: [],
    activityLogs: [],
    otps: new Map(),
    images: new Map(),
    siteSettings: structuredClone(DEFAULT_SITE_SETTINGS),
    aiSettings: structuredClone(DEFAULT_AI_SETTINGS),
    scheduleSettings: structuredClone(DEFAULT_SCHEDULE_SETTINGS)
  };
}

const mem: MemoryDatabase = globalForStore.__dentflowMemoryStore ?? createEmptyMemoryStore();
globalForStore.__dentflowMemoryStore = mem;

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function stripMongoFields<T extends Record<string, unknown>>(doc: T): T {
  const copy: Record<string, unknown> = { ...doc };
  if (!copy.id && copy._id) {
    copy.id = String(copy._id);
  }
  delete copy._id;
  delete copy.__v;
  return copy as T;
}

function makeAsciiSlug(raw: unknown, prefix: string, fallbackSeed: string): string {
  const base = toEnglishDigits(String(raw ?? ""))
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (base.length >= 2) return base.slice(0, 80);
  const hash = crypto.createHash("md5").update(fallbackSeed).digest("hex").slice(0, 8);
  return `${prefix}-${hash}`;
}

function parsePriceNumber(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, Math.round(val));
  const ascii = toEnglishDigits(String(val ?? "")).replace(/[^\d]/g, "");
  if (!ascii) return 0;
  return Math.max(0, Number(ascii) || 0);
}

function parseReadTimeMinutes(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) return Math.round(val);
  const ascii = toEnglishDigits(String(val ?? ""));
  const parsed = parseInt(ascii, 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(60, parsed) : 5;
}

function normalizeSiteSettingsRecord(raw: unknown): SiteSettings {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const defaults = structuredClone(DEFAULT_SITE_SETTINGS);
  const rawPhone = String(src.phone ?? defaults.phone);
  const derivedPhoneRaw =
    String(src.phoneRaw ?? "").trim() || toEnglishDigits(rawPhone).replace(/[^\d+]/g, "") || defaults.phoneRaw;

  const rawSocial = (src.socialLinks && typeof src.socialLinks === "object" ? src.socialLinks : {}) as Record<
    string,
    unknown
  >;
  const rawLegal = (src.legalPages && typeof src.legalPages === "object" ? src.legalPages : {}) as Record<
    string,
    unknown
  >;
  const rawNotif = (
    src.notificationTemplates && typeof src.notificationTemplates === "object" ? src.notificationTemplates : {}
  ) as Record<string, unknown>;

  return {
    ...defaults,
    clinicName: String(src.clinicName || src.name || defaults.clinicName),
    tagline: String(src.tagline ?? defaults.tagline),
    logoUrl: typeof src.logoUrl === "string" ? src.logoUrl : defaults.logoUrl,
    phone: rawPhone,
    phoneRaw: derivedPhoneRaw,
    emergencyPhone: String(src.emergencyPhone ?? defaults.emergencyPhone),
    emergencyBannerEnabled:
      typeof src.emergencyBannerEnabled === "boolean" ? src.emergencyBannerEnabled : defaults.emergencyBannerEnabled,
    emergencyBannerText: String(src.emergencyBannerText ?? defaults.emergencyBannerText),
    email: String(src.email ?? defaults.email),
    address: String(src.address ?? defaults.address),
    latitude: typeof src.latitude === "number" && Number.isFinite(src.latitude) ? src.latitude : defaults.latitude,
    longitude: typeof src.longitude === "number" && Number.isFinite(src.longitude) ? src.longitude : defaults.longitude,
    workingHoursText: String(src.workingHoursText ?? src.workingHours ?? defaults.workingHoursText),
    workingHoursStructured: Array.isArray(src.workingHoursStructured)
      ? (src.workingHoursStructured as SiteSettings["workingHoursStructured"])
      : defaults.workingHoursStructured,
    socialLinks: {
      instagram: String(rawSocial.instagram ?? src.instagram ?? defaults.socialLinks.instagram ?? ""),
      telegram: String(rawSocial.telegram ?? src.telegram ?? defaults.socialLinks.telegram ?? ""),
      whatsapp: String(rawSocial.whatsapp ?? src.whatsapp ?? defaults.socialLinks.whatsapp ?? ""),
      bale: rawSocial.bale ? String(rawSocial.bale) : undefined,
      eitaa: rawSocial.eitaa ? String(rawSocial.eitaa) : undefined
    },
    heroHeadline: String(src.heroHeadline || src.heroTitle || defaults.heroHeadline),
    heroSubheadline: String(src.heroSubheadline || src.heroSubtitle || defaults.heroSubheadline),
    heroBadgeText: String(src.heroBadgeText ?? defaults.heroBadgeText),
    heroRatingText: String(src.heroRatingText ?? defaults.heroRatingText),
    aboutStory: String(src.aboutStory ?? defaults.aboutStory),
    aboutValues: Array.isArray(src.aboutValues) ? src.aboutValues.map(String) : defaults.aboutValues,
    sterilizationProtocol: String(src.sterilizationProtocol ?? defaults.sterilizationProtocol),
    equipmentHighlights: Array.isArray(src.equipmentHighlights)
      ? src.equipmentHighlights.map(String)
      : defaults.equipmentHighlights,
    trustStats: Array.isArray(src.trustStats)
      ? (src.trustStats as SiteSettings["trustStats"])
      : defaults.trustStats,
    installmentMinDownPaymentPercent:
      typeof src.installmentMinDownPaymentPercent === "number"
        ? src.installmentMinDownPaymentPercent
        : defaults.installmentMinDownPaymentPercent,
    installmentMaxMonths:
      typeof src.installmentMaxMonths === "number" ? src.installmentMaxMonths : defaults.installmentMaxMonths,
    installmentMonthlyInterestPercent:
      typeof src.installmentMonthlyInterestPercent === "number"
        ? src.installmentMonthlyInterestPercent
        : defaults.installmentMonthlyInterestPercent,
    installmentDescription: String(src.installmentDescription ?? defaults.installmentDescription),
    insurances: Array.isArray(src.insurances) ? (src.insurances as SiteSettings["insurances"]) : defaults.insurances,
    legalPages: {
      privacyHtml: String(rawLegal.privacyHtml ?? defaults.legalPages.privacyHtml),
      termsHtml: String(rawLegal.termsHtml ?? defaults.legalPages.termsHtml)
    },
    trustBadgeHtml: String(src.trustBadgeHtml ?? defaults.trustBadgeHtml),
    notificationTemplates: {
      bookingConfirmed: String(rawNotif.bookingConfirmed ?? defaults.notificationTemplates.bookingConfirmed),
      bookingReminder: String(rawNotif.bookingReminder ?? defaults.notificationTemplates.bookingReminder),
      bookingCancelled: String(rawNotif.bookingCancelled ?? defaults.notificationTemplates.bookingCancelled),
      otpMessage: String(rawNotif.otpMessage ?? defaults.notificationTemplates.otpMessage)
    }
  };
}

function normalizeAiSettingsRecord(raw: unknown): AiSettings {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const defaults = structuredClone(DEFAULT_AI_SETTINGS);
  return {
    enabled: typeof src.enabled === "boolean" ? src.enabled : defaults.enabled,
    assistantName: String(src.assistantName ?? defaults.assistantName),
    greeting: String(src.greeting ?? defaults.greeting),
    systemPrompt: String(src.systemPrompt ?? defaults.systemPrompt),
    quickReplies: Array.isArray(src.quickReplies) ? src.quickReplies.map(String) : defaults.quickReplies
  };
}

function normalizePatientRecord(rawDoc: Record<string, unknown>): PatientRecord {
  const base = stripMongoFields(rawDoc);
  const patId = String(base.id || generateId("pat"));
  const rawNat = typeof base.nationalId === "string" ? toEnglishDigits(base.nationalId).trim() : "";
  const nationalId = rawNat.length > 0 ? rawNat : undefined;

  const rawGender = String(base.gender || "female").toLowerCase();
  const gender: PatientRecord["gender"] =
    rawGender === "male" ? "male" : rawGender === "other" ? "other" : "female";

  const rawMh =
    base.medicalHistory && typeof base.medicalHistory === "object"
      ? (base.medicalHistory as Record<string, unknown>)
      : {};
  const legacyNote = [base.history, base.notes, rawMh.notes].filter((x) => typeof x === "string" && x.trim()).join("\n");

  const medicalHistory: PatientRecord["medicalHistory"] = {
    allergies: String(rawMh.allergies ?? ""),
    medications: String(rawMh.medications ?? ""),
    systemicDiseases: Array.isArray(rawMh.systemicDiseases) ? rawMh.systemicDiseases.map(String) : [],
    smoking: Boolean(rawMh.smoking),
    pregnancy: Boolean(rawMh.pregnancy),
    ...(legacyNote ? { notes: legacyNote } : {})
  };

  const rawChat = Array.isArray(base.chat) ? base.chat : [];
  const chat: PatientRecord["chat"] = rawChat.map((m, idx) => {
    const msg = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
    const senderRaw = String(msg.sender || "clinic").toLowerCase();
    const sender: "patient" | "clinic" = senderRaw === "patient" ? "patient" : "clinic";
    const subjectStr = typeof msg.subject === "string" && msg.subject.trim() ? `${msg.subject.trim()}: ` : "";
    const text = String(msg.text ?? msg.message ?? "");
    const createdAt = msg.createdAt
      ? parseFlexibleDateToIsoTimestamp(msg.createdAt)
      : parseFlexibleDateToIsoTimestamp(msg.date);
    const read = typeof msg.read === "boolean" ? msg.read : msg.status !== "unread";
    return {
      id: String(msg.id || `ch-${idx}-${patId}`),
      sender,
      text: text.startsWith(subjectStr) ? text : `${subjectStr}${text}`,
      createdAt,
      read
    };
  });

  const phoneClean = normalizeIranianPhone(String(base.phone || "")) || String(base.phone || "");

  return {
    id: patId,
    fullName: String(base.fullName || base.name || "بیمار"),
    phone: phoneClean,
    ...(nationalId ? { nationalId } : {}),
    ...(typeof base.email === "string" && base.email.trim() ? { email: base.email.trim().toLowerCase() } : {}),
    ...(typeof base.age === "number" && Number.isFinite(base.age) ? { age: base.age } : {}),
    gender,
    ...(typeof base.bloodType === "string" && base.bloodType.trim() ? { bloodType: base.bloodType.trim() } : {}),
    medicalHistory,
    dentalChart: migrateUniversalToFdi(
      (base.dentalChart && typeof base.dentalChart === "object" ? base.dentalChart : {}) as Record<string, never>
    ),
    treatmentPlan: Array.isArray(base.treatmentPlan)
      ? (base.treatmentPlan as PatientRecord["treatmentPlan"])
      : [],
    visitNotes: Array.isArray(base.visitNotes) ? (base.visitNotes as PatientRecord["visitNotes"]) : [],
    prescriptions: Array.isArray(base.prescriptions)
      ? (base.prescriptions as PatientRecord["prescriptions"])
      : [],
    documents: Array.isArray(base.documents) ? (base.documents as PatientRecord["documents"]) : [],
    chat,
    createdAt: base.createdAt ? parseFlexibleDateToIsoTimestamp(base.createdAt) : undefined,
    updatedAt: base.updatedAt ? parseFlexibleDateToIsoTimestamp(base.updatedAt) : undefined
  };
}

function buildBookingSlotKey(doctorId: string, dateIso: string, timeSlot: string, status: string): string | undefined {
  if (status === "cancelled") return undefined;
  if (!doctorId || !dateIso || !/^\d{2}:\d{2}$/.test(timeSlot)) return undefined;
  return `${doctorId}|${dateIso}|${timeSlot}`;
}

function normalizeBookingRecord(rawDoc: Record<string, unknown>): BookingItem & { slotKey?: string } {
  const base = stripMongoFields(rawDoc);
  const bkId = String(base.id || generateId("bk"));
  const rawCode = String(base.trackingCode || (bkId.toUpperCase().startsWith("DF-") ? bkId : "")).trim().toUpperCase();
  const trackingCode = rawCode || `DF-${crypto.createHash("md5").update(bkId).digest("hex").slice(0, 6).toUpperCase()}`;
  const dateIso = parseFlexibleDateToIso(base.dateIso ?? base.date ?? base.createdAt);
  const timeSlot = String(base.timeSlot || "09:00");
  const doctorId = String(base.doctorId || "any");
  const status = (String(base.status || "pending") as BookingItem["status"]) || "pending";
  const rawNat = typeof base.nationalId === "string" ? toEnglishDigits(base.nationalId).trim() : "";
  const phoneClean = normalizeIranianPhone(String(base.phone || "")) || String(base.phone || "");
  const slotKey = buildBookingSlotKey(doctorId, dateIso, timeSlot, status);

  return {
    id: bkId,
    trackingCode,
    serviceId: String(base.serviceId || "general"),
    doctorId,
    dateIso,
    timeSlot,
    ...(slotKey ? { slotKey } : {}),
    fullName: String(base.fullName || base.name || "مراجع"),
    phone: phoneClean,
    ...(rawNat ? { nationalId: rawNat } : {}),
    ...(typeof base.email === "string" && base.email.trim() ? { email: base.email.trim().toLowerCase() } : {}),
    isFirstVisit: typeof base.isFirstVisit === "boolean" ? base.isFirstVisit : true,
    ...(typeof base.notes === "string" && base.notes.trim() ? { notes: base.notes.trim() } : {}),
    status,
    ...(typeof (base.adminNote ?? base.adminComment) === "string" && String(base.adminNote ?? base.adminComment).trim()
      ? { adminNote: String(base.adminNote ?? base.adminComment).trim() }
      : {}),
    ...(typeof base.patientId === "string" && base.patientId.trim() ? { patientId: base.patientId.trim() } : {}),
    createdAt: parseFlexibleDateToIsoTimestamp(base.createdAt),
    ...(base.updatedAt ? { updatedAt: parseFlexibleDateToIsoTimestamp(base.updatedAt) } : {})
  };
}

function normalizeServiceRecord(rawDoc: Record<string, unknown>, idx = 0): ServiceItem {
  const base = stripMongoFields(rawDoc);
  const id = String(base.id || generateId("srv"));
  const title = String(base.title || "خدمت دندانپزشکی");
  const slug = makeAsciiSlug(base.slug || id, "srv", `${id}-${title}`);
  const shortDescription = String(base.shortDescription || base.description || title);
  const fullDescription = String(base.fullDescription || base.details || base.description || shortDescription);
  return {
    id,
    slug,
    title,
    shortDescription,
    fullDescription,
    iconName: String(base.iconName || "ShieldCheck"),
    coverImage: String(base.coverImage || base.imageUrl || CLINIC_IMAGES.dentalExam),
    priceFrom: parsePriceNumber(base.priceFrom ?? base.priceEst ?? 0),
    ...(base.priceTo !== undefined ? { priceTo: parsePriceNumber(base.priceTo) } : {}),
    durationMinutes: Number(base.durationMinutes) || 30,
    sessionsCount: String(base.sessionsCount || "طبق معاینه"),
    recoveryTime: String(base.recoveryTime || "مطابق دستور پزشک"),
    idealFor: Array.isArray(base.idealFor) ? base.idealFor.map(String) : [],
    steps: Array.isArray(base.steps) ? (base.steps as ServiceItem["steps"]) : [],
    faqs: Array.isArray(base.faqs) ? (base.faqs as ServiceItem["faqs"]) : [],
    active: base.active !== false,
    order: typeof base.order === "number" ? base.order : idx + 1
  };
}

function normalizeDoctorRecord(rawDoc: Record<string, unknown>): DoctorItem {
  const base = stripMongoFields(rawDoc);
  const id = String(base.id || generateId("doc"));
  const fullName = String(base.fullName || base.name || "پزشک کلینیک");
  return {
    id,
    slug: makeAsciiSlug(base.slug || id, "doc", `${id}-${fullName}`),
    fullName,
    specialty: String(base.specialty || "جراح و دندانپزشک"),
    medicalCouncilNumber: String(base.medicalCouncilNumber || ""),
    bio: String(base.bio || ""),
    education: String(base.education || ""),
    experienceYears: Number(base.experienceYears) || 0,
    avatarUrl: String(base.avatarUrl || base.imageUrl || CLINIC_IMAGES.teamAtWork),
    serviceIds: Array.isArray(base.serviceIds) ? base.serviceIds.map(String) : [],
    weeklySchedule: Array.isArray(base.weeklySchedule) ? (base.weeklySchedule as DoctorItem["weeklySchedule"]) : [],
    daysOff: Array.isArray(base.daysOff) ? base.daysOff.map(String) : [],
    active: base.active !== false
  };
}

function normalizeArticleRecord(rawDoc: Record<string, unknown>): ArticleItem {
  const base = stripMongoFields(rawDoc);
  const id = String(base.id || generateId("art"));
  const title = String(base.title || "مقاله علمی");
  return {
    id,
    slug: makeAsciiSlug(base.slug || `art-${id}`, "art", `${id}-${title}`),
    title,
    excerpt: String(base.excerpt || ""),
    content: String(base.content || ""),
    category: String(base.category || "سلامت دهان"),
    tags: Array.isArray(base.tags) ? base.tags.map(String) : [],
    coverImage: String(base.coverImage || base.imageUrl || CLINIC_IMAGES.smileWhite),
    readTimeMinutes: parseReadTimeMinutes(base.readTimeMinutes ?? base.readTime),
    status: (String(base.status || "published") as ArticleItem["status"]) || "published",
    publishedAt: parseFlexibleDateToIsoTimestamp(base.publishedAt ?? base.date ?? base.createdAt),
    authorName: String(base.authorName || "تیم علمی کلینیک"),
    ...(typeof base.seoTitle === "string" && base.seoTitle ? { seoTitle: base.seoTitle } : {}),
    ...(typeof base.seoDescription === "string" && base.seoDescription ? { seoDescription: base.seoDescription } : {}),
    featured: Boolean(base.featured)
  };
}

function normalizeTransactionRecord(rawDoc: Record<string, unknown>): TransactionItem {
  const base = stripMongoFields(rawDoc);
  const id = String(base.id || generateId("tx"));
  return {
    id,
    type: base.type === "expense" ? "expense" : "income",
    amount: Number(base.amount) || 0,
    category: String(base.category || "خدمات درمانی"),
    dateIso: parseFlexibleDateToIso(base.dateIso ?? base.date ?? base.createdAt),
    description: String(base.description || ""),
    paymentMethod: (String(base.paymentMethod || "card") as TransactionItem["paymentMethod"]) || "card",
    ...(base.chequeSayad ? { chequeSayad: String(base.chequeSayad) } : {}),
    ...(base.chequeDueDateIso ? { chequeDueDateIso: String(base.chequeDueDateIso) } : {}),
    ...(base.patientId ? { patientId: String(base.patientId) } : {}),
    ...(base.invoiceId ? { invoiceId: String(base.invoiceId) } : {}),
    createdAt: base.createdAt ? parseFlexibleDateToIsoTimestamp(base.createdAt) : undefined
  };
}

export async function migrateLegacyDataIfPresent(): Promise<void> {
  if (!isDbConnected() || !mongoose.connection.db) return;
  const db = mongoose.connection.db;

  try {
    // 0. Drop obsolete strict index from BookingModel if left over from an earlier deployment
    await BookingModel.collection.dropIndex("doctorId_1_dateIso_1_timeSlot_1").catch(() => {});

    // Clean empty string nationalId values that collide on sparse unique indexes
    await PatientModel.updateMany({ nationalId: "" }, { $unset: { nationalId: 1 } }).catch(() => {});
    await BookingModel.updateMany({ nationalId: "" }, { $unset: { nationalId: 1 } }).catch(() => {});

    // 1. Backfill missing `id` from `_id` on existing normalized collections
    const modelsToBackfill: mongoose.Model<any>[] = [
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
        // collection might not exist yet
      }
    }

    // 2. Migrate legacy `uploaded_images` collection if present
    const collections = await db.listCollections().toArray();
    const uploadedCol = collections.find((c) => /^uploaded_?images?$/i.test(c.name));
    if (uploadedCol) {
      const legacyImages = await db.collection(uploadedCol.name).find({}).toArray();
      for (const rawImg of legacyImages) {
        const fileName = String(rawImg.fileName || rawImg.filename || rawImg.name || rawImg.id || "");
        if (!fileName) continue;
        const exists = await ImageAssetModel.findOne({ fileName }).lean();
        if (!exists && rawImg.data) {
          let buf: Buffer | null = null;
          if (Buffer.isBuffer(rawImg.data)) {
            buf = rawImg.data;
          } else if (rawImg.data?.buffer) {
            buf = Buffer.from(rawImg.data.buffer);
          } else if (typeof rawImg.data === "string") {
            const cleaned = rawImg.data.replace(/^data:[^;]+;base64,/, "");
            buf = Buffer.from(cleaned, "base64");
          }
          if (buf && buf.length > 0) {
            await ImageAssetModel.findOneAndUpdate(
              { fileName },
              {
                $setOnInsert: {
                  fileName,
                  mimeType: String(rawImg.mimeType || rawImg.contentType || "image/png"),
                  data: buf,
                  size: Number(rawImg.size || buf.length)
                }
              },
              { upsert: true }
            ).catch(() => {});
          }
        }
      }
    }

    // 3. Migrate legacy monolithic clinic state (`clinic_state`)
    const legacyCol = collections.find((c) =>
      /^(clinic_?states?|clinicstate|dentflow_?state)$/i.test(c.name)
    );

    if (legacyCol) {
      const legacyDoc = await db.collection(legacyCol.name).findOne({});
      const migrationMarker = await ConfigModel.findOne({ key: "_legacy_v2_migrated" }).lean();
      const firstRunV2 = !migrationMarker;

      if (legacyDoc) {
        console.log(`[DentFlow Migration] Reading legacy clinic state from "${legacyCol.name}" (firstRunV2=${firstRunV2})...`);

        // Admin credentials from legacy clinic_state
        if (legacyDoc.adminCredentials && typeof legacyDoc.adminCredentials === "object") {
          const creds = legacyDoc.adminCredentials as Record<string, unknown>;
          const uname = String(creds.username || "").trim().toLowerCase();
          const pHash = String(creds.passwordHash || "").trim();
          if (uname && pHash) {
            await StaffUserModel.findOneAndUpdate(
              { username: uname },
              {
                $setOnInsert: {
                  id: generateId("staff"),
                  username: uname,
                  passwordHash: pHash,
                  fullName: "مدیر کلینیک",
                  role: "admin",
                  active: true,
                  mustChangePassword: false
                }
              },
              { upsert: true }
            ).catch(() => {});
          }
        }

        if (Array.isArray(legacyDoc.staffUsers)) {
          for (const rawStaff of legacyDoc.staffUsers) {
            const st = rawStaff as Record<string, unknown>;
            const uname = String(st.username || "").trim().toLowerCase();
            if (!uname) continue;
            await StaffUserModel.findOneAndUpdate(
              { username: uname },
              {
                $setOnInsert: {
                  id: String(st.id || generateId("staff")),
                  username: uname,
                  passwordHash: String(st.passwordHash || ""),
                  fullName: String(st.fullName || uname),
                  role: (st.role as StaffUser["role"]) || "admin",
                  doctorId: st.doctorId ? String(st.doctorId) : undefined,
                  active: st.active !== false,
                  mustChangePassword: Boolean(st.mustChangePassword)
                }
              },
              { upsert: true }
            ).catch(() => {});
          }
        }

        if (Array.isArray(legacyDoc.patients) && legacyDoc.patients.length > 0) {
          for (const rawPat of legacyDoc.patients) {
            const normalized = normalizePatientRecord(rawPat as Record<string, unknown>);
            const matchFilter: Record<string, unknown>[] = [{ id: normalized.id }];
            if (normalized.phone) matchFilter.push({ phone: normalized.phone });
            const exists = await PatientModel.findOne({ $or: matchFilter }).lean();
            if (!exists) {
              await PatientModel.create(normalized).catch((err) => {
                console.warn(`[DentFlow Migration] Skipping patient "${normalized.id}":`, (err as Error).message);
              });
            }
          }
        }

        if (Array.isArray(legacyDoc.bookings) && legacyDoc.bookings.length > 0) {
          for (const rawBk of legacyDoc.bookings) {
            const normalized = normalizeBookingRecord(rawBk as Record<string, unknown>);
            const exists = await BookingModel.findOne({
              $or: [{ id: normalized.id }, { trackingCode: normalized.trackingCode }]
            }).lean();
            if (!exists) {
              await BookingModel.create(normalized).catch((err) => {
                console.warn(`[DentFlow Migration] Skipping booking "${normalized.id}":`, (err as Error).message);
              });
            } else if (firstRunV2 && (!exists.dateIso || String(exists.dateIso).startsWith("140"))) {
              await BookingModel.updateOne(
                { id: exists.id },
                {
                  $set: {
                    dateIso: normalized.dateIso,
                    trackingCode: normalized.trackingCode,
                    adminNote: normalized.adminNote ?? exists.adminNote
                  }
                }
              ).catch(() => {});
            }
          }
        }

        if (Array.isArray(legacyDoc.transactions) && legacyDoc.transactions.length > 0) {
          for (const rawTx of legacyDoc.transactions) {
            const normalized = normalizeTransactionRecord(rawTx as Record<string, unknown>);
            const exists = await TransactionModel.findOne({ id: normalized.id }).lean();
            if (!exists) {
              await TransactionModel.create(normalized).catch((err) => {
                console.warn(`[DentFlow Migration] Skipping tx "${normalized.id}":`, (err as Error).message);
              });
            }
          }
        }

        if (Array.isArray(legacyDoc.invoices) && legacyDoc.invoices.length > 0) {
          for (const rawInv of legacyDoc.invoices) {
            const invObj = rawInv as Record<string, unknown>;
            const invId = String(invObj.id || invObj._id || generateId("inv"));
            const exists = await InvoiceModel.findOne({ id: invId }).lean();
            if (!exists) {
              await InvoiceModel.create({ ...invObj, id: invId, patientId: String(invObj.patientId || "") }).catch(
                () => {}
              );
            }
          }
        }

        if (Array.isArray(legacyDoc.messages) && legacyDoc.messages.length > 0) {
          for (const rawMsg of legacyDoc.messages) {
            const msgObj = rawMsg as Record<string, unknown>;
            const msgId = String(msgObj.id || msgObj._id || generateId("msg"));
            const exists = await ContactMessageModel.findOne({ id: msgId }).lean();
            if (!exists) {
              const rawStatus = String(msgObj.status || "unread");
              const status = rawStatus === "replied" ? "read" : rawStatus === "archived" ? "archived" : "unread";
              await ContactMessageModel.create({
                id: msgId,
                name: String(msgObj.name || "کاربر"),
                phone: String(msgObj.phone || ""),
                ...(msgObj.email ? { email: String(msgObj.email) } : {}),
                subject: String(msgObj.subject || "پیام از فرم تماس"),
                message: String(msgObj.message || ""),
                status,
                ...(msgObj.adminReply ? { adminReply: String(msgObj.adminReply) } : {}),
                createdAt: parseFlexibleDateToIsoTimestamp(msgObj.createdAt ?? msgObj.date)
              }).catch(() => {});
            }
          }
        }

        if (Array.isArray(legacyDoc.services) && legacyDoc.services.length > 0) {
          for (let i = 0; i < legacyDoc.services.length; i++) {
            const normalized = normalizeServiceRecord(legacyDoc.services[i] as Record<string, unknown>, i);
            const exists = await ServiceModel.findOne({
              $or: [{ id: normalized.id }, { slug: normalized.slug }]
            }).lean();
            if (!exists) {
              await ServiceModel.create(normalized).catch((err) => {
                console.warn(`[DentFlow Migration] Skipping service "${normalized.id}":`, (err as Error).message);
              });
            }
          }
        }

        if (Array.isArray(legacyDoc.doctors) && legacyDoc.doctors.length > 0) {
          for (const rawDoc of legacyDoc.doctors) {
            const normalized = normalizeDoctorRecord(rawDoc as Record<string, unknown>);
            const exists = await DoctorModel.findOne({
              $or: [{ id: normalized.id }, { slug: normalized.slug }]
            }).lean();
            if (!exists) {
              await DoctorModel.create(normalized).catch(() => {});
            }
          }
        }

        const articlesArray = legacyDoc.articles || legacyDoc.blogPosts;
        if (Array.isArray(articlesArray) && articlesArray.length > 0) {
          for (const rawArt of articlesArray) {
            const normalized = normalizeArticleRecord(rawArt as Record<string, unknown>);
            const exists = await ArticleModel.findOne({
              $or: [{ id: normalized.id }, { title: normalized.title }]
            }).lean();
            if (!exists) {
              await ArticleModel.create(normalized).catch((err) => {
                console.warn(`[DentFlow Migration] Skipping article "${normalized.id}":`, (err as Error).message);
              });
            } else if (firstRunV2) {
              // Fix articles migrated by an earlier deployment that corrupted publishedAt / readTimeMinutes
              await ArticleModel.updateOne(
                { id: exists.id },
                {
                  $set: {
                    publishedAt: normalized.publishedAt,
                    readTimeMinutes: normalized.readTimeMinutes
                  }
                }
              ).catch(() => {});
            }
          }
        }

        if (Array.isArray(legacyDoc.gallery) && legacyDoc.gallery.length > 0) {
          for (const rawGal of legacyDoc.gallery) {
            const gal = rawGal as Record<string, unknown>;
            const galId = String(gal.id || gal._id || generateId("gal"));
            const exists = await GalleryCaseModel.findOne({ id: galId }).lean();
            if (!exists) {
              await GalleryCaseModel.create({
                ...gal,
                id: galId,
                patientConsentConfirmed: Boolean(gal.patientConsentConfirmed ?? true),
                isDemo: Boolean(gal.isDemo ?? false),
                published: Boolean(gal.published ?? true)
              }).catch(() => {});
            }
          }
        }

        if (Array.isArray(legacyDoc.testimonials) && legacyDoc.testimonials.length > 0) {
          for (const rawRev of legacyDoc.testimonials) {
            const rev = rawRev as Record<string, unknown>;
            const revId = String(rev.id || rev._id || generateId("rev"));
            const exists = await TestimonialModel.findOne({ id: revId }).lean();
            if (!exists) {
              const statusRaw = String(rev.status || "approved");
              const status: "pending" | "approved" | "rejected" =
                statusRaw === "pending" || statusRaw === "rejected" ? statusRaw : "approved";
              await TestimonialModel.create({
                id: revId,
                name: String(rev.name || "بیمار"),
                treatment: String(rev.treatment || "درمان دندانپزشکی"),
                rating: Number(rev.rating) || 5,
                comment: String(rev.comment || ""),
                status,
                showOnHome: typeof rev.showOnHome === "boolean" ? rev.showOnHome : status === "approved",
                isDemo: Boolean(rev.isDemo ?? false),
                createdAt: parseFlexibleDateToIsoTimestamp(rev.createdAt ?? rev.date)
              }).catch(() => {});
            }
          }
        }

        if (Array.isArray(legacyDoc.faqs) && legacyDoc.faqs.length > 0) {
          for (let i = 0; i < legacyDoc.faqs.length; i++) {
            const faq = legacyDoc.faqs[i] as Record<string, unknown>;
            const faqId = String(faq.id || faq._id || generateId("faq"));
            const exists = await FaqModel.findOne({ id: faqId }).lean();
            if (!exists) {
              await FaqModel.create({
                id: faqId,
                question: String(faq.question || ""),
                answer: String(faq.answer || ""),
                category: String(faq.category || "عمومی"),
                order: typeof faq.order === "number" ? faq.order : i + 1,
                active: faq.active !== false
              }).catch(() => {});
            }
          }
        }

        const rawSiteCfg = legacyDoc.siteSettings || legacyDoc.clinicConfig;
        if (rawSiteCfg && firstRunV2) {
          const normalizedSite = normalizeSiteSettingsRecord(rawSiteCfg);
          await ConfigModel.updateOne(
            { key: "siteSettings" },
            { $set: { key: "siteSettings", value: normalizedSite } },
            { upsert: true }
          );
        } else if (rawSiteCfg) {
          const normalizedSite = normalizeSiteSettingsRecord(rawSiteCfg);
          await ConfigModel.updateOne(
            { key: "siteSettings" },
            { $setOnInsert: { key: "siteSettings", value: normalizedSite } },
            { upsert: true }
          );
        }

        const rawAiCfg = legacyDoc.aiSettings || legacyDoc.aiConfig;
        if (rawAiCfg && firstRunV2) {
          const normalizedAi = normalizeAiSettingsRecord(rawAiCfg);
          await ConfigModel.updateOne(
            { key: "aiSettings" },
            { $set: { key: "aiSettings", value: normalizedAi } },
            { upsert: true }
          );
        } else if (rawAiCfg) {
          const normalizedAi = normalizeAiSettingsRecord(rawAiCfg);
          await ConfigModel.updateOne(
            { key: "aiSettings" },
            { $setOnInsert: { key: "aiSettings", value: normalizedAi } },
            { upsert: true }
          );
        }

        if (legacyDoc.scheduleSettings) {
          await ConfigModel.updateOne(
            { key: "scheduleSettings" },
            { $setOnInsert: { key: "scheduleSettings", value: legacyDoc.scheduleSettings } },
            { upsert: true }
          );
        }

        if (firstRunV2) {
          await ConfigModel.updateOne(
            { key: "_legacy_v2_migrated" },
            { $set: { key: "_legacy_v2_migrated", value: { migratedAt: new Date().toISOString() } } },
            { upsert: true }
          ).catch(() => {});
        }

        console.log(`[DentFlow Migration] Migration from "${legacyCol.name}" completed successfully.`);
      }
    }
  } catch (err) {
    console.error("[DentFlow Migration] Error checking legacy collections:", err);
  }
}

export async function ensureSeeded(): Promise<void> {
  if (isDbConnected()) {
    if (!globalForStore.__dentflowSeedPromise) {
      globalForStore.__dentflowSeedPromise = (async () => {
        // Run migration on connected database first to preserve all legacy data
        await migrateLegacyDataIfPresent();

        const staffCount = await StaffUserModel.countDocuments();
        if (staffCount === 0) {
          const admin = await createInitialAdminUser();
          await StaffUserModel.create(admin);
        }
      })().catch((err) => {
        globalForStore.__dentflowSeedPromise = undefined;
        throw err;
      });
    }
    await globalForStore.__dentflowSeedPromise;
    return;
  }

  if (!mem.seeded) {
    if (!globalForStore.__dentflowMemSeedPromise) {
      globalForStore.__dentflowMemSeedPromise = (async () => {
        const admin = await createInitialAdminUser();
        if (mem.staffUsers.length === 0) {
          mem.staffUsers = [admin];
        }
        mem.seeded = true;
      })().finally(() => {
        globalForStore.__dentflowMemSeedPromise = undefined;
      });
    }
    await globalForStore.__dentflowMemSeedPromise;
  }
}

// --- Configs ---
export async function getSiteSettings(): Promise<SiteSettings> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ConfigModel.findOne({ key: "siteSettings" }).lean();
    if (doc?.value) return normalizeSiteSettingsRecord(doc.value);
  }
  return mem.siteSettings;
}

export async function saveSiteSettings(value: SiteSettings): Promise<SiteSettings> {
  await ensureSeeded();
  if (isDbConnected()) {
    await ConfigModel.updateOne({ key: "siteSettings" }, { $set: { value } }, { upsert: true });
    return value;
  }
  mem.siteSettings = value;
  return value;
}

export async function getAiSettings(): Promise<AiSettings> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ConfigModel.findOne({ key: "aiSettings" }).lean();
    if (doc?.value) return normalizeAiSettingsRecord(doc.value);
  }
  return mem.aiSettings;
}

export async function saveAiSettings(value: AiSettings): Promise<AiSettings> {
  await ensureSeeded();
  if (isDbConnected()) {
    await ConfigModel.updateOne({ key: "aiSettings" }, { $set: { value } }, { upsert: true });
    return value;
  }
  mem.aiSettings = value;
  return value;
}

export async function getScheduleSettings(): Promise<ScheduleSettings> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ConfigModel.findOne({ key: "scheduleSettings" }).lean();
    if (doc?.value) return { ...DEFAULT_SCHEDULE_SETTINGS, ...(doc.value as Partial<ScheduleSettings>) };
  }
  return mem.scheduleSettings;
}

export async function saveScheduleSettings(value: ScheduleSettings): Promise<ScheduleSettings> {
  await ensureSeeded();
  if (isDbConnected()) {
    await ConfigModel.updateOne({ key: "scheduleSettings" }, { $set: { value } }, { upsert: true });
    return value;
  }
  mem.scheduleSettings = value;
  return value;
}

// --- Staff Users ---
export async function findStaffByUsername(username: string): Promise<StaffUserWithHash | null> {
  await ensureSeeded();
  const normalized = username.trim().toLowerCase();
  if (isDbConnected()) {
    const doc = await StaffUserModel.findOne({ username: normalized }).lean();
    return doc ? (stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as StaffUserWithHash) : null;
  }
  return mem.staffUsers.find((u) => u.username === normalized) ?? null;
}

export async function findStaffById(id: string): Promise<StaffUserWithHash | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await StaffUserModel.findOne({ id }).lean();
    return doc ? (stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as StaffUserWithHash) : null;
  }
  return mem.staffUsers.find((u) => u.id === id) ?? null;
}

export async function listStaffUsers(): Promise<StaffUser[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await StaffUserModel.find({}).select("-passwordHash").sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as StaffUser);
  }
  return mem.staffUsers.map(({ passwordHash: _ignored, ...rest }) => rest);
}

export async function createStaffUser(user: StaffUserWithHash): Promise<StaffUser> {
  await ensureSeeded();
  if (isDbConnected()) {
    await StaffUserModel.create(user);
    const { passwordHash: _ignored, ...safe } = user;
    return safe;
  }
  if (mem.staffUsers.some((u) => u.username === user.username)) {
    throw new AppError(409, "DUPLICATE_USERNAME", "این نام کاربری قبلاً ثبت شده است.");
  }
  mem.staffUsers.push(user);
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

export async function updateStaffUser(
  id: string,
  patch: Partial<StaffUserWithHash>
): Promise<StaffUser | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await StaffUserModel.findOneAndUpdate({ id }, { $set: patch }, { new: true })
      .select("-passwordHash")
      .lean();
    return updated ? (stripMongoFields(updated as unknown as Record<string, unknown>) as unknown as StaffUser) : null;
  }
  const idx = mem.staffUsers.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  mem.staffUsers[idx] = { ...mem.staffUsers[idx], ...patch };
  const { passwordHash: _ignored, ...safe } = mem.staffUsers[idx];
  return safe;
}

export async function deleteStaffUser(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await StaffUserModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.staffUsers.length;
  mem.staffUsers = mem.staffUsers.filter((u) => u.id !== id);
  return mem.staffUsers.length < before;
}

// --- Services ---
export async function listServices(onlyActive = false): Promise<ServiceItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyActive ? { active: { $ne: false } } : {};
    const docs = await ServiceModel.find(filter).sort({ order: 1 }).lean();
    return docs.map((d, i) => normalizeServiceRecord(d as unknown as Record<string, unknown>, i));
  }
  return mem.services
    .filter((s) => !onlyActive || s.active)
    .slice()
    .sort((a, b) => a.order - b.order);
}

export async function getServiceBySlugOrId(slugOrId: string): Promise<ServiceItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ServiceModel.findOne({ $or: [{ slug: slugOrId }, { id: slugOrId }] }).lean();
    return doc ? normalizeServiceRecord(doc as unknown as Record<string, unknown>) : null;
  }
  return mem.services.find((s) => s.slug === slugOrId || s.id === slugOrId) ?? null;
}

export async function upsertService(id: string | null, data: Omit<ServiceItem, "id">): Promise<ServiceItem> {
  await ensureSeeded();
  const targetId = id || generateId("srv");
  const item: ServiceItem = { id: targetId, ...data };
  if (isDbConnected()) {
    await ServiceModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.services.findIndex((s) => s.id === targetId);
  if (idx >= 0) mem.services[idx] = item;
  else mem.services.push(item);
  return item;
}

export async function deleteService(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await ServiceModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.services.length;
  mem.services = mem.services.filter((s) => s.id !== id);
  return mem.services.length < before;
}

export async function reorderServices(orderedIds: string[]): Promise<void> {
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

// --- Doctors ---
export async function listDoctors(onlyActive = false): Promise<DoctorItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyActive ? { active: { $ne: false } } : {};
    const docs = await DoctorModel.find(filter).lean();
    return docs.map((d) => normalizeDoctorRecord(d as unknown as Record<string, unknown>));
  }
  return mem.doctors.filter((d) => !onlyActive || d.active);
}

export async function getDoctorBySlugOrId(slugOrId: string): Promise<DoctorItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await DoctorModel.findOne({ $or: [{ slug: slugOrId }, { id: slugOrId }] }).lean();
    return doc ? normalizeDoctorRecord(doc as unknown as Record<string, unknown>) : null;
  }
  return mem.doctors.find((d) => d.slug === slugOrId || d.id === slugOrId) ?? null;
}

export async function upsertDoctor(id: string | null, data: Omit<DoctorItem, "id">): Promise<DoctorItem> {
  await ensureSeeded();
  const targetId = id || generateId("doc");
  const item: DoctorItem = { id: targetId, ...data };
  if (isDbConnected()) {
    await DoctorModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.doctors.findIndex((d) => d.id === targetId);
  if (idx >= 0) mem.doctors[idx] = item;
  else mem.doctors.push(item);
  return item;
}

export async function deleteDoctor(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await DoctorModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.doctors.length;
  mem.doctors = mem.doctors.filter((d) => d.id !== id);
  return mem.doctors.length < before;
}

// --- Bookings ---
export async function listBookings(): Promise<BookingItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await BookingModel.find({}).sort({ dateIso: -1, timeSlot: 1 }).lean();
    return docs.map((d) => normalizeBookingRecord(d as unknown as Record<string, unknown>));
  }
  return mem.bookings.slice().sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

export async function listBookingsForDay(dateIso: string): Promise<BookingItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await BookingModel.find({ dateIso }).lean();
    return docs.map((d) => normalizeBookingRecord(d as unknown as Record<string, unknown>));
  }
  return mem.bookings.filter((b) => b.dateIso === dateIso);
}

export async function findBookingByTrackingAndPhone(trackingCode: string, phone: string): Promise<BookingItem | null> {
  await ensureSeeded();
  const normalizedCode = trackingCode.trim().toUpperCase();
  if (isDbConnected()) {
    const doc = await BookingModel.findOne({ trackingCode: normalizedCode, phone }).lean();
    return doc ? normalizeBookingRecord(doc as unknown as Record<string, unknown>) : null;
  }
  return mem.bookings.find((b) => b.trackingCode === normalizedCode && b.phone === phone) ?? null;
}

export async function findBookingById(id: string): Promise<BookingItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await BookingModel.findOne({ id }).lean();
    return doc ? normalizeBookingRecord(doc as unknown as Record<string, unknown>) : null;
  }
  return mem.bookings.find((b) => b.id === id) ?? null;
}

export async function createBookingAtomic(
  input: Omit<BookingItem, "id" | "trackingCode" | "createdAt">
): Promise<BookingItem> {
  await ensureSeeded();

  const trackingCode = `DF-${Math.floor(100000 + Math.random() * 900000)}`;
  const cleanNat = typeof input.nationalId === "string" && input.nationalId.trim() ? input.nationalId.trim() : undefined;
  const slotKey = buildBookingSlotKey(input.doctorId, input.dateIso, input.timeSlot, input.status);
  const item: BookingItem & { slotKey?: string } = {
    ...input,
    ...(cleanNat ? { nationalId: cleanNat } : { nationalId: undefined }),
    ...(slotKey ? { slotKey } : {}),
    id: generateId("bk"),
    trackingCode,
    createdAt: new Date().toISOString()
  };

  if (isDbConnected()) {
    try {
      await BookingModel.create(item);
      return item;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new AppError(409, "SLOT_TAKEN", "این ساعت به تازگی توسط بیمار دیگری رزرو شده است. لطفاً زمان دیگری انتخاب کنید.");
      }
      throw err;
    }
  }

  const conflict = mem.bookings.some(
    (b) =>
      b.doctorId === item.doctorId &&
      b.dateIso === item.dateIso &&
      b.timeSlot === item.timeSlot &&
      b.status !== "cancelled"
  );
  if (conflict) {
    throw new AppError(409, "SLOT_TAKEN", "این ساعت به تازگی توسط بیمار دیگری رزرو شده است. لطفاً زمان دیگری انتخاب کنید.");
  }

  mem.bookings.unshift(item);
  return item;
}

export async function updateBooking(id: string, patch: Partial<BookingItem>): Promise<BookingItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const existing = await BookingModel.findOne({ id }).lean();
    if (!existing) return null;
    const nextDoctor = patch.doctorId ?? existing.doctorId;
    const nextDate = patch.dateIso ?? existing.dateIso;
    const nextSlot = patch.timeSlot ?? existing.timeSlot;
    const nextStatus = patch.status ?? existing.status;
    const nextSlotKey = buildBookingSlotKey(nextDoctor, nextDate, nextSlot, nextStatus);

    const updateOps: Record<string, unknown> = { $set: { ...patch } };
    if (nextSlotKey) {
      (updateOps.$set as Record<string, unknown>).slotKey = nextSlotKey;
    } else {
      updateOps.$unset = { slotKey: 1 };
    }

    try {
      const updated = await BookingModel.findOneAndUpdate({ id }, updateOps, { new: true }).lean();
      return updated ? normalizeBookingRecord(updated as unknown as Record<string, unknown>) : null;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new AppError(409, "SLOT_TAKEN", "ساعت انتخاب‌شده قبلاً رزرو شده است.");
      }
      throw err;
    }
  }

  const idx = mem.bookings.findIndex((b) => b.id === id);
  if (idx === -1) return null;
  const candidate = { ...mem.bookings[idx], ...patch };
  if (candidate.status !== "cancelled") {
    const conflict = mem.bookings.some(
      (b) =>
        b.id !== id &&
        b.doctorId === candidate.doctorId &&
        b.dateIso === candidate.dateIso &&
        b.timeSlot === candidate.timeSlot &&
        b.status !== "cancelled"
    );
    if (conflict) {
      throw new AppError(409, "SLOT_TAKEN", "ساعت انتخاب‌شده قبلاً رزرو شده است.");
    }
  }
  mem.bookings[idx] = candidate;
  return candidate;
}

export async function deleteBooking(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await BookingModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.bookings.length;
  mem.bookings = mem.bookings.filter((b) => b.id !== id);
  return mem.bookings.length < before;
}

// --- Patients ---
export async function listPatients(): Promise<PatientRecord[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await PatientModel.find({}).sort({ createdAt: -1 }).lean();
    return docs.map((d) => normalizePatientRecord(d as unknown as Record<string, unknown>));
  }
  return mem.patients.map((p) => normalizePatientRecord(p as unknown as Record<string, unknown>));
}

export async function findPatientById(id: string): Promise<PatientRecord | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await PatientModel.findOne({ id }).lean();
    return doc ? normalizePatientRecord(doc as unknown as Record<string, unknown>) : null;
  }
  const found = mem.patients.find((p) => p.id === id);
  return found ? normalizePatientRecord(found as unknown as Record<string, unknown>) : null;
}

export async function findPatientByIdentifier(identifier: string): Promise<PatientRecord | null> {
  await ensureSeeded();
  const clean = identifier.trim();
  if (isDbConnected()) {
    const doc = await PatientModel.findOne({ $or: [{ nationalId: clean }, { phone: clean }] }).lean();
    return doc ? normalizePatientRecord(doc as unknown as Record<string, unknown>) : null;
  }
  const found = mem.patients.find((p) => p.nationalId === clean || p.phone === clean);
  return found ? normalizePatientRecord(found as unknown as Record<string, unknown>) : null;
}

export async function createPatient(data: Omit<PatientRecord, "id" | "dentalChart" | "treatmentPlan" | "visitNotes" | "prescriptions" | "documents" | "chat">): Promise<PatientRecord> {
  await ensureSeeded();
  const cleanNat = typeof data.nationalId === "string" && data.nationalId.trim() ? data.nationalId.trim() : undefined;
  const patient: PatientRecord = {
    ...data,
    nationalId: cleanNat,
    id: generateId("pat"),
    dentalChart: {},
    treatmentPlan: [],
    visitNotes: [],
    prescriptions: [],
    documents: [],
    chat: [],
    createdAt: new Date().toISOString()
  };

  if (isDbConnected()) {
    try {
      await PatientModel.create(patient);
      return patient;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new AppError(409, "DUPLICATE_NATIONAL_ID", "بیماری با این کد ملی یا شناسه قبلاً ثبت شده است.");
      }
      throw err;
    }
  }
  if (patient.nationalId && mem.patients.some((p) => p.nationalId === patient.nationalId)) {
    throw new AppError(409, "DUPLICATE_NATIONAL_ID", "بیماری با این کد ملی قبلاً ثبت شده است.");
  }
  mem.patients.unshift(patient);
  return patient;
}

export async function updatePatient(id: string, patch: Partial<PatientRecord>): Promise<PatientRecord | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const setPatch: Record<string, unknown> = { ...patch };
    const unsetPatch: Record<string, 1> = {};
    if ("nationalId" in setPatch) {
      const cleanNat = typeof setPatch.nationalId === "string" ? setPatch.nationalId.trim() : "";
      if (!cleanNat) {
        delete setPatch.nationalId;
        unsetPatch.nationalId = 1;
      } else {
        setPatch.nationalId = cleanNat;
      }
    }
    const updateQuery: Record<string, unknown> = { $set: setPatch };
    if (Object.keys(unsetPatch).length > 0) updateQuery.$unset = unsetPatch;

    const updated = await PatientModel.findOneAndUpdate({ id }, updateQuery, { new: true }).lean();
    return updated ? normalizePatientRecord(updated as unknown as Record<string, unknown>) : null;
  }
  const idx = mem.patients.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  mem.patients[idx] = { ...mem.patients[idx], ...patch, updatedAt: new Date().toISOString() };
  return normalizePatientRecord(mem.patients[idx] as unknown as Record<string, unknown>);
}

export async function deletePatient(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await PatientModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.patients.length;
  mem.patients = mem.patients.filter((p) => p.id !== id);
  return mem.patients.length < before;
}

// --- OTP ---
export async function getOtpRecord(identifier: string): Promise<OtpMemoryRecord | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await OtpTokenModel.findOne({ identifier }).lean();
    return doc ? (stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as OtpMemoryRecord) : null;
  }
  return mem.otps.get(identifier) ?? null;
}

export async function saveOtpRecord(record: OtpMemoryRecord): Promise<void> {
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

export async function incrementOtpAttempts(identifier: string): Promise<void> {
  await ensureSeeded();
  if (isDbConnected()) {
    await OtpTokenModel.updateOne({ identifier }, { $inc: { attempts: 1 } });
    return;
  }
  const existing = mem.otps.get(identifier);
  if (existing) existing.attempts += 1;
}

export async function deleteOtpRecord(identifier: string): Promise<void> {
  await ensureSeeded();
  if (isDbConnected()) {
    await OtpTokenModel.deleteOne({ identifier });
    return;
  }
  mem.otps.delete(identifier);
}

// --- Transactions & Invoices ---
export async function listTransactions(): Promise<TransactionItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await TransactionModel.find({}).sort({ dateIso: -1, createdAt: -1 }).lean();
    return docs.map((d) => normalizeTransactionRecord(d as unknown as Record<string, unknown>));
  }
  return mem.transactions.slice().sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

export async function createTransaction(data: Omit<TransactionItem, "id">): Promise<TransactionItem> {
  await ensureSeeded();
  const item: TransactionItem = { id: generateId("tx"), ...data, createdAt: new Date().toISOString() };
  if (isDbConnected()) {
    await TransactionModel.create(item);
    return item;
  }
  mem.transactions.unshift(item);
  return item;
}

export async function deleteTransaction(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await TransactionModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.transactions.length;
  mem.transactions = mem.transactions.filter((t) => t.id !== id);
  return mem.transactions.length < before;
}

export async function listInvoices(patientId?: string): Promise<InvoiceItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = patientId ? { patientId } : {};
    const docs = await InvoiceModel.find(filter).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as InvoiceItem);
  }
  return mem.invoices.filter((i) => !patientId || i.patientId === patientId);
}

export async function createInvoice(data: Omit<InvoiceItem, "id" | "createdAt">): Promise<InvoiceItem> {
  await ensureSeeded();
  const item: InvoiceItem = { id: generateId("inv"), ...data, createdAt: new Date().toISOString() };
  if (isDbConnected()) {
    await InvoiceModel.create(item);
    return item;
  }
  mem.invoices.unshift(item);
  return item;
}

export async function updateInvoice(id: string, patch: Partial<InvoiceItem>): Promise<InvoiceItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await InvoiceModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? (stripMongoFields(updated as unknown as Record<string, unknown>) as unknown as InvoiceItem) : null;
  }
  const idx = mem.invoices.findIndex((i) => i.id === id);
  if (idx === -1) return null;
  mem.invoices[idx] = { ...mem.invoices[idx], ...patch };
  return mem.invoices[idx];
}

// --- Articles ---
export async function listArticles(onlyPublished = false): Promise<ArticleItem[]> {
  await ensureSeeded();
  const nowIso = new Date().toISOString();
  if (isDbConnected()) {
    const docs = await ArticleModel.find({}).sort({ publishedAt: -1 }).lean();
    const mapped = docs.map((d) => normalizeArticleRecord(d as unknown as Record<string, unknown>));
    if (!onlyPublished) return mapped;
    return mapped.filter((a) => a.status === "published" || (a.status === "scheduled" && a.publishedAt <= nowIso));
  }
  const list = mem.articles.slice().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (!onlyPublished) return list;
  return list.filter((a) => a.status === "published" || (a.status === "scheduled" && a.publishedAt <= nowIso));
}

export async function getArticleBySlugOrId(slugOrId: string, onlyPublished = false): Promise<ArticleItem | null> {
  const articles = await listArticles(onlyPublished);
  return articles.find((a) => a.slug === slugOrId || a.id === slugOrId) ?? null;
}

export async function upsertArticle(id: string | null, data: Omit<ArticleItem, "id">): Promise<ArticleItem> {
  await ensureSeeded();
  const targetId = id || generateId("art");
  const item: ArticleItem = { id: targetId, ...data };
  if (isDbConnected()) {
    await ArticleModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.articles.findIndex((a) => a.id === targetId);
  if (idx >= 0) mem.articles[idx] = item;
  else mem.articles.unshift(item);
  return item;
}

export async function deleteArticle(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await ArticleModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.articles.length;
  mem.articles = mem.articles.filter((a) => a.id !== id);
  return mem.articles.length < before;
}

// --- Gallery ---
export async function listGalleryCases(onlyPublished = false): Promise<GalleryCase[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyPublished ? { published: true, patientConsentConfirmed: true } : {};
    const docs = await GalleryCaseModel.find(filter).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as GalleryCase);
  }
  return mem.gallery.filter((g) => !onlyPublished || (g.published && g.patientConsentConfirmed));
}

export async function upsertGalleryCase(id: string | null, data: Omit<GalleryCase, "id">): Promise<GalleryCase> {
  await ensureSeeded();
  const targetId = id || generateId("gal");
  const item: GalleryCase = { id: targetId, ...data };
  if (isDbConnected()) {
    await GalleryCaseModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.gallery.findIndex((g) => g.id === targetId);
  if (idx >= 0) mem.gallery[idx] = item;
  else mem.gallery.unshift(item);
  return item;
}

export async function deleteGalleryCase(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await GalleryCaseModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.gallery.length;
  mem.gallery = mem.gallery.filter((g) => g.id !== id);
  return mem.gallery.length < before;
}

// --- Testimonials ---
export async function listTestimonials(onlyApproved = false): Promise<TestimonialItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter: { status?: "approved" } = onlyApproved ? { status: "approved" } : {};
    const docs = await TestimonialModel.find(filter).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as TestimonialItem);
  }
  return mem.testimonials.filter((t) => !onlyApproved || t.status === "approved");
}

export async function createTestimonial(data: Omit<TestimonialItem, "id" | "createdAt">): Promise<TestimonialItem> {
  await ensureSeeded();
  const item: TestimonialItem = { id: generateId("rev"), ...data, createdAt: new Date().toISOString() };
  if (isDbConnected()) {
    await TestimonialModel.create(item);
    return item;
  }
  mem.testimonials.unshift(item);
  return item;
}

export async function updateTestimonial(id: string, patch: Partial<TestimonialItem>): Promise<TestimonialItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await TestimonialModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? (stripMongoFields(updated as unknown as Record<string, unknown>) as unknown as TestimonialItem) : null;
  }
  const idx = mem.testimonials.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  mem.testimonials[idx] = { ...mem.testimonials[idx], ...patch };
  return mem.testimonials[idx];
}

export async function deleteTestimonial(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await TestimonialModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.testimonials.length;
  mem.testimonials = mem.testimonials.filter((t) => t.id !== id);
  return mem.testimonials.length < before;
}

// --- FAQs ---
export async function listFaqs(onlyActive = false): Promise<FaqItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const filter = onlyActive ? { active: true } : {};
    const docs = await FaqModel.find(filter).sort({ order: 1 }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as FaqItem);
  }
  return mem.faqs
    .filter((f) => !onlyActive || f.active)
    .slice()
    .sort((a, b) => a.order - b.order);
}

export async function upsertFaq(id: string | null, data: Omit<FaqItem, "id">): Promise<FaqItem> {
  await ensureSeeded();
  const targetId = id || generateId("faq");
  const item: FaqItem = { id: targetId, ...data };
  if (isDbConnected()) {
    await FaqModel.findOneAndUpdate({ id: targetId }, { $set: item }, { upsert: true, new: true });
    return item;
  }
  const idx = mem.faqs.findIndex((f) => f.id === targetId);
  if (idx >= 0) mem.faqs[idx] = item;
  else mem.faqs.push(item);
  return item;
}

export async function deleteFaq(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await FaqModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.faqs.length;
  mem.faqs = mem.faqs.filter((f) => f.id !== id);
  return mem.faqs.length < before;
}

// --- Contact Messages ---
export async function listMessages(): Promise<ContactMessageItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await ContactMessageModel.find({}).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as ContactMessageItem);
  }
  return mem.messages.slice();
}

export async function createContactMessage(
  data: Omit<ContactMessageItem, "id" | "status" | "createdAt">
): Promise<ContactMessageItem> {
  await ensureSeeded();
  const item: ContactMessageItem = {
    id: generateId("msg"),
    ...data,
    status: "unread",
    createdAt: new Date().toISOString()
  };
  if (isDbConnected()) {
    await ContactMessageModel.create(item);
    return item;
  }
  mem.messages.unshift(item);
  return item;
}

export async function updateContactMessage(
  id: string,
  patch: Partial<ContactMessageItem>
): Promise<ContactMessageItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const updated = await ContactMessageModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? (stripMongoFields(updated as unknown as Record<string, unknown>) as unknown as ContactMessageItem) : null;
  }
  const idx = mem.messages.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  mem.messages[idx] = { ...mem.messages[idx], ...patch };
  return mem.messages[idx];
}

export async function deleteContactMessage(id: string): Promise<boolean> {
  await ensureSeeded();
  if (isDbConnected()) {
    const res = await ContactMessageModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const before = mem.messages.length;
  mem.messages = mem.messages.filter((m) => m.id !== id);
  return mem.messages.length < before;
}

// --- Images ---
export async function saveImageAsset(record: ImageMemoryRecord): Promise<void> {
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

export async function getImageAsset(fileName: string): Promise<ImageMemoryRecord | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ImageAssetModel.findOne({ fileName }).lean();
    if (doc) {
      const rawData = doc.data as unknown as Buffer | { buffer: Buffer };
      const buf = Buffer.isBuffer(rawData) ? rawData : Buffer.from(rawData.buffer);
      return {
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        data: buf,
        size: doc.size
      };
    }
    if (mongoose.connection.db) {
      const legacyDoc = await mongoose.connection.db
        .collection("uploaded_images")
        .findOne({ $or: [{ fileName }, { filename: fileName }, { name: fileName }, { id: fileName }] })
        .catch(() => null);
      if (legacyDoc && legacyDoc.data) {
        const buf = Buffer.isBuffer(legacyDoc.data)
          ? legacyDoc.data
          : legacyDoc.data?.buffer
            ? Buffer.from(legacyDoc.data.buffer)
            : typeof legacyDoc.data === "string"
              ? Buffer.from(legacyDoc.data.replace(/^data:[^;]+;base64,/, ""), "base64")
              : null;
        if (buf && buf.length > 0) {
          return {
            fileName,
            mimeType: String(legacyDoc.mimeType || legacyDoc.contentType || "image/png"),
            data: buf,
            size: Number(legacyDoc.size || buf.length)
          };
        }
      }
    }
    return null;
  }
  return mem.images.get(fileName) ?? null;
}

// --- Activity Log ---
export async function logActivity(entry: Omit<ActivityLogItem, "id" | "createdAt">): Promise<void> {
  const item: ActivityLogItem = {
    id: generateId("act"),
    ...entry,
    createdAt: new Date().toISOString()
  };
  if (isDbConnected()) {
    await ActivityLogModel.create(item).catch(() => {});
    return;
  }
  mem.activityLogs.unshift(item);
  if (mem.activityLogs.length > 500) {
    mem.activityLogs.length = 500;
  }
}

export async function listActivityLogs(limit = 100): Promise<ActivityLogItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await ActivityLogModel.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as ActivityLogItem);
  }
  return mem.activityLogs.slice(0, limit);
}

// --- Backup Export & Import ---
export async function exportFullBackup(): Promise<BackupPayload> {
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
    exportedAt: new Date().toISOString(),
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

export async function importFullBackup(payload: BackupPayload): Promise<void> {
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

export interface DatabaseCounts {
  patients: number;
  bookings: number;
  transactions: number;
  invoices: number;
  services: number;
  doctors: number;
  articles: number;
  gallery: number;
  testimonials: number;
  faqs: number;
  messages: number;
}

export async function getDatabaseCounts(): Promise<DatabaseCounts> {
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
