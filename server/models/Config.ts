import mongoose, { Schema } from "mongoose";

export interface ConfigDoc {
  key: string;
  value: unknown;
  createdAt?: Date;
  updatedAt?: Date;
}

const configSchema = new Schema<ConfigDoc>(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: { type: Schema.Types.Mixed, required: true }
  },
  { timestamps: true }
);

export const ConfigModel =
  (mongoose.models.Config as mongoose.Model<ConfigDoc> | undefined) ||
  mongoose.model<ConfigDoc>("Config", configSchema);
