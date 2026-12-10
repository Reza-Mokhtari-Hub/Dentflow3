import mongoose from "mongoose";
import {
  BlogPost,
  Booking,
  CashRegisterClosing,
  ClinicBranch,
  ClinicTask,
  CmsPage,
  Config,
  ConsentDocument,
  ConsentTemplate,
  DoctorProfile,
  EquipmentAsset,
  InventoryItem,
  InventoryLedger,
  Invoice,
  LabCase,
  Message,
  Patient,
  PeriodontalRecordModel,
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
} from "./models";
import {
  createInitialMemoryStore,
  defaultAiConfig,
  defaultBlogPosts,
  defaultBookings,
  defaultBranches,
  defaultCashClosings,
  defaultClinicConfig,
  defaultCmsPages,
  defaultConsentDocuments,
  defaultConsentTemplates,
  defaultDoctors,
  defaultEquipmentAssets,
  defaultIntegrationsConfig,
  defaultInventoryItems,
  defaultInventoryLedger,
  defaultInvoices,
  defaultLabCases,
  defaultMessages,
  defaultPatients,
  defaultPeriodontalRecords,
  defaultPurchaseOrders,
  defaultRooms,
  defaultSchedules,
  defaultServices,
  defaultStaffNotifications,
  defaultSterilizationCycles,
  defaultSuppliers,
  defaultTasks,
  defaultTestimonials,
  defaultTransactions,
  defaultTreatmentPlans,
  defaultWaitingList,
} from "./seed";
import type { MemoryStoreState } from "./types";

mongoose.set("bufferCommands", false);

export class DatabaseUnavailableError extends Error {
  statusCode = 503;
  constructor(message = "پایگاه داده در حال حاضر در دسترس نیست. لطفاً مجدداً تلاش کنید.") {
    super(message);
    this.name = "DatabaseUnavailableError";
  }
}

const globalForStore = globalThis as typeof globalThis & {
  __dentflowMemoryStore?: MemoryStoreState;
  __dentflowMongoPromise?: Promise<typeof mongoose> | null;
  __dentflowSeeded?: boolean;
};

export function getMemoryStore(): MemoryStoreState {
  if (!globalForStore.__dentflowMemoryStore) {
    globalForStore.__dentflowMemoryStore = createInitialMemoryStore();
  }
  return globalForStore.__dentflowMemoryStore;
}

export function resetMemoryStore(): MemoryStoreState {
  globalForStore.__dentflowMemoryStore = createInitialMemoryStore();
  return globalForStore.__dentflowMemoryStore;
}

export function isDbConfigured(): boolean {
  const uri = (process.env.MONGODB_URI || "").trim();
  return uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://");
}

export function isDemoMode(): boolean {
  if (isDbConfigured()) return false;
  return process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "true";
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function nonDestructiveSeedIfEmpty(): Promise<void> {
  if (!isDbConnected() || globalForStore.__dentflowSeeded) return;
  if (process.env.DISABLE_AUTO_SEED === "true") return;

  try {
    const [
      patientCount,
      txCount,
      invoiceCount,
      serviceCount,
      testimonialCount,
      blogCount,
      bookingCount,
      messageCount,
      branchCount,
      doctorCount,
      roomCount,
      scheduleCount,
      waitCount,
      taskCount,
      staffNotifCount,
      tpCount,
      perioCount,
      ctCount,
      cdCount,
      supCount,
      invCount,
      ledCount,
      poCount,
      eqCount,
      stCount,
      labCount,
      ccCount,
      cmsCount,
      clinicConf,
      aiConf,
      intConf,
    ] = await Promise.all([
      Patient.countDocuments(),
      Transaction.countDocuments(),
      Invoice.countDocuments(),
      Service.countDocuments(),
      Testimonial.countDocuments(),
      BlogPost.countDocuments(),
      Booking.countDocuments(),
      Message.countDocuments(),
      ClinicBranch.countDocuments(),
      DoctorProfile.countDocuments(),
      RoomUnit.countDocuments(),
      StaffSchedule.countDocuments(),
      WaitingListEntry.countDocuments(),
      ClinicTask.countDocuments(),
      StaffNotification.countDocuments(),
      TreatmentPlan.countDocuments(),
      PeriodontalRecordModel.countDocuments(),
      ConsentTemplate.countDocuments(),
      ConsentDocument.countDocuments(),
      Supplier.countDocuments(),
      InventoryItem.countDocuments(),
      InventoryLedger.countDocuments(),
      PurchaseOrder.countDocuments(),
      EquipmentAsset.countDocuments(),
      SterilizationCycle.countDocuments(),
      LabCase.countDocuments(),
      CashRegisterClosing.countDocuments(),
      CmsPage.countDocuments(),
      Config.findOne({ key: "clinicConfig" }).lean(),
      Config.findOne({ key: "aiConfig" }).lean(),
      Config.findOne({ key: "integrationsConfig" }).lean(),
    ]);

    const ops: Promise<unknown>[] = [];
    if (patientCount === 0) ops.push(Patient.insertMany(defaultPatients));
    if (txCount === 0) ops.push(Transaction.insertMany(defaultTransactions));
    if (invoiceCount === 0) ops.push(Invoice.insertMany(defaultInvoices));
    if (serviceCount === 0) ops.push(Service.insertMany(defaultServices));
    if (testimonialCount === 0) ops.push(Testimonial.insertMany(defaultTestimonials));
    if (blogCount === 0) ops.push(BlogPost.insertMany(defaultBlogPosts));
    if (bookingCount === 0) ops.push(Booking.insertMany(defaultBookings));
    if (messageCount === 0) ops.push(Message.insertMany(defaultMessages));
    if (branchCount === 0) ops.push(ClinicBranch.insertMany(defaultBranches));
    if (doctorCount === 0) ops.push(DoctorProfile.insertMany(defaultDoctors));
    if (roomCount === 0) ops.push(RoomUnit.insertMany(defaultRooms));
    if (scheduleCount === 0) ops.push(StaffSchedule.insertMany(defaultSchedules));
    if (waitCount === 0) ops.push(WaitingListEntry.insertMany(defaultWaitingList));
    if (taskCount === 0) ops.push(ClinicTask.insertMany(defaultTasks));
    if (staffNotifCount === 0) ops.push(StaffNotification.insertMany(defaultStaffNotifications));
    if (tpCount === 0) ops.push(TreatmentPlan.insertMany(defaultTreatmentPlans));
    if (perioCount === 0) ops.push(PeriodontalRecordModel.insertMany(defaultPeriodontalRecords));
    if (ctCount === 0) ops.push(ConsentTemplate.insertMany(defaultConsentTemplates));
    if (cdCount === 0) ops.push(ConsentDocument.insertMany(defaultConsentDocuments));
    if (supCount === 0) ops.push(Supplier.insertMany(defaultSuppliers));
    if (invCount === 0) ops.push(InventoryItem.insertMany(defaultInventoryItems));
    if (ledCount === 0) ops.push(InventoryLedger.insertMany(defaultInventoryLedger));
    if (poCount === 0) ops.push(PurchaseOrder.insertMany(defaultPurchaseOrders));
    if (eqCount === 0) ops.push(EquipmentAsset.insertMany(defaultEquipmentAssets));
    if (stCount === 0) ops.push(SterilizationCycle.insertMany(defaultSterilizationCycles));
    if (labCount === 0) ops.push(LabCase.insertMany(defaultLabCases));
    if (ccCount === 0) ops.push(CashRegisterClosing.insertMany(defaultCashClosings));
    if (cmsCount === 0) ops.push(CmsPage.insertMany(defaultCmsPages));
    if (!clinicConf) ops.push(Config.create({ key: "clinicConfig", value: defaultClinicConfig }));
    if (!aiConf) ops.push(Config.create({ key: "aiConfig", value: defaultAiConfig }));
    if (!intConf) ops.push(Config.create({ key: "integrationsConfig", value: defaultIntegrationsConfig }));

    if (ops.length > 0) {
      await Promise.all(ops);
    }
    globalForStore.__dentflowSeeded = true;
  } catch (err) {
    console.warn("Non-destructive DB seed check skipped:", (err as Error).message);
  }
}

let disconnectListenerRegistered = false;
function ensureConnectionListeners() {
  if (disconnectListenerRegistered) return;
  disconnectListenerRegistered = true;
  mongoose.connection.on("disconnected", () => {
    globalForStore.__dentflowMongoPromise = null;
  });
  mongoose.connection.on("error", () => {
    if (mongoose.connection.readyState !== 1) {
      globalForStore.__dentflowMongoPromise = null;
    }
  });
}

export async function connectDB(): Promise<boolean> {
  if (!isDbConfigured()) return false;
  ensureConnectionListeners();

  if (isDbConnected()) {
    await nonDestructiveSeedIfEmpty();
    return true;
  }

  // Clear stale cached promise if socket dropped after an earlier connection
  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    globalForStore.__dentflowMongoPromise = null;
  }

  const uri = (process.env.MONGODB_URI || "").trim();
  const selectionTimeout = Number(process.env.MONGODB_TIMEOUT_MS || 5000);
  if (!globalForStore.__dentflowMongoPromise) {
    globalForStore.__dentflowMongoPromise = mongoose
      .connect(uri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: Number.isFinite(selectionTimeout) ? selectionTimeout : 5000,
        socketTimeoutMS: 20000,
      })
      .catch((err) => {
        globalForStore.__dentflowMongoPromise = null;
        throw err;
      });
  }

  try {
    await globalForStore.__dentflowMongoPromise;
    if (!isDbConnected()) {
      globalForStore.__dentflowMongoPromise = null;
      return false;
    }
    await nonDestructiveSeedIfEmpty();
    return true;
  } catch (err) {
    globalForStore.__dentflowMongoPromise = null;
    console.error("MongoDB connection failed:", (err as Error).message);
    return false;
  }
}

export async function ensurePersistenceMode(): Promise<"mongodb" | "demo"> {
  if (isDbConfigured()) {
    const ok = await connectDB();
    if (!ok || !isDbConnected()) {
      throw new DatabaseUnavailableError();
    }
    return "mongodb";
  }

  if (isDemoMode()) {
    return "demo";
  }

  throw new DatabaseUnavailableError(
    "پیکربندی پایگاه داده (MONGODB_URI) در محیط عملیاتی انجام نشده است."
  );
}
