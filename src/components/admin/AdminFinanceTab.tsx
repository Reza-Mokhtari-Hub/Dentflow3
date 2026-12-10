import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Plus,
  Trash2,
  X
} from "lucide-react";
import { apiDelete, apiGet, apiPost } from "../../lib/api";
import { formatToman, toPersianDigits } from "../../lib/format";
import { formatIsoDateToJalali } from "../../lib/jalali";
import { toast } from "../../lib/toast";
import {
  installmentPaymentSchema,
  invoiceCreateSchema,
  transactionCreateSchema
} from "../../schemas";
import type {
  InvoiceItem,
  PatientRecord,
  PaymentMethod,
  StaffRole,
  TransactionItem
} from "../../types";
import JalaliDateInput from "./JalaliDateInput";

interface PaginatedTransactions {
  items: TransactionItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: {
    totalIncome: number;
    totalExpense: number;
    netProfit: number;
  };
}

interface AdminFinanceTabProps {
  role: StaffRole;
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: "نقدی",
  card: "کارتخوان",
  transfer: "کارت به کارت / حواله",
  cheque: "چک صیادی"
};

function getTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export default function AdminFinanceTab({ role }: AdminFinanceTabProps) {
  const isAdmin = role === "admin";
  const [section, setSection] = useState<"transactions" | "invoices">(
    isAdmin ? "transactions" : "invoices"
  );

  // Transactions state (admin)
  const [txTypeFilter, setTxTypeFilter] = useState<string>("all");
  const [txDateFrom, setTxDateFrom] = useState<string>("");
  const [txDateTo, setTxDateTo] = useState<string>("");
  const [txPage, setTxPage] = useState<number>(1);
  const [txData, setTxData] = useState<PaginatedTransactions>({
    items: [],
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
    summary: { totalIncome: 0, totalExpense: 0, netProfit: 0 }
  });
  const [txLoading, setTxLoading] = useState<boolean>(isAdmin);

  // Invoices & patients list
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [invLoading, setInvLoading] = useState<boolean>(true);

  // Add Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState<boolean>(false);
  const [txType, setTxType] = useState<"income" | "expense">("income");
  const [txAmount, setTxAmount] = useState<string>("");
  const [txCategory, setTxCategory] = useState<string>("درمان دندانپزشکی");
  const [txDateIso, setTxDateIso] = useState<string>(() => getTodayIso());
  const [txPaymentMethod, setTxPaymentMethod] = useState<PaymentMethod>("card");
  const [txSayad, setTxSayad] = useState<string>("");
  const [txChequeDate, setTxChequeDate] = useState<string>("");
  const [txPatientId, setTxPatientId] = useState<string>("");
  const [txDescription, setTxDescription] = useState<string>("");
  const [savingTx, setSavingTx] = useState<boolean>(false);

  // Create Invoice Modal
  const [invModalOpen, setInvModalOpen] = useState<boolean>(false);
  const [invPatientId, setInvPatientId] = useState<string>("");
  const [invItems, setInvItems] = useState<Array<{ title: string; quantity: string; unitPrice: string }>>([
    { title: "", quantity: "1", unitPrice: "" }
  ]);
  const [invDiscount, setInvDiscount] = useState<string>("0");
  const [invPaidAmount, setInvPaidAmount] = useState<string>("0");
  const [invInstallments, setInvInstallments] = useState<Array<{ dueDateIso: string; amount: string }>>([]);
  const [savingInv, setSavingInv] = useState<boolean>(false);

  const loadTransactions = useCallback(async () => {
    if (!isAdmin) return;
    setTxLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(txPage), limit: "25" });
      if (txTypeFilter !== "all") qs.set("type", txTypeFilter);
      if (txDateFrom) qs.set("dateFrom", txDateFrom);
      if (txDateTo) qs.set("dateTo", txDateTo);
      const res = await apiGet<PaginatedTransactions>(`/api/admin/finance/transactions?${qs.toString()}`);
      setTxData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت تراکنش‌ها.");
    } finally {
      setTxLoading(false);
    }
  }, [isAdmin, txPage, txTypeFilter, txDateFrom, txDateTo]);

  const loadInvoicesAndPatients = useCallback(async () => {
    setInvLoading(true);
    try {
      const [invList, patList] = await Promise.all([
        apiGet<InvoiceItem[]>("/api/admin/finance/invoices"),
        apiGet<{ items: PatientRecord[] }>("/api/admin/patients?limit=100")
      ]);
      setInvoices(invList);
      setPatients(patList.items);
      if (!invPatientId && patList.items[0]?.id) {
        setInvPatientId(patList.items[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت صورتحساب‌ها.");
    } finally {
      setInvLoading(false);
    }
  }, [invPatientId]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    void loadInvoicesAndPatients();
  }, [loadInvoicesAndPatients]);

  const patientName = (id?: string) =>
    patients.find((p) => p.id === id)?.fullName || "مراجع کلینیک";

  const handleCreateTransaction = async (e: FormEvent) => {
    e.preventDefault();
    if (savingTx) return;

    const parsed = transactionCreateSchema.safeParse({
      type: isAdmin ? txType : "income",
      amount: Number(txAmount),
      category: txCategory,
      dateIso: txDateIso,
      description: txDescription,
      paymentMethod: txPaymentMethod,
      chequeSayad: txPaymentMethod === "cheque" && txSayad.trim() ? txSayad.trim() : undefined,
      chequeDueDateIso: txPaymentMethod === "cheque" && txChequeDate ? txChequeDate : undefined,
      patientId: txPatientId || undefined
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "اطلاعات تراکنش معتبر نیست.");
      return;
    }

    setSavingTx(true);
    try {
      await apiPost<TransactionItem>("/api/admin/finance/transactions", parsed.data);
      toast.success("تراکنش با موفقیت ثبت شد.");
      setTxModalOpen(false);
      setTxAmount("");
      setTxDescription("");
      setTxSayad("");
      await loadTransactions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت تراکنش.");
    } finally {
      setSavingTx(false);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    try {
      await apiDelete(`/api/admin/finance/transactions/${id}`);
      toast.success("تراکنش حذف شد.");
      await loadTransactions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف تراکنش.");
    }
  };

  const handleExportCsv = () => {
    window.location.href = "/api/admin/finance/transactions/export";
  };

  const handleCreateInvoice = async (e: FormEvent) => {
    e.preventDefault();
    if (savingInv) return;

    const validItems = invItems
      .filter((i) => i.title.trim())
      .map((i) => ({
        title: i.title.trim(),
        quantity: Math.max(1, Number(i.quantity || 1)),
        unitPrice: Math.max(0, Number(i.unitPrice || 0))
      }));

    const validInstallments = invInstallments
      .filter((inst) => inst.dueDateIso && Number(inst.amount) > 0)
      .map((inst) => ({
        dueDateIso: inst.dueDateIso,
        amount: Number(inst.amount),
        paid: false
      }));

    const parsed = invoiceCreateSchema.safeParse({
      patientId: invPatientId,
      items: validItems,
      discount: Math.max(0, Number(invDiscount || 0)),
      paidAmount: Math.max(0, Number(invPaidAmount || 0)),
      installments: validInstallments
    });
    if (!parsed.success) {
      toast.error("اطلاعات فاکتور و بیمار را به‌درستی تکمیل کنید.");
      return;
    }

    setSavingInv(true);
    try {
      await apiPost<InvoiceItem>("/api/admin/finance/invoices", parsed.data);
      toast.success("صورتحساب جدید صادر شد.");
      setInvModalOpen(false);
      setInvItems([{ title: "", quantity: "1", unitPrice: "" }]);
      setInvDiscount("0");
      setInvPaidAmount("0");
      setInvInstallments([]);
      await Promise.all([loadInvoicesAndPatients(), loadTransactions()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در صدور صورتحساب.");
    } finally {
      setSavingInv(false);
    }
  };

  const handlePayInstallment = async (invoiceId: string, installmentId: string) => {
    const parsed = installmentPaymentSchema.safeParse({ paymentMethod: "card" });
    if (!parsed.success) return;
    try {
      const updated = await apiPost<InvoiceItem>(
        `/api/admin/finance/invoices/${invoiceId}/installments/${installmentId}/pay`,
        parsed.data
      );
      setInvoices((prev) => prev.map((inv) => (inv.id === updated.id ? updated : inv)));
      toast.success("قسط با موفقیت وصول و در دفتر کل ثبت شد.");
      await loadTransactions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت پرداخت قسط.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">امور مالی، فاکتورها و اقساط</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            مدیریت دریافتی‌ها، صدور فاکتور بیمار، پیگیری اقساط و خروجی گزارش مالی
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-1">
              <button
                type="button"
                onClick={() => setSection("transactions")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  section === "transactions"
                    ? "bg-teal-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                دفتر کل تراکنش‌ها
              </button>
              <button
                type="button"
                onClick={() => setSection("invoices")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  section === "invoices"
                    ? "bg-teal-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                فاکتورها و اقساط
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setTxModalOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ثبت {isAdmin ? "تراکنش" : "دریافتی"}</span>
          </button>

          <button
            type="button"
            onClick={() => setInvModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>صدور فاکتور جدید</span>
          </button>
        </div>
      </div>

      {/* Admin Transactions Ledger */}
      {isAdmin && section === "transactions" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500">جمع کل درآمدها</p>
              <p className="text-xl font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
                {formatToman(txData.summary.totalIncome)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500">جمع کل هزینه‌ها</p>
              <p className="text-xl font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                {formatToman(txData.summary.totalExpense)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-1">
              <p className="text-xs text-slate-500">تراز خالص</p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {formatToman(txData.summary.netProfit)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={txTypeFilter}
                onChange={(e) => {
                  setTxTypeFilter(e.target.value);
                  setTxPage(1);
                }}
                className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm"
              >
                <option value="all">همه تراکنش‌ها</option>
                <option value="income">درآمدها</option>
                <option value="expense">هزینه‌ها</option>
              </select>
              <div className="w-44">
                <JalaliDateInput
                  value={txDateFrom}
                  onChange={(d) => {
                    setTxDateFrom(d);
                    setTxPage(1);
                  }}
                  placeholder="از تاریخ"
                  allowClear
                />
              </div>
              <div className="w-44">
                <JalaliDateInput
                  value={txDateTo}
                  onChange={(d) => {
                    setTxDateTo(d);
                    setTxPage(1);
                  }}
                  placeholder="تا تاریخ"
                  allowClear
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>خروجی اکسل (CSV)</span>
            </button>
          </div>

          {txLoading ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
              <span className="text-sm">در حال بارگذاری تراکنش‌ها...</span>
            </div>
          ) : txData.items.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
              تراکنشی یافت نشد.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] divide-y divide-slate-200 dark:divide-slate-800">
              {txData.items.map((tx) => (
                <div
                  key={tx.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          tx.type === "income"
                            ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300"
                            : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {tx.type === "income" ? "درآمد" : "هزینه"}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{tx.description}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      دسته: {tx.category} · تاریخ: {formatIsoDateToJalali(tx.dateIso)} · روش:{" "}
                      {PAYMENT_LABELS[tx.paymentMethod]}
                      {tx.chequeSayad ? ` · صیاد: ${toPersianDigits(tx.chequeSayad)}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        tx.type === "income"
                          ? "text-teal-700 dark:text-teal-400"
                          : "text-rose-700 dark:text-rose-400"
                      }`}
                    >
                      {tx.type === "income" ? "+" : "-"} {formatToman(tx.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTransaction(tx.id)}
                      aria-label="حذف تراکنش"
                      className="h-8 w-8 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Invoices & Installments Section */}
      {section === "invoices" || !isAdmin ? (
        <div className="space-y-4">
          {invLoading ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
              <span className="text-sm">در حال دریافت صورتحساب‌ها...</span>
            </div>
          ) : invoices.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
              هنوز صورتحسابی صادر نشده است.
            </div>
          ) : (
            invoices.map((inv) => (
              <div
                key={inv.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {patientName(inv.patientId)}
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      تاریخ صدور: {formatIsoDateToJalali(inv.createdAt)} · وضعیت:{" "}
                      {inv.status === "paid"
                        ? "تسویه‌شده"
                        : inv.status === "partial"
                          ? "پرداخت جزئی"
                          : "پرداخت‌نشده"}
                    </p>
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    مبلغ کل: {formatToman(inv.total)} · دریافتی:{" "}
                    <span className="text-teal-700 dark:text-teal-400">{formatToman(inv.paidAmount)}</span>
                  </div>
                </div>

                {inv.installments.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    {inv.installments.map((inst, idx) => (
                      <div
                        key={inst.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <p className="font-bold text-slate-900 dark:text-white tabular-nums">
                            قسط {toPersianDigits(idx + 1)} — {formatIsoDateToJalali(inst.dueDateIso)}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                            {formatToman(inst.amount)}
                          </p>
                        </div>

                        {inst.paid ? (
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-semibold">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>وصول شد</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handlePayInstallment(inv.id, inst.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold inline-flex items-center gap-1"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>ثبت وصول</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}

      {/* Add Transaction Modal */}
      {txModalOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateTransaction(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">ثبت تراکنش جدید</h3>
              <button type="button" onClick={() => setTxModalOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              {isAdmin ? (
                <div>
                  <label className="block text-xs font-medium mb-1">نوع تراکنش</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as "income" | "expense")}
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                  >
                    <option value="income">درآمد</option>
                    <option value="expense">هزینه کلینیک</option>
                  </select>
                </div>
              ) : null}

              <div>
                <label className="block text-xs font-medium mb-1">مبلغ (تومان) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">دسته‌بندی *</label>
                <input
                  type="text"
                  required
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">تاریخ شمسی</label>
                  <JalaliDateInput value={txDateIso} onChange={setTxDateIso} />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">روش پرداخت</label>
                  <select
                    value={txPaymentMethod}
                    onChange={(e) => setTxPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs sm:text-sm"
                  >
                    <option value="card">کارتخوان</option>
                    <option value="cash">نقدی</option>
                    <option value="transfer">کارت به کارت</option>
                    <option value="cheque">چک صیادی</option>
                  </select>
                </div>
              </div>

              {txPaymentMethod === "cheque" ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={txSayad}
                    onChange={(e) => setTxSayad(e.target.value)}
                    placeholder="شناسه صیاد چک"
                    className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                  />
                  <JalaliDateInput
                    value={txChequeDate}
                    onChange={setTxChequeDate}
                    placeholder="سررسید چک"
                  />
                </div>
              ) : null}

              <div>
                <label className="block text-xs font-medium mb-1">بیمار مرتبط (اختیاری)</label>
                <select
                  value={txPatientId}
                  onChange={(e) => setTxPatientId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm"
                >
                  <option value="">بدون ارتباط با پرونده خاص</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">شرح تراکنش *</label>
                <input
                  type="text"
                  required
                  value={txDescription}
                  onChange={(e) => setTxDescription(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingTx}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingTx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>ثبت</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Create Invoice Modal */}
      {invModalOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateInvoice(e)}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">صدور صورتحساب و قسط‌بندی</h3>
              <button type="button" onClick={() => setInvModalOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">انتخاب بیمار *</label>
              <select
                required
                value={invPatientId}
                onChange={(e) => setInvPatientId(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({toPersianDigits(p.phone)})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">ردیف‌های درمان</p>
              {invItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    required
                    value={it.title}
                    onChange={(e) =>
                      setInvItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, title: e.target.value } : row))
                      )
                    }
                    placeholder="عنوان خدمت"
                    className="col-span-6 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={it.quantity}
                    onChange={(e) =>
                      setInvItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row))
                      )
                    }
                    placeholder="تعداد"
                    className="col-span-2 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={it.unitPrice}
                    onChange={(e) =>
                      setInvItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, unitPrice: e.target.value } : row))
                      )
                    }
                    placeholder="مبلغ واحد (تومان)"
                    className="col-span-4 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setInvItems((prev) => [...prev, { title: "", quantity: "1", unitPrice: "" }])}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400"
              >
                + افزودن ردیف
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">تخفیف (تومان)</label>
                <input
                  type="number"
                  min={0}
                  value={invDiscount}
                  onChange={(e) => setInvDiscount(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">پیش‌پرداخت / پرداخت اولیه (تومان)</label>
                <input
                  type="number"
                  min={0}
                  value={invPaidAmount}
                  onChange={(e) => setInvPaidAmount(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">جدول اقساط (اختیاری)</span>
                <button
                  type="button"
                  onClick={() =>
                    setInvInstallments((prev) => [...prev, { dueDateIso: getTodayIso(), amount: "" }])
                  }
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400"
                >
                  + افزودن قسط
                </button>
              </div>
              {invInstallments.map((inst, idx) => (
                <div key={idx} className="grid grid-cols-2 gap-2">
                  <JalaliDateInput
                    value={inst.dueDateIso}
                    onChange={(d) =>
                      setInvInstallments((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, dueDateIso: d } : row))
                      )
                    }
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="مبلغ قسط (تومان)"
                    value={inst.amount}
                    onChange={(e) =>
                      setInvInstallments((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row))
                      )
                    }
                    className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInvModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingInv}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingInv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>صدور صورتحساب</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
