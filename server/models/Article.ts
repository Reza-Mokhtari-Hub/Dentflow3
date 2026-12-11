import mongoose, { Schema } from "mongoose";
import type { ArticleStatus } from "../../src/types";

export interface ArticleDoc {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  coverImage: string;
  readTimeMinutes: number;
  status: ArticleStatus;
  publishedAt: string;
  authorName: string;
  seoTitle?: string;
  seoDescription?: string;
  featured: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const articleSchema = new Schema<ArticleDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    title: { type: String, required: true, trim: true },
    excerpt: { type: String, default: "" },
    content: { type: String, required: true },
    category: { type: String, required: true, index: true },
    tags: { type: [String], default: [] },
    coverImage: { type: String, default: "" },
    readTimeMinutes: { type: Number, default: 5 },
    status: { type: String, enum: ["draft", "scheduled", "published"], default: "draft", index: true },
    publishedAt: { type: String, required: true, index: true },
    authorName: { type: String, default: "تیم علمی کلینیک" },
    seoTitle: { type: String },
    seoDescription: { type: String },
    featured: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const ArticleModel =
  (mongoose.models.Article as mongoose.Model<ArticleDoc> | undefined) ||
  mongoose.model<ArticleDoc>("Article", articleSchema);
