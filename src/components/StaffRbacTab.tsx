import React, { useEffect, useState } from "react";
import { Users, UserPlus, ShieldCheck, KeyRound, Ban, CheckCircle2, Trash2, RefreshCw } from "lucide-react";
import type { PermissionKey, StaffMember, StaffRole } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface RoleMeta {
  role: StaffRole;
  label: string;
  defaultPermissions: PermissionKey[];
}

interface StaffRbacTabProps {
  currentStaffId?: string;
  canWrite: boolean;
}

const ALL_PERMISSION_LABELS: Array<{ key: PermissionKey; label: string }> = [
  { key: "bookings:read", label: "مشاهده نوبت‌ها" },
  { key: "bookings:write", label: "مدیریت نوبت‌ها و برنامه‌ها" },
  { key: "patients:read", label: "مشاهده لیست بیماران" },
  { key: "patients:write", label: "ثبت و ویرایش پرونده پایه بیمار" },
  { key: "clinical:read", label: "مشاهده اطلاعات بالینی و چارت" },
  { key: "clinical:write", label: "ثبت یادداشت، چارت و طرح درمان" },
  { key: "prescriptions:approve", label: "تایید بالینی نسخه‌ها" },
  { key: "billing:read", label: "مشاهده فاکتورها و مالی" },
  { key: "billing:write", label: "ثبت پرداخت، استرداد و بستن صندوق" },
  { key: "billing:export", label: "خروجی CSV مالی" },
  { key: "inventory:read", label: "مشاهده انبار و تجهیزات" },
  { key: "inventory:write", label: "مدیریت انبار، سفارش خرید و تجهیزات" },
  { key: "sterilization:write", label: "ثبت چرخه‌های استریلیزاسیون" },
  { key: "lab:read", label: "مشاهده پرونده‌های لابراتوار" },
  { key: "lab:write", label: "ثبت و بروزرسانی لابراتوار" },
  { key: "cms:read", label: "مشاهده محتوای سایت" },
  { key: "cms:write", label: "ویرایش مقالات، خدمات و صفحات سایت" },
  { key: "staff:read", label: "مشاهده پرسنل و لاگ امنیت" },
  { key: "staff:write", label: "مدیریت پرسنل، نقش‌ها و لغو نشست" },
  { key: "settings:write", label: "تنظیمات کلینیک، شعب و اتاق‌ها" },
  { key: "bi:read", label: "داشبورد هوش تجاری (BI)" },
  { key: "notifications:read", label: "مشاهده لاگ اعلان‌ها" },
  { key: "notifications:write", label: "ارسال اعلان به بیماران" },
  { key: "tasks:read", label: "مشاهده وظایف داخلی" },
  { key: "tasks:write", label: "ایجاد و تغییر وضعیت وظایف" },
  { key: "integrations:write", label: "تنظیمات درگاه پیام‌رسان و فضای ابری" },
  { key: "storage:private", label: "فایل‌های محرمانه بالینی" },
];

export default function StaffRbacTab({ currentStaffId, canWrite }: StaffRbacTabProps) {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [rolesMeta, setRolesMeta] = useState<RoleMeta[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRole>("receptionist");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editRole, setEditRole] = useState<StaffRole>("receptionist");
  const [editPermissions, setEditPermissions] = useState<PermissionKey[]>([]);
  const [resetPassValue, setResetPassValue] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [metaRes, listRes] = await Promise.all([
        apiFetch<{ ok: boolean; roles: RoleMeta[] }>("/api/staff/meta"),
        apiFetch<{ ok: boolean; data: StaffMember[] }>("/api/staff"),
      ]);
      setRolesMeta(metaRes.roles || []);
      setStaffList(listRes.data || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت لیست پرسنل");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const roleLabel = (r: StaffRole) => rolesMeta.find((m) => m.role === r)?.label || r;

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    try {
      await apiFetch("/api/staff", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(),
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          role,
          password,
        }),
      });
      toast.success("کاربر پرسنل جدید با موفقیت ایجاد شد.");
      setUsername("");
      setFullName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setShowAdd(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ایجاد حساب پرسنل");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (member: StaffMember) => {
    if (!canWrite) return;
    try {
      await apiFetch(`/api/staff/${encodeURIComponent(member.id)}`, {
        method: "PUT",
        body: JSON.stringify({ active: !member.active }),
      });
      toast.success(member.active ? "حساب کاربر مسدود و نشست‌ها لغو شدند." : "حساب کاربر فعال شد.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت حساب");
    }
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    if (!canWrite) return;
    try {
      await apiFetch(`/api/staff/${encodeURIComponent(member.id)}`, { method: "DELETE" });
      toast.success("کاربر حذف شد.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف کاربر");
    }
  };

  const openEditModal = (member: StaffMember) => {
    setEditingStaff(member);
    setEditRole(member.role);
    setEditPermissions(member.permissions || []);
    setResetPassValue("");
  };

  const handleRoleSwitchInEdit = (nextRole: StaffRole) => {
    setEditRole(nextRole);
    const meta = rolesMeta.find((m) => m.role === nextRole);
    if (meta) setEditPermissions(meta.defaultPermissions);
  };

  const togglePerm = (perm: PermissionKey) => {
    setEditPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !canWrite) return;
    setSaving(true);
    try {
      await apiFetch(`/api/staff/${encodeURIComponent(editingStaff.id)}`, {
        method: "PUT",
        body: JSON.stringify({
          role: editRole,
          permissions: editPermissions,
          ...(resetPassValue.trim().length >= 8 ? { resetPassword: resetPassValue.trim() } : {}),
        }),
      });
      toast.success("نقش و دسترسی‌های کاربر بروزرسانی شد.");
      setEditingStaff(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بروزرسانی کاربر");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-teal-700" />
            <span>مدیریت پرسنل، نقش‌ها و سطح دسترسی (RBAC)</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ۸ نقش تخصصی کلینیک با کنترل دسترسی مبتنی بر مجوز در سمت سرور
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بروزرسانی</span>
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              <span>{showAdd ? "بستن فرم" : "افزودن پرسنل جدید"}</span>
            </button>
          )}
        </div>
      </div>

      {showAdd && canWrite && (
        <form
          onSubmit={handleCreateStaff}
          className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
        >
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">ثبت حساب کاربری پرسنل</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              dir="ltr"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="نام کاربری (انگلیسی)"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
            />
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="نام و نام خانوادگی"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
            >
              {(rolesMeta.length
                ? rolesMeta
                : [
                    { role: "clinic_manager", label: "مدیر داخلی کلینیک", defaultPermissions: [] },
                    { role: "receptionist", label: "پذیرش و نوبت‌دهی", defaultPermissions: [] },
                    { role: "dentist", label: "دندانپزشک", defaultPermissions: [] },
                    { role: "dental_assistant", label: "دستیار دندانپزشک", defaultPermissions: [] },
                    { role: "accountant", label: "حسابدار", defaultPermissions: [] },
                    { role: "content_manager", label: "مدیر محتوا", defaultPermissions: [] },
                    { role: "inventory_manager", label: "مسئول انبار و تجهیزات", defaultPermissions: [] },
                  ]
              ).map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ایمیل (اختیاری)"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
            />
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="شماره تماس"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
            />
            <input
              type="password"
              dir="ltr"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="رمز عبور (حداقل ۸ کاراکتر)"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold disabled:opacity-60"
            >
              {saving ? "در حال ثبت..." : "ایجاد کاربر پرسنل"}
            </button>
          </div>
        </form>
      )}

      {editingStaff && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-white dark:bg-[#121c20] border-2 border-teal-600/50 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              ویرایش دسترسی و نقش: {editingStaff.fullName} ({editingStaff.username})
            </h4>
            <button
              type="button"
              onClick={() => setEditingStaff(null)}
              className="text-xs font-bold text-slate-500 hover:text-rose-600"
            >
              انصراف
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-600 dark:text-slate-300">نقش سازمانی</label>
              <select
                value={editRole}
                onChange={(e) => handleRoleSwitchInEdit(e.target.value as StaffRole)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
              >
                {rolesMeta.map((r) => (
                  <option key={r.role} value={r.role}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-bold text-slate-600 dark:text-slate-300">
                بازنشانی رمز عبور (اختیاری، حداقل ۸ کاراکتر)
              </label>
              <input
                type="password"
                dir="ltr"
                value={resetPassValue}
                onChange={(e) => setResetPassValue(e.target.value)}
                placeholder="در صورت نیاز رمز جدید وارد کنید"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
              مجوزهای دقیق این حساب:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
              {ALL_PERMISSION_LABELS.map((perm) => (
                <label key={perm.key} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editPermissions.includes(perm.key)}
                    onChange={() => togglePerm(perm.key)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span>{perm.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold"
            >
              ذخیره تغییرات دسترسی
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">در حال بارگذاری لیست پرسنل...</div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="p-3.5 font-extrabold">نام و نام خانوادگی</th>
                <th className="p-3.5 font-extrabold">نام کاربری</th>
                <th className="p-3.5 font-extrabold">نقش</th>
                <th className="p-3.5 font-extrabold">MFA</th>
                <th className="p-3.5 font-extrabold">وضعیت</th>
                <th className="p-3.5 font-extrabold">مجوزها</th>
                {canWrite && <th className="p-3.5 font-extrabold">عملیات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {staffList.map((member) => (
                <tr key={member.id} className="bg-white dark:bg-[#121c20]">
                  <td className="p-3.5 font-bold text-slate-900 dark:text-white">{member.fullName}</td>
                  <td dir="ltr" className="p-3.5 font-mono text-left text-slate-600 dark:text-slate-300">
                    {member.username}
                  </td>
                  <td className="p-3.5 font-bold text-teal-700 dark:text-teal-400">
                    {roleLabel(member.role)}
                  </td>
                  <td className="p-3.5">
                    {member.mfaEnabled ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        فعال
                      </span>
                    ) : (
                      <span className="text-slate-400">غیرفعال</span>
                    )}
                  </td>
                  <td className="p-3.5">
                    {member.active ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        فعال
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold">
                        <Ban className="w-3 h-3" />
                        مسدود
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-slate-500 tabular-nums">{member.permissions.length} مجوز</td>
                  {canWrite && (
                    <td className="p-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(member)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:border-teal-600 inline-flex items-center gap-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>نقش / مجوز</span>
                        </button>
                        {member.id !== currentStaffId && member.role !== "owner" && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(member)}
                              className="px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 font-bold"
                            >
                              {member.active ? "تعلیق" : "فعال‌سازی"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteStaff(member)}
                              aria-label={`حذف ${member.fullName}`}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
