import React, { useState } from "react";
import { MapPin, Save, Mail, Trash2, Check, CheckSquare, RefreshCw } from "lucide-react";
import type { ClinicConfig, ContactMessage } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import StatusBadge from "./ui/StatusBadge";
import ConfirmDialog from "./ui/ConfirmDialog";
import EmptyState from "./ui/EmptyState";

interface ContactTabProps {
  clinicConfig: ClinicConfig;
  setClinicConfig: React.Dispatch<React.SetStateAction<ClinicConfig>>;
  messages: ContactMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ContactMessage[]>>;
  adminToken: string | null;
  onRefreshMessages?: () => Promise<void>;
}

export default function ContactTab({
  clinicConfig,
  setClinicConfig,
  messages,
  setMessages,
  adminToken,
  onRefreshMessages,
}: ContactTabProps) {
  const [subTab, setSubTab] = useState<"messages" | "settings">("messages");
  const [statusFilter, setStatusFilter] = useState<"all" | "unread" | "read" | "replied">("all");
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContactMessage | null>(null);

  const unreadCount = messages.filter((m) => m.status === "unread").length;

  const handleUpdateStatus = async (id: string, status: "unread" | "read" | "replied") => {
    setBusy(true);
    try {
      const res = await apiFetch<{ message: ContactMessage }>(`/api/messages/${encodeURIComponent(id)}`, {
        method: "PUT",
        token: adminToken,
        body: JSON.stringify({ status }),
      });
      setMessages((prev) => prev.map((m) => (m.id === id ? res.message : m)));
      toast.success("وضعیت پیام بروزرسانی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت پیام.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/messages/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
        token: adminToken,
      });
      setMessages((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success("پیام حذف شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف پیام.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ clinicConfig: ClinicConfig }>("/api/admin/config", {
        method: "PUT",
        token: adminToken,
        body: JSON.stringify(clinicConfig),
      });
      setClinicConfig(res.clinicConfig);
      toast.success("اطلاعات کلینیک و ظرفیت شیفت‌ها در پایگاه داده ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات کلینیک.");
    } finally {
      setBusy(false);
    }
  };

  const filtered = messages.filter((m) => (statusFilter === "all" ? true : m.status === statusFilter));

  const formatDate = (iso?: string) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString("fa-IR", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 text-right" id="contact-tab">
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2">
        <button
          type="button"
          onClick={() => setSubTab("messages")}
          className={`px-4 py-3 text-xs sm:text-sm font-extrabold border-b-2 flex items-center gap-2 transition-colors ${
            subTab === "messages"
              ? "border-teal-700 text-teal-700 dark:text-teal-400"
              : "border-transparent text-slate-500"
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>صندوق پیام مراجعین</span>
          {unreadCount > 0 && (
            <span className="bg-rose-600 text-white text-[10px] px-2 py-0.5 rounded-full font-black">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab("settings")}
          className={`px-4 py-3 text-xs sm:text-sm font-extrabold border-b-2 flex items-center gap-2 transition-colors ${
            subTab === "settings"
              ? "border-teal-700 text-teal-700 dark:text-teal-400"
              : "border-transparent text-slate-500"
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>اطلاعات مطب و ظرفیت شیفت‌ها</span>
        </button>
      </div>

      {subTab === "messages" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "unread", "read", "replied"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    statusFilter === st
                      ? "bg-teal-700 text-white border-teal-700"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {st === "all" && `همه (${messages.length})`}
                  {st === "unread" && `خوانده نشده (${unreadCount})`}
                  {st === "read" &&
                    `خوانده شده (${messages.filter((m) => m.status === "read").length})`}
                  {st === "replied" &&
                    `پاسخ داده شده (${messages.filter((m) => m.status === "replied").length})`}
                </button>
              ))}
            </div>

            {onRefreshMessages && (
              <button
                type="button"
                onClick={() => void onRefreshMessages()}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>بروزرسانی</span>
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Mail className="w-6 h-6" />}
              title="پیامی یافت نشد"
              description="هیچ پیام تماسی در این بخش موجود نیست."
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((msg) => (
                <div
                  key={msg.id}
                  className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row justify-between gap-4"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {msg.name}
                      </span>
                      <span className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded" dir="ltr">
                        {msg.phone}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDate(msg.createdAt || msg.date)}
                      </span>
                      <StatusBadge status={msg.status} />
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl">
                      {msg.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center">
                    {msg.status === "unread" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateStatus(msg.id, "read")}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>خوانده شد</span>
                      </button>
                    )}
                    {msg.status !== "replied" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateStatus(msg.id, "replied")}
                        className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>ثبت پاسخ</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDeleteTarget(msg)}
                      aria-label="حذف پیام"
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-500 block mb-1">نام پزشک ارشد</label>
              <input
                type="text"
                value={clinicConfig.doctorName}
                onChange={(e) => setClinicConfig({ ...clinicConfig, doctorName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">عنوان تخصصی</label>
              <input
                type="text"
                value={clinicConfig.doctorTitle}
                onChange={(e) => setClinicConfig({ ...clinicConfig, doctorTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">شماره تماس نمایشی</label>
              <input
                type="text"
                value={clinicConfig.phone}
                onChange={(e) => setClinicConfig({ ...clinicConfig, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">لینک تماس خام</label>
              <input
                type="text"
                dir="ltr"
                value={clinicConfig.phoneRaw}
                onChange={(e) => setClinicConfig({ ...clinicConfig, phoneRaw: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">ساعات کاری</label>
              <input
                type="text"
                value={clinicConfig.workingHours}
                onChange={(e) => setClinicConfig({ ...clinicConfig, workingHours: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">تلگرام / واتساپ پذیرش</label>
              <input
                type="text"
                dir="ltr"
                value={clinicConfig.telegram}
                onChange={(e) => setClinicConfig({ ...clinicConfig, telegram: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-bold text-slate-500 block mb-1">نشانی دقیق مطب</label>
              <input
                type="text"
                value={clinicConfig.address}
                onChange={(e) => setClinicConfig({ ...clinicConfig, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">توضیحات بخش درباره کلینیک</label>
              <textarea
                rows={3}
                value={clinicConfig.aboutDesc}
                onChange={(e) => setClinicConfig({ ...clinicConfig, aboutDesc: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">شرایط پرداخت اقساطی</label>
              <textarea
                rows={2}
                value={clinicConfig.installmentInfo}
                onChange={(e) =>
                  setClinicConfig({ ...clinicConfig, installmentInfo: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <label className="font-bold text-slate-500 block mb-1">نام شیفت اول</label>
              <input
                type="text"
                value={clinicConfig.shiftMorningName}
                onChange={(e) =>
                  setClinicConfig({ ...clinicConfig, shiftMorningName: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">ظرفیت شیفت اول</label>
              <input
                type="number"
                min={0}
                max={200}
                value={clinicConfig.shiftMorningCapacity}
                onChange={(e) =>
                  setClinicConfig({
                    ...clinicConfig,
                    shiftMorningCapacity: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">نام شیفت دوم</label>
              <input
                type="text"
                value={clinicConfig.shiftAfternoonName}
                onChange={(e) =>
                  setClinicConfig({ ...clinicConfig, shiftAfternoonName: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">ظرفیت شیفت دوم</label>
              <input
                type="number"
                min={0}
                max={200}
                value={clinicConfig.shiftAfternoonCapacity}
                onChange={(e) =>
                  setClinicConfig({
                    ...clinicConfig,
                    shiftAfternoonCapacity: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <label className="font-bold text-slate-500 block mb-1">شماره اورژانس دندانپزشکی</label>
              <input
                type="text"
                dir="ltr"
                value={clinicConfig.emergencyPhone || ""}
                onChange={(e) => setClinicConfig({ ...clinicConfig, emergencyPhone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">نرخ مالیات پیش‌فرض (%)</label>
              <input
                type="number"
                min={0}
                max={30}
                value={clinicConfig.defaultTaxRate ?? 9}
                onChange={(e) =>
                  setClinicConfig({ ...clinicConfig, defaultTaxRate: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">مهلت لغو نوبت (ساعت)</label>
              <input
                type="number"
                min={1}
                max={168}
                value={clinicConfig.cancellationHoursLimit ?? 24}
                onChange={(e) =>
                  setClinicConfig({ ...clinicConfig, cancellationHoursLimit: Math.max(1, Number(e.target.value) || 24) })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="font-bold text-slate-500 block mb-1">متن حریم خصوصی و محرمانگی</label>
              <textarea
                rows={2}
                value={clinicConfig.privacyPolicyText || ""}
                onChange={(e) => setClinicConfig({ ...clinicConfig, privacyPolicyText: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">قوانین لغو و جابجایی نوبت</label>
              <textarea
                rows={2}
                value={clinicConfig.cancellationPolicyText || ""}
                onChange={(e) => setClinicConfig({ ...clinicConfig, cancellationPolicyText: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">شرایط استفاده از پورتال</label>
              <textarea
                rows={2}
                value={clinicConfig.termsOfUseText || ""}
                onChange={(e) => setClinicConfig({ ...clinicConfig, termsOfUseText: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none"
              />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">تعهد دسترسی‌پذیری</label>
              <textarea
                rows={2}
                value={clinicConfig.accessibilityText || ""}
                onChange={(e) => setClinicConfig({ ...clinicConfig, accessibilityText: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{busy ? "در حال ذخیره..." : "ذخیره تنظیمات کلینیک"}</span>
            </button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="حذف پیام"
        message={`آیا از حذف پیام «${deleteTarget?.name || ""}» اطمینان دارید؟`}
        loading={busy}
      />
    </div>
  );
}
