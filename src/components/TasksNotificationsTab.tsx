import React, { useEffect, useState } from "react";
import { CheckSquare, Bell, Send, RefreshCw, Settings2, CheckCircle2, AlertCircle } from "lucide-react";
import type {
  ClinicTask,
  IntegrationSettings,
  NotificationLog,
  Patient,
  StaffMember,
  StaffNotification,
} from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface TasksNotificationsTabProps {
  patients: Patient[];
  canWriteTasks: boolean;
  canWriteNotifications: boolean;
  canReadNotifications: boolean;
  canWriteIntegrations: boolean;
}

type SubView = "tasks" | "notifications" | "integrations";

export default function TasksNotificationsTab({
  patients,
  canWriteTasks,
  canWriteNotifications,
  canReadNotifications,
  canWriteIntegrations,
}: TasksNotificationsTabProps) {
  const [subView, setSubView] = useState<SubView>("tasks");

  // Tasks & Staff alerts
  const [tasks, setTasks] = useState<ClinicTask[]>([]);
  const [staffAlerts, setStaffAlerts] = useState<StaffNotification[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCategory, setTaskCategory] = useState<ClinicTask["category"]>("reception");
  const [taskPriority, setTaskPriority] = useState<ClinicTask["priority"]>("normal");
  const [taskAssigneeId, setTaskAssigneeId] = useState("");

  // Outbound patient notifications
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [channel, setChannel] = useState<"email" | "sms" | "whatsapp">("sms");
  const [recipient, setRecipient] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [subject, setSubject] = useState("یادآوری نوبت کلینیک دنت فلو");
  const [messageText, setMessageText] = useState("یادآوری نوبت مراجعه شما در کلینیک دنت فلو فردا ساعت ۱۰ صبح ثبت شده است.");
  const [isReminder, setIsReminder] = useState(true);

  // Integrations & Health
  const [integrations, setIntegrations] = useState<IntegrationSettings | null>(null);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [smsWebhookUrl, setSmsWebhookUrl] = useState("");
  const [smsApiKey, setSmsApiKey] = useState("");
  const [whatsappWebhookUrl, setWhatsappWebhookUrl] = useState("");
  const [whatsappToken, setWhatsappToken] = useState("");
  const [storageProvider, setStorageProvider] = useState<IntegrationSettings["storageProvider"]>("local_private");
  const [storageBucket, setStorageBucket] = useState("");

  const loadTasks = async () => {
    try {
      const res = await apiFetch<{ tasks: ClinicTask[]; notifications: StaffNotification[] }>("/api/tasks");
      setTasks(res.tasks || []);
      setStaffAlerts(res.notifications || []);
    } catch {
      // ignore if lacking tasks:read
    }
    try {
      const staffRes = await apiFetch<{ data: StaffMember[] }>("/api/staff");
      setStaffMembers(staffRes.data || []);
    } catch {
      // ignore if lacking staff:read
    }
  };

  const loadNotifications = async () => {
    if (!canReadNotifications) return;
    try {
      const res = await apiFetch<{ logs: NotificationLog[] }>("/api/admin/notifications");
      setLogs(res.logs || []);
    } catch {
      // ignore
    }
  };

  const loadIntegrations = async () => {
    if (!canWriteIntegrations) return;
    try {
      const res = await apiFetch<{ integrations: IntegrationSettings }>("/api/admin/integrations");
      setIntegrations(res.integrations);
      setSmsWebhookUrl(res.integrations.smsWebhookUrl || "");
      setWhatsappWebhookUrl(res.integrations.whatsappWebhookUrl || "");
      setStorageProvider(res.integrations.storageProvider || "local_private");
      setStorageBucket(res.integrations.storageBucket || "");
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadTasks();
    void loadNotifications();
    void loadIntegrations();
  }, []);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const assignee = staffMembers.find((s) => s.id === taskAssigneeId);
    try {
      await apiFetch("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: taskTitle.trim(),
          category: taskCategory,
          priority: taskPriority,
          assignedToId: assignee?.id || undefined,
          assignedToName: assignee?.fullName || undefined,
        }),
      });
      toast.success("وظیفه داخلی ثبت و برای همکار مربوطه ارسال شد.");
      setTaskTitle("");
      await loadTasks();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت وظیفه");
    }
  };

  const handleUpdateTaskStatus = async (id: string, status: ClinicTask["status"]) => {
    try {
      await apiFetch(`/api/tasks/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadTasks();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت");
    }
  };

  const handleMarkAlertRead = async (id: string) => {
    try {
      await apiFetch(`/api/staff-notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
      await loadTasks();
    } catch {
      // ignore
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ log: NotificationLog }>("/api/admin/notifications/send", {
        method: "POST",
        body: JSON.stringify({
          channel,
          recipient: recipient.trim(),
          patientId: selectedPatientId || undefined,
          subject: subject.trim(),
          messageText: messageText.trim(),
          isReminder,
        }),
      });
      if (res.log.status === "sent" || res.log.status === "delivered") {
        toast.success("پیام ارسال شد و در لاگ اعلان‌ها ثبت گردید.");
      } else {
        toast.error(`ثبت در لاگ با وضعیت ${res.log.status}: ${res.log.errorMessage || "درگاه پیکربندی نشده"}`);
      }
      await loadNotifications();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال اعلان");
    }
  };

  const handleRetryNotification = async (id: string) => {
    try {
      await apiFetch(`/api/admin/notifications/${encodeURIComponent(id)}/retry`, { method: "POST" });
      toast.success("تلاش مجدد انجام و وضعیت لاگ بروزرسانی شد.");
      await loadNotifications();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تلاش مجدد");
    }
  };

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!integrations) return;
    try {
      const res = await apiFetch<{ integrations: IntegrationSettings }>("/api/admin/integrations", {
        method: "PUT",
        body: JSON.stringify({
          emailEnabled: integrations.emailEnabled,
          smsProvider: integrations.smsProvider,
          smsWebhookUrl: smsWebhookUrl.trim(),
          ...(smsApiKey.trim() ? { smsApiKey: smsApiKey.trim() } : {}),
          whatsappProvider: integrations.whatsappProvider,
          whatsappWebhookUrl: whatsappWebhookUrl.trim(),
          ...(whatsappToken.trim() ? { whatsappToken: whatsappToken.trim() } : {}),
          storageProvider,
          storageBucket: storageBucket.trim(),
        }),
      });
      setIntegrations(res.integrations);
      setSmsApiKey("");
      setWhatsappToken("");
      toast.success("تنظیمات درگاه‌ها با رمزنگاری کلید در سمت سرور ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات");
    }
  };

  const handleHealthCheck = async () => {
    try {
      const res = await apiFetch<{ health: Record<string, unknown> }>("/api/admin/integrations/health-check", {
        method: "POST",
      });
      setHealth(res.health);
      toast.success("وضعیت اتصال سرویس‌ها بررسی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بررسی وضعیت");
    }
  };

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-black text-slate-900 dark:text-white">
          هماهنگی پرسنل، مرکز اعلان‌های بیمار و یکپارچه‌سازی درگاه‌ها
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubView("tasks")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 ${
              subView === "tasks"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800"
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>وظایف و هشدارهای پرسنل</span>
          </button>
          {canReadNotifications && (
            <button
              type="button"
              onClick={() => setSubView("notifications")}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 ${
                subView === "notifications"
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800"
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>مرکز اعلان‌های بیمار</span>
            </button>
          )}
          {canWriteIntegrations && (
            <button
              type="button"
              onClick={() => setSubView("integrations")}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 ${
                subView === "integrations"
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800"
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>درگاه‌های پیام‌رسان و فضا</span>
            </button>
          )}
        </div>
      </div>

      {subView === "tasks" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-7 space-y-4">
            {canWriteTasks && (
              <form
                onSubmit={handleCreateTask}
                className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
              >
                <h4 className="font-extrabold text-slate-900 dark:text-white">ایجاد وظیفه جدید برای کادر</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="عنوان وظیفه (مثال: تماس پیگیری فالوآپ ایمپلنت)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                  />
                  <select
                    value={taskCategory}
                    onChange={(e) => setTaskCategory(e.target.value as ClinicTask["category"])}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="reception">پذیرش</option>
                    <option value="clinical">بالینی</option>
                    <option value="billing">مالی</option>
                    <option value="inventory">انبار</option>
                    <option value="lab">لابراتوار</option>
                    <option value="follow_up">پیگیری بیمار</option>
                  </select>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as ClinicTask["priority"])}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="low">اولویت عادی</option>
                    <option value="normal">متوسط</option>
                    <option value="high">مهم</option>
                    <option value="urgent">فوری</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={taskAssigneeId}
                    onChange={(e) => setTaskAssigneeId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="">ارجاع به عضو خاص (اختیاری)</option>
                    {staffMembers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                    ثبت وظیفه
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="font-extrabold text-slate-900 dark:text-white">{t.title}</div>
                    <div className="text-slate-500">
                      بخش: {t.category} • اولویت: {t.priority}
                      {t.assignedToName ? ` • مسئول: ${t.assignedToName}` : ""}
                    </div>
                  </div>
                  {canWriteTasks ? (
                    <select
                      value={t.status}
                      onChange={(e) => void handleUpdateTaskStatus(t.id, e.target.value as ClinicTask["status"])}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                    >
                      <option value="todo">در صف</option>
                      <option value="in_progress">در حال انجام</option>
                      <option value="done">تکمیل شده</option>
                      <option value="cancelled">لغو</option>
                    </select>
                  ) : (
                    <span className="font-bold">{t.status}</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h4 className="font-extrabold text-slate-900 dark:text-white">اعلان‌های داخلی تیم</h4>
            {staffAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-teal-700 dark:text-teal-400">{alert.title}</span>
                  <button
                    type="button"
                    onClick={() => void handleMarkAlertRead(alert.id)}
                    className="text-[11px] font-bold text-slate-500 hover:text-teal-700"
                  >
                    علامت خوانده‌شده
                  </button>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{alert.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {subView === "notifications" && canReadNotifications && (
        <div className="space-y-5 text-xs">
          {canWriteNotifications && (
            <form
              onSubmit={handleSendNotification}
              className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
            >
              <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Send className="w-4 h-4 text-teal-700" />
                <span>ارسال اعلان / یادآور به بیمار</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as "email" | "sms" | "whatsapp")}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                >
                  <option value="sms">پیامک (SMS)</option>
                  <option value="whatsapp">واتساپ (WhatsApp)</option>
                  <option value="email">ایمیل (SMTP)</option>
                </select>
                <select
                  value={selectedPatientId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSelectedPatientId(pid);
                    const p = patients.find((x) => x.id === pid);
                    if (p) setRecipient(channel === "email" ? p.email : p.phone);
                  }}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                >
                  <option value="">انتخاب بیمار (جهت بررسی تنظیمات حریم خصوصی)</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="شماره موبایل یا ایمیل گیرنده"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
                />
              </div>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="موضوع اعلان"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <textarea
                rows={2}
                required
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={isReminder}
                    onChange={(e) => setIsReminder(e.target.checked)}
                  />
                  <span>یادآور بدون اطلاعات محرمانه بالینی (مسدودسازی خودکار ذکر نام دارو/تشخیص)</span>
                </label>
                <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                  ارسال و ثبت در لاگ
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="font-extrabold text-slate-900 dark:text-white">
                    {log.channel.toUpperCase()} ← <span dir="ltr" className="font-mono">{log.recipient}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{log.messagePreview}</p>
                  {log.errorMessage && <p className="text-rose-600 font-bold">{log.errorMessage}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-lg font-bold ${
                      log.status === "sent" || log.status === "delivered"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {log.status} (تلاش: {log.attempts})
                  </span>
                  {canWriteNotifications && (log.status === "failed" || log.status === "pending") && (
                    <button
                      type="button"
                      onClick={() => void handleRetryNotification(log.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>تلاش مجدد</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subView === "integrations" && canWriteIntegrations && integrations && (
        <div className="space-y-5 text-xs">
          <form
            onSubmit={handleSaveIntegrations}
            className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-slate-900 dark:text-white">
                تنظیمات درگاه پیامک، واتساپ و فضای ذخیره‌سازی ابری
              </h4>
              <button
                type="button"
                onClick={() => void handleHealthCheck()}
                className="px-3.5 py-2 rounded-xl border border-teal-700 text-teal-700 dark:text-teal-400 font-extrabold"
              >
                اجرای تست سلامت (Health Check)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-bold">درگاه پیامک (SMS Provider)</label>
                <select
                  value={integrations.smsProvider}
                  onChange={(e) =>
                    setIntegrations({
                      ...integrations,
                      smsProvider: e.target.value as IntegrationSettings["smsProvider"],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                >
                  <option value="disabled">غیرفعال</option>
                  <option value="kavenegar_webhook">وب‌هوک کاوه‌نگار</option>
                  <option value="custom_webhook">وب‌هوک اختصاصی SMS</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-bold">آدرس Webhook پیامک</label>
                <input
                  type="url"
                  dir="ltr"
                  value={smsWebhookUrl}
                  onChange={(e) => setSmsWebhookUrl(e.target.value)}
                  placeholder="https://api.example.com/sms"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold">
                  کلید API پیامک {integrations.smsApiKeySet ? "(ثبت شده — مخفی)" : ""}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={smsApiKey}
                  onChange={(e) => setSmsApiKey(e.target.value)}
                  placeholder={integrations.smsApiKeySet ? "••••••••••••" : "کلید API جدید"}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold">فضای ذخیره‌سازی فایل‌های بالینی</label>
                <select
                  value={storageProvider}
                  onChange={(e) =>
                    setStorageProvider(e.target.value as IntegrationSettings["storageProvider"])
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                >
                  <option value="local_private">مخزن خصوصی رمز امضادار داخلی (Local Private)</option>
                  <option value="s3_compatible">S3-Compatible Object Storage</option>
                  <option value="cloudinary">Cloudinary Private</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-teal-700 text-white font-extrabold">
                ذخیره تنظیمات درگاه‌ها
              </button>
            </div>
          </form>

          {health && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 space-y-2">
              <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                {health.emailSmtp === "configured" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                )}
                <span>نتیجه وضعیت واقعی سرویس‌ها (بدون شبیه‌سازی)</span>
              </h4>
              <pre dir="ltr" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 font-mono text-[11px] overflow-x-auto text-left">
                {JSON.stringify(health, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
