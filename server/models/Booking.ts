import mongoose, { Schema } from "mongoose";
import type { BookingStatus } from "../../src/types";

export interface BookingDoc {
  id: string;
  trackingCode: string;
  serviceId: string;
  doctorId: string;
  dateIso: string;
  timeSlot: string;
  fullName: string;
  phone: string;
  nationalId?: string;
  email?: string;
  isFirstVisit: boolean;
  notes?: string;
  status: BookingStatus;
  adminNote?: string;
  patientId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const bookingSchema = new Schema<BookingDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    trackingCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    serviceId: { type: String, required: true, index: true },
    doctorId: { type: String, required: true, index: true },
    dateIso: { type: String, required: true, index: true },
    timeSlot: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    nationalId: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    isFirstVisit: { type: Boolean, default: true },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "cancelled", "completed", "no_show"],
      default: "pending",
      index: true
    },
    adminNote: { type: String, trim: true },
    patientId: { type: String, index: true }
  },
  { timestamps: true }
);

// Atomic guard against double-booking the same doctor+date+time when active
bookingSchema.index(
  { doctorId: 1, dateIso: 1, timeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $ne: "cancelled" } }
  }
);

export const BookingModel =
  (mongoose.models.Booking as mongoose.Model<BookingDoc> | undefined) ||
  mongoose.model<BookingDoc>("Booking", bookingSchema);
