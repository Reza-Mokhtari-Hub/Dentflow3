import React, { useEffect, useState } from "react";
import { FlaskConical, Plus, RefreshCw, AlertTriangle } from "lucide-react";
import type { LabCase, Patient } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface LabCasesTabProps {
  patients: Patient[];
  canWrite: boolean;
}

const LAB_STATUS_LABELS: Record<LabCase["status"], string> = {
  ordered: "ثبت سفارش اولیه",
  sent_to_lab: "ارسال شده به لابراتوار",
  in_lab: "در حال ساخت در لابراتوار",
  received: "تحویل گرفته‌شده در کلینیک",
  fitted: "نصب نهایی روی بیمار",
  rework: "نیازمند اصلاح (Rework)",
};

export default function LabCasesTab({ patients, canWrite }: LabCasesTabProps) {
  const [cases, setCases] = useState<LabCase[]>([]);
  const [loading, setLoading] = useState(true);

  const [labName, setLabName] = useState("");
  const [technicianName, setTechnicianName] = useState("");
  const [category, setCategory] = useState<LabCase["category"]>("crown");
  const [patientId, setPatientId] = useState(patients[0]?.id || "P-1001");
  const [teethInput, setTeethInput] = useState("14, 15");
  const [shade, setShade] = useState("A2");
  const [dispatchedAt, setDispatchedAt] = useState("1405/04/18");
  const [expectedAt, setExpectedAt] = useState("1405/04/25");
  const [cost, setCost] = useState("3500000");
  const [notes, setNotes] = useState("");

  const loadCases = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; cases: LabCase[] }>("/api/lab/cases");
      setCases(res.cases || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت سفارش‌های لابراتوار");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCases();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const toothNumbers = teethInput
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 32);

    try {
      await apiFetch("/api/lab/cases", {
        method: "POST",
        body: JSON.stringify({
          labName: labName.trim(),
          technicianName: technicianName.trim(),
          category,
          patientId,
          toothNumbers,
          shade: shade.trim(),
          dispatchedAt: dispatchedAt.trim(),
          expectedAt: expectedAt.trim(),
          cost: Number(cost),
          notes: notes.trim(),
        }),
      });
      toast.success("پرونده لابراتوار با کد ناشناس بیمار ثبت شد.");
      setLabName("");
      setTechnicianName("");
      setNotes("");
      await loadCases();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت سفارش لابراتوار");
    }
  };

  const handleStatusChange = async (id: string, status: LabCase["status"]) => {
    try {
      await apiFetch(`/api/lab/cases/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast.success("وضعیت سفارش لابراتوار بروزرسانی شد.");
      await loadCases();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت");
    }
  };

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-teal-700" />
            <span>مدیریت لابراتوار دندانسازی (با حداقل‌سازی اطلاعات هویتی بیمار)</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ارجاع‌ها صرفاً با کد پرونده بیمار (`patientCode`) و بدون نمایش شماره تماس یا کد ملی به لابراتوار ثبت می‌شوند.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadCases()}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>بروزرسانی</span>
        </button>
      </div>

      {canWrite && (
        <form
          onSubmit={handleCreate}
          className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-xs"
        >
          <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-teal-700" />
            <span>ثبت سفارش پروتز / روکش جدید</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              required
              value={labName}
              onChange={(e) => setLabName(e.target.value)}
              placeholder="نام لابراتوار"
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={technicianName}
              onChange={(e) => setTechnicianName(e.target.value)}
              placeholder="تکنسین مسئول"
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as LabCase["category"])}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
            >
              <option value="crown">روکش زیرکونیا / PFM</option>
              <option value="bridge">بریج دندانی</option>
              <option value="veneer">لمینت سرامیکی</option>
              <option value="implant_abutment">اباتمنت و روکش ایمپلنت</option>
              <option value="aligner">الاینر و نایت‌گارد</option>
              <option value="denture">پروتز متحرک</option>
            </select>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  کد {p.id} — {p.fullName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={teethInput}
              onChange={(e) => setTeethInput(e.target.value)}
              placeholder="شماره دندان‌ها (مثال: 14, 15)"
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={shade}
              onChange={(e) => setShade(e.target.value)}
              placeholder="شید رنگی (مثال: A2)"
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={dispatchedAt}
              onChange={(e) => setDispatchedAt(e.target.value)}
              placeholder="تاریخ ارسال"
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={expectedAt}
              onChange={(e) => setExpectedAt(e.target.value)}
              placeholder="موعد تحویل مورد انتظار"
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <input
              type="number"
              min={0}
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="هزینه لابراتوار (تومان)"
              className="w-44 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="یادداشت فنی (نوع فریم، مارجین، اکلوژن...)"
              className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
              ثبت سفارش لابراتوار
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">در حال بارگذاری...</div>
      ) : (
        <div className="space-y-3">
          {cases.map((c) => {
            const pendingOpen = !["received", "fitted"].includes(c.status);
            return (
              <div
                key={c.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900 dark:text-white">{c.labName}</span>
                    <span dir="ltr" className="font-mono px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold">
                      {c.patientCode}
                    </span>
                    {pendingOpen && (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        در جریان
                      </span>
                    )}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    دسته: {c.category} • دندان‌ها: {c.toothNumbers.join(", ") || "-"} • شید: {c.shade || "-"} •
                    ارسال: {c.dispatchedAt} • موعد تحویل: {c.expectedAt}
                  </div>
                  {c.notes && <p className="text-slate-500">{c.notes}</p>}
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                    {c.cost.toLocaleString("fa-IR")} تومان
                  </span>
                  {canWrite ? (
                    <select
                      value={c.status}
                      onChange={(e) => void handleStatusChange(c.id, e.target.value as LabCase["status"])}
                      aria-label={`وضعیت سفارش ${c.id}`}
                      className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                    >
                      {(Object.keys(LAB_STATUS_LABELS) as LabCase["status"][]).map((st) => (
                        <option key={st} value={st}>
                          {LAB_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 font-bold">
                      {LAB_STATUS_LABELS[c.status]}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
