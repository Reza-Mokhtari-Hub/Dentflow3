import { ensurePersistenceMode, getMemoryStore } from "./db";
import {
  ActiveSession,
  AuditLog,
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
  LoginHistory,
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
import type {
  ActiveSessionRecord,
  AiConfigRecord,
  AuditLogRecord,
  BlogPostRecord,
  BookingRecord,
  CashRegisterClosingRecord,
  ClinicBranchRecord,
  ClinicConfigRecord,
  ClinicTaskRecord,
  CmsPageRecord,
  ConsentDocumentRecord,
  ConsentTemplateRecord,
  ContactMessageRecord,
  DoctorProfileRecord,
  EquipmentAssetRecord,
  InventoryItemRecord,
  InventoryLedgerRecord,
  InvoiceRecord,
  LabCaseRecord,
  LoginHistoryRecord,
  PatientRecord,
  PeriodontalRecord,
  PurchaseOrderRecord,
  RoomUnitRecord,
  ServiceRecord,
  StaffNotificationRecord,
  StaffScheduleRecord,
  SterilizationCycleRecord,
  SupplierRecord,
  TestimonialRecord,
  TransactionRecord,
  TreatmentPlanRecord,
  WaitingListEntryRecord,
} from "./types";

export async function loadConfigValue<T extends object>(key: "clinicConfig" | "aiConfig", fallback: T): Promise<T> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const doc = await Config.findOne({ key }).lean();
    if (doc?.value && typeof doc.value === "object") {
      return { ...fallback, ...(doc.value as unknown as Record<string, unknown>) } as T;
    }
    return fallback;
  }
  return { ...fallback, ...(getMemoryStore().configs[key] as unknown as Record<string, unknown>) } as T;
}

export async function saveConfigValue(key: "clinicConfig" | "aiConfig", value: ClinicConfigRecord | AiConfigRecord): Promise<void> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Config.findOneAndUpdate({ key }, { key, value }, { upsert: true });
  } else if (key === "clinicConfig") {
    getMemoryStore().configs.clinicConfig = value as ClinicConfigRecord;
  } else {
    getMemoryStore().configs.aiConfig = value as AiConfigRecord;
  }
}

export async function loadAllServices(): Promise<ServiceRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Service.find({}, { _id: 0, __v: 0 }).lean()) as unknown as ServiceRecord[];
  return getMemoryStore().services;
}

export async function loadAllBookings(): Promise<BookingRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Booking.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as BookingRecord[];
  return getMemoryStore().bookings;
}

export async function loadAllPatients(): Promise<PatientRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Patient.find({}, { _id: 0, __v: 0 }).lean()) as unknown as PatientRecord[];
  return getMemoryStore().patients;
}

export async function loadAllTransactions(): Promise<TransactionRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Transaction.find({}, { _id: 0, __v: 0 }).lean()) as unknown as TransactionRecord[];
  return getMemoryStore().transactions;
}

export async function loadAllInvoices(): Promise<InvoiceRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Invoice.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as InvoiceRecord[];
  return getMemoryStore().invoices;
}

export async function loadAllBlogPosts(): Promise<BlogPostRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await BlogPost.find({}, { _id: 0, __v: 0 }).sort({ id: -1 }).lean()) as unknown as BlogPostRecord[];
  return getMemoryStore().blogPosts;
}

export async function loadAllTestimonials(): Promise<TestimonialRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Testimonial.find({}, { _id: 0, __v: 0 }).sort({ id: -1 }).lean()) as unknown as TestimonialRecord[];
  return getMemoryStore().testimonials;
}

export async function loadAllMessages(): Promise<ContactMessageRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Message.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as ContactMessageRecord[];
  return getMemoryStore().messages;
}

export async function loadAllBranches(): Promise<ClinicBranchRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await ClinicBranch.find({}, { _id: 0, __v: 0 }).lean()) as unknown as ClinicBranchRecord[];
  return getMemoryStore().branches;
}

export async function loadAllDoctors(): Promise<DoctorProfileRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await DoctorProfile.find({}, { _id: 0, __v: 0 }).lean()) as unknown as DoctorProfileRecord[];
  return getMemoryStore().doctors;
}

export async function loadAllRooms(): Promise<RoomUnitRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await RoomUnit.find({}, { _id: 0, __v: 0 }).lean()) as unknown as RoomUnitRecord[];
  return getMemoryStore().rooms;
}

export async function loadAllSchedules(): Promise<StaffScheduleRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await StaffSchedule.find({}, { _id: 0, __v: 0 }).lean()) as unknown as StaffScheduleRecord[];
  return getMemoryStore().schedules;
}

export async function loadAllWaitingList(): Promise<WaitingListEntryRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await WaitingListEntry.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as WaitingListEntryRecord[];
  return getMemoryStore().waitingList;
}

export async function loadAllTasks(): Promise<ClinicTaskRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await ClinicTask.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as ClinicTaskRecord[];
  return getMemoryStore().tasks;
}

export async function loadAllStaffNotifications(): Promise<StaffNotificationRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await StaffNotification.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as StaffNotificationRecord[];
  return getMemoryStore().staffNotifications;
}

export async function loadAllTreatmentPlans(): Promise<TreatmentPlanRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await TreatmentPlan.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as TreatmentPlanRecord[];
  return getMemoryStore().treatmentPlans;
}

export async function loadAllPeriodontal(): Promise<PeriodontalRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await PeriodontalRecordModel.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as PeriodontalRecord[];
  return getMemoryStore().periodontalRecords;
}

export async function loadAllConsentTemplates(): Promise<ConsentTemplateRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await ConsentTemplate.find({}, { _id: 0, __v: 0 }).lean()) as unknown as ConsentTemplateRecord[];
  return getMemoryStore().consentTemplates;
}

export async function loadAllConsentDocuments(): Promise<ConsentDocumentRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await ConsentDocument.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as ConsentDocumentRecord[];
  return getMemoryStore().consentDocuments;
}

export async function loadAllSuppliers(): Promise<SupplierRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await Supplier.find({}, { _id: 0, __v: 0 }).lean()) as unknown as SupplierRecord[];
  return getMemoryStore().suppliers;
}

export async function loadAllInventory(): Promise<InventoryItemRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await InventoryItem.find({}, { _id: 0, __v: 0 }).lean()) as unknown as InventoryItemRecord[];
  return getMemoryStore().inventoryItems;
}

export async function loadAllInventoryLedger(): Promise<InventoryLedgerRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await InventoryLedger.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as InventoryLedgerRecord[];
  return getMemoryStore().inventoryLedger;
}

export async function loadAllPurchaseOrders(): Promise<PurchaseOrderRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await PurchaseOrder.find({}, { _id: 0, __v: 0 }).sort({ orderedAt: -1 }).lean()) as unknown as PurchaseOrderRecord[];
  return getMemoryStore().purchaseOrders;
}

export async function loadAllEquipment(): Promise<EquipmentAssetRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await EquipmentAsset.find({}, { _id: 0, __v: 0 }).lean()) as unknown as EquipmentAssetRecord[];
  return getMemoryStore().equipmentAssets;
}

export async function loadAllSterilization(): Promise<SterilizationCycleRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await SterilizationCycle.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as SterilizationCycleRecord[];
  return getMemoryStore().sterilizationCycles;
}

export async function loadAllLabCases(): Promise<LabCaseRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await LabCase.find({}, { _id: 0, __v: 0 }).sort({ dispatchedAt: -1 }).lean()) as unknown as LabCaseRecord[];
  return getMemoryStore().labCases;
}

export async function loadAllCashClosings(): Promise<CashRegisterClosingRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await CashRegisterClosing.find({}, { _id: 0, __v: 0 }).sort({ closedAt: -1 }).lean()) as unknown as CashRegisterClosingRecord[];
  return getMemoryStore().cashClosings;
}

export async function loadAllCmsPages(): Promise<CmsPageRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await CmsPage.find({}, { _id: 0, __v: 0 }).lean()) as unknown as CmsPageRecord[];
  return getMemoryStore().cmsPages;
}

export async function loadAllAuditLogs(): Promise<AuditLogRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await AuditLog.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).limit(200).lean()) as unknown as AuditLogRecord[];
  return getMemoryStore().auditLogs;
}

export async function loadAllLoginHistory(): Promise<LoginHistoryRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await LoginHistory.find({}, { _id: 0, __v: 0 }).sort({ timestamp: -1 }).limit(200).lean()) as unknown as LoginHistoryRecord[];
  return getMemoryStore().loginHistory;
}

export async function loadAllActiveSessions(): Promise<ActiveSessionRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") return (await ActiveSession.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).limit(200).lean()) as unknown as ActiveSessionRecord[];
  return getMemoryStore().activeSessions;
}
