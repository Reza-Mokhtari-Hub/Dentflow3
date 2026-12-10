import mongoose, { Schema } from "mongoose";

export interface GalleryCaseDoc {
  id: string;
  title: string;
  category: string;
  serviceId?: string;
  description: string;
  beforeUrl: string;
  afterUrl: string;
  patientConsentConfirmed: boolean;
  isDemo: boolean;
  published: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const galleryCaseSchema = new Schema<GalleryCaseDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    serviceId: { type: String, index: true },
    description: { type: String, required: true },
    beforeUrl: { type: String, required: true },
    afterUrl: { type: String, required: true },
    patientConsentConfirmed: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
    published: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

export const GalleryCaseModel =
  (mongoose.models.GalleryCase as mongoose.Model<GalleryCaseDoc> | undefined) ||
  mongoose.model<GalleryCaseDoc>("GalleryCase", galleryCaseSchema);
