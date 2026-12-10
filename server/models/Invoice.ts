import mongoose, { Schema } from "mongoose";
import type { InstallmentItem, InvoiceLineItem } from "../../src/types";

export interface InvoiceDoc {
  id: string;
  patientId: string;
  items: InvoiceLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  status: "unpaid" | "partial" | "paid";
  installments: InstallmentItem[];
  createdAt?: Date;
  updatedAt?: Date;
}

const invoiceSchema = new Schema<InvoiceDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, index: true },
    items: { type: Schema.Types.Mixed, default: () => [] },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    total: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    status: { type: String, enum: ["unpaid", "partial", "paid"], default: "unpaid", index: true },
    installments: { type: Schema.Types.Mixed, default: () => [] }
  },
  { timestamps: true }
);

export const InvoiceModel =
  (mongoose.models.Invoice as mongoose.Model<InvoiceDoc> | undefined) ||
  mongoose.model<InvoiceDoc>("Invoice", invoiceSchema);
