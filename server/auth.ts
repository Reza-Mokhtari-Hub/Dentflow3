import crypto from "crypto";
import bcrypt from "bcryptjs";
import type express from "express";
import { ActiveSession, AuditLog, Config, LoginHistory, RevokedToken, StaffMember } from "./models";
import { ensurePersistenceMode, getMemoryStore, isDbConfigured, isDemoMode } from "./db";
import type {
  ActiveSessionRecord,
  AdminCredentialsRecord,
  AuditLogRecord,
  LoginHistoryRecord,
  PermissionKey,
  StaffMemberRecord,
  StaffRole,
} from "./types";

const globalForAuth = globalThis as typeof globalThis & {
  __dentflowEphemeralSecret?: string;
};

export function getSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || "").trim();
  if (configured.length >= 16) {
    return configured;
  }
  if (!globalForAuth.__dentflowEphemeralSecret) {
    globalForAuth.__dentflowEphemeralSecret = crypto.randomBytes(32).toString("hex");
    if (process.env.NODE_ENV !== "test") {
      console.warn(
        "[Security] SESSION_SECRET is not set; using ephemeral per-process secret. Configure SESSION_SECRET in production."
      );
    }
  }
  return globalForAuth.__dentflowEphemeralSecret;
}

export const ADMIN_COOKIE_NAME = "df_admin_session";
export const PATIENT_COOKIE_NAME = "df_patient_session";

export const ALL_PERMISSIONS: PermissionKey[] = [
  "bookings:read",
  "bookings:write",
  "patients:read",
  "patients:write",
  "clinical:read",
  "clinical:write",
  "prescriptions:approve",
  "billing:read",
  "billing:write",
  "billing:export",
  "inventory:read",
  "inventory:write",
  "sterilization:write",
  "lab:read",
  "lab:write",
  "cms:read",
  "cms:write",
  "staff:read",
  "staff:write",
  "settings:write",
  "bi:read",
  "notifications:read",
  "notifications:write",
  "tasks:read",
  "tasks:write",
  "integrations:write",
  "storage:private",
];

export const ROLE_LABELS_FA: Record<StaffRole, string> = {
  owner: "مالک کلینیک / مدیر ارشد",
  clinic_manager: "مدیر داخلی کلینیک",
  receptionist: "مسئول پذیرش و نوبت‌دهی",
  dentist: "دندانپزشک معالج",
  dental_assistant: "دستیار دندانپزشک",
  accountant: "حسابدار و امور مالی",
  content_manager: "مدیر محتوا و وب‌سایت",
  inventory_manager: "مسئول انبار، تجهیزات و استریل",
};

export const ROLE_PERMISSIONS: Record<StaffRole, PermissionKey[]> = {
  owner: [...ALL_PERMISSIONS],
  clinic_manager: ALL_PERMISSIONS.filter((p) => p !== "integrations:write"),
  receptionist: [
    "bookings:read",
    "bookings:write",
    "patients:read",
    "patients:write",
    "billing:read",
    "billing:write",
    "notifications:read",
    "notifications:write",
    "tasks:read",
    "tasks:write",
  ],
  dentist: [
    "bookings:read",
    "patients:read",
    "patients:write",
    "clinical:read",
    "clinical:write",
    "prescriptions:approve",
    "lab:read",
    "lab:write",
    "notifications:read",
    "tasks:read",
    "tasks:write",
    "storage:private",
  ],
  dental_assistant: [
    "bookings:read",
    "patients:read",
    "clinical:read",
    "clinical:write",
    "inventory:read",
    "inventory:write",
    "sterilization:write",
    "lab:read",
    "lab:write",
    "tasks:read",
    "tasks:write",
    "storage:private",
  ],
  accountant: [
    "billing:read",
    "billing:write",
    "billing:export",
    "patients:read",
    "bookings:read",
    "inventory:read",
    "lab:read",
    "bi:read",
    "tasks:read",
    "tasks:write",
  ],
  content_manager: [
    "cms:read",
    "cms:write",
    "notifications:read",
    "tasks:read",
    "tasks:write",
  ],
  inventory_manager: [
    "inventory:read",
    "inventory:write",
    "sterilization:write",
    "lab:read",
    "lab:write",
    "tasks:read",
    "tasks:write",
  ],
};

export interface SessionPayload {
  sub: string;
  role: "admin" | "patient";
  staffId?: string;
  staffRole?: StaffRole;
  dentistId?: string;
  permissions?: PermissionKey[];
  patientId?: string;
  email?: string;
  jti: string;
  iat: number;
  exp: number;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedHash || !password) return { valid: false, needsRehash: false };

  if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
    const valid = await bcrypt.compare(password, storedHash);
    return { valid, needsRehash: false };
  }

  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const legacy = crypto.createHash("sha256").update(password).digest("hex");
    const valid = crypto.timingSafeEqual(Buffer.from(legacy, "hex"), Buffer.from(storedHash.toLowerCase(), "hex"));
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}

// --- Pure Node RFC 6238 TOTP MFA Helpers ---
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpCode(secret: string, timeMs = Date.now(), stepSeconds = 30): string {
  const key = decodeBase32(secret);
  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function verifyTotpCode(secret: string, code: string, windowSteps = 1): boolean {
  const clean = String(code || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean) || !secret) return false;
  const now = Date.now();
  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const candidate = generateTotpCode(secret, now + offset * 30_000);
    if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(clean))) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(username: string, secret: string, issuer = "DentFlow Clinic"): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(username)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
}

// --- Session Token Sign/Verify ---
export function signSessionToken(
  data: Omit<SessionPayload, "jti" | "iat" | "exp">,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    ...data,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifySessionSignature(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encodedPayload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", getSessionSecret())
      .update(encodedPayload)
      .digest("base64url");

    const sigBuf = Buffer.from(providedSig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now || !payload.jti || !payload.role) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function isTokenRevoked(jti: string): Promise<boolean> {
  const mem = getMemoryStore();
  const memExp = mem.revokedTokens.get(jti);
  if (memExp && memExp > Date.now()) {
    return true;
  }
  if (isDbConfigured()) {
    const doc = await RevokedToken.findOne({ jti }).lean();
    return Boolean(doc);
  }
  return false;
}

export async function revokeToken(jti: string, expUnixSeconds: number): Promise<void> {
  const expiresAtMs = expUnixSeconds * 1000;
  const mem = getMemoryStore();
  mem.revokedTokens.set(jti, expiresAtMs);
  const memSession = mem.activeSessions.find((s) => s.jti === jti);
  if (memSession) memSession.revoked = true;

  if (isDbConfigured()) {
    await Promise.all([
      RevokedToken.findOneAndUpdate(
        { jti },
        { jti, expiresAt: new Date(expiresAtMs) },
        { upsert: true }
      ),
      ActiveSession.findOneAndUpdate({ jti }, { $set: { revoked: true } }),
    ]);
  }
}

export function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isSecureRequest(req: express.Request): boolean {
  const proto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  return req.secure || proto.includes("https");
}

export function setAuthCookie(
  req: express.Request,
  res: express.Response,
  name: string,
  token: string,
  maxAgeSeconds: number
): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSeconds}`,
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  res.append("Set-Cookie", parts.join("; "));
}

export function clearAuthCookie(req: express.Request, res: express.Response, name: string): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${name}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  res.append("Set-Cookie", parts.join("; "));
}

export function extractToken(req: express.Request, cookieName: string): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req);
  if (cookies[cookieName]) {
    return { token: cookies[cookieName], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function isCsrfOriginValid(req: express.Request): boolean {
  const method = req.method.toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;

  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const candidate = origin || referer;
  if (!candidate) return true;

  const allowedHosts = new Set<string>();
  const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (hostHeader) allowedHosts.add(hostHeader);

  if (process.env.APP_URL) {
    try {
      allowedHosts.add(new URL(process.env.APP_URL).host);
    } catch {
      // ignore invalid APP_URL
    }
  }

  try {
    const candidateHost = new URL(candidate).host;
    return allowedHosts.has(candidateHost);
  } catch {
    return false;
  }
}

// --- Staff Storage & Legacy Compatibility ---
export async function loadAllStaff(): Promise<StaffMemberRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    return (await StaffMember.find({}, { _id: 0, __v: 0 }).lean()) as unknown as StaffMemberRecord[];
  }
  return getMemoryStore().staffMembers;
}

export async function saveStaffMember(member: StaffMemberRecord): Promise<void> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await StaffMember.findOneAndUpdate({ id: member.id }, member, { upsert: true });
  } else {
    const list = getMemoryStore().staffMembers;
    const idx = list.findIndex((s) => s.id === member.id);
    if (idx !== -1) list[idx] = member;
    else list.push(member);
  }
}

export async function getAdminCredentials(): Promise<AdminCredentialsRecord | null> {
  const mode = await ensurePersistenceMode();
  let creds: AdminCredentialsRecord | null = null;

  if (mode === "mongodb") {
    const doc = await Config.findOne({ key: "adminCredentials" }).lean();
    if (doc?.value && typeof doc.value === "object") {
      creds = doc.value as AdminCredentialsRecord;
    }
  } else {
    creds = getMemoryStore().configs.adminCredentials;
  }

  if (!creds && process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) {
    const hashed = await hashPassword(process.env.ADMIN_PASSWORD);
    const bootstrapped: AdminCredentialsRecord = {
      username: process.env.ADMIN_USERNAME.trim(),
      passwordHash: hashed,
      updatedAt: new Date().toISOString(),
    };
    await saveAdminCredentials(bootstrapped);
    await ensureOwnerStaffSynced(bootstrapped);
    return bootstrapped;
  }

  if (creds) {
    await ensureOwnerStaffSynced(creds);
  }

  return creds;
}

export async function ensureOwnerStaffSynced(creds: AdminCredentialsRecord): Promise<StaffMemberRecord> {
  const staffList = await loadAllStaff();
  const existingOwner = staffList.find((s) => s.role === "owner" || s.id === "staff-owner");
  if (existingOwner) return existingOwner;

  const owner: StaffMemberRecord = {
    id: "staff-owner",
    username: creds.username,
    fullName: "مالک و مدیر ارشد کلینیک",
    role: "owner",
    permissions: [...ROLE_PERMISSIONS.owner],
    active: true,
    passwordHash: creds.passwordHash,
    mfaEnabled: false,
    createdAt: new Date().toISOString(),
    updatedAt: creds.updatedAt || new Date().toISOString(),
  };
  await saveStaffMember(owner);
  return owner;
}

export async function saveAdminCredentials(creds: AdminCredentialsRecord): Promise<void> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await Config.findOneAndUpdate(
      { key: "adminCredentials" },
      { key: "adminCredentials", value: creds },
      { upsert: true }
    );
  } else {
    getMemoryStore().configs.adminCredentials = creds;
  }
}

export function sanitizeStaffForResponse(staff: StaffMemberRecord) {
  const { passwordHash: _ph, mfaSecret: _ms, ...safe } = staff;
  return safe;
}

export async function recordActiveSession(
  token: string,
  staff: StaffMemberRecord,
  req: express.Request
): Promise<void> {
  const payload = verifySessionSignature(token);
  if (!payload) return;
  const record: ActiveSessionRecord = {
    jti: payload.jti,
    staffId: staff.id,
    username: staff.username,
    role: staff.role,
    ip: String(req.ip || req.socket?.remoteAddress || "unknown"),
    userAgent: String(req.headers["user-agent"] || "unknown").slice(0, 180),
    createdAt: new Date(payload.iat * 1000).toISOString(),
    expiresAt: new Date(payload.exp * 1000).toISOString(),
    revoked: false,
  };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new ActiveSession(record).save();
  } else {
    const mem = getMemoryStore();
    mem.activeSessions.unshift(record);
    if (mem.activeSessions.length > 200) mem.activeSessions.length = 200;
  }
}

export async function recordLoginHistory(entry: Omit<LoginHistoryRecord, "id" | "timestamp">): Promise<void> {
  const record: LoginHistoryRecord = {
    id: `LH-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    ...entry,
    timestamp: new Date().toISOString(),
  };
  try {
    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await new LoginHistory(record).save();
    } else {
      const mem = getMemoryStore();
      mem.loginHistory.unshift(record);
      if (mem.loginHistory.length > 300) mem.loginHistory.length = 300;
    }
  } catch {
    // non-fatal
  }
}

export async function recordAuditLog(params: {
  actor?: StaffMemberRecord | { id: string; username: string; role: string };
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  ip?: string;
}): Promise<void> {
  const actor = params.actor || { id: "system", username: "system", role: "system" };
  const entry: AuditLogRecord = {
    id: `AUD-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    actorId: actor.id,
    actorUsername: actor.username,
    actorRole: actor.role,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    summary: params.summary,
    ip: params.ip,
    createdAt: new Date().toISOString(),
  };
  try {
    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await new AuditLog(entry).save();
    } else {
      const mem = getMemoryStore();
      mem.auditLogs.unshift(entry);
      if (mem.auditLogs.length > 500) mem.auditLogs.length = 500;
    }
  } catch {
    // non-fatal
  }
}

export interface AuthenticatedRequest extends express.Request {
  auth?: SessionPayload;
  staff?: StaffMemberRecord;
}

export function staffHasPermission(staff: StaffMemberRecord, perm: PermissionKey): boolean {
  if (!staff.active) return false;
  if (staff.role === "owner") return true;
  const perms = staff.permissions?.length ? staff.permissions : ROLE_PERMISSIONS[staff.role] || [];
  return perms.includes(perm);
}

export async function resolveAuthenticatedStaff(req: AuthenticatedRequest): Promise<StaffMemberRecord | null> {
  if (!req.auth || req.auth.role !== "admin") return null;
  const staffList = await loadAllStaff();
  let staff = staffList.find((s) =>
    req.auth?.staffId ? s.id === req.auth.staffId : s.username === req.auth?.sub
  );
  if (!staff) {
    const legacy = await getAdminCredentials();
    if (legacy && legacy.username === req.auth.sub) {
      staff = await ensureOwnerStaffSynced(legacy);
    }
  }
  return staff || null;
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const { token, viaCookie } = extractToken(req, ADMIN_COOKIE_NAME);
  if (!token) {
    res.status(401).json({ ok: false, error: "احراز هویت پرسنل انجام نشده است." });
    return;
  }
  if (viaCookie && !isCsrfOriginValid(req)) {
    res.status(403).json({ ok: false, error: "درخواست نامعتبر (بررسی مبدا رد شد)." });
    return;
  }

  const payload = verifySessionSignature(token);
  if (!payload || payload.role !== "admin") {
    res.status(401).json({ ok: false, error: "نشست کاربری نامعتبر یا منقضی شده است." });
    return;
  }

  if (await isTokenRevoked(payload.jti)) {
    res.status(401).json({ ok: false, error: "نشست کاربری لغو شده است." });
    return;
  }

  req.auth = payload;
  const staff = await resolveAuthenticatedStaff(req);
  if (staff) {
    if (!staff.active) {
      res.status(403).json({ ok: false, error: "حساب کاربری شما غیرفعال یا معلق شده است." });
      return;
    }
    req.staff = staff;
  }
  next();
}

export function requirePermission(...requiredPerms: PermissionKey[]) {
  return async (
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction
  ): Promise<void> => {
    await requireAdmin(req, res, async () => {
      const staff = req.staff;
      if (!staff) {
        res.status(403).json({ ok: false, error: "پروفایل کاربری پرسنل معتبر نیست." });
        return;
      }
      const allowed = requiredPerms.some((perm) => staffHasPermission(staff, perm));
      if (!allowed) {
        res.status(403).json({
          ok: false,
          error: "نقش کاربری شما مجوز انجام این عملیات را ندارد.",
          requiredPermissions: requiredPerms,
        });
        return;
      }
      next();
    });
  };
}

export async function requirePatient(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const { token, viaCookie } = extractToken(req, PATIENT_COOKIE_NAME);
  if (!token) {
    res.status(401).json({ ok: false, error: "لطفاً ابتدا وارد پورتال بیمار شوید." });
    return;
  }
  if (viaCookie && !isCsrfOriginValid(req)) {
    res.status(403).json({ ok: false, error: "درخواست نامعتبر (بررسی مبدا رد شد)." });
    return;
  }

  const payload = verifySessionSignature(token);
  if (!payload || payload.role !== "patient" || !payload.patientId) {
    res.status(401).json({ ok: false, error: "توکن پورتال بیمار نامعتبر یا منقضی شده است." });
    return;
  }

  if (await isTokenRevoked(payload.jti)) {
    res.status(401).json({ ok: false, error: "نشست پورتال بیمار بسته شده است." });
    return;
  }

  req.auth = payload;
  next();
}

export function isAuthConfiguredForTests(): boolean {
  return isDemoMode() || isDbConfigured();
}
