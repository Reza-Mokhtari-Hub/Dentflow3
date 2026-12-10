import type { NextFunction, Request, Response } from "express";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "AppError";
  }
}

export type AsyncRouteHandler = (
  req: Request,
  res: Response,
  next: NextFunction
) => Promise<void> | void;

export function asyncHandler(fn: AsyncRouteHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message
      }
    });
    return;
  }

  if (err && typeof err === "object") {
    const maybeErr = err as { name?: string; code?: number; message?: string; type?: string };

    if (maybeErr.code === 11000) {
      res.status(409).json({
        error: {
          code: "DUPLICATE_ENTRY",
          message: "این مورد قبلاً ثبت شده است (تکراری)."
        }
      });
      return;
    }

    if (maybeErr.type === "entity.too.large") {
      res.status(413).json({
        error: {
          code: "PAYLOAD_TOO_LARGE",
          message: "حجم اطلاعات ارسالی بیش از حد مجاز است."
        }
      });
      return;
    }

    if (
      maybeErr.name === "MongooseError" ||
      maybeErr.name === "MongoNetworkError" ||
      maybeErr.message?.includes("buffering timed out")
    ) {
      res.status(503).json({
        error: {
          code: "DATABASE_UNAVAILABLE",
          message: "اتصال به پایگاه داده موقتاً در دسترس نیست."
        }
      });
      return;
    }
  }

  console.error(`[DentFlow Error] ${req.method} ${req.path}:`, err);

  if (req.path.startsWith("/api/")) {
    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "خطای غیرمنتظره‌ای در سرور رخ داد. لطفاً دوباره تلاش کنید."
      }
    });
    return;
  }

  next(err);
}
