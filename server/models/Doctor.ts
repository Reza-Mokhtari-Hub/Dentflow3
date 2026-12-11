import mongoose, { Schema } from "mongoose";
import type { WeeklyScheduleDay } from "../../src/types";

export interface DoctorDoc {
  id: string;
  slug: string;
  fullName: string;
  specialty: string;
  medicalCouncilNumber: string;
  bio: string;
  education: string;
  experienceYears: number;
  avatarUrl: string;
  serviceIds: string[];
  weeklySchedule: WeeklyScheduleDay[];
  daysOff: string[];
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const doctorSchema = new Schema<DoctorDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    specialty: { type: String, required: true, trim: true },
    medicalCouncilNumber: { type: String, default: "", trim: true },
    bio: { type: String, default: "" },
    education: { type: String, default: "" },
    experienceYears: { type: Number, default: 0 },
    avatarUrl: { type: String, default: "" },
    serviceIds: { type: [String], default: [] },
    weeklySchedule: { type: Schema.Types.Mixed, default: () => [] },
    daysOff: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

export const DoctorModel =
  (mongoose.models.Doctor as mongoose.Model<DoctorDoc> | undefined) ||
  mongoose.model<DoctorDoc>("Doctor", doctorSchema);
