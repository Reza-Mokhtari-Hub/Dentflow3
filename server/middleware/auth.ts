import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { CookieOptions, NextFunction, Request, Response } from "express";
import type { StaffRole } from "../../src/types";
import { AppError } from "./errors";

export const STAFF_COOKIE_NAME = "df_staff_token";
export const PATIENT_COOKIE_NAME = "df_patient_token";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const globalForSecret = globalThis as typeof globalThis & {
  __dentflowJwtFallbackSecret?: string;
};

function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!globalForSecret.__dentflowJwtFallbackSecret) {
    const seedSource = [
      process.env.MONGODB_URI || "",
      process.env.ADMIN_PASSWORD || "",
      process.env.VERCEL_PROJECT_PRODUCTION_URL || "",
      "dentflow-clinic-jwt-stable-key-v1"
    ].join("|");
    globalForSecret.__dentflowJwtFallbackSecret = crypto
      .createHash("sha256")
      .update(seedSource)
      .digest("hex");
    if (process.env.NODE_ENV === "production") {
      console.warn("[DentFlow] JWT_SECRET is not set; using deterministic derived secret.");
    }
  }
  return globalForSecret.__dentflowJwtFallbackSecret;
}

export interface StaffJwtPayload {
  sub: string;
  username: string;
  role: StaffRole;
  doctorId?: string;
  type: "staff";
}

export interface PatientJwtPayload {
  sub: string;
  role: "patient";
  type: "patient";
}

export interface AuthenticatedRequest extends Request {
  staffUser?: StaffJwtPayload;
  patientId?: string;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  if (/^[a-f0-9]{64}$/i.test(hash)) {
    const candidate = crypto.createHash("sha256").update(plain).digest("hex");
    const a = Buffer.from(candidate, "hex");
    const b = Buffer.from(hash.toLowerCase(), "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  return bcrypt.compare(plain, hash);
}

export function signStaffToken(payload: Omit<StaffJwtPayload, "type">): string {
  return jwt.sign({ ...payload, type: "staff" }, getJwtSecret(), { expiresIn: "7d" });
}

export function signPatientToken(patientId: string): string {
  return jwt.sign({ sub: patientId, role: "patient", type: "patient" }, getJwtSecret(), { expiresIn: "7d" });
}

export function getAuthCookieOptions(req: Request, maxAgeMs = SEVEN_DAYS_MS): CookieOptions {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeMs
  };
}

export function clearAuthCookie(res: Response, req: Request, cookieName: string): void {
  const opts = getAuthCookieOptions(req, 0);
  res.clearCookie(cookieName, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: "/"
  });
}

export function verifyStaffTokenFromRequest(req: Request): StaffJwtPayload | null {
  const cookieToken = req.cookies?.[STAFF_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
  const token = cookieToken || bearerToken;
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as StaffJwtPayload;
    if (decoded.type !== "staff" || !decoded.sub || !decoded.role) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function verifyPatientTokenFromRequest(req: Request): PatientJwtPayload | null {
  const cookieToken = req.cookies?.[PATIENT_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
  const token = cookieToken || bearerToken;
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as PatientJwtPayload;
    if (decoded.type !== "patient" || decoded.role !== "patient" || !decoded.sub) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function requireStaff(allowedRoles?: StaffRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const payload = verifyStaffTokenFromRequest(req);
    if (!payload) {
      next(new AppError(401, "UNAUTHORIZED", "لطفاً ابتدا وارد پنل مدیریت شوید."));
      return;
    }
    if (allowedRoles && !allowedRoles.includes(payload.role)) {
      next(new AppError(403, "FORBIDDEN", "شما دسترسی لازم برای انجام این عملیات را ندارید."));
      return;
    }
    req.staffUser = payload;
    next();
  };
}

export function requirePatient(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const payload = verifyPatientTokenFromRequest(req);
  if (!payload) {
    next(new AppError(401, "UNAUTHORIZED", "لطفاً ابتدا وارد پورتال بیماران شوید."));
    return;
  }
  req.patientId = payload.sub;
  next();
}
