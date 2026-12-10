import mongoose, { Schema } from "mongoose";
import type { ContactMessageStatus } from "../../src/types";

export interface ContactMessageDoc {
  id: string;
  name: string;
  phone: string;
  email?: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  adminReply?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const contactMessageSchema = new Schema<ContactMessageDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    status: { type: String, enum: ["unread", "read", "archived"], default: "unread", index: true },
    adminReply: { type: String }
  },
  { timestamps: true }
);

export const ContactMessageModel =
  (mongoose.models.ContactMessage as mongoose.Model<ContactMessageDoc> | undefined) ||
  mongoose.model<ContactMessageDoc>("ContactMessage", contactMessageSchema);
