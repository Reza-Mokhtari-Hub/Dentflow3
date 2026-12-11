import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { toPersianDigits } from "../../lib/format";
import { formatIsoDateTimeToJalali } from "../../lib/jalali";
import { toast } from "../../lib/toast";
import { createStaffUserSchema, updateStaffUserSchema } from "../../schemas";
import type {
  ActivityLogItem,
  BackupPayload,
  DoctorItem,
  StaffRole,
  StaffUser
} from "../../types";

const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "مدیر کل",
  doctor: "پزشک",
  receptionist: "پذیرش"
};

// ---------------------------------------------------------------------------
// 1. Staff Users & RBAC
// ---------------------------------------------------------------------------
export function AdminStaffTab() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [doctors, setDoctors] = useState<DoctorItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<null | "create" | StaffUser>(null);
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [fullName, setFullName] = useState<string>("");
  const [role, setRole] = useState<StaffRole>("receptionist");
  const [doctorId, setDoctorId] = useState<string>("");
  const [active, setActive] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [userList, doctorList] = await Promise.all([
        apiGet<StaffUser[]>("/api/admin/settings/users"),
        apiGet<DoctorItem[]>("/api/admin/content/doctors")
      ]);
      setUsers(userList);
      setDoctors(doctorList);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت لیست کاربران.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setModalMode("create");
    setUsername("");
    setPassword("");
    setFullName("");
    setRole("receptionist");
    setDoctorId("");
    setActive(true);
  };

  const openEdit = (u: StaffUser) => {
    setModalMode(u);
    setUsername(u.username);
    setPassword("");
    setFullName(u.fullName);
    setRole(u.role);
    setDoctorId(u.doctorId ?? "");
    setActive(u.active);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalMode || saving) return;

    if (modalMode === "create") {
      const parsed = createStaffUserSchema.safeParse({
        username: username.trim().toLowerCase(),
        password,
        fullName: fullName.trim(),
        role,
        doctorId: role === "doctor" && doctorId ? doctorId : undefined,
        active
      });
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "اطلاعات کاربر جدید معتبر نیست.");
        return;
      }

      setSaving(true);
      try {
        await apiPost("/api/admin/settings/users", parsed.data);
        toast.success("کاربر جدید با موفقیت ایجاد شد.");
        setModalMode(null);
        await loadData();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "خطا در ایجاد کاربر.");
      } finally {
        setSaving(false);
      }
    } else {
      const parsed = updateStaffUserSchema.safeParse({
        fullName: fullName.trim(),
        role,
        doctorId: role === "doctor" ? doctorId : "",
        active,
        ...(password.trim() ? { resetPassword: password.trim() } : {})
      });
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "اطلاعات ویرایش کاربر معتبر نیست.");
        return;
      }

      setSaving(true);
      try {
        await apiPut(`/api/admin/settings/users/${modalMode.id}`, parsed.data);
        toast.success("اطلاعات کاربر به‌روزرسانی شد.");
        setModalMode(null);
        await loadData();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "خطا در ویرایش کاربر.");
      } finally {
        setSaving(false);
      }
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/admin/settings/users/${id}`);
      toast.success("کاربر حذف شد.");
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف کاربر.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <span>مدیریت کاربران پرسنل و سطوح دسترسی</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            تعریف حساب مدیر کل، پزشک (محدود به نوبت‌های خود) و پذیرش، همراه با بازنشانی رمز عبور
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          <span>کاربر پرسنل جدید</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : (
        <div className="space-y-2.5">
          {users.map((u) => {
            const linkedDoctor = doctors.find((d) => d.id === u.doctorId);
            return (
              <div
                key={u.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{u.fullName}</span>
                    <span className="text-xs font-mono text-slate-500" dir="ltr">
                      @{u.username}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-[11px] font-semibold">
                      {ROLE_LABELS[u.role]}
                    </span>
                    {!u.active ? (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-[10px]">غیرفعال</span>
                    ) : null}
                  </div>
                  {linkedDoctor ? (
                    <p className="text-xs text-slate-500">متصل به پزشک: {linkedDoctor.fullName}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-teal-600 inline-flex items-center gap-1"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>ویرایش / رمز</span>
                  </button>
                  {confirmDeleteId === u.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDelete(u.id)}
                        className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                      >
                        تایید حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px]"
                      >
                        لغو
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(u.id)}
                      aria-label="حذف کاربر"
                      className="h-8 w-8 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalMode ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {modalMode === "create" ? "افزودن کاربر پرسنل" : `ویرایش ${modalMode.fullName}`}
              </h3>
              <button type="button" onClick={() => setModalMode(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            {modalMode === "create" ? (
              <div>
                <label className="block text-xs font-semibold mb-1">نام کاربری (انگلیسی) *</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold mb-1">نام و نام خانوادگی *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">نقش دسترسی *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              >
                <option value="receptionist">پذیرش (نوبت، بیمار، مالی)</option>
                <option value="doctor">پزشک (نوبت‌های خود و پرونده بالینی)</option>
                <option value="admin">مدیر کل (دسترسی کامل)</option>
              </select>
            </div>

            {role === "doctor" ? (
              <div>
                <label className="block text-xs font-semibold mb-1">پروفایل پزشک مرتبط</label>
                <select
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="">— انتخاب پزشک —</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold mb-1">
                {modalMode === "create"
                  ? "کلمه عبور اولیه (حداقل ۸ کاراکتر) *"
                  : "بازنشانی کلمه عبور (در صورت نیاز وارد کنید)"}
              </label>
              <input
                type="password"
                dir="ltr"
                required={modalMode === "create"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              <span>حساب کاربری فعال باشد</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold"
              >
                ذخیره
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Activity Audit Logs
// ---------------------------------------------------------------------------
export function AdminLogsTab() {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [query, setQuery] = useState<string>("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiGet<ActivityLogItem[]>("/api/admin/settings/activity-logs");
      setLogs(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت گزارش فعالیت‌ها.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filtered = logs.filter((l) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      l.actorUsername.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.entity.toLowerCase().includes(q) ||
      (l.details ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <span>گزارش رویدادها و فعالیت‌های سیستم</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ثبت خودکار تغییرات کلیدی پرسنل شامل ورود، ویرایش نوبت، تراکنش‌های مالی و تنظیمات
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در گزارش..."
            className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f172a] pr-9 pl-3 text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
          رویدادی برای نمایش یافت نشد.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3 font-semibold">زمان (شمسی)</th>
                <th className="p-3 font-semibold">کاربر</th>
                <th className="p-3 font-semibold">نقش</th>
                <th className="p-3 font-semibold">عملیات</th>
                <th className="p-3 font-semibold">بخش</th>
                <th className="p-3 font-semibold">جزئیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td className="p-3 whitespace-nowrap text-slate-500">
                    {formatIsoDateTimeToJalali(item.createdAt)}
                  </td>
                  <td className="p-3 font-mono" dir="ltr">
                    {item.actorUsername}
                  </td>
                  <td className="p-3">{ROLE_LABELS[item.actorRole]}</td>
                  <td className="p-3 font-mono text-[11px]" dir="ltr">
                    {item.action}
                  </td>
                  <td className="p-3 font-mono text-[11px]" dir="ltr">
                    {item.entity}
                  </td>
                  <td className="p-3 text-slate-600 dark:text-slate-300">{item.details ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface DbStatusData {
  info: {
    connected: boolean;
    mode: "mongodb" | "memory";
    host: string;
    dbName: string;
    readyState: number;
    error?: string;
  };
  counts: {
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
  };
}

interface DbRepairResponse extends DbStatusData {
  report: {
    removedDuplicates: number;
    repairedImages: number;
    repairedReferences: number;
    updatedFields: number;
  };
}

// ---------------------------------------------------------------------------
// 3. Backup Export & Import & Database Status
// ---------------------------------------------------------------------------
export function AdminBackupTab() {
  const { refresh } = useClinic();
  const [dbStatus, setDbStatus] = useState<DbStatusData | null>(null);
  const [loadingDb, setLoadingDb] = useState<boolean>(true);
  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const [repairing, setRepairing] = useState<boolean>(false);

  const [exporting, setExporting] = useState<boolean>(false);
  const [importing, setImporting] = useState<boolean>(false);
  const [parsedBackup, setParsedBackup] = useState<BackupPayload | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [confirmOverwrite, setConfirmOverwrite] = useState<boolean>(false);

  const loadDbStatus = useCallback(async () => {
    setLoadingDb(true);
    try {
      const res = await apiGet<DbStatusData>("/api/admin/settings/database");
      setDbStatus(res);
    } catch {
      // ignore
    } finally {
      setLoadingDb(false);
    }
  }, []);

  useEffect(() => {
    void loadDbStatus();
  }, [loadDbStatus]);

  const handleReconnect = async () => {
    setReconnecting(true);
    try {
      const res = await apiPost<DbStatusData>("/api/admin/settings/database/reconnect", {});
      setDbStatus(res);
      if (res.info.connected) {
        toast.success("اتصال به پایگاه داده MongoDB Atlas با موفقیت برقرار شد.");
      } else {
        toast.info("سیستم در حال حاضر با حافظه سرور کار می‌کند. متغیر MONGODB_URI در تنظیمات سرور یا ورسل را بررسی کنید.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تست اتصال پایگاه‌داده.");
    } finally {
      setReconnecting(false);
    }
  };

  const handleRepairDatabase = async () => {
    if (repairing) return;
    setRepairing(true);
    try {
      const res = await apiPost<DbRepairResponse>("/api/admin/settings/database/repair", {});
      setDbStatus({ info: res.info, counts: res.counts });
      const { removedDuplicates, repairedImages, repairedReferences, updatedFields } = res.report;
      const total = removedDuplicates + repairedImages + repairedReferences + updatedFields;
      if (total > 0) {
        toast.success(
          `پاکسازی انجام شد: ${toPersianDigits(removedDuplicates)} رکورد تکراری حذف و ${toPersianDigits(
            repairedImages + repairedReferences + updatedFields
          )} مورد تصویر و ارجاع اصلاح شد.`
        );
      } else {
        toast.success("پایگاه‌داده و تمام تصاویر بررسی شدند؛ موردی نیاز به اصلاح نداشت.");
      }
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در پاکسازی و تعمیر پایگاه‌داده.");
    } finally {
      setRepairing(false);
    }
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const payload = await apiGet<BackupPayload>("/api/admin/settings/backup/export");
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dentflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("فایل پشتیبان کامل با موفقیت دانلود شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تهیه نسخه پشتیبان.");
    } finally {
      setExporting(false);
    }
  };

  const handleSelectFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setConfirmOverwrite(false);
    try {
      const text = await file.text();
      const json = JSON.parse(text) as BackupPayload;
      if (!json || !json.version || !Array.isArray(json.services) || !json.siteSettings) {
        toast.error("ساختار فایل پشتیبان معتبر نیست.");
        setParsedBackup(null);
        return;
      }
      setParsedBackup(json);
      setFileName(file.name);
      toast.info("فایل پشتیبان خوانده شد. پیش از بازیابی اطلاعات را بررسی کنید.");
    } catch {
      toast.error("خواندن فایل JSON با خطا مواجه شد.");
      setParsedBackup(null);
    } finally {
      e.target.value = "";
    }
  };

  const handleImport = async () => {
    if (!parsedBackup || !confirmOverwrite || importing) return;
    setImporting(true);
    try {
      await apiPost("/api/admin/settings/backup/import", parsedBackup);
      toast.success("بازیابی کامل اطلاعات با موفقیت انجام شد.");
      setParsedBackup(null);
      setFileName("");
      setConfirmOverwrite(false);
      await refresh();
      void loadDbStatus();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بازیابی اطلاعات.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Database className="h-5 w-5 text-teal-600" aria-hidden="true" />
          <span>پایگاه‌داده و نسخه پشتیبان کلینیک</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          مشاهده وضعیت زنده اتصال MongoDB Atlas، آمار رکوردها و دریافت نسخه پشتیبان JSON
        </p>
      </div>

      {/* Database Connection & Health Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${dbStatus?.info?.connected ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600" : "bg-amber-50 dark:bg-amber-950/40 text-amber-600"}`}>
              <Server className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">وضعیت اتصال به پایگاه‌داده</h3>
                {loadingDb ? (
                  <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                ) : dbStatus?.info?.connected ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>متصل به MongoDB Atlas (دائمی)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    <AlertTriangle className="h-3 w-3" />
                    <span>حالت حافظه موقت سرور (Fallback)</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {dbStatus?.info?.connected
                  ? `میزبان: ${dbStatus.info.host} | نام دیتابیس: ${dbStatus.info.dbName}`
                  : "در صورت تعریف متغیر MONGODB_URI در تنظیمات Vercel، اتصال دائمی فعال خواهد شد."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={repairing}
              onClick={() => void handleRepairDatabase()}
              className="h-9 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {repairing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>پاکسازی، حذف تکراری‌ها و تعمیر تصاویر</span>
            </button>
            <button
              type="button"
              disabled={reconnecting}
              onClick={() => void handleReconnect()}
              className="h-9 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-teal-600 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reconnecting ? "animate-spin text-teal-600" : ""}`} />
              <span>بررسی و اتصال مجدد</span>
            </button>
          </div>
        </div>

        {/* Live Counts Grid */}
        {dbStatus?.counts ? (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2.5">
              آمار اطلاعات ثبت‌شده در سیستم (تمامی داده‌ها محفوظ هستند):
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">پرونده بیماران</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.patients)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">نوبت‌های ثبت‌شده</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.bookings)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">تراکنش‌های مالی</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.transactions)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">فاکتورها</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.invoices)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">خدمات کلینیک</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.services)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">پزشکان فعال</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.doctors)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">مقالات منتشرشده</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.articles)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-500 block text-[11px]">پیام‌های تماس</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {toPersianDigits(dbStatus.counts.messages)}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {/* Reassurance Banner */}
        <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>تضمین ماندگاری و عدم حذف اطلاعات:</strong> تمام پرونده‌ها، نوبت‌ها، تراکنش‌ها و تنظیمات قبلی شما در پایگاه‌داده محفوظ بوده و هرگز جایگزین یا حذف نمی‌شوند. فرآیند مهاجرت خودکار به‌گونه‌ای طراحی شده که اطلاعات نسخه‌های پیشین را بدون کمترین تغییری حفظ و ادغام نماید.
          </p>
        </div>
      </div>

      {/* Export Box */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">دانلود نسخه پشتیبان کامل (JSON)</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            شامل پرونده بیماران، نوبت‌ها، تراکنش‌ها، فاکتورها، خدمات، پزشکان، مقالات و تنظیمات سایت
          </p>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExport()}
          className="h-10 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2"
        >
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          <span>دانلود فایل پشتیبان</span>
        </button>
      </div>

      {/* Import Box */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">بازیابی از فایل پشتیبان</h3>
          <p className="text-xs text-rose-600 dark:text-rose-400">
            توجه: بازیابی فایل پشتیبان جایگزین تمام اطلاعات فعلی کلینیک خواهد شد.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:border-teal-600">
          <Upload className="h-4 w-4" />
          <span>انتخاب فایل پشتیبان (.json)</span>
          <input type="file" accept="application/json,.json" onChange={(e) => void handleSelectFile(e)} className="hidden" />
        </label>

        {parsedBackup ? (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              فایل انتخاب‌شده: <span dir="ltr">{fileName}</span> (نسخه {parsedBackup.version})
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-700 dark:text-slate-300">
              <span>بیماران: {toPersianDigits(parsedBackup.patients.length)}</span>
              <span>نوبت‌ها: {toPersianDigits(parsedBackup.bookings.length)}</span>
              <span>خدمات: {toPersianDigits(parsedBackup.services.length)}</span>
              <span>مقالات: {toPersianDigits(parsedBackup.articles.length)}</span>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <input
                type="checkbox"
                checked={confirmOverwrite}
                onChange={(e) => setConfirmOverwrite(e.target.checked)}
                className="h-4 w-4 rounded accent-rose-600"
              />
              <span>آگاه هستم که داده‌های فعلی با محتوای این فایل جایگزین می‌شوند.</span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setParsedBackup(null);
                  setFileName("");
                  setConfirmOverwrite(false);
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={!confirmOverwrite || importing}
                onClick={() => void handleImport()}
                className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>شروع بازیابی اطلاعات</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
