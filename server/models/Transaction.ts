import mongoose, { Schema } from "mongoose";
import type { PaymentMethod } from "../../src/types";

export interface TransactionDoc {
  id: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  dateIso: string;
  description: string;
  paymentMethod: PaymentMethod;
  chequeSayad?: string;
  chequeDueDateIso?: string;
  patientId?: string;
  invoiceId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const transactionSchema = new Schema<TransactionDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    type: { type: String, enum: ["income", "expense"], required: true, index: true },
    amount: { type: Number, required: true },
    category: { type: String, required: true, index: true },
    dateIso: { type: String, required: true, index: true },
    description: { type: String, required: true },
    paymentMethod: { type: String, enum: ["cash", "card", "transfer", "cheque"], default: "card" },
    chequeSayad: { type: String },
    chequeDueDateIso: { type: String },
    patientId: { type: String, index: true },
    invoiceId: { type: String, index: true }
  },
  { timestamps: true }
);

export const TransactionModel =
  (mongoose.models.Transaction as mongoose.Model<TransactionDoc> | undefined) ||
  mongoose.model<TransactionDoc>("Transaction", transactionSchema);
