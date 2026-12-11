export interface ApiSuccess<T> {
  data: T;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

export type StaffRole = "admin" | "doctor" | "receptionist";

export interface StaffUser {
  id: string;
  username: string;
  fullName: string;
  role: StaffRole;
  doctorId?: string;
  active: boolean;
  mustChangePassword: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ServiceStepItem {
  title: string;
  description: string;
}

export interface ServiceFaqItem {
  question: string;
  answer: string;
}

export interface ServiceItem {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  iconName: string;
  coverImage: string;
  priceFrom: number;
  priceTo?: number;
  durationMinutes: number;
  sessionsCount: string;
  recoveryTime: string;
  idealFor: string[];
  steps: ServiceStepItem[];
  faqs: ServiceFaqItem[];
  active: boolean;
  order: number;
}

export interface WeeklyScheduleDay {
  dayOfWeek: number; // 0 = Saturday .. 6 = Friday (Jalali week)
  enabled: boolean;
  startTime: string; // "09:00"
  endTime: string; // "20:00"
  breakStart?: string; // "13:30"
  breakEnd?: string; // "14:30"
  slotDurationMinutes: number;
}

export interface DoctorItem {
  id: string;
  slug: string;
  fullName: string;
  specialty: string;
  medicalCouncilNumber: string;
  bio: string;
  education: string;
  experienceYears: number;
  avatarUrl: string;
  serviceIds: string[];
  weeklySchedule: WeeklyScheduleDay[];
  daysOff: string[]; // ISO YYYY-MM-DD
  active: boolean;
}

export type BookingStatus = "pending" | "approved" | "cancelled" | "completed" | "no_show";

export interface BookingItem {
  id: string;
  trackingCode: string;
  serviceId: string;
  doctorId: string;
  dateIso: string; // YYYY-MM-DD (Gregorian ISO)
  timeSlot: string; // "HH:mm"
  fullName: string;
  phone: string;
  nationalId?: string;
  email?: string;
  isFirstVisit: boolean;
  notes?: string;
  status: BookingStatus;
  adminNote?: string;
  patientId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TimeSlotInfo {
  time: string;
  available: boolean;
  reason?: string;
}

export interface DayAvailability {
  dateIso: string;
  isClosed: boolean;
  closedReason?: string;
  slots: TimeSlotInfo[];
}

export type ToothStatus =
  | "healthy"
  | "decayed"
  | "filled"
  | "root_canal"
  | "crown"
  | "implant"
  | "missing"
  | "extract_needed";

export type ToothSurface = "M" | "O" | "D" | "B" | "L";

export interface ToothRecord {
  status: ToothStatus;
  surfaces?: Partial<Record<ToothSurface, ToothStatus>>;
  note?: string;
  updatedAt?: string;
}

export type DentalChartMap = Record<string, ToothRecord>;

export const FDI_ADULT_TEETH: readonly string[] = [
  "18", "17", "16", "15", "14", "13", "12", "11",
  "21", "22", "23", "24", "25", "26", "27", "28",
  "48", "47", "46", "45", "44", "43", "42", "41",
  "31", "32", "33", "34", "35", "36", "37", "38"
] as const;

export const FDI_PRIMARY_TEETH: readonly string[] = [
  "55", "54", "53", "52", "51",
  "61", "62", "63", "64", "65",
  "85", "84", "83", "82", "81",
  "71", "72", "73", "74", "75"
] as const;

const UNIVERSAL_TO_FDI_MAP: Record<string, string> = {
  "1": "18", "2": "17", "3": "16", "4": "15", "5": "14", "6": "13", "7": "12", "8": "11",
  "9": "21", "10": "22", "11": "23", "12": "24", "13": "25", "14": "26", "15": "27", "16": "28",
  "17": "38", "18": "37", "19": "36", "20": "35", "21": "34", "22": "33", "23": "32", "24": "31",
  "25": "41", "26": "42", "27": "43", "28": "44", "29": "45", "30": "46", "31": "47", "32": "48"
};

export function migrateUniversalToFdi(rawChart: Record<string, ToothStatus | ToothRecord>): DentalChartMap {
  const result: DentalChartMap = {};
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

export interface MedicalHistory {
  allergies: string;
  medications: string;
  systemicDiseases: string[];
  smoking: boolean;
  pregnancy: boolean;
  notes?: string;
}

export type TreatmentStatus = "planned" | "in_progress" | "completed";
export type TreatmentPriority = "low" | "medium" | "high";

export interface TreatmentPlanItem {
  id: string;
  serviceId?: string;
  title: string;
  toothNumbers: string[];
  price: number;
  status: TreatmentStatus;
  priority: TreatmentPriority;
  createdAt?: string;
}

export interface ClinicalVisitNote {
  id: string;
  dateIso: string;
  doctorName: string;
  summary: string;
  toothNumbers?: string[];
}

export interface PrescriptionDrug {
  name: string;
  dose: string;
  duration: string;
  instructions?: string;
}

export interface PrescriptionItem {
  id: string;
  dateIso: string;
  doctorName: string;
  diagnosis: string;
  drugs: PrescriptionDrug[];
}

export interface PatientDocument {
  id: string;
  title: string;
  category: "xray" | "photo" | "lab" | "other";
  url: string;
  uploadedAt: string;
}

export interface PatientChatMessage {
  id: string;
  sender: "patient" | "clinic";
  text: string;
  createdAt: string;
  read: boolean;
}

export interface PatientRecord {
  id: string;
  fullName: string;
  phone: string;
  nationalId?: string;
  email?: string;
  age?: number;
  gender: "female" | "male" | "other";
  bloodType?: string;
  medicalHistory: MedicalHistory;
  dentalChart: DentalChartMap;
  treatmentPlan: TreatmentPlanItem[];
  visitNotes: ClinicalVisitNote[];
  prescriptions: PrescriptionItem[];
  documents: PatientDocument[];
  chat: PatientChatMessage[];
  createdAt?: string;
  updatedAt?: string;
}

export type PaymentMethod = "cash" | "card" | "transfer" | "cheque";

export interface TransactionItem {
  id: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  dateIso: string;
  description: string;
  paymentMethod: PaymentMethod;
  chequeSayad?: string;
  chequeDueDateIso?: string;
  patientId?: string;
  invoiceId?: string;
  createdAt?: string;
}

export interface InvoiceLineItem {
  title: string;
  quantity: number;
  unitPrice: number;
}

export interface InstallmentItem {
  id: string;
  dueDateIso: string;
  amount: number;
  paid: boolean;
  paidAt?: string;
  paymentMethod?: PaymentMethod;
  chequeSayad?: string;
}

export interface InvoiceItem {
  id: string;
  patientId: string;
  items: InvoiceLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  status: "unpaid" | "partial" | "paid";
  installments: InstallmentItem[];
  createdAt: string;
}

export type ArticleStatus = "draft" | "scheduled" | "published";

export interface ArticleItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  coverImage: string;
  readTimeMinutes: number;
  status: ArticleStatus;
  publishedAt: string;
  authorName: string;
  seoTitle?: string;
  seoDescription?: string;
  featured: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GalleryCase {
  id: string;
  title: string;
  category: string;
  serviceId?: string;
  description: string;
  beforeUrl: string;
  afterUrl: string;
  patientConsentConfirmed: boolean;
  isDemo: boolean;
  published: boolean;
  createdAt?: string;
}

export type TestimonialStatus = "pending" | "approved" | "rejected";

export interface TestimonialItem {
  id: string;
  name: string;
  treatment: string;
  rating: number;
  comment: string;
  status: TestimonialStatus;
  showOnHome: boolean;
  isDemo: boolean;
  patientId?: string;
  bookingId?: string;
  createdAt: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
  order: number;
  active: boolean;
}

export type ContactMessageStatus = "unread" | "read" | "archived";

export interface ContactMessageItem {
  id: string;
  name: string;
  phone: string;
  email?: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  adminReply?: string;
  createdAt: string;
}

export interface TrustStatItem {
  label: string;
  value: string;
  isDemo?: boolean;
}

export interface InsuranceItem {
  id: string;
  name: string;
  coverageNote: string;
  active: boolean;
}

export interface LegalPageItem {
  privacyHtml: string;
  termsHtml: string;
}

export interface NotificationTemplates {
  bookingConfirmed: string;
  bookingReminder: string;
  bookingCancelled: string;
  otpMessage: string;
}

export interface SiteSettings {
  clinicName: string;
  tagline: string;
  logoUrl?: string;
  phone: string;
  phoneRaw: string;
  emergencyPhone: string;
  emergencyBannerEnabled: boolean;
  emergencyBannerText: string;
  email: string;
  address: string;
  latitude: number;
  longitude: number;
  workingHoursText: string;
  workingHoursStructured: Array<{ days: string; hours: string }>;
  socialLinks: {
    instagram?: string;
    telegram?: string;
    whatsapp?: string;
    bale?: string;
    eitaa?: string;
  };
  heroHeadline: string;
  heroSubheadline: string;
  heroBadgeText: string;
  heroRatingText: string;
  aboutStory: string;
  aboutValues: string[];
  sterilizationProtocol: string;
  equipmentHighlights: string[];
  trustStats: TrustStatItem[];
  installmentMinDownPaymentPercent: number;
  installmentMaxMonths: number;
  installmentMonthlyInterestPercent: number;
  installmentDescription: string;
  insurances: InsuranceItem[];
  legalPages: LegalPageItem;
  trustBadgeHtml: string;
  notificationTemplates: NotificationTemplates;
}

export interface AiSettings {
  enabled: boolean;
  assistantName: string;
  greeting: string;
  systemPrompt: string;
  quickReplies: string[];
}

export interface ScheduleSettings {
  closedDatesIso: string[];
  bookingWindowDays: number;
  minNoticeHours: number;
  defaultSlotDurationMinutes: number;
}

export interface ActivityLogItem {
  id: string;
  actorId: string;
  actorUsername: string;
  actorRole: StaffRole;
  action: string;
  entity: string;
  entityId?: string;
  details?: string;
  createdAt: string;
}

export interface PublicBootstrapData {
  siteSettings: SiteSettings;
  aiPublic: {
    enabled: boolean;
    assistantName: string;
    greeting: string;
    quickReplies: string[];
  };
  services: ServiceItem[];
  doctors: DoctorItem[];
  gallery: GalleryCase[];
  testimonials: TestimonialItem[];
  faqs: FaqItem[];
  recentArticles: ArticleItem[];
  scheduleSettings: ScheduleSettings;
  zarinpalEnabled: boolean;
}

export interface PatientPortalData {
  patient: Omit<PatientRecord, "chat"> & { chat: PatientChatMessage[] };
  bookings: BookingItem[];
  transactions: TransactionItem[];
  invoices: InvoiceItem[];
  zarinpalEnabled: boolean;
}

export interface DashboardStats {
  todayBookingsCount: number;
  pendingBookingsCount: number;
  newPatientsThisMonth: number;
  monthIncome: number;
  monthExpense: number;
  unreadMessagesCount: number;
  pendingReviewsCount: number;
  todayBookings: BookingItem[];
  revenueByMonth: Array<{ month: string; income: number; expense: number }>;
  bookingsByService: Array<{ name: string; count: number }>;
}

export interface BackupPayload {
  exportedAt: string;
  version: string;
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
  siteSettings: SiteSettings;
  aiSettings: AiSettings;
  scheduleSettings: ScheduleSettings;
}

export interface ApiSuccessResponse<T> {
  data: T;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
  };
}

