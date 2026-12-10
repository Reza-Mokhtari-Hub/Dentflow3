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
import {
  createInitialAdminUser,
  createSeedBookings,
  DEFAULT_AI_SETTINGS,
  DEFAULT_SCHEDULE_SETTINGS,
  DEFAULT_SITE_SETTINGS,
  SEED_ARTICLES,
  SEED_DOCTORS,
  SEED_FAQS,
  SEED_GALLERY,
  SEED_INVOICES,
  SEED_PATIENTS,
  SEED_SERVICES,
  SEED_TESTIMONIALS,
  SEED_TRANSACTIONS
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

export async function migrateLegacyDataIfPresent(): Promise<void> {
  if (!isDbConnected() || !mongoose.connection.db) return;
  const db = mongoose.connection.db;

  try {
    // 1. Backfill missing `id` from `_id` on existing collections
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

    // 2. Check for legacy monolithic clinic state collections
    const collections = await db.listCollections().toArray();
    const legacyCol = collections.find((c) =>
      /^(clinic_?states?|clinicstate|dentflow_?state)$/i.test(c.name)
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

        if (Array.isArray(legacyDoc.services) && legacyDoc.services.length > 0) {
          for (const srv of legacyDoc.services) {
            const srvId = String(srv.id || srv._id || generateId("srv"));
            const exists = await ServiceModel.findOne({ $or: [{ id: srvId }, { slug: srv.slug }] });
            if (!exists) {
              await ServiceModel.create({ ...srv, id: srvId });
            }
          }
        }

        if (Array.isArray(legacyDoc.doctors) && legacyDoc.doctors.length > 0) {
          for (const doc of legacyDoc.doctors) {
            const docId = String(doc.id || doc._id || generateId("doc"));
            const exists = await DoctorModel.findOne({ $or: [{ id: docId }, { slug: doc.slug }] });
            if (!exists) {
              await DoctorModel.create({ ...doc, id: docId });
            }
          }
        }

        const articlesArray = legacyDoc.articles || legacyDoc.blogPosts;
        if (Array.isArray(articlesArray) && articlesArray.length > 0) {
          for (const art of articlesArray) {
            const artId = String(art.id || art._id || generateId("art"));
            const artTitle = art.title || "";
            const exists = await ArticleModel.findOne({ $or: [{ id: artId }, { title: artTitle }] });
            if (!exists) {
              await ArticleModel.create({
                id: artId,
                slug: art.slug || `article-${artId}`,
                title: artTitle,
                excerpt: art.excerpt || "",
                category: art.category || "عمومی",
                tags: art.tags || [],
                coverImage: art.imageUrl || art.coverImage || "/images/blog-implant.svg",
                readTimeMinutes: typeof art.readTime === "string" ? parseInt(art.readTime) || 5 : (art.readTimeMinutes || 5),
                status: "published",
                publishedAt: art.date ? new Date().toISOString() : (art.publishedAt || new Date().toISOString()),
                authorName: art.authorName || "دکتر مختاری",
                content: art.content || ""
              });
            }
          }
        }

        if (Array.isArray(legacyDoc.gallery) && legacyDoc.gallery.length > 0) {
          for (const gal of legacyDoc.gallery) {
            const galId = String(gal.id || gal._id || generateId("gal"));
            const exists = await GalleryCaseModel.findOne({ id: galId });
            if (!exists) {
              await GalleryCaseModel.create({ ...gal, id: galId });
            }
          }
        }

        if (Array.isArray(legacyDoc.testimonials) && legacyDoc.testimonials.length > 0) {
          for (const rev of legacyDoc.testimonials) {
            const revId = String(rev.id || rev._id || generateId("rev"));
            const exists = await TestimonialModel.findOne({ id: revId });
            if (!exists) {
              await TestimonialModel.create({ ...rev, id: revId });
            }
          }
        }

        if (Array.isArray(legacyDoc.faqs) && legacyDoc.faqs.length > 0) {
          for (const faq of legacyDoc.faqs) {
            const faqId = String(faq.id || faq._id || generateId("faq"));
            const exists = await FaqModel.findOne({ id: faqId });
            if (!exists) {
              await FaqModel.create({ ...faq, id: faqId });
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

        if (legacyDoc.aiSettings) {
          await ConfigModel.updateOne(
            { key: "aiSettings" },
            { $setOnInsert: { key: "aiSettings", value: legacyDoc.aiSettings } },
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
        // Run migration on connected database first to preserve any legacy data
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
    const admin = await createInitialAdminUser();
    mem.staffUsers = [admin];
    mem.seeded = true;
  }
}

// --- Configs ---
export async function getSiteSettings(): Promise<SiteSettings> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await ConfigModel.findOne({ key: "siteSettings" }).lean();
    if (doc?.value) return doc.value as SiteSettings;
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
    if (doc?.value) return doc.value as AiSettings;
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
    if (doc?.value) return doc.value as ScheduleSettings;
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
    const filter = onlyActive ? { active: true } : {};
    const docs = await ServiceModel.find(filter).sort({ order: 1 }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as ServiceItem);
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
    return doc ? (stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as ServiceItem) : null;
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
    const filter = onlyActive ? { active: true } : {};
    const docs = await DoctorModel.find(filter).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as DoctorItem);
  }
  return mem.doctors.filter((d) => !onlyActive || d.active);
}

export async function getDoctorBySlugOrId(slugOrId: string): Promise<DoctorItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await DoctorModel.findOne({ $or: [{ slug: slugOrId }, { id: slugOrId }] }).lean();
    return doc ? (stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as DoctorItem) : null;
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
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as BookingItem);
  }
  return mem.bookings.slice().sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

export async function listBookingsForDay(dateIso: string): Promise<BookingItem[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await BookingModel.find({ dateIso }).lean();
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as BookingItem);
  }
  return mem.bookings.filter((b) => b.dateIso === dateIso);
}

export async function findBookingByTrackingAndPhone(trackingCode: string, phone: string): Promise<BookingItem | null> {
  await ensureSeeded();
  const normalizedCode = trackingCode.trim().toUpperCase();
  if (isDbConnected()) {
    const doc = await BookingModel.findOne({ trackingCode: normalizedCode, phone }).lean();
    return doc ? (stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as BookingItem) : null;
  }
  return mem.bookings.find((b) => b.trackingCode === normalizedCode && b.phone === phone) ?? null;
}

export async function findBookingById(id: string): Promise<BookingItem | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await BookingModel.findOne({ id }).lean();
    return doc ? (stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as BookingItem) : null;
  }
  return mem.bookings.find((b) => b.id === id) ?? null;
}

export async function createBookingAtomic(
  input: Omit<BookingItem, "id" | "trackingCode" | "createdAt">
): Promise<BookingItem> {
  await ensureSeeded();

  const trackingCode = `DF-${Math.floor(100000 + Math.random() * 900000)}`;
  const item: BookingItem = {
    ...input,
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
    try {
      const updated = await BookingModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
      return updated ? (stripMongoFields(updated as unknown as Record<string, unknown>) as unknown as BookingItem) : null;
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
function normalizePatientChart(patient: PatientRecord): PatientRecord {
  return {
    ...patient,
    dentalChart: migrateUniversalToFdi(patient.dentalChart as unknown as Record<string, never>)
  };
}

export async function listPatients(): Promise<PatientRecord[]> {
  await ensureSeeded();
  if (isDbConnected()) {
    const docs = await PatientModel.find({}).sort({ createdAt: -1 }).lean();
    return docs.map((d) => normalizePatientChart(stripMongoFields(d as unknown as Record<string, unknown>) as unknown as PatientRecord));
  }
  return mem.patients.map(normalizePatientChart);
}

export async function findPatientById(id: string): Promise<PatientRecord | null> {
  await ensureSeeded();
  if (isDbConnected()) {
    const doc = await PatientModel.findOne({ id }).lean();
    return doc ? normalizePatientChart(stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as PatientRecord) : null;
  }
  const found = mem.patients.find((p) => p.id === id);
  return found ? normalizePatientChart(found) : null;
}

export async function findPatientByIdentifier(identifier: string): Promise<PatientRecord | null> {
  await ensureSeeded();
  const clean = identifier.trim();
  if (isDbConnected()) {
    const doc = await PatientModel.findOne({ $or: [{ nationalId: clean }, { phone: clean }] }).lean();
    return doc ? normalizePatientChart(stripMongoFields(doc as unknown as Record<string, unknown>) as unknown as PatientRecord) : null;
  }
  const found = mem.patients.find((p) => p.nationalId === clean || p.phone === clean);
  return found ? normalizePatientChart(found) : null;
}

export async function createPatient(data: Omit<PatientRecord, "id" | "dentalChart" | "treatmentPlan" | "visitNotes" | "prescriptions" | "documents" | "chat">): Promise<PatientRecord> {
  await ensureSeeded();
  const patient: PatientRecord = {
    ...data,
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
    await PatientModel.create(patient);
    return patient;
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
    const updated = await PatientModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
    return updated ? normalizePatientChart(stripMongoFields(updated as unknown as Record<string, unknown>) as unknown as PatientRecord) : null;
  }
  const idx = mem.patients.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  mem.patients[idx] = { ...mem.patients[idx], ...patch, updatedAt: new Date().toISOString() };
  return normalizePatientChart(mem.patients[idx]);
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
    return docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as TransactionItem);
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
    const mapped = docs.map((d) => stripMongoFields(d as unknown as Record<string, unknown>) as unknown as ArticleItem);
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
    if (!doc) return null;
    const rawData = doc.data as unknown as Buffer | { buffer: Buffer };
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
