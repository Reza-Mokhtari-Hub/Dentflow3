import crypto from "crypto";
import express from "express";
import { z } from "zod";
import {
  type AuthenticatedRequest,
  ROLE_LABELS_FA,
  ROLE_PERMISSIONS,
  buildOtpAuthUri,
  generateBase32Secret,
  hashPassword,
  loadAllStaff,
  recordAuditLog,
  requireAdmin,
  requirePermission,
  revokeToken,
  sanitizeStaffForResponse,
  saveStaffMember,
  verifyTotpCode,
} from "../auth";
import { ensurePersistenceMode, getMemoryStore } from "../db";
import {
  ActiveSession,
  Booking,
  BookingSlotCounter,
  ClinicBranch,
  ClinicTask,
  DoctorProfile,
  RoomUnit,
  StaffMember,
  StaffNotification,
  StaffSchedule,
  WaitingListEntry,
} from "../models";
import {
  loadAllActiveSessions,
  loadAllAuditLogs,
  loadAllBookings,
  loadAllBranches,
  loadAllDoctors,
  loadAllLoginHistory,
  loadAllRooms,
  loadAllSchedules,
  loadAllStaffNotifications,
  loadAllTasks,
  loadAllWaitingList,
} from "../storeHelpers";
import type {
  BookingLegacyStatus,
  BookingLifecycleStatus,
  BookingRecord,
  ClinicBranchRecord,
  ClinicTaskRecord,
  DoctorProfileRecord,
  PermissionKey,
  RoomUnitRecord,
  StaffMemberRecord,
  StaffNotificationRecord,
  StaffRole,
  StaffScheduleRecord,
  WaitingListEntryRecord,
} from "../types";
import { isValidIranianPhone, isValidJalaliDate, normalizeDigits } from "../validation";

const router = express.Router();

export function mapLifecycleToLegacyStatus(lifecycle: BookingLifecycleStatus): BookingLegacyStatus {
  if (lifecycle === "cancelled" || lifecycle === "no_show") return "cancelled";
  if (lifecycle === "requested") return "pending";
  return "approved";
}

export async function reserveSlotAtomic(
  slotKey: string,
  capacity: number,
  currentActiveCount: number
): Promise<boolean> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    try {
      await BookingSlotCounter.updateOne(
        { key: slotKey },
        { $setOnInsert: { key: slotKey, count: currentActiveCount, capacity } },
        { upsert: true }
      );
    } catch {
      // Ignore E11000 concurrent upsert race
    }
    const updated = await BookingSlotCounter.findOneAndUpdate(
      { key: slotKey, count: { $lt: capacity } },
      { $inc: { count: 1 }, $set: { capacity } },
      { new: true }
    ).lean();
    return Boolean(updated);
  }

  const mem = getMemoryStore();
  const existing = mem.slotCounters.get(slotKey);
  const effectiveCount = Math.max(existing?.count ?? 0, currentActiveCount);
  if (effectiveCount >= capacity) return false;
  mem.slotCounters.set(slotKey, { count: effectiveCount + 1, capacity });
  return true;
}

export async function releaseSlotAtomic(slotKey: string): Promise<void> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await BookingSlotCounter.findOneAndUpdate(
      { key: slotKey, count: { $gt: 0 } },
      { $inc: { count: -1 } }
    );
  } else {
    const mem = getMemoryStore();
    const cur = mem.slotCounters.get(slotKey);
    if (cur && cur.count > 0) {
      mem.slotCounters.set(slotKey, { ...cur, count: cur.count - 1 });
    }
  }
}

const slotLocks = new Map<string, Promise<void>>();
export async function withSlotLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = slotLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  slotLocks.set(key, next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (slotLocks.get(key) === next) {
      slotLocks.delete(key);
    }
  }
}

// --- Staff, RBAC, MFA, Sessions, Login History & Audit Logs ---
router.get("/staff/meta", requireAdmin, (_req, res) => {
  return res.json({
    ok: true,
    roles: Object.entries(ROLE_LABELS_FA).map(([role, label]) => ({
      role,
      label,
      defaultPermissions: ROLE_PERMISSIONS[role as StaffRole],
    })),
  });
});

router.get("/staff", requirePermission("staff:read"), async (_req, res) => {
  const list = await loadAllStaff();
  return res.json({ ok: true, data: list.map(sanitizeStaffForResponse) });
});

router.post("/staff", requirePermission("staff:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    username: z.string().trim().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().optional().or(z.literal("")),
    phone: z.string().trim().max(20).optional().default(""),
    role: z.enum([
      "owner",
      "clinic_manager",
      "receptionist",
      "dentist",
      "dental_assistant",
      "accountant",
      "content_manager",
      "inventory_manager",
    ]),
    permissions: z.array(z.string()).optional(),
    dentistId: z.string().trim().optional(),
    branchId: z.string().trim().optional(),
    password: z.string().min(8).max(128),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات پرسنل نامعتبر است." });
  }

  const input = parsed.data;
  if (input.role === "owner" && req.staff?.role !== "owner") {
    return res.status(403).json({ ok: false, error: "فقط مالک کلینیک مجاز به ایجاد نقش مالک است." });
  }

  const existing = await loadAllStaff();
  if (existing.some((s) => s.username.toLowerCase() === input.username.toLowerCase())) {
    return res.status(409).json({ ok: false, error: "این نام کاربری قبلاً ثبت شده است." });
  }

  const now = new Date().toISOString();
  const created: StaffMemberRecord = {
    id: `STF-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    username: input.username,
    fullName: input.fullName,
    email: input.email || "",
    phone: input.phone,
    role: input.role,
    permissions: (input.permissions?.length ? input.permissions : ROLE_PERMISSIONS[input.role]) as PermissionKey[],
    active: true,
    dentistId: input.dentistId,
    branchId: input.branchId || "branch-main",
    passwordHash: await hashPassword(input.password),
    mfaEnabled: false,
    createdAt: now,
    updatedAt: now,
  };

  await saveStaffMember(created);
  await recordAuditLog({
    actor: req.staff,
    action: "staff.create",
    resourceType: "staff",
    resourceId: created.id,
    summary: `ایجاد کاربر پرسنل ${created.username} با نقش ${created.role}`,
    ip: req.ip,
  });

  return res.status(201).json({ ok: true, staff: sanitizeStaffForResponse(created) });
});

router.put("/staff/:id", requirePermission("staff:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const schema = z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().optional().or(z.literal("")),
    phone: z.string().trim().max(20).optional(),
    role: z
      .enum([
        "owner",
        "clinic_manager",
        "receptionist",
        "dentist",
        "dental_assistant",
        "accountant",
        "content_manager",
        "inventory_manager",
      ])
      .optional(),
    permissions: z.array(z.string()).optional(),
    active: z.boolean().optional(),
    dentistId: z.string().trim().optional(),
    branchId: z.string().trim().optional(),
    resetPassword: z.string().min(8).max(128).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "مقادیر بروزرسانی نامعتبر است." });
  }

  const list = await loadAllStaff();
  const target = list.find((s) => s.id === id);
  if (!target) {
    return res.status(404).json({ ok: false, error: "کاربر پرسنل یافت نشد." });
  }

  if (target.role === "owner" && req.staff?.role !== "owner") {
    return res.status(403).json({ ok: false, error: "تغییر حساب مالک کلینیک فقط توسط خود مالک مجاز است." });
  }
  if (parsed.data.active === false && target.id === req.staff?.id) {
    return res.status(400).json({ ok: false, error: "امکان مسدودسازی حساب فعلی خودتان وجود ندارد." });
  }

  const nextRole = parsed.data.role || target.role;
  const updated: StaffMemberRecord = {
    ...target,
    fullName: parsed.data.fullName ?? target.fullName,
    email: parsed.data.email ?? target.email,
    phone: parsed.data.phone ?? target.phone,
    role: nextRole,
    permissions: (
      parsed.data.permissions ||
      (parsed.data.role && parsed.data.role !== target.role ? ROLE_PERMISSIONS[nextRole] : target.permissions)
    ) as PermissionKey[],
    active: parsed.data.active ?? target.active,
    dentistId: parsed.data.dentistId ?? target.dentistId,
    branchId: parsed.data.branchId ?? target.branchId,
    passwordHash: parsed.data.resetPassword ? await hashPassword(parsed.data.resetPassword) : target.passwordHash,
    updatedAt: new Date().toISOString(),
  };

  await saveStaffMember(updated);

  // If suspended, revoke all active sessions for that staff user
  if (parsed.data.active === false) {
    const sessions = await loadAllActiveSessions();
    for (const ses of sessions) {
      if (ses.staffId === target.id && !ses.revoked) {
        await revokeToken(ses.jti, Math.floor(new Date(ses.expiresAt).getTime() / 1000));
      }
    }
  }

  await recordAuditLog({
    actor: req.staff,
    action: "staff.update",
    resourceType: "staff",
    resourceId: updated.id,
    summary: `ویرایش پروفایل/نقش کاربر ${updated.username} (فعال: ${updated.active})`,
    ip: req.ip,
  });

  return res.json({ ok: true, staff: sanitizeStaffForResponse(updated) });
});

router.delete("/staff/:id", requirePermission("staff:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (id === "staff-owner" || id === req.staff?.id) {
    return res.status(400).json({ ok: false, error: "حساب مالک یا حساب فعال جاری قابل حذف نیست." });
  }
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    const del = await StaffMember.findOneAndDelete({ id });
    if (!del) return res.status(404).json({ ok: false, error: "کاربر یافت نشد." });
  } else {
    const mem = getMemoryStore();
    const before = mem.staffMembers.length;
    mem.staffMembers = mem.staffMembers.filter((s) => s.id !== id);
    if (mem.staffMembers.length === before) return res.status(404).json({ ok: false, error: "کاربر یافت نشد." });
  }

  await recordAuditLog({
    actor: req.staff,
    action: "staff.delete",
    resourceType: "staff",
    resourceId: id,
    summary: `حذف حساب پرسنل ${id}`,
    ip: req.ip,
  });
  return res.json({ ok: true, id });
});

// Self MFA (TOTP) Enrollment & Disable
router.post("/staff/mfa/setup", requireAdmin, async (req: AuthenticatedRequest, res) => {
  if (!req.staff) return res.status(403).json({ ok: false, error: "پروفایل پرسنل یافت نشد." });
  const secret = generateBase32Secret(20);
  const updated: StaffMemberRecord = { ...req.staff, mfaSecret: secret, updatedAt: new Date().toISOString() };
  await saveStaffMember(updated);
  return res.json({
    ok: true,
    secret,
    otpauthUri: buildOtpAuthUri(updated.username, secret),
  });
});

router.post("/staff/mfa/enable", requireAdmin, async (req: AuthenticatedRequest, res) => {
  if (!req.staff) return res.status(403).json({ ok: false, error: "پروفایل پرسنل یافت نشد." });
  const code = String(req.body?.code || "").trim();
  if (!req.staff.mfaSecret) {
    return res.status(400).json({ ok: false, error: "ابتدا کلید راه‌اندازی MFA را دریافت کنید." });
  }
  if (!verifyTotpCode(req.staff.mfaSecret, code)) {
    return res.status(400).json({ ok: false, error: "کد ۶ رقمی تایید MFA نادرست است." });
  }
  const updated: StaffMemberRecord = { ...req.staff, mfaEnabled: true, updatedAt: new Date().toISOString() };
  await saveStaffMember(updated);
  await recordAuditLog({
    actor: req.staff,
    action: "staff.mfa_enabled",
    resourceType: "staff",
    resourceId: req.staff.id,
    summary: `فعال‌سازی تایید دومرحله‌ای TOTP برای ${req.staff.username}`,
    ip: req.ip,
  });
  return res.json({ ok: true, mfaEnabled: true });
});

router.post("/staff/mfa/disable", requireAdmin, async (req: AuthenticatedRequest, res) => {
  if (!req.staff) return res.status(403).json({ ok: false, error: "پروفایل پرسنل یافت نشد." });
  const code = String(req.body?.code || "").trim();
  if (req.staff.mfaEnabled && req.staff.mfaSecret && !verifyTotpCode(req.staff.mfaSecret, code)) {
    return res.status(400).json({ ok: false, error: "برای غیرفعال‌سازی، کد ۶ رقمی فعلی الزامی است." });
  }
  const updated: StaffMemberRecord = {
    ...req.staff,
    mfaEnabled: false,
    mfaSecret: undefined,
    updatedAt: new Date().toISOString(),
  };
  await saveStaffMember(updated);
  await recordAuditLog({
    actor: req.staff,
    action: "staff.mfa_disabled",
    resourceType: "staff",
    resourceId: req.staff.id,
    summary: `غیرفعال‌سازی MFA برای ${req.staff.username}`,
    ip: req.ip,
  });
  return res.json({ ok: true, mfaEnabled: false });
});

router.get("/security/sessions", requirePermission("staff:read"), async (_req, res) => {
  const [sessions, loginHistory, auditLogs] = await Promise.all([
    loadAllActiveSessions(),
    loadAllLoginHistory(),
    loadAllAuditLogs(),
  ]);
  return res.json({ ok: true, sessions, loginHistory, auditLogs });
});

router.post("/security/sessions/:jti/revoke", requirePermission("staff:write"), async (req: AuthenticatedRequest, res) => {
  const { jti } = req.params;
  const sessions = await loadAllActiveSessions();
  const target = sessions.find((s) => s.jti === jti);
  const expUnix = target ? Math.floor(new Date(target.expiresAt).getTime() / 1000) : Math.floor(Date.now() / 1000) + 86400;
  await revokeToken(jti, expUnix);
  await recordAuditLog({
    actor: req.staff,
    action: "session.revoke",
    resourceType: "session",
    resourceId: jti,
    summary: `لغو نشست فعال ${jti}`,
    ip: req.ip,
  });
  return res.json({ ok: true, jti });
});

// --- Branches, Doctors, Rooms/Units & Staff Schedules ---
router.get("/operations/overview", requireAdmin, async (_req, res) => {
  const [branches, doctors, rooms, schedules, waitingList] = await Promise.all([
    loadAllBranches(),
    loadAllDoctors(),
    loadAllRooms(),
    loadAllSchedules(),
    loadAllWaitingList(),
  ]);
  return res.json({ ok: true, branches, doctors, rooms, schedules, waitingList });
});

router.post("/operations/branches", requirePermission("settings:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    id: z.string().trim().optional(),
    name: z.string().trim().min(2).max(120),
    address: z.string().trim().min(4).max(300),
    phone: z.string().trim().min(5).max(50),
    workingHours: z.string().trim().min(3).max(200),
    active: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات شعبه نامعتبر است." });

  const branch: ClinicBranchRecord = {
    id: parsed.data.id || `BR-${Date.now()}`,
    name: parsed.data.name,
    address: parsed.data.address,
    phone: parsed.data.phone,
    workingHours: parsed.data.workingHours,
    active: parsed.data.active,
  };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await ClinicBranch.findOneAndUpdate({ id: branch.id }, branch, { upsert: true });
  else {
    const list = getMemoryStore().branches;
    const idx = list.findIndex((b) => b.id === branch.id);
    if (idx !== -1) list[idx] = branch;
    else list.push(branch);
  }
  await recordAuditLog({ actor: req.staff, action: "branch.upsert", resourceType: "branch", resourceId: branch.id, summary: `ثبت شعبه ${branch.name}` });
  return res.status(201).json({ ok: true, branch });
});

router.post("/operations/doctors", requirePermission("staff:write", "cms:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    id: z.string().trim().optional(),
    fullName: z.string().trim().min(2).max(120),
    roleTitle: z.string().trim().min(2).max(160),
    specialties: z.array(z.string().trim().min(1)).default([]),
    bio: z.string().trim().max(1500).default(""),
    avatarUrl: z.string().trim().default("/images/dental-team-illustration.svg"),
    branchIds: z.array(z.string()).default(["branch-main"]),
    serviceIds: z.array(z.string()).default([]),
    active: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات پزشک نامعتبر است." });

  const doctor: DoctorProfileRecord = {
    id: parsed.data.id || `doc-${Date.now()}`,
    ...parsed.data,
  };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await DoctorProfile.findOneAndUpdate({ id: doctor.id }, doctor, { upsert: true });
  else {
    const list = getMemoryStore().doctors;
    const idx = list.findIndex((d) => d.id === doctor.id);
    if (idx !== -1) list[idx] = doctor;
    else list.push(doctor);
  }
  await recordAuditLog({ actor: req.staff, action: "doctor.upsert", resourceType: "doctor", resourceId: doctor.id, summary: `بروزرسانی پروفایل ${doctor.fullName}` });
  return res.status(201).json({ ok: true, doctor });
});

router.post("/operations/rooms", requirePermission("settings:write", "bookings:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    id: z.string().trim().optional(),
    name: z.string().trim().min(2).max(120),
    branchId: z.string().trim().default("branch-main"),
    unitNumber: z.string().trim().min(1).max(40),
    type: z.enum(["general", "surgery_implant", "orthodontics", "pediatric", "sterilization"]).default("general"),
    status: z.enum(["available", "occupied", "maintenance"]).default("available"),
    equipmentNotes: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات اتاق/یونیت نامعتبر است." });

  const room: RoomUnitRecord = {
    id: parsed.data.id || `unit-${Date.now()}`,
    ...parsed.data,
  };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await RoomUnit.findOneAndUpdate({ id: room.id }, room, { upsert: true });
  else {
    const list = getMemoryStore().rooms;
    const idx = list.findIndex((r) => r.id === room.id);
    if (idx !== -1) list[idx] = room;
    else list.push(room);
  }
  return res.status(201).json({ ok: true, room });
});

router.post("/operations/schedules", requirePermission("bookings:write", "staff:write"), async (req, res) => {
  const schema = z.object({
    id: z.string().trim().optional(),
    staffId: z.string().trim().min(1),
    doctorId: z.string().trim().optional(),
    staffName: z.string().trim().min(2),
    branchId: z.string().trim().default("branch-main"),
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    shift: z.enum(["morning", "afternoon"]),
    startTime: z.string().trim().min(4).max(10),
    endTime: z.string().trim().min(4).max(10),
    maxBookings: z.coerce.number().int().min(1).max(50).default(8),
    active: z.boolean().default(true),
    vacationDates: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات برنامه کاری نامعتبر است." });

  const schedule: StaffScheduleRecord = {
    id: parsed.data.id || `SCH-${Date.now()}`,
    ...parsed.data,
  };

  // Detect duplicate schedule conflict for same doctor + day + shift
  const all = await loadAllSchedules();
  const conflict = all.find(
    (s) =>
      s.id !== schedule.id &&
      s.active &&
      s.staffId === schedule.staffId &&
      s.dayOfWeek === schedule.dayOfWeek &&
      s.shift === schedule.shift
  );
  if (conflict) {
    return res.status(409).json({ ok: false, error: "برای این پزشک در روز و شیفت انتخابی قبلاً برنامه ثبت شده است." });
  }

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await StaffSchedule.findOneAndUpdate({ id: schedule.id }, schedule, { upsert: true });
  else {
    const list = getMemoryStore().schedules;
    const idx = list.findIndex((s) => s.id === schedule.id);
    if (idx !== -1) list[idx] = schedule;
    else list.push(schedule);
  }
  return res.status(201).json({ ok: true, schedule });
});

// Extended Appointment Lifecycle Update + Room/Doctor Conflict Detection
router.patch("/operations/bookings/:id/lifecycle", requirePermission("bookings:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const schema = z.object({
    lifecycleStatus: z
      .enum([
        "requested",
        "confirmed",
        "checked_in",
        "waiting",
        "in_treatment",
        "completed",
        "cancelled",
        "no_show",
        "rescheduled",
      ])
      .optional(),
    doctorId: z.string().trim().optional(),
    roomId: z.string().trim().optional(),
    branchId: z.string().trim().optional(),
    date: z.string().transform((v) => normalizeDigits(v)).refine(isValidJalaliDate).optional(),
    timeSlot: z.enum(["morning", "afternoon"]).optional(),
    durationMinutes: z.coerce.number().int().min(10).max(240).optional(),
    adminComment: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "پارامترهای نوبت نامعتبر است." });

  const initialBookings = await loadAllBookings();
  const initial = initialBookings.find((b) => b.id === id);
  if (!initial) return res.status(404).json({ ok: false, error: "نوبت یافت نشد." });

  const lockKey = `${parsed.data.date || initial.date}:${parsed.data.timeSlot || initial.timeSlot}`;
  return withSlotLock(lockKey, async () => {
    const [allBookings, rooms, schedules, doctors] = await Promise.all([
      loadAllBookings(),
      loadAllRooms(),
      loadAllSchedules(),
      loadAllDoctors(),
    ]);
    const current = allBookings.find((b) => b.id === id);
    if (!current) return res.status(404).json({ ok: false, error: "نوبت یافت نشد." });

    const targetDate = parsed.data.date || current.date;
    const targetSlot = parsed.data.timeSlot || current.timeSlot;
    const targetRoom = parsed.data.roomId ?? current.roomId;
    const targetDoctor = parsed.data.doctorId ?? current.doctorId;
    const targetLifecycle = parsed.data.lifecycleStatus ?? current.lifecycleStatus ?? "confirmed";

    const isActiveBooking = !["cancelled", "no_show", "completed"].includes(targetLifecycle);
    const isOccupyingChairNow = ["checked_in", "in_treatment"].includes(targetLifecycle);

    if (isActiveBooking) {
      if (targetRoom) {
        const roomObj = rooms.find((r) => r.id === targetRoom);
        if (roomObj && roomObj.status === "maintenance") {
          return res.status(409).json({ ok: false, error: "یونیت یا اتاق انتخاب‌شده در وضعیت تعمیر/غیرفعال است." });
        }
        // Reject concurrent room occupancy: live in_treatment across any slot, or checked_in within same date/slot
        if (isOccupyingChairNow) {
          const roomConflict = allBookings.find(
            (b) =>
              b.id !== id &&
              b.roomId === targetRoom &&
              (b.lifecycleStatus === "in_treatment" ||
                (b.date === targetDate &&
                  b.timeSlot === targetSlot &&
                  b.lifecycleStatus === "checked_in"))
          );
          if (roomConflict || (roomObj && roomObj.status === "occupied" && current.roomId !== targetRoom)) {
            return res.status(409).json({
              ok: false,
              error: "یونیت انتخاب‌شده هم‌اکنون در اختیار بیمار دیگری است و ظرفیت همزمان ندارد.",
            });
          }
        }
      }

      if (targetDoctor) {
        const docObj = doctors.find((d) => d.id === targetDoctor);
        if (docObj && !docObj.active) {
          return res.status(409).json({ ok: false, error: "پزشک انتخاب‌شده در حال حاضر غیرفعال است." });
        }

        const docSchedules = schedules.filter(
          (s) => s.doctorId === targetDoctor || s.staffId === targetDoctor
        );
        const docVacation = docSchedules.some((s) => s.vacationDates?.includes(targetDate));
        if (docVacation) {
          return res.status(409).json({ ok: false, error: "پزشک انتخاب‌شده در این تاریخ در مرخصی است." });
        }

        // Enforce concurrent active treatment exclusivity per doctor across live chairs
        if (targetLifecycle === "in_treatment") {
          const docBusy = allBookings.find(
            (b) =>
              b.id !== id &&
              b.doctorId === targetDoctor &&
              b.lifecycleStatus === "in_treatment"
          );
          if (docBusy) {
            return res.status(409).json({
              ok: false,
              error: "پزشک انتخاب‌شده هم‌اکنون در حال درمان بیمار دیگری است.",
            });
          }
        }

        // Enforce doctor shift maxBookings cap if a matching shift schedule exists
        const matchingShiftSchedules = docSchedules.filter((s) => s.active && s.shift === targetSlot);
        if (matchingShiftSchedules.length > 0) {
          const minShiftCap = Math.min(...matchingShiftSchedules.map((s) => s.maxBookings));
          const activeDocBookings = allBookings.filter(
            (b) =>
              b.id !== id &&
              b.date === targetDate &&
              b.timeSlot === targetSlot &&
              b.doctorId === targetDoctor &&
              b.status !== "cancelled" &&
              b.lifecycleStatus !== "cancelled" &&
              b.lifecycleStatus !== "no_show"
          ).length;
          if (activeDocBookings >= minShiftCap) {
            return res.status(409).json({
              ok: false,
              error: "ظرفیت پذیرش این پزشک در شیفت انتخاب‌شده تکمیل است.",
            });
          }
        }
      }
    }

    const nextLegacyStatus: BookingLegacyStatus = mapLifecycleToLegacyStatus(targetLifecycle);
    const updates: Partial<BookingRecord> = {
      ...parsed.data,
      lifecycleStatus: targetLifecycle,
      status: nextLegacyStatus,
      ...(targetLifecycle === "checked_in" && !current.checkedInAt ? { checkedInAt: new Date().toISOString() } : {}),
    };

    if (current.status !== "cancelled" && nextLegacyStatus === "cancelled") {
      await releaseSlotAtomic(`${current.date}:${current.timeSlot}`);
    }

    const mode = await ensurePersistenceMode();
    let updated: BookingRecord | null = null;
    if (mode === "mongodb") {
      updated = (await Booking.findOneAndUpdate(
        { id },
        { $set: updates },
        { new: true, projection: { _id: 0, __v: 0 } }
      ).lean()) as unknown as BookingRecord | null;
    } else {
      const idx = getMemoryStore().bookings.findIndex((b) => b.id === id);
      if (idx !== -1) {
        getMemoryStore().bookings[idx] = { ...getMemoryStore().bookings[idx], ...updates };
        updated = getMemoryStore().bookings[idx];
      }
    }

    await recordAuditLog({
      actor: req.staff,
      action: "booking.lifecycle",
      resourceType: "booking",
      resourceId: id,
      summary: `تغییر وضعیت نوبت ${id} به ${targetLifecycle}`,
      ip: req.ip,
    });

    return res.json({ ok: true, booking: updated });
  });
});

// Waiting List Routes
router.post("/operations/waiting-list", requirePermission("bookings:write"), async (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().transform((v) => normalizeDigits(v)).refine(isValidIranianPhone, "شماره موبایل معتبر وارد کنید."),
    serviceId: z.string().trim().min(1),
    preferredDate: z.string().transform((v) => normalizeDigits(v)).refine(isValidJalaliDate, "تاریخ معتبر نیست."),
    preferredSlot: z.enum(["morning", "afternoon", "any"]).default("any"),
    doctorId: z.string().trim().optional(),
    priority: z.enum(["normal", "urgent"]).default("normal"),
    notes: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات لیست انتظار نامعتبر است." });

  const entry: WaitingListEntryRecord = {
    id: `WL-${Date.now()}`,
    fullName: parsed.data.fullName,
    phone: parsed.data.phone || "",
    serviceId: parsed.data.serviceId,
    preferredDate: parsed.data.preferredDate || "",
    preferredSlot: parsed.data.preferredSlot,
    doctorId: parsed.data.doctorId,
    priority: parsed.data.priority,
    notes: parsed.data.notes,
    status: "waiting",
    createdAt: new Date().toISOString(),
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new WaitingListEntry(entry).save();
  else getMemoryStore().waitingList.unshift(entry);
  return res.status(201).json({ ok: true, entry });
});

router.patch("/operations/waiting-list/:id", requirePermission("bookings:write"), async (req, res) => {
  const { id } = req.params;
  const schema = z.object({ status: z.enum(["waiting", "contacted", "converted", "closed"]) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "وضعیت نامعتبر است." });

  const mode = await ensurePersistenceMode();
  let updated: WaitingListEntryRecord | null = null;
  if (mode === "mongodb") {
    updated = (await WaitingListEntry.findOneAndUpdate({ id }, { $set: { status: parsed.data.status } }, { new: true, projection: { _id: 0, __v: 0 } }).lean()) as unknown as WaitingListEntryRecord | null;
  } else {
    const idx = getMemoryStore().waitingList.findIndex((w) => w.id === id);
    if (idx !== -1) {
      getMemoryStore().waitingList[idx].status = parsed.data.status;
      updated = getMemoryStore().waitingList[idx];
    }
  }
  if (!updated) return res.status(404).json({ ok: false, error: "مورد یافت نشد." });
  return res.json({ ok: true, entry: updated });
});

// Internal Clinic Tasks & Staff Alerts
router.get("/tasks", requirePermission("tasks:read"), async (_req, res) => {
  const [tasks, notifications] = await Promise.all([loadAllTasks(), loadAllStaffNotifications()]);
  return res.json({ ok: true, tasks, notifications });
});

router.post("/tasks", requirePermission("tasks:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(1000).optional(),
    category: z.enum(["reception", "clinical", "billing", "inventory", "lab", "sterilization", "follow_up"]).default("reception"),
    priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
    assignedToId: z.string().trim().optional(),
    assignedToName: z.string().trim().optional(),
    dueDate: z.string().trim().max(30).optional(),
    linkedPatientId: z.string().trim().optional(),
    linkedBookingId: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات وظیفه نامعتبر است." });

  const task: ClinicTaskRecord = {
    id: `TSK-${Date.now()}`,
    ...parsed.data,
    status: "todo",
    createdBy: req.staff?.username || "admin",
    createdAt: new Date().toISOString(),
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new ClinicTask(task).save();
  else getMemoryStore().tasks.unshift(task);

  if (parsed.data.assignedToId) {
    const alert: StaffNotificationRecord = {
      id: `SN-${Date.now()}`,
      recipientStaffId: parsed.data.assignedToId,
      title: "وظیفه جدید ارجاع شد",
      body: task.title,
      category: "task",
      readByStaffIds: [],
      createdAt: new Date().toISOString(),
    };
    if (mode === "mongodb") await new StaffNotification(alert).save();
    else getMemoryStore().staffNotifications.unshift(alert);
  }

  return res.status(201).json({ ok: true, task });
});

router.patch("/tasks/:id", requirePermission("tasks:write"), async (req, res) => {
  const { id } = req.params;
  const schema = z.object({
    status: z.enum(["todo", "in_progress", "done", "cancelled"]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "وضعیت وظیفه نامعتبر است." });

  const updates: Partial<ClinicTaskRecord> = {
    status: parsed.data.status,
    ...(parsed.data.status === "done" ? { completedAt: new Date().toISOString() } : {}),
  };

  const mode = await ensurePersistenceMode();
  let updated: ClinicTaskRecord | null = null;
  if (mode === "mongodb") {
    updated = (await ClinicTask.findOneAndUpdate({ id }, { $set: updates }, { new: true, projection: { _id: 0, __v: 0 } }).lean()) as unknown as ClinicTaskRecord | null;
  } else {
    const idx = getMemoryStore().tasks.findIndex((t) => t.id === id);
    if (idx !== -1) {
      getMemoryStore().tasks[idx] = { ...getMemoryStore().tasks[idx], ...updates };
      updated = getMemoryStore().tasks[idx];
    }
  }
  if (!updated) return res.status(404).json({ ok: false, error: "وظیفه یافت نشد." });
  return res.json({ ok: true, task: updated });
});

router.post("/staff-notifications/:id/read", requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const staffId = req.staff?.id || "staff-owner";
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await StaffNotification.findOneAndUpdate({ id }, { $addToSet: { readByStaffIds: staffId } });
  } else {
    const item = getMemoryStore().staffNotifications.find((n) => n.id === id);
    if (item && !item.readByStaffIds.includes(staffId)) {
      item.readByStaffIds.push(staffId);
    }
  }
  return res.json({ ok: true });
});

export default router;
