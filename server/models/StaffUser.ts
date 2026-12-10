import mongoose, { Schema } from "mongoose";
import type { StaffRole } from "../../src/types";

export interface StaffUserDoc {
  id: string;
  username: string;
  passwordHash: string;
  fullName: string;
  role: StaffRole;
  doctorId?: string;
  active: boolean;
  mustChangePassword: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const staffUserSchema = new Schema<StaffUserDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    role: { type: String, enum: ["admin", "doctor", "receptionist"], required: true, default: "receptionist" },
    doctorId: { type: String, trim: true },
    active: { type: Boolean, default: true, index: true },
    mustChangePassword: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const StaffUserModel =
  (mongoose.models.StaffUser as mongoose.Model<StaffUserDoc> | undefined) ||
  mongoose.model<StaffUserDoc>("StaffUser", staffUserSchema);
