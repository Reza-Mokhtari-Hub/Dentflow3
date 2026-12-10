import mongoose, { Schema } from "mongoose";

export interface FaqDoc {
  id: string;
  question: string;
  answer: string;
  category: string;
  order: number;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const faqSchema = new Schema<FaqDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true },
    category: { type: String, required: true, index: true },
    order: { type: Number, default: 0, index: true },
    active: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

export const FaqModel =
  (mongoose.models.Faq as mongoose.Model<FaqDoc> | undefined) ||
  mongoose.model<FaqDoc>("Faq", faqSchema);
