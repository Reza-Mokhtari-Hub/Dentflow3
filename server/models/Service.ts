import mongoose, { Schema } from "mongoose";
import type { ServiceFaqItem, ServiceStepItem } from "../../src/types";

export interface ServiceDoc {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  iconName: string;
  coverImage: string;
  priceFrom: number;
  priceTo?: number;
  durationMinutes: number;
  sessionsCount: string;
  recoveryTime: string;
  idealFor: string[];
  steps: ServiceStepItem[];
  faqs: ServiceFaqItem[];
  active: boolean;
  order: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const serviceSchema = new Schema<ServiceDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true },
    shortDescription: { type: String, required: true },
    fullDescription: { type: String, required: true },
    iconName: { type: String, required: true },
    coverImage: { type: String, required: true },
    priceFrom: { type: Number, required: true },
    priceTo: { type: Number },
    durationMinutes: { type: Number, required: true, default: 45 },
    sessionsCount: { type: String, required: true },
    recoveryTime: { type: String, required: true },
    idealFor: { type: [String], default: [] },
    steps: { type: Schema.Types.Mixed, default: () => [] },
    faqs: { type: Schema.Types.Mixed, default: () => [] },
    active: { type: Boolean, default: true, index: true },
    order: { type: Number, default: 0, index: true }
  },
  { timestamps: true }
);

export const ServiceModel =
  (mongoose.models.Service as mongoose.Model<ServiceDoc> | undefined) ||
  mongoose.model<ServiceDoc>("Service", serviceSchema);
