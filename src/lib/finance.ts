import type { InvoiceItem } from "../types/clinic";

export function calculateInvoiceSummary(
  items: Array<{ id?: string; title: string; quantity: number; unitPrice: number }>,
  discountPercent = 0,
  taxRate = 9,
  paidAmount = 0
): {
  items: InvoiceItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: "paid" | "partial" | "unpaid";
} {
  const safeDiscountPct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const safeTaxRate = Math.min(30, Math.max(0, Number(taxRate) || 0));

  const normalizedItems: InvoiceItem[] = items.map((item, idx) => {
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    const unitPrice = Math.max(0, Math.round(Number(item.unitPrice) || 0));
    return {
      id: item.id || `item-${idx + 1}`,
      title: item.title,
      quantity,
      unitPrice,
      total: quantity * unitPrice,
    };
  });

  const subtotal = normalizedItems.reduce((sum, item) => sum + item.total, 0);
  const discountAmount = Math.round((subtotal * safeDiscountPct) / 100);
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round((taxableBase * safeTaxRate) / 100);
  const totalAmount = taxableBase + taxAmount;
  const safePaid = Math.min(totalAmount, Math.max(0, Math.round(Number(paidAmount) || 0)));
  const remainingAmount = Math.max(0, totalAmount - safePaid);
  const status: "paid" | "partial" | "unpaid" =
    totalAmount > 0 && remainingAmount === 0 ? "paid" : safePaid > 0 ? "partial" : "unpaid";

  return {
    items: normalizedItems,
    subtotal,
    discountPercent: safeDiscountPct,
    discountAmount,
    taxRate: safeTaxRate,
    taxAmount,
    totalAmount,
    paidAmount: safePaid,
    remainingAmount,
    status,
  };
}

export function formatToman(amount: number): string {
  return Math.round(Number(amount) || 0).toLocaleString("fa-IR");
}
