export type ToothCondition = "healthy" | "filled" | "decayed" | "missing" | "crowned";
export type ToothSurface = "M" | "O" | "D" | "B" | "L";

export interface ToothSurfaceMark {
  surface: ToothSurface;
  condition: ToothCondition;
  status: "planned" | "completed";
  procedure?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface TreatmentPlanItem {
  id: number | string;
  title: string;
  cost: number;
  status: "planned" | "in_progress" | "completed";
  toothNumber?: number;
  sessions?: number;
}

export type TreatmentPlanLifecycleStatus =
  | "draft"
  | "proposed"
  | "awaiting_approval"
  | "approved"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface TreatmentPlanRecord {
  id: string;
  patientId: string;
  title: string;
  dentistId?: string;
  dentistName?: string;
  status: TreatmentPlanLifecycleStatus;
  priority: "low" | "normal" | "high" | "urgent";
  toothNumbers: number[];
  estimatedSessions: number;
  completedSessions: number;
  items: TreatmentPlanItem[];
  totalCost: number;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  patientApprovedAt?: string;
  invoiceId?: string;
}

export interface PrescriptionDrug {
  name: string;
  dose: string;
  duration: string;
  frequency?: string;
  instructions?: string;
}

export interface PrescriptionRecord {
  id: string;
  date: string;
  diagnosis: string;
  drugs: PrescriptionDrug[];
  reviewStatus?: "draft" | "clinician_approved" | "dispensed";
  reviewedBy?: string;
  reviewedAt?: string;
  prescribedBy?: string;
  pharmacyNotes?: string;
}

export interface MedicalPhotoRecord {
  id: string;
  title: string;
  date: string;
  imageUrl: string;
  privateFileId?: string;
  category?: "radiograph" | "intraoral" | "document" | "other";
}

export interface MedicalAlertRecord {
  id: string;
  type: "allergy" | "medication" | "condition" | "warning";
  title: string;
  severity: "low" | "moderate" | "critical";
  notes?: string;
  authoredBy: string;
  authoredAt: string;
  active: boolean;
}

export interface ClinicalNoteRevision {
  version: number;
  text: string;
  editedBy: string;
  editedAt: string;
  reason?: string;
}

export interface ClinicalNoteRecord {
  id: string;
  visitDate: string;
  authorName: string;
  authorRole?: string;
  chiefComplaint?: string;
  currentText: string;
  createdAt: string;
  revisions: ClinicalNoteRevision[];
}

export interface PeriodontalToothEntry {
  toothNumber: number;
  probingDepthMm: [number, number, number, number, number, number];
  bleedingOnProbing: boolean;
  recessionMm: number;
  mobilityGrade: 0 | 1 | 2 | 3;
  furcationGrade: 0 | 1 | 2 | 3;
}

export interface PeriodontalRecord {
  id: string;
  patientId: string;
  visitDate: string;
  authoredBy: string;
  plaqueIndexPercent: number;
  bleedingIndexPercent: number;
  summaryNotes?: string;
  entries: PeriodontalToothEntry[];
  createdAt: string;
}

export interface ConsentTemplateRecord {
  id: string;
  key: string;
  title: string;
  version: string;
  body: string;
  updatedAt: string;
}

export interface ConsentDocumentRecord {
  id: string;
  patientId: string;
  templateKey: string;
  title: string;
  version: string;
  bodySnapshot: string;
  acknowledgedByPatient: boolean;
  acknowledgedAt?: string;
  confirmationMethod: "clinic_portal_confirmation" | "in_clinic_paper" | "pending";
  witnessStaff?: string;
  createdAt: string;
}

export interface PatientChatMessage {
  id: string;
  sender: "patient" | "clinic";
  text: string;
  subject?: string;
  date: string;
  time: string;
  read?: boolean;
}

export interface PatientPrivacyPreferences {
  allowSmsReminders: boolean;
  allowEmailReminders: boolean;
  allowWhatsappReminders: boolean;
  allowMarketingNews: boolean;
  updatedAt?: string;
}

export interface PatientRecord {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  age: number;
  gender: "male" | "female";
  history: string;
  bloodType: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  insuranceProvider?: string;
  address?: string;
  dentalChart: Record<string, ToothCondition>;
  surfaceChart?: Record<string, ToothSurfaceMark[]>;
  medicalAlerts?: MedicalAlertRecord[];
  clinicalNotes?: ClinicalNoteRecord[];
  treatmentPlan: TreatmentPlanItem[];
  prescriptions: PrescriptionRecord[];
  medicalPhotos?: MedicalPhotoRecord[];
  privacyPreferences?: PatientPrivacyPreferences;
  chat?: PatientChatMessage[];
  createdAt?: string;
}

export interface TransactionRecord {
  id: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  date: string;
  description: string;
  patientId?: string;
  invoiceId?: string;
  paymentMethod?: "cash" | "card" | "pos" | "transfer" | "installment";
  branchId?: string;
}

export interface InvoiceItemRecord {
  id: string;
  title: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface InstallmentRecord {
  id: string;
  dueDate: string;
  amount: number;
  status: "pending" | "paid" | "overdue";
  paidAt?: string;
  method?: "cash" | "card" | "pos" | "transfer";
}

export interface PaymentEntryRecord {
  id: string;
  amount: number;
  method: "cash" | "card" | "pos" | "transfer" | "installment";
  date: string;
  reference?: string;
  idempotencyKey?: string;
  recordedBy: string;
}

export interface RefundRecord {
  id: string;
  amount: number;
  reason: string;
  date: string;
  method: "cash" | "card" | "transfer";
  idempotencyKey?: string;
  approvedBy: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  treatmentPlanId?: string;
  dentistId?: string;
  branchId?: string;
  items: InvoiceItemRecord[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  refundedAmount?: number;
  remainingAmount: number;
  status: "paid" | "partial" | "unpaid" | "refunded";
  installments?: InstallmentRecord[];
  payments?: PaymentEntryRecord[];
  refunds?: RefundRecord[];
  date: string;
  notes?: string;
  createdAt: string;
}

export interface CashRegisterClosingRecord {
  id: string;
  date: string;
  branchId: string;
  shift: "morning" | "afternoon" | "full_day";
  openingCash: number;
  expectedCash: number;
  actualCash: number;
  cardTotal: number;
  transferTotal: number;
  refundTotal: number;
  discrepancy: number;
  closedBy: string;
  closedAt: string;
  notes?: string;
}

export interface ServiceRecord {
  id: string;
  title: string;
  description: string;
  iconName: string;
  details: string[];
  priceEst: string;
  imageUrl?: string;
  durationMinutes?: number;
  preparationNotes?: string;
  recoveryNotes?: string;
  faqs?: Array<{ q: string; a: string }>;
  doctorIds?: string[];
}

export interface TestimonialRecord {
  id: number;
  name: string;
  treatment: string;
  rating: number;
  comment: string;
  avatarUrl: string;
  status: "approved" | "pending";
  patientId?: string;
}

export interface BlogPostRecord {
  id: number;
  slug?: string;
  title: string;
  excerpt: string;
  category: string;
  tags?: string[];
  date: string;
  readTime: string;
  imageUrl: string;
  content: string;
  status?: "published" | "draft" | "scheduled";
  scheduledFor?: string;
  seoTitle?: string;
  seoDescription?: string;
}

export interface CmsPageRecord {
  id: string;
  slug: string;
  title: string;
  category: string;
  status: "published" | "draft";
  metaTitle?: string;
  metaDescription?: string;
  content: string;
  updatedAt: string;
}

export type BookingLegacyStatus = "pending" | "approved" | "cancelled";
export type BookingLifecycleStatus =
  | "requested"
  | "confirmed"
  | "checked_in"
  | "waiting"
  | "in_treatment"
  | "completed"
  | "cancelled"
  | "no_show"
  | "rescheduled";

export interface BookingRecord {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  serviceId: string;
  date: string;
  timeSlot: "morning" | "afternoon";
  notes?: string;
  status: BookingLegacyStatus;
  lifecycleStatus?: BookingLifecycleStatus;
  branchId?: string;
  doctorId?: string;
  roomId?: string;
  durationMinutes?: number;
  checkedInAt?: string;
  recurrenceRule?: "none" | "monthly" | "quarterly" | "biannual";
  rescheduleRequestedDate?: string;
  rescheduleRequestedSlot?: "morning" | "afternoon";
  rescheduleReason?: string;
  createdAt: string;
  adminComment?: string;
}

export interface WaitingListEntryRecord {
  id: string;
  fullName: string;
  phone: string;
  serviceId: string;
  preferredDate: string;
  preferredSlot: "morning" | "afternoon" | "any";
  doctorId?: string;
  priority: "normal" | "urgent";
  status: "waiting" | "contacted" | "converted" | "closed";
  notes?: string;
  createdAt: string;
}

export interface ContactMessageRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  subject?: string;
  message: string;
  status: "unread" | "read" | "replied";
  createdAt: string;
  date: string;
}

export interface SmileCaseRecord {
  id: number;
  title: string;
  category: string;
  beforeUrl: string;
  afterUrl: string;
  description: string;
}

export interface ClinicBranchRecord {
  id: string;
  name: string;
  address: string;
  phone: string;
  workingHours: string;
  coordinates?: { lat: number; lng: number };
  active: boolean;
}

export interface RoomUnitRecord {
  id: string;
  name: string;
  branchId: string;
  unitNumber: string;
  type: "general" | "surgery_implant" | "orthodontics" | "pediatric" | "sterilization";
  status: "available" | "occupied" | "maintenance";
  equipmentNotes?: string;
}

export interface DoctorProfileRecord {
  id: string;
  fullName: string;
  roleTitle: string;
  specialties: string[];
  bio: string;
  avatarUrl: string;
  branchIds: string[];
  serviceIds: string[];
  active: boolean;
}

export interface StaffScheduleRecord {
  id: string;
  staffId: string;
  doctorId?: string;
  staffName: string;
  branchId: string;
  dayOfWeek: number; // 0=Sat .. 6=Fri
  shift: "morning" | "afternoon";
  startTime: string;
  endTime: string;
  maxBookings: number;
  active: boolean;
  vacationDates?: string[];
}

export interface ClinicConfigRecord {
  doctorName: string;
  doctorTitle: string;
  phone: string;
  phoneRaw: string;
  emergencyPhone?: string;
  telegram: string;
  instagram?: string;
  email?: string;
  workingHours: string;
  address: string;
  aboutDesc: string;
  installmentInfo: string;
  shiftMorningName: string;
  shiftMorningCapacity: number;
  shiftAfternoonName: string;
  shiftAfternoonCapacity: number;
  defaultSlotDurationMin?: number;
  currencyLabel?: string;
  defaultTaxRate?: number;
  cancellationHoursLimit?: number;
  holidayDates?: string[];
  coordinates?: { lat: number; lng: number };
  privacyPolicyText?: string;
  termsOfUseText?: string;
  cancellationPolicyText?: string;
  accessibilityText?: string;
  smileCases: SmileCaseRecord[];
}

export interface AiConfigRecord {
  name: string;
  greeting: string;
  prompt: string;
}

export type StaffRole =
  | "owner"
  | "clinic_manager"
  | "receptionist"
  | "dentist"
  | "dental_assistant"
  | "accountant"
  | "content_manager"
  | "inventory_manager";

export type PermissionKey =
  | "bookings:read"
  | "bookings:write"
  | "patients:read"
  | "patients:write"
  | "clinical:read"
  | "clinical:write"
  | "prescriptions:approve"
  | "billing:read"
  | "billing:write"
  | "billing:export"
  | "inventory:read"
  | "inventory:write"
  | "sterilization:write"
  | "lab:read"
  | "lab:write"
  | "cms:read"
  | "cms:write"
  | "staff:read"
  | "staff:write"
  | "settings:write"
  | "bi:read"
  | "notifications:read"
  | "notifications:write"
  | "tasks:read"
  | "tasks:write"
  | "integrations:write"
  | "storage:private";

export interface StaffMemberRecord {
  id: string;
  username: string;
  fullName: string;
  email?: string;
  phone?: string;
  role: StaffRole;
  permissions: PermissionKey[];
  active: boolean;
  dentistId?: string;
  branchId?: string;
  passwordHash: string;
  mfaEnabled: boolean;
  mfaSecret?: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ActiveSessionRecord {
  jti: string;
  staffId: string;
  username: string;
  role: StaffRole;
  ip: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
}

export interface LoginHistoryRecord {
  id: string;
  username: string;
  staffId?: string;
  role?: string;
  success: boolean;
  reason?: string;
  mfaUsed: boolean;
  ip: string;
  userAgent: string;
  timestamp: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorUsername: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  ip?: string;
  createdAt: string;
}

export interface ClinicTaskRecord {
  id: string;
  title: string;
  description?: string;
  category: "reception" | "clinical" | "billing" | "inventory" | "lab" | "sterilization" | "follow_up";
  priority: "low" | "normal" | "high" | "urgent";
  status: "todo" | "in_progress" | "done" | "cancelled";
  assignedToId?: string;
  assignedToName?: string;
  dueDate?: string;
  linkedPatientId?: string;
  linkedBookingId?: string;
  createdBy: string;
  createdAt: string;
  completedAt?: string;
}

export interface StaffNotificationRecord {
  id: string;
  recipientStaffId?: string;
  recipientRole?: StaffRole | "all";
  title: string;
  body: string;
  category: "booking" | "inventory" | "lab" | "task" | "system";
  readByStaffIds: string[];
  createdAt: string;
}

export interface SupplierRecord {
  id: string;
  name: string;
  contactName?: string;
  phone: string;
  email?: string;
  category: string;
  notes?: string;
}

export interface InventoryItemRecord {
  id: string;
  sku: string;
  name: string;
  category: "consumable" | "implant" | "restorative" | "endodontic" | "anesthetic" | "sterilization";
  unit: string;
  quantityOnHand: number;
  minThreshold: number;
  lotNumber?: string;
  expiryDate?: string;
  unitCost: number;
  supplierId?: string;
  branchId?: string;
  updatedAt: string;
}

export interface InventoryLedgerRecord {
  id: string;
  itemId: string;
  itemName: string;
  movementType: "receipt" | "consumption" | "adjustment" | "transfer";
  delta: number;
  balanceAfter: number;
  reason: string;
  lotNumber?: string;
  actorUsername: string;
  createdAt: string;
}

export interface PurchaseOrderRecord {
  id: string;
  supplierId: string;
  supplierName: string;
  status: "draft" | "ordered" | "received" | "cancelled";
  items: Array<{
    itemId: string;
    itemName: string;
    quantity: number;
    unitCost: number;
  }>;
  totalCost: number;
  orderedAt: string;
  receivedAt?: string;
  notes?: string;
}

export interface EquipmentAssetRecord {
  id: string;
  name: string;
  serialNumber: string;
  category: string;
  roomId?: string;
  purchaseDate: string;
  warrantyUntil?: string;
  lastServiceDate?: string;
  nextServiceDate?: string;
  status: "operational" | "maintenance_due" | "out_of_service";
  notes?: string;
}

export interface SterilizationCycleRecord {
  id: string;
  cycleNumber: string;
  autoclaveName: string;
  date: string;
  time: string;
  temperatureC: number;
  pressureBar: number;
  durationMin: number;
  chemicalIndicatorPass: boolean;
  biologicalIndicatorStatus: "negative_pass" | "pending" | "positive_fail";
  instrumentPackIds: string[];
  operatorName: string;
  notes?: string;
  createdAt: string;
}

export interface LabCaseRecord {
  id: string;
  labName: string;
  technicianName?: string;
  category: "crown" | "bridge" | "veneer" | "implant_abutment" | "aligner" | "denture";
  patientId: string;
  patientCode: string; // Minimized identifier for external dental lab communication
  toothNumbers: number[];
  shade?: string;
  dispatchedAt: string;
  expectedAt: string;
  receivedAt?: string;
  cost: number;
  status: "ordered" | "sent_to_lab" | "in_lab" | "received" | "fitted" | "rework";
  notes?: string;
}

export interface NotificationLogRecord {
  id: string;
  channel: "email" | "sms" | "whatsapp";
  recipient: string;
  patientId?: string;
  bookingId?: string;
  templateKey: string;
  subject?: string;
  messagePreview: string;
  status: "pending" | "sent" | "delivered" | "failed" | "cancelled";
  attempts: number;
  providerResponse?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationSettingsRecord {
  emailEnabled: boolean;
  smtpUserMasked?: string;
  smsProvider: "disabled" | "kavenegar_webhook" | "custom_webhook";
  smsWebhookUrl?: string;
  smsApiKeySet?: boolean;
  smsApiKey?: string;
  whatsappProvider: "disabled" | "meta_cloud_webhook" | "custom_webhook";
  whatsappWebhookUrl?: string;
  whatsappTokenSet?: boolean;
  whatsappToken?: string;
  storageProvider: "local_private" | "s3_compatible" | "cloudinary";
  storageBucket?: string;
  storageEndpoint?: string;
  storageAccessKeySet?: boolean;
  storageAccessKey?: string;
  updatedAt?: string;
}

export interface PrivateFileRecord {
  id: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  patientId: string;
  category: "radiograph" | "intraoral" | "document" | "other";
  provider: "local_private" | "s3_compatible" | "cloudinary";
  uploadedBy: string;
  createdAt: string;
}

export interface AdminCredentialsRecord {
  username: string;
  passwordHash: string;
  updatedAt?: string;
}

export interface MemoryStoreState {
  patients: PatientRecord[];
  transactions: TransactionRecord[];
  invoices: InvoiceRecord[];
  services: ServiceRecord[];
  testimonials: TestimonialRecord[];
  blogPosts: BlogPostRecord[];
  bookings: BookingRecord[];
  messages: ContactMessageRecord[];
  staffMembers: StaffMemberRecord[];
  activeSessions: ActiveSessionRecord[];
  loginHistory: LoginHistoryRecord[];
  auditLogs: AuditLogRecord[];
  branches: ClinicBranchRecord[];
  doctors: DoctorProfileRecord[];
  rooms: RoomUnitRecord[];
  schedules: StaffScheduleRecord[];
  waitingList: WaitingListEntryRecord[];
  tasks: ClinicTaskRecord[];
  staffNotifications: StaffNotificationRecord[];
  treatmentPlans: TreatmentPlanRecord[];
  periodontalRecords: PeriodontalRecord[];
  consentTemplates: ConsentTemplateRecord[];
  consentDocuments: ConsentDocumentRecord[];
  suppliers: SupplierRecord[];
  inventoryItems: InventoryItemRecord[];
  inventoryLedger: InventoryLedgerRecord[];
  purchaseOrders: PurchaseOrderRecord[];
  equipmentAssets: EquipmentAssetRecord[];
  sterilizationCycles: SterilizationCycleRecord[];
  labCases: LabCaseRecord[];
  cashClosings: CashRegisterClosingRecord[];
  notificationLogs: NotificationLogRecord[];
  cmsPages: CmsPageRecord[];
  slotCounters: Map<string, { count: number; capacity: number }>;
  images: Map<string, { fileName: string; mimeType: string; base64Data: string }>;
  privateFiles: Map<string, PrivateFileRecord>;
  otpChallenges: Map<
    string,
    {
      identifier: string;
      patientId: string;
      email: string;
      codeHash: string;
      attempts: number;
      expiresAt: number;
      lastSentAt: number;
    }
  >;
  revokedTokens: Map<string, number>;
  configs: {
    adminCredentials: AdminCredentialsRecord | null;
    clinicConfig: ClinicConfigRecord;
    aiConfig: AiConfigRecord;
    integrationsConfig: IntegrationSettingsRecord;
  };
}
