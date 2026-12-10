import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  fullName: String,
  phone: { type: String, index: true },
  email: String,
  serviceId: String,
  date: { type: String, index: true },
  timeSlot: String,
  notes: String,
  status: { type: String, default: "pending" },
  lifecycleStatus: { type: String, default: "requested" },
  branchId: String,
  doctorId: { type: String, index: true },
  roomId: { type: String, index: true },
  durationMinutes: { type: Number, default: 30 },
  checkedInAt: String,
  recurrenceRule: { type: String, default: "none" },
  rescheduleRequestedDate: String,
  rescheduleRequestedSlot: String,
  rescheduleReason: String,
  createdAt: String,
  adminComment: String,
});
bookingSchema.index({ date: 1, timeSlot: 1 });
bookingSchema.index(
  { phone: 1, date: 1, timeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $ne: "cancelled" } },
  }
);
bookingSchema.index({ roomId: 1, date: 1, timeSlot: 1, lifecycleStatus: 1 });
bookingSchema.index({ doctorId: 1, date: 1, timeSlot: 1, lifecycleStatus: 1 });

const bookingSlotCounterSchema = new mongoose.Schema({
  key: { type: String, unique: true, index: true }, // e.g. `${date}:${timeSlot}`
  count: { type: Number, default: 0 },
  capacity: { type: Number, default: 10 },
});

const blogPostSchema = new mongoose.Schema({
  id: { type: Number, unique: true, index: true },
  slug: String,
  title: String,
  excerpt: String,
  category: String,
  tags: [String],
  date: String,
  readTime: String,
  imageUrl: String,
  content: String,
  status: { type: String, default: "published" },
  scheduledFor: String,
  seoTitle: String,
  seoDescription: String,
});

const cmsPageSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  slug: { type: String, unique: true, index: true },
  title: String,
  category: String,
  status: { type: String, default: "published" },
  metaTitle: String,
  metaDescription: String,
  content: String,
  updatedAt: String,
});

const patientSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  fullName: String,
  phone: { type: String, index: true },
  email: { type: String, index: true },
  nationalId: { type: String, unique: true, sparse: true },
  age: Number,
  gender: String,
  history: String,
  bloodType: String,
  emergencyContactName: String,
  emergencyContactPhone: String,
  insuranceProvider: String,
  address: String,
  dentalChart: mongoose.Schema.Types.Mixed,
  surfaceChart: mongoose.Schema.Types.Mixed,
  medicalAlerts: mongoose.Schema.Types.Mixed,
  clinicalNotes: mongoose.Schema.Types.Mixed,
  treatmentPlan: mongoose.Schema.Types.Mixed,
  prescriptions: mongoose.Schema.Types.Mixed,
  medicalPhotos: mongoose.Schema.Types.Mixed,
  privacyPreferences: mongoose.Schema.Types.Mixed,
  chat: mongoose.Schema.Types.Mixed,
  createdAt: String,
});

const transactionSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  type: String,
  amount: Number,
  category: String,
  date: String,
  description: String,
  patientId: { type: String, index: true },
  invoiceId: String,
  paymentMethod: String,
  branchId: String,
});

const invoiceSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  invoiceNumber: { type: String, unique: true },
  patientId: { type: String, index: true },
  patientName: String,
  patientPhone: String,
  treatmentPlanId: String,
  dentistId: String,
  branchId: String,
  items: mongoose.Schema.Types.Mixed,
  subtotal: Number,
  discountPercent: Number,
  discountAmount: Number,
  taxRate: Number,
  taxAmount: Number,
  totalAmount: Number,
  paidAmount: Number,
  refundedAmount: { type: Number, default: 0 },
  remainingAmount: Number,
  status: String,
  installments: mongoose.Schema.Types.Mixed,
  payments: mongoose.Schema.Types.Mixed,
  refunds: mongoose.Schema.Types.Mixed,
  date: String,
  notes: String,
  createdAt: String,
});

const cashClosingSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  date: { type: String, index: true },
  branchId: String,
  shift: String,
  openingCash: Number,
  expectedCash: Number,
  actualCash: Number,
  cardTotal: Number,
  transferTotal: Number,
  refundTotal: Number,
  discrepancy: Number,
  closedBy: String,
  closedAt: String,
  notes: String,
});

const testimonialSchema = new mongoose.Schema({
  id: { type: Number, unique: true, index: true },
  name: String,
  treatment: String,
  rating: Number,
  comment: String,
  avatarUrl: String,
  status: { type: String, default: "pending" },
  patientId: String,
});

const messageSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  name: String,
  phone: String,
  email: { type: String, index: true },
  subject: String,
  message: String,
  status: { type: String, default: "unread" },
  createdAt: String,
  date: String,
});

const configSchema = new mongoose.Schema({
  key: { type: String, unique: true },
  value: mongoose.Schema.Types.Mixed,
});

const imageSchema = new mongoose.Schema({
  fileName: { type: String, unique: true },
  mimeType: String,
  base64Data: String,
  createdAt: { type: Date, default: Date.now },
});

const privateFileSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  fileName: String,
  mimeType: String,
  base64Data: String,
  patientId: { type: String, index: true },
  category: String,
  provider: String,
  uploadedBy: String,
  createdAt: String,
});

const serviceSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  title: String,
  description: String,
  iconName: String,
  details: [String],
  priceEst: String,
  imageUrl: String,
  durationMinutes: Number,
  preparationNotes: String,
  recoveryNotes: String,
  faqs: mongoose.Schema.Types.Mixed,
  doctorIds: [String],
});

const otpChallengeSchema = new mongoose.Schema({
  identifier: { type: String, unique: true },
  patientId: String,
  email: String,
  codeHash: String,
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, expires: 0 },
  lastSentAt: Date,
});

const revokedTokenSchema = new mongoose.Schema({
  jti: { type: String, unique: true },
  expiresAt: { type: Date, expires: 0 },
});

const staffMemberSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  username: { type: String, unique: true, index: true },
  fullName: String,
  email: String,
  phone: String,
  role: String,
  permissions: [String],
  active: { type: Boolean, default: true },
  dentistId: String,
  branchId: String,
  passwordHash: String,
  mfaEnabled: { type: Boolean, default: false },
  mfaSecret: String,
  lastLoginAt: String,
  createdAt: String,
  updatedAt: String,
});

const activeSessionSchema = new mongoose.Schema({
  jti: { type: String, unique: true, index: true },
  staffId: { type: String, index: true },
  username: String,
  role: String,
  ip: String,
  userAgent: String,
  createdAt: String,
  expiresAt: String,
  revoked: { type: Boolean, default: false },
});

const loginHistorySchema = new mongoose.Schema({
  id: { type: String, unique: true },
  username: String,
  staffId: String,
  role: String,
  success: Boolean,
  reason: String,
  mfaUsed: Boolean,
  ip: String,
  userAgent: String,
  timestamp: { type: String, index: true },
});

const auditLogSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  actorId: String,
  actorUsername: String,
  actorRole: String,
  action: String,
  resourceType: { type: String, index: true },
  resourceId: String,
  summary: String,
  ip: String,
  createdAt: { type: String, index: true },
});

const clinicBranchSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  name: String,
  address: String,
  phone: String,
  workingHours: String,
  coordinates: mongoose.Schema.Types.Mixed,
  active: { type: Boolean, default: true },
});

const doctorProfileSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  fullName: String,
  roleTitle: String,
  specialties: [String],
  bio: String,
  avatarUrl: String,
  branchIds: [String],
  serviceIds: [String],
  active: { type: Boolean, default: true },
});

const roomUnitSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  name: String,
  branchId: String,
  unitNumber: String,
  type: String,
  status: { type: String, default: "available" },
  equipmentNotes: String,
});

const staffScheduleSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  staffId: String,
  doctorId: String,
  staffName: String,
  branchId: String,
  dayOfWeek: Number,
  shift: String,
  startTime: String,
  endTime: String,
  maxBookings: Number,
  active: { type: Boolean, default: true },
  vacationDates: [String],
});

const waitingListSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  fullName: String,
  phone: String,
  serviceId: String,
  preferredDate: String,
  preferredSlot: String,
  doctorId: String,
  priority: String,
  status: String,
  notes: String,
  createdAt: String,
});

const clinicTaskSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  title: String,
  description: String,
  category: String,
  priority: String,
  status: String,
  assignedToId: String,
  assignedToName: String,
  dueDate: String,
  linkedPatientId: String,
  linkedBookingId: String,
  createdBy: String,
  createdAt: String,
  completedAt: String,
});

const staffNotificationSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  recipientStaffId: String,
  recipientRole: String,
  title: String,
  body: String,
  category: String,
  readByStaffIds: [String],
  createdAt: String,
});

const treatmentPlanSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  patientId: { type: String, index: true },
  title: String,
  dentistId: String,
  dentistName: String,
  status: String,
  priority: String,
  toothNumbers: [Number],
  estimatedSessions: Number,
  completedSessions: Number,
  items: mongoose.Schema.Types.Mixed,
  totalCost: Number,
  notes: String,
  createdAt: String,
  updatedAt: String,
  patientApprovedAt: String,
  invoiceId: String,
});

const periodontalSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  patientId: { type: String, index: true },
  visitDate: String,
  authoredBy: String,
  plaqueIndexPercent: Number,
  bleedingIndexPercent: Number,
  summaryNotes: String,
  entries: mongoose.Schema.Types.Mixed,
  createdAt: String,
});

const consentTemplateSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  key: { type: String, unique: true },
  title: String,
  version: String,
  body: String,
  updatedAt: String,
});

const consentDocumentSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  patientId: { type: String, index: true },
  templateKey: String,
  title: String,
  version: String,
  bodySnapshot: String,
  acknowledgedByPatient: Boolean,
  acknowledgedAt: String,
  confirmationMethod: String,
  witnessStaff: String,
  createdAt: String,
});

const supplierSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  name: String,
  contactName: String,
  phone: String,
  email: String,
  category: String,
  notes: String,
});

const inventoryItemSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  sku: { type: String, unique: true },
  name: String,
  category: String,
  unit: String,
  quantityOnHand: Number,
  minThreshold: Number,
  lotNumber: String,
  expiryDate: String,
  unitCost: Number,
  supplierId: String,
  branchId: String,
  updatedAt: String,
});

const inventoryLedgerSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  itemId: { type: String, index: true },
  itemName: String,
  movementType: String,
  delta: Number,
  balanceAfter: Number,
  reason: String,
  lotNumber: String,
  actorUsername: String,
  createdAt: String,
});

const purchaseOrderSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  supplierId: String,
  supplierName: String,
  status: String,
  items: mongoose.Schema.Types.Mixed,
  totalCost: Number,
  orderedAt: String,
  receivedAt: String,
  notes: String,
});

const equipmentAssetSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  name: String,
  serialNumber: String,
  category: String,
  roomId: String,
  purchaseDate: String,
  warrantyUntil: String,
  lastServiceDate: String,
  nextServiceDate: String,
  status: String,
  notes: String,
});

const sterilizationCycleSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  cycleNumber: String,
  autoclaveName: String,
  date: String,
  time: String,
  temperatureC: Number,
  pressureBar: Number,
  durationMin: Number,
  chemicalIndicatorPass: Boolean,
  biologicalIndicatorStatus: String,
  instrumentPackIds: [String],
  operatorName: String,
  notes: String,
  createdAt: String,
});

const labCaseSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  labName: String,
  technicianName: String,
  category: String,
  patientId: { type: String, index: true },
  patientCode: String,
  toothNumbers: [Number],
  shade: String,
  dispatchedAt: String,
  expectedAt: String,
  receivedAt: String,
  cost: Number,
  status: String,
  notes: String,
});

const notificationLogSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  channel: String,
  recipient: String,
  patientId: String,
  bookingId: String,
  templateKey: String,
  subject: String,
  messagePreview: String,
  status: String,
  attempts: Number,
  providerResponse: String,
  errorMessage: String,
  createdAt: String,
  updatedAt: String,
});

function modelOf(name: string, schema: mongoose.Schema): mongoose.Model<any> {
  return (mongoose.models[name] as mongoose.Model<any>) || mongoose.model<any>(name, schema);
}

export const Booking = modelOf("Booking", bookingSchema);
export const BookingSlotCounter = modelOf("BookingSlotCounter", bookingSlotCounterSchema);
export const BlogPost = modelOf("BlogPost", blogPostSchema);
export const CmsPage = modelOf("CmsPage", cmsPageSchema);
export const Patient = modelOf("Patient", patientSchema);
export const Transaction = modelOf("Transaction", transactionSchema);
export const Invoice = modelOf("Invoice", invoiceSchema);
export const CashRegisterClosing = modelOf("CashRegisterClosing", cashClosingSchema);
export const Testimonial = modelOf("Testimonial", testimonialSchema);
export const Message = modelOf("Message", messageSchema);
export const Config = modelOf("Config", configSchema);
export const ImageModel = modelOf("Image", imageSchema);
export const PrivateFile = modelOf("PrivateFile", privateFileSchema);
export const Service = modelOf("Service", serviceSchema);
export const OtpChallenge = modelOf("OtpChallenge", otpChallengeSchema);
export const RevokedToken = modelOf("RevokedToken", revokedTokenSchema);
export const StaffMember = modelOf("StaffMember", staffMemberSchema);
export const ActiveSession = modelOf("ActiveSession", activeSessionSchema);
export const LoginHistory = modelOf("LoginHistory", loginHistorySchema);
export const AuditLog = modelOf("AuditLog", auditLogSchema);
export const ClinicBranch = modelOf("ClinicBranch", clinicBranchSchema);
export const DoctorProfile = modelOf("DoctorProfile", doctorProfileSchema);
export const RoomUnit = modelOf("RoomUnit", roomUnitSchema);
export const StaffSchedule = modelOf("StaffSchedule", staffScheduleSchema);
export const WaitingListEntry = modelOf("WaitingListEntry", waitingListSchema);
export const ClinicTask = modelOf("ClinicTask", clinicTaskSchema);
export const StaffNotification = modelOf("StaffNotification", staffNotificationSchema);
export const TreatmentPlan = modelOf("TreatmentPlan", treatmentPlanSchema);
export const PeriodontalRecordModel = modelOf("PeriodontalRecord", periodontalSchema);
export const ConsentTemplate = modelOf("ConsentTemplate", consentTemplateSchema);
export const ConsentDocument = modelOf("ConsentDocument", consentDocumentSchema);
export const Supplier = modelOf("Supplier", supplierSchema);
export const InventoryItem = modelOf("InventoryItem", inventoryItemSchema);
export const InventoryLedger = modelOf("InventoryLedger", inventoryLedgerSchema);
export const PurchaseOrder = modelOf("PurchaseOrder", purchaseOrderSchema);
export const EquipmentAsset = modelOf("EquipmentAsset", equipmentAssetSchema);
export const SterilizationCycle = modelOf("SterilizationCycle", sterilizationCycleSchema);
export const LabCase = modelOf("LabCase", labCaseSchema);
export const NotificationLog = modelOf("NotificationLog", notificationLogSchema);
