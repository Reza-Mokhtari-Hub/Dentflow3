import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  AlertCircle,
  BookOpen,
  Calendar,
  CreditCard,
  Database,
  HelpCircle,
  Image,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Users,
  X
} from "lucide-react";
import AdminArticlesTab from "../components/admin/AdminArticlesTab";
import AdminBookingsTab from "../components/admin/AdminBookingsTab";
import { AdminFaqsTab, AdminMessagesTab, AdminReviewsTab } from "../components/admin/AdminCommunityTab";
import AdminDashboardTab from "../components/admin/AdminDashboardTab";
import AdminDoctorsTab from "../components/admin/AdminDoctorsTab";
import AdminFinanceTab from "../components/admin/AdminFinanceTab";
import AdminGalleryTab from "../components/admin/AdminGalleryTab";
import AdminPatientsTab from "../components/admin/AdminPatientsTab";
import AdminServicesTab from "../components/admin/AdminServicesTab";
import AdminSettingsTab from "../components/admin/AdminSettingsTab";
import { AdminBackupTab, AdminLogsTab, AdminStaffTab } from "../components/admin/AdminSystemTab";
import { apiGet, apiPost, ApiClientError } from "../lib/api";
import { toast } from "../lib/toast";
import { changePasswordSchema, loginSchema } from "../schemas";
import type { StaffRole, StaffUser } from "../types";

export type AdminTabId =
  | "dashboard"
  | "bookings"
  | "patients"
  | "finance"
  | "services"
  | "doctors"
  | "gallery"
  | "articles"
  | "faqs"
  | "reviews"
  | "messages"
  | "settings"
  | "staff"
  | "logs"
  | "backup";

interface AuthMeResponse {
  user: StaffUser;
  usingMemoryFallback: boolean;
}

const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "مدیر کل",
  doctor: "پزشک",
  receptionist: "پذیرش"
};

interface NavItemConfig {
  id: AdminTabId;
  label: string;
  roles: StaffRole[];
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: "dashboard", label: "داشبورد و آمار", roles: ["admin", "doctor", "receptionist"], icon: LayoutDashboard },
  { id: "bookings", label: "نوبت‌ها و برنامه روزانه", roles: ["admin", "doctor", "receptionist"], icon: Calendar },
  { id: "patients", label: "پرونده بیماران و چارت", roles: ["admin", "doctor", "receptionist"], icon: Users },
  { id: "finance", label: "امور مالی و فاکتورها", roles: ["admin", "receptionist"], icon: CreditCard },
  { id: "services", label: "خدمات و تعرفه‌ها", roles: ["admin"], icon: Stethoscope },
  { id: "doctors", label: "پزشکان و برنامه کاری", roles: ["admin"], icon: UserCog },
  { id: "gallery", label: "گالری قبل و بعد", roles: ["admin"], icon: Image },
  { id: "articles", label: "مجله و مقالات (AI)", roles: ["admin"], icon: BookOpen },
  { id: "faqs", label: "سوالات متداول", roles: ["admin"], icon: HelpCircle },
  { id: "reviews", label: "دیدگاه بیماران", roles: ["admin"], icon: MessageSquare },
  { id: "messages", label: "پیام‌های تماس", roles: ["admin", "receptionist"], icon: Mail },
  { id: "settings", label: "تنظیمات و دستیار هوشمند", roles: ["admin"], icon: Settings },
  { id: "staff", label: "کاربران و دسترسی‌ها", roles: ["admin"], icon: ShieldCheck },
  { id: "logs", label: "گزارش فعالیت‌ها", roles: ["admin"], icon: Activity },
  { id: "backup", label: "پشتیبان‌گیری و بازیابی", roles: ["admin"], icon: Database }
];

export default function AdminPage() {
  const [checking, setChecking] = useState<boolean>(true);
  const [user, setUser] = useState<StaffUser | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTabId>("dashboard");
  const [jumpPatientId, setJumpPatientId] = useState<string | null>(null);

  // Login Form
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState<boolean>(false);

  // Change Password Form (forced or modal)
  const [pwModalOpen, setPwModalOpen] = useState<boolean>(false);
  const [currentPassword, setCurrentPassword] = useState<string>("");
  const [newPassword, setNewPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [changingPw, setChangingPw] = useState<boolean>(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const checkSession = useCallback(async () => {
    setChecking(true);
    try {
      const res = await apiGet<AuthMeResponse>("/api/auth/me");
      setUser(res.user);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setUser(null);
      } else {
        toast.error(err instanceof Error ? err.message : "خطا در بررسی نشست مدیریت.");
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loggingIn) return;
    const parsed = loginSchema.safeParse({ username, password });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "نام کاربری و کلمه عبور را وارد کنید.";
      setLoginError(msg);
      return;
    }

    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await apiPost<AuthMeResponse>("/api/auth/login", parsed.data);
      setUser(res.user);
      setPassword("");
      setActiveTab("dashboard");
      toast.success(`خوش آمدید، ${res.user.fullName}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "نام کاربری یا کلمه عبور نادرست است.";
      setLoginError(msg);
      toast.error(msg);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (changingPw) return;
    if (newPassword !== confirmPassword) {
      setPwError("کلمه عبور جدید و تکرار آن یکسان نیستند.");
      return;
    }

    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) {
      setPwError(parsed.error.issues[0]?.message || "فرمت کلمه عبور معتبر نیست.");
      return;
    }

    setChangingPw(true);
    setPwError(null);
    try {
      const res = await apiPost<{ user: StaffUser }>("/api/auth/change-password", parsed.data);
      setUser(res.user);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwModalOpen(false);
      toast.success("کلمه عبور با موفقیت تغییر یافت.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "خطا در تغییر کلمه عبور.";
      setPwError(msg);
      toast.error(msg);
    } finally {
      setChangingPw(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiPost("/api/auth/logout");
      setUser(null);
      toast.info("از پنل مدیریت خارج شدید.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در خروج.");
    }
  };

  if (checking) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
          <p className="text-sm">در حال بررسی دسترسی پنل مدیریت...</p>
        </div>
      </div>
    );
  }

  // Staff Login Gate
  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">ورود به پنل مدیریت کلینیک</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            دسترسی اختصاصی پزشکان، پذیرش و مدیریت کلینیک دنت‌فلو
          </p>
        </div>

        <form
          onSubmit={(e) => void handleLogin(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
        >
          <div>
            <label htmlFor="admin-username" className="block text-xs font-semibold mb-1.5">
              نام کاربری
            </label>
            <input
              id="admin-username"
              type="text"
              dir="ltr"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-left"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold mb-1.5">
              کلمه عبور
            </label>
            <input
              id="admin-password"
              type="password"
              dir="ltr"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-left"
            />
          </div>

          {loginError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {loggingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>ورود به پنل مدیریت</span>
          </button>
        </form>
      </div>
    );
  }

  // Forced First-Run Password Change Gate
  if (user.mustChangePassword) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-300">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            تغییر الزامی کلمه عبور اولیه
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            برای امنیت حساب مدیریت، پیش از ورود به داشبورد کلمه عبور پیش‌فرض را تغییر دهید.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">کلمه عبور فعلی</label>
            <input
              type="password"
              dir="ltr"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              کلمه عبور جدید (حداقل ۸ کاراکتر شامل حروف انگلیسی و عدد)
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">تکرار کلمه عبور جدید</label>
            <input
              type="password"
              dir="ltr"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
            />
          </div>

          {pwError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {pwError}
            </div>
          ) : null}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={changingPw}
              className="flex-1 h-11 rounded-xl bg-teal-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {changingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>ذخیره کلمه عبور و ورود</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 h-11 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              خروج
            </button>
          </div>
        </form>
      </div>
    );
  }

  const allowedNavItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentTabConfig = allowedNavItems.find((item) => item.id === activeTab) ?? allowedNavItems[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Admin Top Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">پنل مدیریت کلینیک دنت‌فلو</h1>
            <span className="px-2.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-semibold">
              {ROLE_LABELS[user.role]}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            کاربر فعال: {user.fullName} ({user.username})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPwError(null);
              setPwModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تغییر رمز عبور</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Main Split Shell */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-3 space-y-1">
          {allowedNavItems.map((item) => {
            const Icon = item.icon;
            const active = currentTabConfig.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? "bg-teal-600 text-white"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
              </button>
            );
          })}
        </aside>

        {/* Active Workspace */}
        <div className="lg:col-span-9 min-w-0">
          {currentTabConfig.id === "dashboard" ? (
            <AdminDashboardTab
              role={user.role}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          ) : null}

          {currentTabConfig.id === "bookings" ? (
            <AdminBookingsTab
              role={user.role}
              doctorId={user.doctorId}
              onOpenPatient={(patientId) => {
                setJumpPatientId(patientId);
                setActiveTab("patients");
              }}
            />
          ) : null}

          {currentTabConfig.id === "patients" ? (
            <AdminPatientsTab
              role={user.role}
              initialPatientId={jumpPatientId}
              onClearInitialPatient={() => setJumpPatientId(null)}
            />
          ) : null}

          {currentTabConfig.id === "finance" ? <AdminFinanceTab role={user.role} /> : null}

          {currentTabConfig.id === "services" ? <AdminServicesTab /> : null}
          {currentTabConfig.id === "doctors" ? <AdminDoctorsTab /> : null}
          {currentTabConfig.id === "gallery" ? <AdminGalleryTab /> : null}
          {currentTabConfig.id === "articles" ? <AdminArticlesTab /> : null}
          {currentTabConfig.id === "faqs" ? <AdminFaqsTab /> : null}
          {currentTabConfig.id === "reviews" ? <AdminReviewsTab /> : null}
          {currentTabConfig.id === "messages" ? <AdminMessagesTab /> : null}
          {currentTabConfig.id === "settings" ? <AdminSettingsTab /> : null}
          {currentTabConfig.id === "staff" ? <AdminStaffTab /> : null}
          {currentTabConfig.id === "logs" ? <AdminLogsTab /> : null}
          {currentTabConfig.id === "backup" ? <AdminBackupTab /> : null}
        </div>
      </div>

      {/* Voluntary Change Password Modal */}
      {pwModalOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleChangePassword(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">تغییر کلمه عبور</h3>
              <button type="button" onClick={() => setPwModalOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="password"
                dir="ltr"
                required
                placeholder="کلمه عبور فعلی"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
              />
              <input
                type="password"
                dir="ltr"
                required
                placeholder="کلمه عبور جدید (حروف انگلیسی + عدد، حداقل ۸ کاراکتر)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
              />
              <input
                type="password"
                dir="ltr"
                required
                placeholder="تکرار کلمه عبور جدید"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
              />
            </div>

            {pwError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {pwError}
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={changingPw}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold"
              >
                ذخیره تغییرات
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
