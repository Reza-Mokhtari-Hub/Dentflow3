import { Router } from "express";
import {
  installmentPaymentSchema,
  invoiceCreateSchema,
  transactionCreateSchema
} from "../../../src/schemas";
import { requireStaff, type AuthenticatedRequest } from "../../middleware/auth";
import { AppError, asyncHandler } from "../../middleware/errors";
import { validateBody } from "../../middleware/validate";
import { getTodayIsoTehran } from "../../services/availability";
import {
  createInvoice,
  createTransaction,
  deleteTransaction,
  generateId,
  listInvoices,
  listTransactions,
  logActivity,
  updateInvoice
} from "../../store";

export const adminFinanceRouter = Router();

// Admin-only full financial ledger & reports (receptionist gets 403)
adminFinanceRouter.get(
  "/transactions",
  requireStaff(["admin"]),
  asyncHandler(async (req, res) => {
    const type = typeof req.query.type === "string" ? req.query.type : "";
    const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : "";
    const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : "";
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));

    const all = await listTransactions();
    const filtered = all.filter((t) => {
      if (type && type !== "all" && t.type !== type) return false;
      if (dateFrom && t.dateIso < dateFrom) return false;
      if (dateTo && t.dateIso > dateTo) return false;
      return true;
    });

    const totalIncome = filtered.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const totalExpense = filtered.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = filtered.slice((page - 1) * limit, page * limit);

    res.json({
      data: {
        items,
        total,
        page,
        limit,
        totalPages,
        summary: {
          totalIncome,
          totalExpense,
          netProfit: totalIncome - totalExpense
        }
      }
    });
  })
);

adminFinanceRouter.get(
  "/transactions/export",
  requireStaff(["admin"]),
  asyncHandler(async (_req, res) => {
    const all = await listTransactions();
    const header = "ID,Type,Amount,Category,Date,PaymentMethod,Description\n";
    const rows = all
      .map((t) =>
        [
          t.id,
          t.type,
          t.amount,
          `"${t.category.replaceAll('"', '""')}"`,
          t.dateIso,
          t.paymentMethod,
          `"${t.description.replaceAll('"', '""')}"`
        ].join(",")
      )
      .join("\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=\"dentflow-transactions.csv\"");
    res.send(`\uFEFF${header}${rows}`);
  })
);

adminFinanceRouter.post(
  "/transactions",
  requireStaff(["admin", "receptionist"]),
  validateBody(transactionCreateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = req.body as ReturnType<typeof transactionCreateSchema.parse>;
    if (req.staffUser?.role === "receptionist" && input.type === "expense") {
      throw new AppError(403, "FORBIDDEN", "ثبت هزینه‌های کلینیک فقط توسط مدیر امکان‌پذیر است.");
    }

    const created = await createTransaction(input);

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "CREATE_TRANSACTION",
      entity: "transaction",
      entityId: created.id,
      details: `${created.type}: ${created.amount}`
    });

    res.status(201).json({ data: created });
  })
);

adminFinanceRouter.delete(
  "/transactions/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = await deleteTransaction(id);
    if (!ok) throw new AppError(404, "TRANSACTION_NOT_FOUND", "تراکنش یافت نشد.");
    res.json({ data: { deleted: true } });
  })
);

adminFinanceRouter.get(
  "/invoices",
  requireStaff(["admin", "receptionist"]),
  asyncHandler(async (req, res) => {
    const patientId = typeof req.query.patientId === "string" ? req.query.patientId : undefined;
    const invoices = await listInvoices(patientId);
    res.json({ data: invoices });
  })
);

adminFinanceRouter.post(
  "/invoices",
  requireStaff(["admin", "receptionist"]),
  validateBody(invoiceCreateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = req.body as ReturnType<typeof invoiceCreateSchema.parse>;
    const subtotal = input.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const total = Math.max(0, subtotal - input.discount);
    const status =
      input.paidAmount >= total ? "paid" : input.paidAmount > 0 ? "partial" : "unpaid";

    const installments = input.installments.map((inst) => ({
      ...inst,
      id: generateId("inst")
    }));

    const created = await createInvoice({
      patientId: input.patientId,
      items: input.items,
      subtotal,
      discount: input.discount,
      total,
      paidAmount: input.paidAmount,
      status,
      installments
    });

    if (input.paidAmount > 0) {
      await createTransaction({
        type: "income",
        amount: input.paidAmount,
        category: "پرداخت صورتحساب",
        dateIso: getTodayIsoTehran(),
        description: `پیش‌پرداخت فاکتور ${created.id}`,
        paymentMethod: "card",
        patientId: input.patientId,
        invoiceId: created.id
      });
    }

    res.status(201).json({ data: created });
  })
);

adminFinanceRouter.post(
  "/invoices/:invoiceId/installments/:installmentId/pay",
  requireStaff(["admin", "receptionist"]),
  validateBody(installmentPaymentSchema),
  asyncHandler(async (req, res) => {
    const invoiceId = String(req.params.invoiceId);
    const installmentId = String(req.params.installmentId);
    const { paymentMethod, chequeSayad } = req.body as ReturnType<typeof installmentPaymentSchema.parse>;

    const invoices = await listInvoices();
    const invoice = invoices.find((i) => i.id === invoiceId);
    if (!invoice) throw new AppError(404, "INVOICE_NOT_FOUND", "صورتحساب یافت نشد.");

    const inst = invoice.installments.find((x) => x.id === installmentId);
    if (!inst) throw new AppError(404, "INSTALLMENT_NOT_FOUND", "قسط یافت نشد.");
    if (inst.paid) throw new AppError(400, "ALREADY_PAID", "این قسط قبلاً تسویه شده است.");

    const nextInstallments = invoice.installments.map((x) =>
      x.id === installmentId
        ? { ...x, paid: true, paidAt: new Date().toISOString(), paymentMethod, chequeSayad }
        : x
    );
    const nextPaidAmount = invoice.paidAmount + inst.amount;
    const nextStatus = nextPaidAmount >= invoice.total ? "paid" : "partial";

    const updated = await updateInvoice(invoice.id, {
      installments: nextInstallments,
      paidAmount: nextPaidAmount,
      status: nextStatus
    });

    await createTransaction({
      type: "income",
      amount: inst.amount,
      category: "وصول قسط",
      dateIso: getTodayIsoTehran(),
      description: `پرداخت قسط صورتحساب ${invoice.id}`,
      paymentMethod,
      chequeSayad,
      patientId: invoice.patientId,
      invoiceId: invoice.id
    });

    res.json({ data: updated });
  })
);
