import { rateLimit } from "express-rate-limit";

function createLimiter(windowMs: number, max: number, message: string) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message
        }
      });
    }
  });
}

export const apiLimiter = createLimiter(
  15 * 60 * 1000,
  300,
  "تعداد درخواست‌ها بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید."
);

export const loginLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "تعداد تلاش‌های ورود بیش از حد مجاز است. لطفاً ۱۵ دقیقه صبر کنید."
);

export const otpLimiter = createLimiter(
  10 * 60 * 1000,
  5,
  "درخواست‌های کد تایید بیش از حد مجاز است. لطفاً ۱۰ دقیقه دیگر تلاش کنید."
);

export const bookingLimiter = createLimiter(
  15 * 60 * 1000,
  15,
  "تعداد درخواست‌های رزرو نوبت بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید."
);

export const contactLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "پیام‌های ارسالی بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید."
);

export const chatLimiter = createLimiter(
  10 * 60 * 1000,
  30,
  "تعداد پیام‌ها به دستیار هوشمند در این بازه به سقف مجاز رسید. لطفاً دقایقی صبر کنید."
);
