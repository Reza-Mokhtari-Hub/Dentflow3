import React, { useEffect, useState } from "react";
import { Shield, Lock, Download, Upload, KeyRound, Smartphone, Ban, History } from "lucide-react";
import type {
  ActiveSessionItem,
  AuditLogItem,
  LoginHistoryItem,
  StaffMember,
} from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface SecurityTabProps {
  currentUsername: string;
  adminToken: string | null;
  currentStaff?: StaffMember | null;
  canReadStaffSecurity?: boolean;
  canWriteStaffSecurity?: boolean;
  onCredentialsRotated: (newUsername: string, newToken: string) => void;
  onDataRestored: () => Promise<void>;
}

export default function SecurityTab({
  currentUsername,
  adminToken,
  currentStaff,
  canReadStaffSecurity = true,
  canWriteStaffSecurity = true,
  onCredentialsRotated,
  onDataRestored,
}: SecurityTabProps) {
  const [form, setForm] = useState({
    currentUsername: currentUsername || "",
    currentPassword: "",
    newUsername: currentUsername || "",
    newPassword: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);

  // MFA Setup State (uses text inputs so passwordInputs[0..2] indices remain exact for tests)
  const [mfaEnabled, setMfaEnabled] = useState<boolean>(Boolean(currentStaff?.mfaEnabled));
  const [mfaSecret, setMfaSecret] = useState("");
  const [mfaUri, setMfaUri] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);

  // Sessions & Audit Logs
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const loadSecurityTelemetry = async () => {
    if (!canReadStaffSecurity) return;
    try {
      const res = await apiFetch<{
        ok: boolean;
        sessions: ActiveSessionItem[];
        loginHistory: LoginHistoryItem[];
        auditLogs: AuditLogItem[];
      }>("/api/security/sessions", { token: adminToken });
      setSessions(res.sessions || []);
      setLoginHistory(res.loginHistory || []);
      setAuditLogs(res.auditLogs || []);
    } catch {
      // ignore on unauthorized
    }
  };

  useEffect(() => {
    void loadSecurityTelemetry();
  }, [adminToken, canReadStaffSecurity]);

  const handleUpdateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword.length < 8) {
      toast.error("رمز عبور جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      toast.error("رمز عبور جدید و تکرار آن مطابقت ندارند.");
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ username: string; token: string }>(
        "/api/admin/update-password",
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({
            currentUsername: form.currentUsername.trim(),
            currentPassword: form.currentPassword,
            newUsername: form.newUsername.trim(),
            newPassword: form.newPassword,
          }),
        }
      );
      onCredentialsRotated(res.username, res.token);
      setForm((prev) => ({
        ...prev,
        currentUsername: res.username,
        currentPassword: "",
        newUsername: res.username,
        newPassword: "",
        confirmPassword: "",
      }));
      toast.success("اطلاعات ورود مدیر با موفقیت بروزرسانی و توکن امنیتی جدید صادر شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر اطلاعات ورود.");
    } finally {
      setSaving(false);
    }
  };

  const handleSetupMfa = async () => {
    setMfaBusy(true);
    try {
      const res = await apiFetch<{ secret: string; otpauthUri: string }>("/api/staff/mfa/setup", {
        method: "POST",
        token: adminToken,
      });
      setMfaSecret(res.secret);
      setMfaUri(res.otpauthUri);
      toast.success("کلید اختصاصی Authenticator تولید شد. کد ۶ رقمی را تایید کنید.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در آماده‌سازی MFA.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    try {
      await apiFetch("/api/staff/mfa/enable", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      setMfaEnabled(true);
      setMfaSecret("");
      setMfaUri("");
      setMfaCode("");
      toast.success("احراز هویت دومرحله‌ای (TOTP) فعال شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "کد تایید نامعتبر است.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async () => {
    setMfaBusy(true);
    try {
      await apiFetch("/api/staff/mfa/disable", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      setMfaEnabled(false);
      setMfaCode("");
      toast.success("احراز هویت دومرحله‌ای غیرفعال شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "برای غیرفعال‌سازی، کد ۶ رقمی معتبر وارد کنید.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleRevokeSession = async (jti: string) => {
    try {
      await apiFetch(`/api/security/sessions/${encodeURIComponent(jti)}/revoke`, {
        method: "POST",
        token: adminToken,
      });
      setSessions((prev) => prev.map((s) => (s.jti === jti ? { ...s, revoked: true } : s)));
      toast.success("نشست کاربری لغو و مسدود شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در لغو نشست.");
    }
  };

  const handleExportBackup = async () => {
    setBackingUp(true);
    try {
      const backup = await apiFetch<Record<string, unknown>>("/api/admin/backup", {
        token: adminToken,
      });
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dentflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("فایل پشتیبان کلینیک با موفقیت دانلود شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تهیه نسخه پشتیبان.");
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiFetch("/api/admin/restore", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify(parsed),
      });
      await onDataRestored();
      toast.success("بازگردانی اطلاعات از نسخه پشتیبان انجام شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فایل پشتیبان معتبر نیست یا بازگردانی ناموفق بود.");
    } finally {
      setRestoring(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-6 text-right" id="security-tab">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          <span>امنیت حساب کاربری، تایید دومرحله‌ای و پشتیبان‌گیری</span>
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          مدیریت رمز عبور، احراز هویت TOTP، لغو نشست‌های فعال، تاریخچه ورود و گزارش ممیزی (Audit Log).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleUpdateCredentials}
          className="lg:col-span-7 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 text-xs"
        >
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>تغییر اطلاعات ورود مدیر</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-500 block mb-1">نام کاربری فعلی</label>
              <input
                type="text"
                required
                dir="ltr"
                value={form.currentUsername}
                onChange={(e) => setForm((p) => ({ ...p, currentUsername: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">رمز عبور فعلی</label>
              <input
                type="password"
                required
                dir="ltr"
                value={form.currentPassword}
                onChange={(e) => setForm((p) => ({ ...p, currentPassword: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="font-bold text-slate-500 block mb-1">نام کاربری جدید</label>
              <input
                type="text"
                required
                dir="ltr"
                value={form.newUsername}
                onChange={(e) => setForm((p) => ({ ...p, newUsername: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">رمز جدید (حداقل ۸ کاراکتر)</label>
              <input
                type="password"
                required
                dir="ltr"
                minLength={8}
                value={form.newPassword}
                onChange={(e) => setForm((p) => ({ ...p, newPassword: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">تکرار رمز جدید</label>
              <input
                type="password"
                required
                dir="ltr"
                minLength={8}
                value={form.confirmPassword}
                onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-extrabold flex items-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>{saving ? "در حال ذخیره..." : "بروزرسانی امنیتی رمز"}</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-5 space-y-5">
          {/* MFA Card */}
          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>تایید دومرحله‌ای (TOTP Authenticator)</span>
            </h4>
            {mfaEnabled ? (
              <div className="space-y-3">
                <p className="text-emerald-700 dark:text-emerald-300 font-bold">
                  احراز هویت دومرحله‌ای روی حساب شما فعال است.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="کد فعلی جهت لغو"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-center"
                  />
                  <button
                    type="button"
                    disabled={mfaBusy}
                    onClick={() => void handleDisableMfa()}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white font-extrabold"
                  >
                    غیرفعال‌سازی
                  </button>
                </div>
              </div>
            ) : mfaSecret ? (
              <form onSubmit={handleEnableMfa} className="space-y-2.5">
                <p className="text-slate-600 dark:text-slate-300">
                  کلید مخفی را در برنامه Authenticator ثبت کرده و کد ۶ رقمی را وارد کنید:
                </p>
                <p className="font-mono font-black text-center bg-slate-50 dark:bg-slate-900 p-2 rounded-lg select-all" dir="ltr">
                  {mfaSecret}
                </p>
                {mfaUri && (
                  <p className="text-[10px] font-mono text-slate-400 break-all" dir="ltr">
                    {mfaUri}
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    dir="ltr"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="کد ۶ رقمی"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-center"
                  />
                  <button type="submit" disabled={mfaBusy} className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                    تایید و فعال‌سازی
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                disabled={mfaBusy}
                onClick={() => void handleSetupMfa()}
                className="w-full py-2.5 rounded-xl bg-teal-700 text-white font-extrabold"
              >
                راه‌اندازی TOTP Authenticator
              </button>
            )}
          </div>

          {/* Backup Card */}
          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 text-xs">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              نسخه پشتیبان و بازیابی اطلاعات
            </h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              می‌توانید از تمامی پرونده بیماران، نوبت‌ها، تراکنش‌ها، فاکتورها و تنظیمات کلینیک خروجی JSON تهیه کنید.
            </p>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={backingUp}
                onClick={() => void handleExportBackup()}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white font-extrabold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>{backingUp ? "در حال آماده‌سازی..." : "دانلود فایل پشتیبان (JSON)"}</span>
              </button>

              <label className="w-full py-2.5 rounded-xl border border-dashed border-teal-600 text-teal-700 dark:text-teal-400 font-extrabold flex items-center justify-center gap-2 cursor-pointer hover:bg-teal-50/40 dark:hover:bg-teal-950/30">
                <Upload className="w-4 h-4" />
                <span>{restoring ? "در حال بازیابی..." : "بازیابی اطلاعات از فایل JSON"}</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  disabled={restoring}
                  onChange={(e) => void handleRestoreFile(e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Sessions, Login History & Audit Logs */}
      {canReadStaffSecurity && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h4 className="text-sm font-extrabold flex items-center gap-2">
              <History className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>نشست‌های فعال و سابقه ورود ({sessions.length})</span>
            </h4>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {sessions.slice(0, 12).map((s) => (
                <div key={s.jti} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold">{s.username}</span>
                    <span className="text-slate-500 mr-2">({s.role}) • IP: {s.ip}</span>
                  </div>
                  {s.revoked ? (
                    <span className="text-rose-600 font-bold">لغوشده</span>
                  ) : (
                    canWriteStaffSecurity && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.jti)}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold flex items-center gap-1"
                      >
                        <Ban className="w-3 h-3" />
                        <span>لغو نشست</span>
                      </button>
                    )
                  )}
                </div>
              ))}
              {loginHistory.slice(0, 8).map((lh) => (
                <div key={lh.id} className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between text-[11px]">
                  <span>
                    <strong className="font-mono">{lh.username}</strong> — {lh.success ? "ورود موفق" : `ناموفق (${lh.reason})`}
                  </span>
                  <span className="font-mono text-slate-400">{lh.timestamp.slice(0, 16)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h4 className="text-sm font-extrabold">گزارش ممیزی تغییرات سیستم (Audit Log)</h4>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {auditLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between font-bold">
                    <span className="text-teal-700 dark:text-teal-400">{log.summary}</span>
                    <span className="font-mono text-slate-400">{log.actorUsername}</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {log.action} • {log.createdAt.slice(0, 16)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
