import React, { useState, useEffect, useCallback } from "react";
import {
  Calendar,
  FolderHeart,
  DollarSign,
  BookOpen,
  Settings,
  Image as ImageIcon,
  MessageSquare,
  Mail,
  Sparkles,
  BarChart3,
  Shield,
  LogOut,
  Lock,
  UserCheck,
  Loader2,
  Menu,
  X,
  Users,
  Package,
  FlaskConical,
  Bell,
  KeyRound,
} from "lucide-react";
import type {
  AiConfig,
  BlogPost,
  Booking,
  ClinicBranch,
  ClinicConfig,
  ContactMessage,
  DoctorProfile,
  Invoice,
  Patient,
  PermissionKey,
  RoomUnit,
  Service,
  StaffMember,
  StaffNotification,
  StaffSchedule,
  Testimonial,
  Transaction,
  TreatmentPlanRecord,
  WaitingListEntry,
} from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import BookingsTab from "./BookingsTab";
import PatientsTab from "./PatientsTab";
import BillingTab from "./BillingTab";
import ArticlesTab from "./ArticlesTab";
import ServicesTab from "./ServicesTab";
import GalleryTab from "./GalleryTab";
import ReviewsTab from "./ReviewsTab";
import ContactTab from "./ContactTab";
import AiTab from "./AiTab";
import AnalyticsTab from "./AnalyticsTab";
import SecurityTab from "./SecurityTab";
import StaffRbacTab from "./StaffRbacTab";
import InventorySterilizationTab from "./InventorySterilizationTab";
import LabCasesTab from "./LabCasesTab";
import TasksNotificationsTab from "./TasksNotificationsTab";

interface AdminPanelProps {
  clinicConfig: ClinicConfig;
  setClinicConfig: React.Dispatch<React.SetStateAction<ClinicConfig>>;
  aiConfig: AiConfig;
  setAiConfig: React.Dispatch<React.SetStateAction<AiConfig>>;
  services: Service[];
  setServices: React.Dispatch<React.SetStateAction<Service[]>>;
  blogPosts: BlogPost[];
  setBlogPosts: React.Dispatch<React.SetStateAction<BlogPost[]>>;
  testimonials: Testimonial[];
  setTestimonials: React.Dispatch<React.SetStateAction<Testimonial[]>>;
  onExitToPublic: () => void;
}

type AdminTabId =
  | "bookings"
  | "patients"
  | "billing"
  | "tasks"
  | "inventory"
  | "lab"
  | "staff"
  | "articles"
  | "services"
  | "gallery"
  | "reviews"
  | "contact"
  | "ai"
  | "analytics"
  | "security";

interface AdminStateResponse {
  currentStaff?: StaffMember | null;
  patients: Patient[];
  transactions: Transaction[];
  invoices: Invoice[];
  blogPosts: BlogPost[];
  testimonials: Testimonial[];
  messages: ContactMessage[];
  services: Service[];
  bookings: Booking[];
  clinicConfig: ClinicConfig;
  aiConfig: AiConfig;
  branches?: ClinicBranch[];
  doctors?: DoctorProfile[];
  rooms?: RoomUnit[];
  schedules?: StaffSchedule[];
  waitingList?: WaitingListEntry[];
  treatmentPlans?: TreatmentPlanRecord[];
  staffNotifications?: StaffNotification[];
}

const ROLE_LABELS_FA: Record<string, string> = {
  owner: "مالک / مدیرکل",
  clinic_manager: "مدیر داخلی کلینیک",
  receptionist: "پذیرش و نوبت‌دهی",
  dentist: "دندانپزشک",
  dental_assistant: "دستیار دندانپزشک",
  accountant: "حسابدار",
  content_manager: "مدیر محتوا",
  inventory_manager: "مدیر انبار و تجهیزات",
};

export default function AdminPanel({
  clinicConfig,
  setClinicConfig,
  aiConfig,
  setAiConfig,
  services,
  setServices,
  blogPosts,
  setBlogPosts,
  testimonials,
  setTestimonials,
  onExitToPublic,
}: AdminPanelProps) {
  const [checkingSession, setCheckingSession] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [currentStaff, setCurrentStaff] = useState<StaffMember | null>(null);

  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabId>("bookings");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingState, setLoadingState] = useState(false);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [branches, setBranches] = useState<ClinicBranch[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [rooms, setRooms] = useState<RoomUnit[]>([]);
  const [schedules, setSchedules] = useState<StaffSchedule[]>([]);
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<TreatmentPlanRecord[]>([]);
  const [staffNotifications, setStaffNotifications] = useState<StaffNotification[]>([]);

  const hasAnyPermission = useCallback(
    (staff: StaffMember | null, required?: PermissionKey[]) => {
      if (!required || required.length === 0) return true;
      if (!staff || staff.role === "owner") return true;
      return required.some((perm) => (staff.permissions || []).includes(perm));
    },
    []
  );

  const loadAdminState = async (tokenOverride?: string | null) => {
    setLoadingState(true);
    try {
      const data = await apiFetch<AdminStateResponse>("/api/admin/state", {
        token: tokenOverride ?? adminToken,
      });
      if (data.currentStaff !== undefined) {
        setCurrentStaff(data.currentStaff);
      }
      setPatients(data.patients || []);
      setTransactions(data.transactions || []);
      setInvoices(data.invoices || []);
      setBookings(data.bookings || []);
      setMessages(data.messages || []);
      if (data.blogPosts) setBlogPosts(data.blogPosts);
      if (data.testimonials) setTestimonials(data.testimonials);
      if (data.services) setServices(data.services);
      if (data.clinicConfig) setClinicConfig(data.clinicConfig);
      if (data.aiConfig) setAiConfig(data.aiConfig);
      if (data.branches) setBranches(data.branches);
      if (data.doctors) setDoctors(data.doctors);
      if (data.rooms) setRooms(data.rooms);
      if (data.schedules) setSchedules(data.schedules);
      if (data.waitingList) setWaitingList(data.waitingList);
      if (data.treatmentPlans) setTreatmentPlans(data.treatmentPlans);
      if (data.staffNotifications) setStaffNotifications(data.staffNotifications);

      if (data.currentStaff && data.currentStaff.role !== "owner") {
        const navPerms: Array<{ id: AdminTabId; perms?: PermissionKey[] }> = [
          { id: "bookings", perms: ["bookings:read"] },
          { id: "patients", perms: ["patients:read", "clinical:read"] },
          { id: "billing", perms: ["billing:read"] },
          { id: "tasks", perms: ["tasks:read", "notifications:read", "integrations:write"] },
          { id: "inventory", perms: ["inventory:read", "sterilization:write"] },
          { id: "lab", perms: ["lab:read"] },
          { id: "staff", perms: ["staff:read"] },
          { id: "articles", perms: ["cms:read", "cms:write"] },
          { id: "services", perms: ["cms:read", "cms:write"] },
          { id: "analytics", perms: ["bi:read", "billing:read", "bookings:read"] },
          { id: "security" },
        ];
        const firstAllowed = navPerms.find((n) => hasAnyPermission(data.currentStaff || null, n.perms));
        if (firstAllowed) {
          setActiveTab((prev) => {
            const prevRule = navPerms.find((n) => n.id === prev);
            return prevRule && hasAnyPermission(data.currentStaff || null, prevRule.perms)
              ? prev
              : firstAllowed.id;
          });
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بارگذاری اطلاعات پنل مدیریت.");
    } finally {
      setLoadingState(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ authenticated: boolean; username?: string; needsBootstrap: boolean; staff?: StaffMember | null }>(
      "/api/admin/session"
    )
      .then((res) => {
        if (cancelled) return;
        setNeedsBootstrap(res.needsBootstrap);
        if (res.authenticated && res.username) {
          setAuthenticated(true);
          setAdminUsername(res.username);
          if (res.staff) setCurrentStaff(res.staff);
          void loadAdminState(null);
        }
      })
      .catch(() => {
        if (!cancelled) setAuthenticated(false);
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginPassword.length < 8) {
      toast.error("کلمه عبور مدیر باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (loginPassword !== confirmPassword) {
      toast.error("کلمه عبور و تکرار آن مطابقت ندارند.");
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await apiFetch<{ username: string; token: string; staff?: StaffMember }>("/api/admin/bootstrap", {
        method: "POST",
        body: JSON.stringify({ username: loginUsername.trim(), password: loginPassword }),
      });
      setNeedsBootstrap(false);
      setAuthenticated(true);
      setAdminUsername(res.username);
      setAdminToken(res.token);
      if (res.staff) setCurrentStaff(res.staff);
      toast.success("حساب مدیر کلینیک راه‌اندازی و وارد شد.");
      await loadAdminState(res.token);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در راه‌اندازی حساب مدیر.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
          ...(mfaRequired && totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
        }),
      });
      const res = (await response.json()) as {
        ok?: boolean;
        mfaRequired?: boolean;
        username?: string;
        token?: string;
        staff?: StaffMember;
        error?: string;
      };

      if (!response.ok) {
        if (res.mfaRequired) {
          setMfaRequired(true);
          toast.info(res.error || "کد ۶ رقمی تایید دومرحله‌ای را وارد کنید.");
        } else {
          toast.error(res.error || "نام کاربری یا کلمه عبور نادرست است.");
        }
        return;
      }

      setAuthenticated(true);
      setAdminUsername(res.username || loginUsername.trim());
      setAdminToken(res.token || null);
      if (res.staff) setCurrentStaff(res.staff);
      setLoginPassword("");
      setTotpCode("");
      setMfaRequired(false);
      toast.success("ورود به پنل مدیریت با موفقیت انجام شد.");
      await loadAdminState(res.token || null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در برقراری ارتباط با سرور.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/admin/logout", { method: "POST", token: adminToken });
    } catch {
      // clear client state regardless
    }
    setAuthenticated(false);
    setAdminToken(null);
    setAdminUsername("");
    setCurrentStaff(null);
    setMfaRequired(false);
    setTotpCode("");
    onExitToPublic();
  };

  if (checkingSession) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-teal-700 dark:text-teal-400" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="max-w-md mx-auto my-12 px-4 text-right">
        <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              {needsBootstrap ? <UserCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {needsBootstrap ? "راه‌اندازی اولیه حساب مدیر کلینیک" : "ورود به پنل مدیریت دنت فلو"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {needsBootstrap
                  ? "برای امنیت کلینیک، نام کاربری و رمز عبور اختصاصی مدیر را تعیین کنید."
                  : "برای دسترسی به پرونده بیماران، نوبت‌ها و امور مالی وارد شوید."}
              </p>
            </div>
          </div>

          <form onSubmit={needsBootstrap ? handleBootstrap : handleLogin} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                نام کاربری (انگلیسی)
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="dr.mokhtari"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-left"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                کلمه عبور {needsBootstrap ? "(حداقل ۸ کاراکتر)" : ""}
              </label>
              <input
                type="password"
                required
                dir="ltr"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-left"
              />
            </div>

            {mfaRequired && !needsBootstrap && (
              <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 space-y-2">
                <label className="text-xs font-extrabold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" />
                  <span>کد ۶ رقمی تایید دومرحله‌ای (Authenticator)</span>
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-center font-mono text-base font-black tracking-widest"
                />
              </div>
            )}

            {needsBootstrap && (
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  تکرار کلمه عبور
                </label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-left"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-extrabold"
            >
              {authSubmitting
                ? "در حال بررسی..."
                : needsBootstrap
                ? "ساخت حساب مدیر و ورود"
                : mfaRequired
                ? "تایید کد دومرحله‌ای و ورود"
                : "ورود به داشبورد"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const allNavItems: Array<{
    id: AdminTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    perms?: PermissionKey[];
  }> = [
    { id: "bookings", label: "نوبت‌ها و زمان‌بندی", icon: Calendar, perms: ["bookings:read"] },
    { id: "patients", label: "پرونده بیماران (EHR)", icon: FolderHeart, perms: ["patients:read", "clinical:read"] },
    { id: "billing", label: "مالی، صندوق و فاکتور", icon: DollarSign, perms: ["billing:read"] },
    { id: "tasks", label: "وظایف، اعلان‌ها و درگاه", icon: Bell, perms: ["tasks:read", "notifications:read", "integrations:write"] },
    { id: "inventory", label: "انبار، تجهیزات و استریل", icon: Package, perms: ["inventory:read", "sterilization:write"] },
    { id: "lab", label: "لابراتوار دندانسازی", icon: FlaskConical, perms: ["lab:read"] },
    { id: "staff", label: "پرسنل و دسترسی (RBAC)", icon: Users, perms: ["staff:read"] },
    { id: "articles", label: "مقالات و صفحات CMS", icon: BookOpen, perms: ["cms:read", "cms:write"] },
    { id: "services", label: "خدمات و تعرفه‌ها", icon: Settings, perms: ["cms:read", "cms:write"] },
    { id: "gallery", label: "گالری قبل و بعد", icon: ImageIcon, perms: ["cms:read", "cms:write"] },
    { id: "reviews", label: "دیدگاه بیماران", icon: MessageSquare, perms: ["cms:read", "cms:write"] },
    { id: "contact", label: "پیام‌ها و تنظیمات مطب", icon: Mail, perms: ["cms:read", "settings:write", "bookings:read"] },
    { id: "ai", label: "دستیار هوشمند", icon: Sparkles, perms: ["cms:write", "settings:write"] },
    { id: "analytics", label: "هوش تجاری و آمار (BI)", icon: BarChart3, perms: ["bi:read", "billing:read", "bookings:read"] },
    { id: "security", label: "امنیت، MFA و پشتیبان", icon: Shield },
  ];
  const navItems = allNavItems.filter((item) => hasAnyPermission(currentStaff, item.perms));

  const unreadAlertsCount = staffNotifications.filter(
    (n) => !currentStaff || !(n.readByStaffIds || []).includes(currentStaff.id)
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-right">
      {/* Admin Top Header */}
      <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="منوی مدیریت"
            className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              داشبورد جامع مدیریت کلینیک دنت فلو
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
              <span>
                کاربر فعال: <span className="font-mono font-bold">{adminUsername}</span>
              </span>
              {currentStaff && (
                <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold">
                  {ROLE_LABELS_FA[currentStaff.role] || currentStaff.role}
                </span>
              )}
              {currentStaff?.mfaEnabled && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                  MFA فعال
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {hasAnyPermission(currentStaff, ["tasks:read", "notifications:read"]) && (
            <button
              type="button"
              onClick={() => setActiveTab("tasks")}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5"
            >
              <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>اعلان‌ها</span>
              {unreadAlertsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                  {unreadAlertsCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج امن</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside
          className={`lg:col-span-3 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-1 ${
            mobileMenuOpen ? "block" : "hidden lg:block"
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2.5 transition-colors ${
                  active
                    ? "bg-teal-700 text-white"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Active Tab Workspace */}
        <main className="lg:col-span-9 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 min-h-[540px]">
          {loadingState ? (
            <div className="h-72 flex items-center justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-teal-700 dark:text-teal-400" />
            </div>
          ) : (
            <>
              {activeTab === "bookings" && (
                <BookingsTab
                  bookings={bookings}
                  setBookings={setBookings}
                  services={services}
                  clinicConfig={clinicConfig}
                  adminToken={adminToken}
                  branches={branches}
                  doctors={doctors}
                  rooms={rooms}
                  schedules={schedules}
                  waitingList={waitingList}
                  canWriteBookings={hasAnyPermission(currentStaff, ["bookings:write"])}
                  canManageOperations={hasAnyPermission(currentStaff, ["settings:write", "staff:write", "bookings:write"])}
                />
              )}
              {activeTab === "patients" && (
                <PatientsTab
                  patients={patients}
                  setPatients={setPatients}
                  adminToken={adminToken}
                  currentStaff={currentStaff}
                  canWritePatient={hasAnyPermission(currentStaff, ["patients:write"])}
                  canReadClinical={hasAnyPermission(currentStaff, ["clinical:read"])}
                  canWriteClinical={hasAnyPermission(currentStaff, ["clinical:write"])}
                  canApproveRx={hasAnyPermission(currentStaff, ["prescriptions:approve"])}
                  canAccessPrivateStorage={hasAnyPermission(currentStaff, ["storage:private"])}
                  treatmentPlans={treatmentPlans}
                  setTreatmentPlans={setTreatmentPlans}
                  onRefreshAdminState={() => loadAdminState(adminToken)}
                />
              )}
              {activeTab === "billing" && (
                <BillingTab
                  transactions={transactions}
                  setTransactions={setTransactions}
                  invoices={invoices}
                  setInvoices={setInvoices}
                  patients={patients}
                  clinicConfig={clinicConfig}
                  adminToken={adminToken}
                  branches={branches}
                  canWriteBilling={hasAnyPermission(currentStaff, ["billing:write"])}
                  canExportBilling={hasAnyPermission(currentStaff, ["billing:export"])}
                />
              )}
              {activeTab === "tasks" && (
                <TasksNotificationsTab
                  patients={patients}
                  canWriteTasks={hasAnyPermission(currentStaff, ["tasks:write"])}
                  canWriteNotifications={hasAnyPermission(currentStaff, ["notifications:write"])}
                  canReadNotifications={hasAnyPermission(currentStaff, ["notifications:read"])}
                  canWriteIntegrations={hasAnyPermission(currentStaff, ["integrations:write"])}
                />
              )}
              {activeTab === "inventory" && (
                <InventorySterilizationTab
                  canWriteInventory={hasAnyPermission(currentStaff, ["inventory:write"])}
                  canWriteSterilization={hasAnyPermission(currentStaff, ["sterilization:write"])}
                />
              )}
              {activeTab === "lab" && (
                <LabCasesTab
                  patients={patients}
                  canWrite={hasAnyPermission(currentStaff, ["lab:write"])}
                />
              )}
              {activeTab === "staff" && (
                <StaffRbacTab
                  currentStaffId={currentStaff?.id}
                  canWrite={hasAnyPermission(currentStaff, ["staff:write"])}
                />
              )}
              {activeTab === "articles" && (
                <ArticlesTab
                  posts={blogPosts}
                  setPosts={setBlogPosts}
                  adminToken={adminToken}
                />
              )}
              {activeTab === "services" && (
                <ServicesTab
                  services={services}
                  setServices={setServices}
                  adminToken={adminToken}
                />
              )}
              {activeTab === "gallery" && (
                <GalleryTab
                  clinicConfig={clinicConfig}
                  setClinicConfig={setClinicConfig}
                  adminToken={adminToken}
                />
              )}
              {activeTab === "reviews" && (
                <ReviewsTab
                  testimonials={testimonials}
                  setTestimonials={setTestimonials}
                  adminToken={adminToken}
                />
              )}
              {activeTab === "contact" && (
                <ContactTab
                  clinicConfig={clinicConfig}
                  setClinicConfig={setClinicConfig}
                  messages={messages}
                  setMessages={setMessages}
                  adminToken={adminToken}
                  onRefreshMessages={() => loadAdminState(adminToken)}
                />
              )}
              {activeTab === "ai" && (
                <AiTab
                  aiConfig={aiConfig}
                  setAiConfig={setAiConfig}
                  adminToken={adminToken}
                />
              )}
              {activeTab === "analytics" && (
                <AnalyticsTab
                  bookings={bookings}
                  services={services}
                  transactions={transactions}
                  patients={patients}
                  doctors={doctors}
                />
              )}
              {activeTab === "security" && (
                <SecurityTab
                  currentUsername={adminUsername}
                  adminToken={adminToken}
                  currentStaff={currentStaff}
                  canReadStaffSecurity={hasAnyPermission(currentStaff, ["staff:read"])}
                  canWriteStaffSecurity={hasAnyPermission(currentStaff, ["staff:write"])}
                  onCredentialsRotated={(u, t) => {
                    setAdminUsername(u);
                    setAdminToken(t);
                  }}
                  onDataRestored={() => loadAdminState(adminToken)}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
