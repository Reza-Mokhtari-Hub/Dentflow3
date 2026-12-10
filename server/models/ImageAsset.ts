import mongoose, { Schema } from "mongoose";

export interface ImageAssetDoc {
  fileName: string;
  mimeType: string;
  data: Buffer;
  size: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const imageAssetSchema = new Schema<ImageAssetDoc>(
  {
    fileName: { type: String, required: true, unique: true, index: true },
    mimeType: { type: String, required: true },
    data: { type: Buffer, required: true },
    size: { type: Number, required: true }
  },
  { timestamps: true }
);

export const ImageAssetModel =
  (mongoose.models.ImageAsset as mongoose.Model<ImageAssetDoc> | undefined) ||
  mongoose.model<ImageAssetDoc>("ImageAsset", imageAssetSchema);
