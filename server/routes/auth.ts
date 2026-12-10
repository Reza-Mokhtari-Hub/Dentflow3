import { Router } from "express";
import { changePasswordSchema, loginSchema } from "../../src/schemas";
import { isUsingMemoryFallback } from "../db";
import {
  clearAuthCookie,
  getAuthCookieOptions,
  hashPassword,
  requireStaff,
  signStaffToken,
  STAFF_COOKIE_NAME,
  verifyPassword,
  type AuthenticatedRequest
} from "../middleware/auth";
import { AppError, asyncHandler } from "../middleware/errors";
import { loginLimiter } from "../middleware/rateLimit";
import { validateBody } from "../middleware/validate";
import { findStaffById, findStaffByUsername, logActivity, updateStaffUser } from "../store";

export const authRouter = Router();

authRouter.post(
  "/login",
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body as { username: string; password: string };
    const user = await findStaffByUsername(username);

    if (!user || !user.active) {
      throw new AppError(401, "INVALID_CREDENTIALS", "نام کاربری یا کلمه عبور نادرست است.");
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "نام کاربری یا کلمه عبور نادرست است.");
    }

    const token = signStaffToken({
      sub: user.id,
      username: user.username,
      role: user.role,
      doctorId: user.doctorId
    });

    res.cookie(STAFF_COOKIE_NAME, token, getAuthCookieOptions(req));

    await logActivity({
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: "LOGIN",
      entity: "auth",
      details: "ورود موفق به پنل مدیریت"
    });

    res.json({
      data: {
        user: {
          id: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
          doctorId: user.doctorId,
          active: user.active,
          mustChangePassword: user.mustChangePassword
        },
        usingMemoryFallback: isUsingMemoryFallback()
      }
    });
  })
);

authRouter.post(
  "/logout",
  asyncHandler(async (req, res) => {
    clearAuthCookie(res, req, STAFF_COOKIE_NAME);
    res.json({ data: { ok: true } });
  })
);

authRouter.get(
  "/me",
  requireStaff(),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const staffId = req.staffUser?.sub;
    if (!staffId) {
      throw new AppError(401, "UNAUTHORIZED", "نشست کاری نامعتبر است.");
    }
    const user = await findStaffById(staffId);
    if (!user || !user.active) {
      clearAuthCookie(res, req, STAFF_COOKIE_NAME);
      throw new AppError(401, "UNAUTHORIZED", "حساب کاربری غیرفعال یا یافت نشد.");
    }

    res.json({
      data: {
        user: {
          id: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
          doctorId: user.doctorId,
          active: user.active,
          mustChangePassword: user.mustChangePassword
        },
        usingMemoryFallback: isUsingMemoryFallback()
      }
    });
  })
);

authRouter.post(
  "/change-password",
  requireStaff(),
  validateBody(changePasswordSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const staffId = req.staffUser?.sub;
    if (!staffId) {
      throw new AppError(401, "UNAUTHORIZED", "دسترسی غیرمجاز.");
    }

    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };

    const user = await findStaffById(staffId);
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "کاربر یافت نشد.");
    }

    const isMatch = await verifyPassword(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new AppError(400, "WRONG_PASSWORD", "کلمه عبور فعلی نادرست است.");
    }

    const newHash = await hashPassword(newPassword);
    const updated = await updateStaffUser(staffId, {
      passwordHash: newHash,
      mustChangePassword: false
    });

    await logActivity({
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: "CHANGE_PASSWORD",
      entity: "staff_user",
      entityId: user.id
    });

    res.json({ data: { user: updated } });
  })
);
