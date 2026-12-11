import mongoose, { Schema } from "mongoose";
import type {
  ClinicalVisitNote,
  DentalChartMap,
  MedicalHistory,
  PatientChatMessage,
  PatientDocument,
  PrescriptionItem,
  TreatmentPlanItem
} from "../../src/types";

export interface PatientDoc {
  id: string;
  fullName: string;
  phone: string;
  nationalId?: string;
  email?: string;
  age?: number;
  gender: "female" | "male" | "other";
  bloodType?: string;
  medicalHistory: MedicalHistory;
  dentalChart: DentalChartMap;
  treatmentPlan: TreatmentPlanItem[];
  visitNotes: ClinicalVisitNote[];
  prescriptions: PrescriptionItem[];
  documents: PatientDocument[];
  chat: PatientChatMessage[];
  createdAt?: Date;
  updatedAt?: Date;
}

const patientSchema = new Schema<PatientDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true, trim: true, index: true },
    phone: { type: String, required: true, trim: true, index: true },
    nationalId: { type: String, trim: true, unique: true, sparse: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    age: { type: Number },
    gender: { type: String, enum: ["female", "male", "other"], default: "female" },
    bloodType: { type: String, trim: true },
    medicalHistory: {
      type: Schema.Types.Mixed,
      default: { allergies: "", medications: "", systemicDiseases: [], smoking: false, pregnancy: false }
    },
    dentalChart: { type: Schema.Types.Mixed, default: () => ({}) },
    treatmentPlan: { type: Schema.Types.Mixed, default: () => [] },
    visitNotes: { type: Schema.Types.Mixed, default: () => [] },
    prescriptions: { type: Schema.Types.Mixed, default: () => [] },
    documents: { type: Schema.Types.Mixed, default: () => [] },
    chat: { type: Schema.Types.Mixed, default: () => [] }
  },
  { timestamps: true }
);

export const PatientModel =
  (mongoose.models.Patient as mongoose.Model<PatientDoc> | undefined) ||
  mongoose.model<PatientDoc>("Patient", patientSchema);
