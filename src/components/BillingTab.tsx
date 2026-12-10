import React, { useEffect, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Plus,
  Trash2,
  FileText,
  Printer,
  Mail,
  Download,
  Calculator,
  CreditCard,
  RotateCcw,
} from "lucide-react";
import type {
  CashRegisterClosing,
  ClinicBranch,
  ClinicConfig,
  Invoice,
  Patient,
  Transaction,
} from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import { calculateInvoiceSummary, formatToman } from "../lib/finance";
import StatCard from "./ui/StatCard";
import StatusBadge from "./ui/StatusBadge";
import ConfirmDialog from "./ui/ConfirmDialog";
import Modal from "./ui/Modal";

interface BillingTabProps {
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  invoices: Invoice[];
  setInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
  patients: Patient[];
  clinicConfig: ClinicConfig;
  adminToken: string | null;
  branches?: ClinicBranch[];
  canWriteBilling?: boolean;
  canExportBilling?: boolean;
}

export default function BillingTab({
  transactions,
  setTransactions,
  invoices,
  setInvoices,
  patients,
  clinicConfig,
  adminToken,
  branches = [],
  canWriteBilling = true,
  canExportBilling = true,
}: BillingTabProps) {
  const [subTab, setSubTab] = useState<"ledger" | "invoices" | "closing">("ledger");
  const [busy, setBusy] = useState(false);
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null);
  const [deleteInv, setDeleteInv] = useState<Invoice | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  // Payment / Refund Modal
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"cash" | "card" | "pos" | "transfer" | "installment">("pos");
  const [payRef, setPayRef] = useState("");

  const [refundModalInvoice, setRefundModalInvoice] = useState<Invoice | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundMethod, setRefundMethod] = useState<"cash" | "card" | "transfer">("card");

  // Cash Register Closings
  const [closings, setClosings] = useState<CashRegisterClosing[]>([]);
  const [closingSummary, setClosingSummary] = useState<{
    cashReceipts: number;
    cardReceipts: number;
    transferReceipts: number;
    totalRefunds: number;
  } | null>(null);
  const [closingDate, setClosingDate] = useState(
    new Intl.DateTimeFormat("fa-IR-u-nu-latn").format(new Date())
  );
  const [openingCash, setOpeningCash] = useState("0");
  const [actualCash, setActualCash] = useState("0");
  const [closingNotes, setClosingNotes] = useState("");

  const [txForm, setTxForm] = useState({
    type: "income" as "income" | "expense",
    amount: "",
    category: "implant",
    date: new Intl.DateTimeFormat("fa-IR-u-nu-latn").format(new Date()),
    description: "",
    patientId: "",
  });

  const [invPatientId, setInvPatientId] = useState(patients[0]?.id || "");
  const [invItems, setInvItems] = useState([
    { title: "خدمات درمانی دندانپزشکی", quantity: 1, unitPrice: 2500000 },
  ]);
  const [invDiscount, setInvDiscount] = useState(0);
  const [invTaxRate, setInvTaxRate] = useState(clinicConfig.defaultTaxRate ?? 9);
  const [invPaidAmount, setInvPaidAmount] = useState(0);
  const [invDate, setInvDate] = useState(
    new Intl.DateTimeFormat("fa-IR-u-nu-latn").format(new Date())
  );

  const loadCashClosings = async () => {
    try {
      const res = await apiFetch<{
        ok: boolean;
        closings: CashRegisterClosing[];
        summary: {
          cashReceipts: number;
          cardReceipts: number;
          transferReceipts: number;
          totalRefunds: number;
        };
      }>("/api/finance/cash-closings", { token: adminToken });
      setClosings(res.closings || []);
      setClosingSummary(res.summary || null);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadCashClosings();
  }, [adminToken]);

  const totalIncome = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);
  const netBalance = totalIncome - totalExpense;

  const liveSummary = calculateInvoiceSummary(invItems, invDiscount, invTaxRate, invPaidAmount);

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Math.round(Number(txForm.amount) || 0);
    if (numAmount <= 0 || !txForm.description.trim()) {
      toast.error("مبلغ و شرح تراکنش را به درستی وارد کنید.");
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ transaction: Transaction }>("/api/transactions", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({ ...txForm, amount: numAmount }),
      });
      setTransactions((prev) => [res.transaction, ...prev]);
      setTxForm((prev) => ({ ...prev, amount: "", description: "" }));
      toast.success("تراکنش مالی با موفقیت ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت تراکنش.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTransaction = async () => {
    if (!deleteTx) return;
    setBusy(true);
    try {
      await apiFetch(`/api/transactions/${encodeURIComponent(deleteTx.id)}`, {
        method: "DELETE",
        token: adminToken,
      });
      setTransactions((prev) => prev.filter((t) => t.id !== deleteTx.id));
      setDeleteTx(null);
      toast.success("تراکنش حذف شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف تراکنش.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invPatientId) {
      toast.error("لطفاً بیمار را انتخاب کنید.");
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ invoice: Invoice }>("/api/invoices", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          patientId: invPatientId,
          items: invItems,
          discountPercent: invDiscount,
          taxRate: invTaxRate,
          paidAmount: invPaidAmount,
          date: invDate,
        }),
      });
      setInvoices((prev) => [res.invoice, ...prev]);
      setPreviewInvoice(res.invoice);
      toast.success(`فاکتور ${res.invoice.invoiceNumber} صادر و ذخیره شد.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در صدور فاکتور.");
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ invoice: Invoice; transaction: Transaction }>(
        `/api/finance/invoices/${encodeURIComponent(paymentModalInvoice.id)}/payments`,
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({
            amount: Number(payAmount) || 0,
            method: payMethod,
            reference: payRef.trim() || undefined,
          }),
        }
      );
      setInvoices((prev) => prev.map((inv) => (inv.id === res.invoice.id ? res.invoice : inv)));
      if (res.transaction) setTransactions((prev) => [res.transaction, ...prev]);
      setPaymentModalInvoice(null);
      setPayAmount("");
      setPayRef("");
      toast.success("پرداخت روی فاکتور ثبت و دفتر کل بروزرسانی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت پرداخت.");
    } finally {
      setBusy(false);
    }
  };

  const handleRecordRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModalInvoice) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ invoice: Invoice; transaction: Transaction }>(
        `/api/finance/invoices/${encodeURIComponent(refundModalInvoice.id)}/refunds`,
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({
            amount: Number(refundAmount) || 0,
            reason: refundReason.trim(),
            method: refundMethod,
          }),
        }
      );
      setInvoices((prev) => prev.map((inv) => (inv.id === res.invoice.id ? res.invoice : inv)));
      if (res.transaction) setTransactions((prev) => [res.transaction, ...prev]);
      setRefundModalInvoice(null);
      setRefundAmount("");
      setRefundReason("");
      toast.success("استرداد وجه با رعایت سقف دریافتی ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت استرداد وجه.");
    } finally {
      setBusy(false);
    }
  };

  const handleCloseCashRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ closing: CashRegisterClosing }>("/api/finance/cash-closings", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          date: closingDate.trim(),
          branchId: branches[0]?.id || "branch-main",
          shift: "full_day",
          openingCash: Number(openingCash) || 0,
          actualCash: Number(actualCash) || 0,
          notes: closingNotes.trim() || undefined,
        }),
      });
      setClosings((prev) => [res.closing, ...prev]);
      setClosingNotes("");
      toast.success("گزارش بستن صندوق با محاسبه مغایرت ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بستن صندوق.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadCsv = async (scope: "invoices" | "transactions") => {
    try {
      const headers: Record<string, string> = {};
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      const res = await fetch(`/api/finance/export.csv?scope=${scope}`, {
        credentials: "include",
        headers,
      });
      if (!res.ok) {
        toast.error("دسترسی خروجی CSV وجود ندارد.");
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dentflow-${scope}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("فایل CSV دانلود شد.");
    } catch {
      toast.error("خطا در دانلود خروجی CSV.");
    }
  };

  const handleDeleteInvoice = async () => {
    if (!deleteInv) return;
    setBusy(true);
    try {
      await apiFetch(`/api/invoices/${encodeURIComponent(deleteInv.id)}`, {
        method: "DELETE",
        token: adminToken,
      });
      setInvoices((prev) => prev.filter((i) => i.id !== deleteInv.id));
      setDeleteInv(null);
      toast.success("فاکتور حذف شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف فاکتور.");
    } finally {
      setBusy(false);
    }
  };

  const handleEmailInvoice = async (inv: Invoice) => {
    const patient = patients.find((p) => p.id === inv.patientId);
    if (!patient?.email) {
      toast.warning("برای این بیمار ایمیل ثبت نشده است.");
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/api/send-email", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          to: patient.email,
          subject: `صورتحساب درمانی کلینیک دنت فلو - ${inv.invoiceNumber}`,
          body: `<div dir="rtl"><h3>صورتحساب ${inv.invoiceNumber}</h3><p>بیمار: ${inv.patientName}</p><p>مبلغ قابل پرداخت: ${formatToman(inv.totalAmount)} تومان</p><p>مبلغ پرداخت‌شده: ${formatToman(inv.paidAmount)} تومان</p><p>مانده: ${formatToman(inv.remainingAmount)} تومان</p></div>`,
        }),
      });
      toast.success(`صورتحساب به ${patient.email} ارسال شد.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال ایمیل صورتحساب.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-right" id="billing-tab">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="مجموع درآمدهای ثبت‌شده"
          value={formatToman(totalIncome)}
          unit="تومان"
          tone="teal"
          icon={<TrendingUp className="w-5 h-5" />}
        />
        <StatCard
          label="مجموع هزینه‌های کلینیک"
          value={formatToman(totalExpense)}
          unit="تومان"
          tone="rose"
          icon={<TrendingDown className="w-5 h-5" />}
        />
        <StatCard
          label="تراز خالص مالی"
          value={formatToman(netBalance)}
          unit="تومان"
          icon={<Wallet className="w-5 h-5" />}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("ledger")}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold border ${
              subTab === "ledger"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            }`}
          >
            دفتر کل درآمد و هزینه
          </button>
          <button
            type="button"
            onClick={() => setSubTab("invoices")}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold border ${
              subTab === "invoices"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            }`}
          >
            فاکتورها، پرداخت و استرداد ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("closing")}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 ${
              subTab === "closing"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>بستن صندوق روزانه ({closings.length})</span>
          </button>
        </div>

        {canExportBilling && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadCsv("invoices")}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV فاکتورها</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadCsv("transactions")}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV تراکنش‌ها</span>
            </button>
          </div>
        )}
      </div>

      {subTab === "ledger" && (
        <div className="space-y-5">
          {canWriteBilling && (
            <form
              onSubmit={handleCreateTransaction}
              className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
            >
              <select
                value={txForm.type}
                onChange={(e) =>
                  setTxForm((p) => ({ ...p, type: e.target.value as "income" | "expense" }))
                }
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                <option value="income">درآمد</option>
                <option value="expense">هزینه</option>
              </select>
              <input
                type="number"
                required
                value={txForm.amount}
                onChange={(e) => setTxForm((p) => ({ ...p, amount: e.target.value }))}
                placeholder="مبلغ (تومان)"
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
              />
              <input
                type="text"
                required
                value={txForm.description}
                onChange={(e) => setTxForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="شرح تراکنش..."
                className="sm:col-span-4 px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
              />
              <select
                value={txForm.patientId}
                onChange={(e) => setTxForm((p) => ({ ...p, patientId: e.target.value }))}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
              >
                <option value="">بدون پرونده</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>ثبت سند</span>
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {transactions.map((t) => (
              <div
                key={t.id}
                className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${
                        t.type === "income"
                          ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {t.type === "income" ? "درآمد" : "هزینه"}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {t.description}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-bold block mt-1 tabular-nums">
                    {t.date} {t.patientId ? `• پرونده ${t.patientId}` : ""}{" "}
                    {t.paymentMethod ? `• روش: ${t.paymentMethod}` : ""}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm font-black tabular-nums text-slate-900 dark:text-white">
                    {formatToman(t.amount)} تومان
                  </span>
                  {canWriteBilling && (
                    <button
                      type="button"
                      onClick={() => setDeleteTx(t)}
                      aria-label="حذف تراکنش"
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "invoices" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {canWriteBilling && (
            <form
              onSubmit={handleCreateInvoice}
              className="lg:col-span-6 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
            >
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>صدور صورتحساب جدید</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={invPatientId}
                  onChange={(e) => setInvPatientId(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.id})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  placeholder="تاریخ فاکتور"
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                />
              </div>

              <div className="space-y-2">
                {invItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      required
                      value={item.title}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, title: e.target.value } : it))
                        )
                      }
                      placeholder="شرح خدمت"
                      className="col-span-6 px-3 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, quantity: Math.max(1, Number(e.target.value) || 1) } : it
                          )
                        )
                      }
                      className="col-span-2 px-2 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs text-center tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.unitPrice}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, unitPrice: Math.max(0, Number(e.target.value) || 0) } : it
                          )
                        )
                      }
                      className="col-span-4 px-2 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setInvItems((prev) => [...prev, { title: "", quantity: 1, unitPrice: 0 }])
                  }
                  className="text-xs font-bold text-teal-700 dark:text-teal-400"
                >
                  + افزودن ردیف
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">تخفیف (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={invDiscount}
                    onChange={(e) => setInvDiscount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">مالیات (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={invTaxRate}
                    onChange={(e) => setInvTaxRate(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">پیش‌پرداخت (تومان)</label>
                  <input
                    type="number"
                    min={0}
                    value={invPaidAmount}
                    onChange={(e) => setInvPaidAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">جمع کل:</span>
                  <span className="font-bold tabular-nums">{formatToman(liveSummary.subtotal)} تومان</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">مبلغ نهایی (پس از تخفیف و مالیات):</span>
                  <span className="font-black text-teal-700 dark:text-teal-400 tabular-nums">
                    {formatToman(liveSummary.totalAmount)} تومان
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold"
              >
                {busy ? "در حال ثبت..." : "ثبت و صدور فاکتور"}
              </button>
            </form>
          )}

          <div className={`${canWriteBilling ? "lg:col-span-6" : "lg:col-span-12"} space-y-3`}>
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs font-black text-teal-700 dark:text-teal-400">
                      {inv.invoiceNumber}
                    </span>
                    <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {inv.patientName}
                    </h5>
                  </div>
                  <StatusBadge
                    status={inv.status}
                    customLabel={inv.status === "refunded" ? "استرداد شده" : undefined}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>کل: {formatToman(inv.totalAmount)}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">پرداختی: {formatToman(inv.paidAmount)}</span>
                  <span className="text-amber-700 dark:text-amber-400">مانده: {formatToman(inv.remainingAmount)}</span>
                </div>
                {(inv.refundedAmount || 0) > 0 && (
                  <p className="text-[11px] font-bold text-rose-600">
                    مبلغ مسترد شده: {formatToman(inv.refundedAmount || 0)} تومان
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {canWriteBilling && inv.remainingAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalInvoice(inv);
                        setPayAmount(String(inv.remainingAmount));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>ثبت پرداخت</span>
                    </button>
                  )}
                  {canWriteBilling && inv.paidAmount > (inv.refundedAmount || 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRefundModalInvoice(inv);
                        setRefundAmount(String(inv.paidAmount - (inv.refundedAmount || 0)));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>استرداد</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(inv)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>چاپ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEmailInvoice(inv)}
                    className="px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-1"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>ایمیل</span>
                  </button>
                  {canWriteBilling && (
                    <button
                      type="button"
                      onClick={() => setDeleteInv(inv)}
                      aria-label="حذف فاکتور"
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "closing" && (
        <div className="space-y-5 text-xs">
          {closingSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 block">دریافتی نقد</span>
                <span className="text-sm font-black tabular-nums">{formatToman(closingSummary.cashReceipts)} تومان</span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 block">کارت‌خوان / پوز</span>
                <span className="text-sm font-black tabular-nums">{formatToman(closingSummary.cardReceipts)} تومان</span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 block">انتقال بانکی</span>
                <span className="text-sm font-black tabular-nums">{formatToman(closingSummary.transferReceipts)} تومان</span>
              </div>
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                <span className="text-rose-700 dark:text-rose-300 block">مجموع استردادها</span>
                <span className="text-sm font-black tabular-nums">{formatToman(closingSummary.totalRefunds)} تومان</span>
              </div>
            </div>
          )}

          {canWriteBilling && (
            <form onSubmit={handleCloseCashRegister} className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={closingDate}
                onChange={(e) => setClosingDate(e.target.value)}
                placeholder="تاریخ صندوق"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                placeholder="تنخواه اول وقت (تومان)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
              />
              <input
                type="number"
                required
                value={actualCash}
                onChange={(e) => setActualCash(e.target.value)}
                placeholder="نقد شمارش‌شده داخل صندوق"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
              />
              <input
                type="text"
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                placeholder="توضیح مغایرت احتمالی..."
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                ثبت بستن صندوق
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {closings.map((c) => (
              <div key={c.id} className="p-4 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-extrabold">تاریخ: {c.date}</span>
                  <span className="text-slate-500 mr-3">مسئول بستن: {c.closedBy}</span>
                </div>
                <div className="flex flex-wrap items-center gap-4 tabular-nums">
                  <span>نقد مورد انتظار: {formatToman(c.expectedCash)}</span>
                  <span>نقد شمارش‌شده: {formatToman(c.actualCash)}</span>
                  <span className={`font-black ${c.discrepancy === 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    مغایرت: {formatToman(c.discrepancy)} تومان
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payment Modal */}
      <Modal
        open={Boolean(paymentModalInvoice)}
        onClose={() => setPaymentModalInvoice(null)}
        title={`ثبت پرداخت بابت ${paymentModalInvoice?.invoiceNumber || ""}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-3 text-right text-xs">
          <p className="text-slate-500">
            مانده قابل پرداخت: <strong className="text-teal-700">{formatToman(paymentModalInvoice?.remainingAmount || 0)} تومان</strong>
          </p>
          <input
            type="number"
            required
            min={1}
            max={paymentModalInvoice?.remainingAmount || undefined}
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            placeholder="مبلغ پرداخت (تومان)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
          />
          <select
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
          >
            <option value="pos">دستگاه کارتخوان (POS)</option>
            <option value="cash">نقدی (صندوق)</option>
            <option value="card">کارت به کارت</option>
            <option value="transfer">انتقال شبا / پایا</option>
            <option value="installment">قسط دوره‌ای</option>
          </select>
          <input
            type="text"
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
            placeholder="شماره پیگیری تراکنش (اختیاری)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPaymentModalInvoice(null)} className="px-4 py-2 rounded-xl border border-slate-200">
              انصراف
            </button>
            <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
              ثبت قطعی پرداخت
            </button>
          </div>
        </form>
      </Modal>

      {/* Refund Modal */}
      <Modal
        open={Boolean(refundModalInvoice)}
        onClose={() => setRefundModalInvoice(null)}
        title={`استرداد وجه ${refundModalInvoice?.invoiceNumber || ""}`}
      >
        <form onSubmit={handleRecordRefund} className="space-y-3 text-right text-xs">
          <p className="text-slate-500">
            حداکثر مبلغ قابل استرداد: <strong className="text-rose-600">{formatToman((refundModalInvoice?.paidAmount || 0) - (refundModalInvoice?.refundedAmount || 0))} تومان</strong>
          </p>
          <input
            type="number"
            required
            min={1}
            max={Math.max(1, (refundModalInvoice?.paidAmount || 0) - (refundModalInvoice?.refundedAmount || 0))}
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            placeholder="مبلغ استرداد (تومان)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
          />
          <select
            value={refundMethod}
            onChange={(e) => setRefundMethod(e.target.value as typeof refundMethod)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
          >
            <option value="card">کارت به کارت</option>
            <option value="transfer">حواله بانکی</option>
            <option value="cash">نقد از صندوق</option>
          </select>
          <input
            type="text"
            required
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
            placeholder="دلیل قانونی استرداد وجه *"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRefundModalInvoice(null)} className="px-4 py-2 rounded-xl border border-slate-200">
              انصراف
            </button>
            <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-rose-600 text-white font-extrabold">
              ثبت استرداد
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Invoice Preview Modal */}
      <Modal
        open={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
        title={`صورتحساب ${previewInvoice?.invoiceNumber || ""}`}
        maxWidthClass="max-w-xl"
      >
        {previewInvoice && (
          <div className="space-y-4 text-right text-xs sm:text-sm">
            <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <p className="font-black text-teal-700 dark:text-teal-400">کلینیک دندانپزشکی دنت فلو</p>
                <p className="text-xs text-slate-500">{clinicConfig.doctorName}</p>
              </div>
              <div className="text-left font-mono text-xs">
                <p>{previewInvoice.invoiceNumber}</p>
                <p>{previewInvoice.date}</p>
              </div>
            </div>
            <p className="font-bold">بیمار: {previewInvoice.patientName} ({previewInvoice.patientPhone})</p>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr>
                    <th className="p-2.5 text-right">شرح</th>
                    <th className="p-2.5 text-center">تعداد</th>
                    <th className="p-2.5 text-left">مبلغ (تومان)</th>
                  </tr>
                </thead>
                <tbody>
                  {previewInvoice.items.map((it) => (
                    <tr key={it.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="p-2.5">{it.title}</td>
                      <td className="p-2.5 text-center tabular-nums">{it.quantity}</td>
                      <td className="p-2.5 text-left tabular-nums">{formatToman(it.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-1 text-xs bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl">
              <div className="flex justify-between">
                <span>جمع کل:</span>
                <span className="tabular-nums">{formatToman(previewInvoice.subtotal)} تومان</span>
              </div>
              <div className="flex justify-between">
                <span>تخفیف ({previewInvoice.discountPercent}%):</span>
                <span className="tabular-nums">{formatToman(previewInvoice.discountAmount)} تومان</span>
              </div>
              <div className="flex justify-between">
                <span>مالیات ({previewInvoice.taxRate}%):</span>
                <span className="tabular-nums">{formatToman(previewInvoice.taxAmount)} تومان</span>
              </div>
              <div className="flex justify-between font-black text-teal-700 dark:text-teal-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                <span>مبلغ قابل پرداخت:</span>
                <span className="tabular-nums">{formatToman(previewInvoice.totalAmount)} تومان</span>
              </div>
            </div>
            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>چاپ فاکتور</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTx)}
        onCancel={() => setDeleteTx(null)}
        onConfirm={() => void handleDeleteTransaction()}
        title="حذف تراکنش"
        message={`آیا از حذف تراکنش «${deleteTx?.description || ""}» اطمینان دارید؟`}
        loading={busy}
      />

      <ConfirmDialog
        open={Boolean(deleteInv)}
        onCancel={() => setDeleteInv(null)}
        onConfirm={() => void handleDeleteInvoice()}
        title="حذف فاکتور"
        message={`آیا از حذف فاکتور «${deleteInv?.invoiceNumber || ""}» اطمینان دارید؟`}
        loading={busy}
      />
    </div>
  );
}
