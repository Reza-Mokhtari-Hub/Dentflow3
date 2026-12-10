import mongoose, { Schema } from "mongoose";
import type { TestimonialStatus } from "../../src/types";

export interface TestimonialDoc {
  id: string;
  name: string;
  treatment: string;
  rating: number;
  comment: string;
  status: TestimonialStatus;
  showOnHome: boolean;
  isDemo: boolean;
  patientId?: string;
  bookingId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const testimonialSchema = new Schema<TestimonialDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    treatment: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    showOnHome: { type: Boolean, default: false, index: true },
    isDemo: { type: Boolean, default: false },
    patientId: { type: String, index: true },
    bookingId: { type: String, index: true }
  },
  { timestamps: true }
);

export const TestimonialModel =
  (mongoose.models.Testimonial as mongoose.Model<TestimonialDoc> | undefined) ||
  mongoose.model<TestimonialDoc>("Testimonial", testimonialSchema);
