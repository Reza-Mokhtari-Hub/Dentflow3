import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { connectDB } from "./db";
import { AppError, asyncHandler, errorHandler } from "./middleware/errors";
import { apiLimiter } from "./middleware/rateLimit";
import { adminBookingsRouter } from "./routes/admin/bookings";
import { adminContentRouter } from "./routes/admin/content";
import { adminDashboardRouter } from "./routes/admin/dashboard";
import { adminFinanceRouter } from "./routes/admin/finance";
import { adminPatientsRouter } from "./routes/admin/patients";
import { adminSettingsRouter } from "./routes/admin/settings";
import { authRouter } from "./routes/auth";
import { patientRouter } from "./routes/patient";
import { publicRouter } from "./routes/public";
import { generateRobotsTxt, generateSitemapXml } from "./services/sitemap";
import { getImageAsset } from "./store";

export const app = express();

app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false
  })
);

function isOriginAllowed(origin: string | undefined, reqHost: string | undefined): boolean {
  if (!origin) return true;

  const siteUrl = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (siteUrl && origin === siteUrl) return true;

  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host === reqHost) return true;
    if (process.env.NODE_ENV !== "production" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

app.use((req, res, next) => {
  const reqHost = (req.headers["x-forwarded-host"] as string | undefined) || req.get("host");
  return cors({
    credentials: true,
    origin: (origin, callback) => {
      if (isOriginAllowed(origin, reqHost)) {
        callback(null, true);
      } else {
        callback(new AppError(403, "CORS_FORBIDDEN", "دسترسی از این دامنه مجاز نیست."));
      }
    }
  })(req, res, next);
});

app.use(cookieParser());

const defaultJsonParser = express.json({ limit: "1mb" });
const defaultUrlEncodedParser = express.urlencoded({ extended: true, limit: "1mb" });

app.use((req, res, next) => {
  if (req.path === "/api/admin/settings/upload" || req.path === "/api/admin/settings/backup/import") {
    return next();
  }
  return defaultJsonParser(req, res, next);
});

app.use(defaultUrlEncodedParser);

// Ensure database connection initialization (falls back cleanly to dev memory when MONGODB_URI is unset)
app.use(
  asyncHandler(async (_req, _res, next) => {
    await connectDB();
    next();
  })
);

// SEO dynamic routes
app.get(
  "/sitemap.xml",
  asyncHandler(async (req, res) => {
    const xml = await generateSitemapXml(req);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(xml);
  })
);

app.get("/robots.txt", (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(generateRobotsTxt(req));
});

// Uploaded image assets stored in MongoDB/memory
const serveUploadedImage = asyncHandler(async (req, res) => {
  const fileName = String(req.params.fileName || "");
  if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
    throw new AppError(400, "INVALID_FILE_NAME", "نام فایل نامعتبر است.");
  }
  const asset = await getImageAsset(fileName);
  if (!asset) {
    throw new AppError(404, "IMAGE_NOT_FOUND", "تصویر مورد نظر یافت نشد.");
  }
  res.setHeader("Content-Type", asset.mimeType);
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.send(asset.data);
});

app.get("/uploads/:fileName", serveUploadedImage);
app.get("/api/uploads/:fileName", serveUploadedImage);

// API rate limit & routers
app.use("/api", apiLimiter);
app.use("/api", publicRouter);
app.use("/api/auth", authRouter);
app.use("/api/patient", patientRouter);
app.use("/api/admin/dashboard", adminDashboardRouter);
app.use("/api/admin/bookings", adminBookingsRouter);
app.use("/api/admin/patients", adminPatientsRouter);
app.use("/api/admin/finance", adminFinanceRouter);
app.use("/api/admin/content", adminContentRouter);
app.use("/api/admin/settings", adminSettingsRouter);

// API 404 JSON fallback
app.use("/api", (_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "مسیر درخواستی در سرور یافت نشد."));
});

// Unified JSON error handler
app.use(errorHandler);

export default app;
