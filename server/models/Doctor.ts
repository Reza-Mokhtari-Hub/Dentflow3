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
    medicalCouncilNumber: { type: String, required: true, trim: true },
    bio: { type: String, required: true },
    education: { type: String, required: true },
    experienceYears: { type: Number, required: true, default: 5 },
    avatarUrl: { type: String, required: true },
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
