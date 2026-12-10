import mongoose, { Schema } from "mongoose";

export interface OtpTokenDoc {
  identifier: string;
  patientId: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  lastSentAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const otpTokenSchema = new Schema<OtpTokenDoc>(
  {
    identifier: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 300 } },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true }
  },
  { timestamps: true }
);

export const OtpTokenModel =
  (mongoose.models.OtpToken as mongoose.Model<OtpTokenDoc> | undefined) ||
  mongoose.model<OtpTokenDoc>("OtpToken", otpTokenSchema);
