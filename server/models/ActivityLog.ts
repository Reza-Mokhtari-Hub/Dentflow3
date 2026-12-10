import mongoose, { Schema } from "mongoose";
import type { StaffRole } from "../../src/types";

export interface ActivityLogDoc {
  id: string;
  actorId: string;
  actorUsername: string;
  actorRole: StaffRole;
  action: string;
  entity: string;
  entityId?: string;
  details?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const activityLogSchema = new Schema<ActivityLogDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    actorId: { type: String, required: true, index: true },
    actorUsername: { type: String, required: true },
    actorRole: { type: String, enum: ["admin", "doctor", "receptionist"], required: true },
    action: { type: String, required: true },
    entity: { type: String, required: true, index: true },
    entityId: { type: String },
    details: { type: String }
  },
  { timestamps: true }
);

export const ActivityLogModel =
  (mongoose.models.ActivityLog as mongoose.Model<ActivityLogDoc> | undefined) ||
  mongoose.model<ActivityLogDoc>("ActivityLog", activityLogSchema);
