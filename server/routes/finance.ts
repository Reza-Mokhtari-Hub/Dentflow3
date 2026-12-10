import crypto from "crypto";
import express from "express";
import { z } from "zod";
import { type AuthenticatedRequest, recordAuditLog, requirePermission } from "../auth";
import { ensurePersistenceMode, getMemoryStore } from "../db";
import { CashRegisterClosing, Invoice, Transaction } from "../models";
import { loadAllCashClosings, loadAllInvoices, loadAllTransactions } from "../storeHelpers";
import type {
  CashRegisterClosingRecord,
  InstallmentRecord,
  InvoiceRecord,
  PaymentEntryRecord,
  RefundRecord,
  TransactionRecord,
} from "../types";

const router = express.Router();

function recomputeInvoiceStatus(
  totalAmount: number,
  paidAmount: number,
  refundedAmount: number
): { remainingAmount: number; status: InvoiceRecord["status"] } {
  const netPaid = Math.max(0, paidAmount - refundedAmount);
  const remainingAmount = Math.max(0, totalAmount - paidAmount);
  if (refundedAmount > 0 && netPaid === 0) {
    return { remainingAmount, status: "refunded" };
  }
  if (totalAmount > 0 && remainingAmount === 0) {
    return { remainingAmount: 0, status: "paid" };
  }
  if (paidAmount > 0) {
    return { remainingAmount, status: "partial" };
  }
  return { remainingAmount, status: "unpaid" };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "").replace(/"/g, '""');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe}"`;
}

// Record a payment against an invoice (atomic & idempotent)
router.post(
  "/finance/invoices/:id/payments",
  requirePermission("billing:write"),
  async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const schema = z.object({
      amount: z.coerce.number().int().positive("مبلغ پرداختی باید مثبت باشد."),
      method: z.enum(["cash", "card", "pos", "transfer", "installment"]),
      reference: z.string().trim().max(120).optional(),
      idempotencyKey: z.string().trim().min(4).max(120).optional(),
      date: z.string().trim().min(4).max(30).optional(),
      installmentId: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات پرداخت نامعتبر است." });
    }

    const amount = Math.round(parsed.data.amount);
    const idempotencyKey = parsed.data.idempotencyKey || (req.get("Idempotency-Key") || "").trim() || undefined;
    const paymentDate = parsed.data.date || new Date().toISOString().slice(0, 10);
    const paymentEntry: PaymentEntryRecord = {
      id: `PAY-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      amount,
      method: parsed.data.method,
      date: paymentDate,
      reference: parsed.data.reference,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      recordedBy: req.staff?.fullName || req.staff?.username || "حسابدار",
    };

    const mode = await ensurePersistenceMode();
    let updated: InvoiceRecord | null = null;

    if (mode === "mongodb") {
      const atomicFilter: Record<string, unknown> = {
        id,
        remainingAmount: { $gte: amount },
      };
      if (idempotencyKey) {
        atomicFilter["payments.idempotencyKey"] = { $ne: idempotencyKey };
      }

      updated = (await Invoice.findOneAndUpdate(
        atomicFilter,
        {
          $inc: { paidAmount: amount, remainingAmount: -amount },
          $push: { payments: paymentEntry },
        },
        { new: true, projection: { _id: 0, __v: 0 } }
      ).lean()) as unknown as InvoiceRecord | null;

      if (!updated) {
        const current = (await Invoice.findOne({ id }, { _id: 0, __v: 0 }).lean()) as unknown as InvoiceRecord | null;
        if (!current) return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });
        if (idempotencyKey) {
          const existingPay = (current.payments || []).find((p) => p.idempotencyKey === idempotencyKey);
          if (existingPay) {
            return res.json({ ok: true, idempotent: true, invoice: current, payment: existingPay });
          }
        }
        return res.status(400).json({
          ok: false,
          error: `مبلغ پرداخت (${amount}) از مانده بدهی فاکتور (${current.remainingAmount}) بیشتر است.`,
        });
      }

      const { remainingAmount, status } = recomputeInvoiceStatus(
        updated.totalAmount,
        updated.paidAmount,
        updated.refundedAmount || 0
      );
      let nextInstallments = [...(updated.installments || [])];
      if (parsed.data.installmentId) {
        nextInstallments = nextInstallments.map((inst) =>
          inst.id === parsed.data.installmentId
            ? {
                ...inst,
                status: "paid" as const,
                paidAt: paymentDate,
                method: parsed.data.method === "installment" ? "pos" : parsed.data.method,
              }
            : inst
        );
      }

      updated = (await Invoice.findOneAndUpdate(
        { id },
        { $set: { remainingAmount, status, installments: nextInstallments } },
        { new: true, projection: { _id: 0, __v: 0 } }
      ).lean()) as unknown as InvoiceRecord | null;

      const ledgerTx: TransactionRecord = {
        id: `T-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        type: "income",
        amount,
        category: "دریافت از بیمار",
        date: paymentDate,
        description: `پرداخت فاکتور ${updated!.invoiceNumber} (${updated!.patientName})`,
        patientId: updated!.patientId,
        invoiceId: updated!.id,
        paymentMethod: parsed.data.method,
        branchId: updated!.branchId || "branch-main",
      };
      await new Transaction(ledgerTx).save();

      await recordAuditLog({
        actor: req.staff,
        action: "invoice.payment",
        resourceType: "invoice",
        resourceId: updated!.id,
        summary: `ثبت پرداخت ${amount} تومان بابت فاکتور ${updated!.invoiceNumber} (${parsed.data.method})`,
        ip: req.ip,
      });

      return res.status(201).json({ ok: true, invoice: updated, payment: paymentEntry, transaction: ledgerTx });
    }

    // Demo-in-memory synchronous atomic mutation
    const mem = getMemoryStore();
    const idx = mem.invoices.findIndex((i) => i.id === id);
    if (idx === -1) return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });
    const invoice = mem.invoices[idx];

    if (idempotencyKey) {
      const existingPay = (invoice.payments || []).find((p) => p.idempotencyKey === idempotencyKey);
      if (existingPay) {
        return res.json({ ok: true, idempotent: true, invoice, payment: existingPay });
      }
    }

    if (amount > invoice.remainingAmount) {
      return res.status(400).json({
        ok: false,
        error: `مبلغ پرداخت (${amount}) از مانده بدهی فاکتور (${invoice.remainingAmount}) بیشتر است.`,
      });
    }

    const nextPayments = [...(invoice.payments || []), paymentEntry];
    const nextPaid = invoice.paidAmount + amount;
    const refundedAmount = invoice.refundedAmount || 0;
    const { remainingAmount, status } = recomputeInvoiceStatus(invoice.totalAmount, nextPaid, refundedAmount);

    let nextInstallments = [...(invoice.installments || [])];
    if (parsed.data.installmentId) {
      nextInstallments = nextInstallments.map((inst) =>
        inst.id === parsed.data.installmentId
          ? {
              ...inst,
              status: "paid" as const,
              paidAt: paymentDate,
              method: parsed.data.method === "installment" ? "pos" : parsed.data.method,
            }
          : inst
      );
    }

    updated = {
      ...invoice,
      payments: nextPayments,
      paidAmount: nextPaid,
      remainingAmount,
      status,
      installments: nextInstallments,
    };
    mem.invoices[idx] = updated;

    const ledgerTx: TransactionRecord = {
      id: `T-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      type: "income",
      amount,
      category: "دریافت از بیمار",
      date: paymentDate,
      description: `پرداخت فاکتور ${invoice.invoiceNumber} (${invoice.patientName})`,
      patientId: invoice.patientId,
      invoiceId: invoice.id,
      paymentMethod: parsed.data.method,
      branchId: invoice.branchId || "branch-main",
    };
    mem.transactions.unshift(ledgerTx);

    await recordAuditLog({
      actor: req.staff,
      action: "invoice.payment",
      resourceType: "invoice",
      resourceId: invoice.id,
      summary: `ثبت پرداخت ${amount} تومان بابت فاکتور ${invoice.invoiceNumber} (${parsed.data.method})`,
      ip: req.ip,
    });

    return res.status(201).json({ ok: true, invoice: updated, payment: paymentEntry, transaction: ledgerTx });
  }
);

// Define or replace installment schedule for an invoice
router.post(
  "/finance/invoices/:id/installments",
  requirePermission("billing:write"),
  async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const schema = z.object({
      installments: z
        .array(
          z.object({
            dueDate: z.string().trim().min(4).max(30),
            amount: z.coerce.number().int().positive(),
          })
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "جدول اقساط نامعتبر است." });
    }

    const invoices = await loadAllInvoices();
    const invoice = invoices.find((inv) => inv.id === id);
    if (!invoice) return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });

    const sumInstallments = parsed.data.installments.reduce((s, x) => s + x.amount, 0);
    if (sumInstallments > invoice.totalAmount) {
      return res.status(400).json({
        ok: false,
        error: "مجموع اقساط نمی‌تواند از مبلغ کل فاکتور بیشتر باشد.",
      });
    }

    const installments: InstallmentRecord[] = parsed.data.installments.map((item, idx) => ({
      id: `INS-${Date.now()}-${idx + 1}`,
      dueDate: item.dueDate,
      amount: item.amount,
      status: "pending",
    }));

    const mode = await ensurePersistenceMode();
    let updated: InvoiceRecord | null = null;
    if (mode === "mongodb") {
      updated = (await Invoice.findOneAndUpdate(
        { id },
        { $set: { installments } },
        { new: true, projection: { _id: 0, __v: 0 } }
      ).lean()) as unknown as InvoiceRecord | null;
    } else {
      const idx = getMemoryStore().invoices.findIndex((i) => i.id === id);
      if (idx !== -1) {
        getMemoryStore().invoices[idx] = { ...invoice, installments };
        updated = getMemoryStore().invoices[idx];
      }
    }

    return res.json({ ok: true, invoice: updated, installments });
  }
);

// Record a refund with strict atomic net-collected cap and idempotency support
router.post(
  "/finance/invoices/:id/refunds",
  requirePermission("billing:write"),
  async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const schema = z.object({
      amount: z.coerce.number().int().positive("مبلغ استرداد باید مثبت باشد."),
      reason: z.string().trim().min(3, "ذکر دلیل استرداد وجه الزامی است.").max(300),
      method: z.enum(["cash", "card", "transfer"]).default("card"),
      idempotencyKey: z.string().trim().min(4).max(120).optional(),
      date: z.string().trim().min(4).max(30).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات استرداد نامعتبر است." });
    }

    const refundAmount = Math.round(parsed.data.amount);
    const idempotencyKey = parsed.data.idempotencyKey || (req.get("Idempotency-Key") || "").trim() || undefined;
    const refundDate = parsed.data.date || new Date().toISOString().slice(0, 10);
    const refund: RefundRecord = {
      id: `RFD-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      amount: refundAmount,
      reason: parsed.data.reason,
      date: refundDate,
      method: parsed.data.method,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      approvedBy: req.staff?.fullName || req.staff?.username || "حسابدار",
    };

    const mode = await ensurePersistenceMode();
    let updated: InvoiceRecord | null = null;

    if (mode === "mongodb") {
      const filter: Record<string, unknown> = {
        id,
        $expr: {
          $gte: [{ $subtract: ["$paidAmount", { $ifNull: ["$refundedAmount", 0] }] }, refundAmount],
        },
      };
      if (idempotencyKey) {
        filter["refunds.idempotencyKey"] = { $ne: idempotencyKey };
      }

      updated = (await Invoice.findOneAndUpdate(
        filter,
        {
          $inc: { refundedAmount: refundAmount },
          $push: { refunds: refund },
        },
        { new: true, projection: { _id: 0, __v: 0 } }
      ).lean()) as unknown as InvoiceRecord | null;

      if (!updated) {
        const current = (await Invoice.findOne({ id }, { _id: 0, __v: 0 }).lean()) as unknown as InvoiceRecord | null;
        if (!current) return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });
        if (idempotencyKey) {
          const existingRfd = (current.refunds || []).find((r) => r.idempotencyKey === idempotencyKey);
          if (existingRfd) {
            return res.json({ ok: true, idempotent: true, invoice: current, refund: existingRfd });
          }
        }
        const maxRefundable = Math.max(0, current.paidAmount - (current.refundedAmount || 0));
        return res.status(400).json({
          ok: false,
          error: `حداکثر مبلغ قابل استرداد برای این فاکتور ${maxRefundable} تومان است.`,
        });
      }

      const { remainingAmount, status } = recomputeInvoiceStatus(
        updated.totalAmount,
        updated.paidAmount,
        updated.refundedAmount || 0
      );
      updated = (await Invoice.findOneAndUpdate(
        { id },
        { $set: { remainingAmount, status } },
        { new: true, projection: { _id: 0, __v: 0 } }
      ).lean()) as unknown as InvoiceRecord | null;

      const refundTx: TransactionRecord = {
        id: `T-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        type: "expense",
        amount: refundAmount,
        category: "استرداد وجه",
        date: refundDate,
        description: `استرداد وجه فاکتور ${updated!.invoiceNumber}: ${parsed.data.reason}`,
        patientId: updated!.patientId,
        invoiceId: updated!.id,
        paymentMethod: parsed.data.method,
        branchId: updated!.branchId || "branch-main",
      };
      await new Transaction(refundTx).save();

      await recordAuditLog({
        actor: req.staff,
        action: "invoice.refund",
        resourceType: "invoice",
        resourceId: updated!.id,
        summary: `ثبت استرداد ${refundAmount} تومان برای فاکتور ${updated!.invoiceNumber}`,
        ip: req.ip,
      });

      return res.status(201).json({ ok: true, invoice: updated, refund, transaction: refundTx });
    }

    // Demo-in-memory synchronous atomic mutation
    const mem = getMemoryStore();
    const idx = mem.invoices.findIndex((i) => i.id === id);
    if (idx === -1) return res.status(404).json({ ok: false, error: "فاکتور یافت نشد." });
    const invoice = mem.invoices[idx];

    if (idempotencyKey) {
      const existingRfd = (invoice.refunds || []).find((r) => r.idempotencyKey === idempotencyKey);
      if (existingRfd) {
        return res.json({ ok: true, idempotent: true, invoice, refund: existingRfd });
      }
    }

    const prevRefunded = invoice.refundedAmount || 0;
    const maxRefundable = Math.max(0, invoice.paidAmount - prevRefunded);
    if (refundAmount > maxRefundable) {
      return res.status(400).json({
        ok: false,
        error: `حداکثر مبلغ قابل استرداد برای این فاکتور ${maxRefundable} تومان است.`,
      });
    }

    const nextRefunded = prevRefunded + refundAmount;
    const nextRefunds = [...(invoice.refunds || []), refund];
    const { remainingAmount, status } = recomputeInvoiceStatus(invoice.totalAmount, invoice.paidAmount, nextRefunded);
    updated = {
      ...invoice,
      refunds: nextRefunds,
      refundedAmount: nextRefunded,
      remainingAmount,
      status,
    };
    mem.invoices[idx] = updated;

    const refundTx: TransactionRecord = {
      id: `T-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      type: "expense",
      amount: refundAmount,
      category: "استرداد وجه",
      date: refundDate,
      description: `استرداد وجه فاکتور ${invoice.invoiceNumber}: ${parsed.data.reason}`,
      patientId: invoice.patientId,
      invoiceId: invoice.id,
      paymentMethod: parsed.data.method,
      branchId: invoice.branchId || "branch-main",
    };
    mem.transactions.unshift(refundTx);

    await recordAuditLog({
      actor: req.staff,
      action: "invoice.refund",
      resourceType: "invoice",
      resourceId: invoice.id,
      summary: `ثبت استرداد ${refundAmount} تومان برای فاکتور ${invoice.invoiceNumber}`,
      ip: req.ip,
    });

    return res.status(201).json({ ok: true, invoice: updated, refund, transaction: refundTx });
  }
);

// Daily Cash Register Closing & Reconciliation
router.get("/finance/cash-closings", requirePermission("billing:read"), async (_req, res) => {
  const [closings, transactions, invoices] = await Promise.all([
    loadAllCashClosings(),
    loadAllTransactions(),
    loadAllInvoices(),
  ]);

  const cashReceipts = transactions
    .filter((t) => t.type === "income" && t.paymentMethod === "cash")
    .reduce((s, t) => s + t.amount, 0);
  const cardReceipts = transactions
    .filter((t) => t.type === "income" && (t.paymentMethod === "card" || t.paymentMethod === "pos" || !t.paymentMethod))
    .reduce((s, t) => s + t.amount, 0);
  const transferReceipts = transactions
    .filter((t) => t.type === "income" && t.paymentMethod === "transfer")
    .reduce((s, t) => s + t.amount, 0);
  const totalRefunds = invoices.reduce((s, inv) => s + (inv.refundedAmount || 0), 0);

  return res.json({
    ok: true,
    closings,
    summary: {
      cashReceipts,
      cardReceipts,
      transferReceipts,
      totalRefunds,
    },
  });
});

router.post("/finance/cash-closings", requirePermission("billing:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    date: z.string().trim().min(4).max(30),
    branchId: z.string().trim().default("branch-main"),
    shift: z.enum(["morning", "afternoon", "full_day"]).default("full_day"),
    openingCash: z.coerce.number().int().min(0).default(0),
    actualCash: z.coerce.number().int().min(0),
    cardTotal: z.coerce.number().int().min(0).optional(),
    transferTotal: z.coerce.number().int().min(0).optional(),
    notes: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: "اطلاعات بستن صندوق نامعتبر است." });
  }

  const [transactions, invoices] = await Promise.all([loadAllTransactions(), loadAllInvoices()]);
  const dateTx = transactions.filter((t) => t.date === parsed.data.date);

  const cashIncome = dateTx
    .filter((t) => t.type === "income" && t.paymentMethod === "cash")
    .reduce((s, t) => s + t.amount, 0);
  const cashRefunds = dateTx
    .filter((t) => t.type === "expense" && t.category === "استرداد وجه" && t.paymentMethod === "cash")
    .reduce((s, t) => s + t.amount, 0);
  const expectedCash = Math.max(0, parsed.data.openingCash + cashIncome - cashRefunds);

  const computedCard =
    parsed.data.cardTotal ??
    dateTx
      .filter((t) => t.type === "income" && (t.paymentMethod === "card" || t.paymentMethod === "pos"))
      .reduce((s, t) => s + t.amount, 0);
  const computedTransfer =
    parsed.data.transferTotal ??
    dateTx
      .filter((t) => t.type === "income" && t.paymentMethod === "transfer")
      .reduce((s, t) => s + t.amount, 0);
  const refundTotal = invoices
    .flatMap((inv) => inv.refunds || [])
    .filter((r) => r.date === parsed.data.date)
    .reduce((s, r) => s + r.amount, 0);

  const discrepancy = parsed.data.actualCash - expectedCash;

  const closing: CashRegisterClosingRecord = {
    id: `CLS-${Date.now()}`,
    date: parsed.data.date,
    branchId: parsed.data.branchId,
    shift: parsed.data.shift,
    openingCash: parsed.data.openingCash,
    expectedCash,
    actualCash: parsed.data.actualCash,
    cardTotal: computedCard,
    transferTotal: computedTransfer,
    refundTotal,
    discrepancy,
    closedBy: req.staff?.fullName || req.staff?.username || "حسابدار",
    closedAt: new Date().toISOString(),
    notes: parsed.data.notes,
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new CashRegisterClosing(closing).save();
  } else {
    getMemoryStore().cashClosings.unshift(closing);
  }

  await recordAuditLog({
    actor: req.staff,
    action: "finance.cash_closing",
    resourceType: "cash_closing",
    resourceId: closing.id,
    summary: `بستن صندوق تاریخ ${closing.date} با مغایرت ${discrepancy} تومان`,
    ip: req.ip,
  });

  return res.status(201).json({ ok: true, closing });
});

// Authorized CSV Export (gated by billing:export)
router.get("/finance/export.csv", requirePermission("billing:export"), async (req: AuthenticatedRequest, res) => {
  const scope = req.query.scope === "transactions" ? "transactions" : "invoices";

  if (scope === "transactions") {
    const transactions = await loadAllTransactions();
    const header = ["شناسه", "نوع", "مبلغ (تومان)", "دسته‌بندی", "تاریخ", "روش پرداخت", "شرح"];
    const rows = transactions.map((t) =>
      [
        escapeCsvCell(t.id),
        escapeCsvCell(t.type === "income" ? "درآمد" : "هزینه"),
        escapeCsvCell(t.amount),
        escapeCsvCell(t.category),
        escapeCsvCell(t.date),
        escapeCsvCell(t.paymentMethod || "card"),
        escapeCsvCell(t.description),
      ].join(",")
    );
    await recordAuditLog({
      actor: req.staff,
      action: "finance.export_csv",
      resourceType: "transactions",
      summary: "خروجی CSV تراکنش‌های مالی",
      ip: req.ip,
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="dentflow-transactions.csv"');
    return res.send("\uFEFF" + [header.map(escapeCsvCell).join(","), ...rows].join("\n"));
  }

  const invoices = await loadAllInvoices();
  const header = [
    "شماره فاکتور",
    "نام بیمار",
    "تاریخ",
    "جمع کل",
    "تخفیف",
    "مالیات",
    "مبلغ نهایی",
    "پرداخت‌شده",
    "استرداد",
    "مانده",
    "وضعیت",
  ];
  const rows = invoices.map((inv) =>
    [
      escapeCsvCell(inv.invoiceNumber),
      escapeCsvCell(inv.patientName),
      escapeCsvCell(inv.date),
      escapeCsvCell(inv.subtotal),
      escapeCsvCell(inv.discountAmount),
      escapeCsvCell(inv.taxAmount),
      escapeCsvCell(inv.totalAmount),
      escapeCsvCell(inv.paidAmount),
      escapeCsvCell(inv.refundedAmount || 0),
      escapeCsvCell(inv.remainingAmount),
      escapeCsvCell(inv.status),
    ].join(",")
  );
  await recordAuditLog({
    actor: req.staff,
    action: "finance.export_csv",
    resourceType: "invoices",
    summary: "خروجی CSV فاکتورها",
    ip: req.ip,
  });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="dentflow-invoices.csv"');
  return res.send("\uFEFF" + [header.map(escapeCsvCell).join(","), ...rows].join("\n"));
});

export default router;
