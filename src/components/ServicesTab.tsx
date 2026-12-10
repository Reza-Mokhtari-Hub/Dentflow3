import React, { useState } from "react";
import { Save, Plus, Trash2, PlusCircle, X } from "lucide-react";
import type { Service } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import { ServiceIcon } from "./ServiceIcon";
import ConfirmDialog from "./ui/ConfirmDialog";

interface ServicesTabProps {
  services: Service[];
  setServices: React.Dispatch<React.SetStateAction<Service[]>>;
  adminToken: string | null;
}

const AVAILABLE_ICONS = [
  "ShieldCheck",
  "Sparkles",
  "Activity",
  "Smile",
  "Baby",
  "Zap",
  "Scissors",
  "Award",
  "HeartHandshake",
  "Stethoscope",
];

export default function ServicesTab({ services, setServices, adminToken }: ServicesTabProps) {
  const [saving, setSaving] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);

  const [newService, setNewService] = useState({
    id: "",
    title: "",
    priceEst: "",
    description: "",
    iconName: "ShieldCheck",
    details: [""],
  });

  const persistCatalog = async (nextList: Service[], successMessage: string) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ services: Service[] }>("/api/services", {
        method: "PUT",
        token: adminToken,
        body: JSON.stringify({ services: nextList }),
      });
      setServices(res.services || nextList);
      toast.success(successMessage);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره کاتالوگ خدمات.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = newService.id.trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(cleanId)) {
      toast.error("شناسه باید فقط شامل حروف کوچک انگلیسی، عدد یا خط تیره باشد.");
      return;
    }
    if (services.some((s) => s.id === cleanId)) {
      toast.error("این شناسه قبلاً ثبت شده است.");
      return;
    }
    const cleanDetails = newService.details.map((d) => d.trim()).filter(Boolean);
    const created: Service = {
      id: cleanId,
      title: newService.title.trim(),
      priceEst: newService.priceEst.trim() || "تماس بگیرید",
      description: newService.description.trim() || "خدمات تخصصی دندانپزشکی",
      iconName: newService.iconName,
      details: cleanDetails.length > 0 ? cleanDetails : ["معاینه و مشاوره تخصصی"],
    };
    const nextList = [...services, created];
    await persistCatalog(nextList, `خدمت «${created.title}» ثبت و ذخیره شد.`);
    setIsAdding(false);
    setNewService({
      id: "",
      title: "",
      priceEst: "",
      description: "",
      iconName: "ShieldCheck",
      details: [""],
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (services.length <= 1) {
      toast.warning("حداقل یک خدمت باید در کاتالوگ باقی بماند.");
      setDeleteTarget(null);
      return;
    }
    const nextList = services.filter((s) => s.id !== deleteTarget.id);
    await persistCatalog(nextList, `خدمت «${deleteTarget.title}» حذف شد.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6 text-right" id="services-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            مدیریت خدمات و تعرفه‌های کلینیک
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ویرایش عنوان، تعرفه پایه و جزئیات درمان‌ها (بلافاصله در سایت، نوبت‌دهی و دستیار هوشمند اعمال می‌شود)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIsAdding((v) => !v)}
            className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            {isAdding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{isAdding ? "انصراف" : "افزودن خدمت جدید"}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void persistCatalog(services, "تمامی تعرفه‌ها و خدمات در پایگاه داده ذخیره شدند.")}
            className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "در حال ذخیره..." : "ذخیره کاتالوگ خدمات"}</span>
          </button>
        </div>
      </div>

      {isAdding && (
        <form
          onSubmit={handleCreateService}
          className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              dir="ltr"
              value={newService.id}
              onChange={(e) => setNewService((p) => ({ ...p, id: e.target.value }))}
              placeholder="شناسه انگلیسی (مثال: scaling)"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs font-mono text-left"
            />
            <input
              type="text"
              required
              value={newService.title}
              onChange={(e) => setNewService((p) => ({ ...p, title: e.target.value }))}
              placeholder="عنوان فارسی *"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              type="text"
              required
              value={newService.priceEst}
              onChange={(e) => setNewService((p) => ({ ...p, priceEst: e.target.value }))}
              placeholder="تعرفه پایه (مثال: شروع از ۲,۰۰۰,۰۰۰ تومان)"
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
          <textarea
            rows={2}
            required
            value={newService.description}
            onChange={(e) => setNewService((p) => ({ ...p, description: e.target.value }))}
            placeholder="توضیحات خدمت..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs resize-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold"
            >
              ثبت خدمت جدید
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {services.map((srv, sIdx) => (
          <div
            key={srv.id}
            className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                  <ServiceIcon iconName={srv.iconName} className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {srv.title}
                  </h4>
                  <span className="text-[11px] font-mono text-slate-400">{srv.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(srv)}
                aria-label="حذف خدمت"
                className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                value={srv.title}
                onChange={(e) => {
                  const next = [...services];
                  next[sIdx] = { ...next[sIdx], title: e.target.value };
                  setServices(next);
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
              />
              <input
                type="text"
                value={srv.priceEst}
                onChange={(e) => {
                  const next = [...services];
                  next[sIdx] = { ...next[sIdx], priceEst: e.target.value };
                  setServices(next);
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-teal-700 dark:text-teal-400"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AVAILABLE_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => {
                    const next = [...services];
                    next[sIdx] = { ...next[sIdx], iconName: ic };
                    setServices(next);
                  }}
                  className={`p-1.5 rounded-lg border ${
                    srv.iconName === ic
                      ? "bg-teal-700 text-white border-teal-700"
                      : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500"
                  }`}
                >
                  <ServiceIcon iconName={ic} className="w-4 h-4" />
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={srv.description}
              onChange={(e) => {
                const next = [...services];
                next[sIdx] = { ...next[sIdx], description: e.target.value };
                setServices(next);
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs resize-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">مدت زمان جلسه (دقیقه)</label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={srv.durationMinutes ?? 45}
                  onChange={(e) => {
                    const next = [...services];
                    next[sIdx] = { ...next[sIdx], durationMinutes: Number(e.target.value) || 45 };
                    setServices(next);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">تصویر خدمت</label>
                <input
                  type="text"
                  dir="ltr"
                  value={srv.imageUrl || ""}
                  onChange={(e) => {
                    const next = [...services];
                    next[sIdx] = { ...next[sIdx], imageUrl: e.target.value };
                    setServices(next);
                  }}
                  placeholder="/images/service-cosmetic-implant.jpg"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-left"
                />
              </div>
              <input
                type="text"
                value={srv.preparationNotes || ""}
                onChange={(e) => {
                  const next = [...services];
                  next[sIdx] = { ...next[sIdx], preparationNotes: e.target.value };
                  setServices(next);
                }}
                placeholder="آمادگی قبل از درمان..."
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={srv.recoveryNotes || ""}
                onChange={(e) => {
                  const next = [...services];
                  next[sIdx] = { ...next[sIdx], recoveryNotes: e.target.value };
                  setServices(next);
                }}
                placeholder="مراقبت پس از درمان..."
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>ویژگی‌های خدمت</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = [...services];
                    next[sIdx] = { ...next[sIdx], details: [...next[sIdx].details, ""] };
                    setServices(next);
                  }}
                  className="text-teal-700 dark:text-teal-400 flex items-center gap-1"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>سطر جدید</span>
                </button>
              </div>
              {srv.details.map((det, dIdx) => (
                <div key={dIdx} className="flex gap-1.5">
                  <input
                    type="text"
                    value={det}
                    onChange={(e) => {
                      const next = [...services];
                      const dets = [...next[sIdx].details];
                      dets[dIdx] = e.target.value;
                      next[sIdx] = { ...next[sIdx], details: dets };
                      setServices(next);
                    }}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  {srv.details.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...services];
                        next[sIdx] = {
                          ...next[sIdx],
                          details: next[sIdx].details.filter((_, idx) => idx !== dIdx),
                        };
                        setServices(next);
                      }}
                      className="p-1.5 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="حذف خدمت"
        message={`آیا از حذف خدمت «${deleteTarget?.title || ""}» اطمینان دارید؟`}
        loading={saving}
      />
    </div>
  );
}
