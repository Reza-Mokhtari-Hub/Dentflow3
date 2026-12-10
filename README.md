# کلینیک دندانپزشکی دنت‌فلو | DentFlow

پلتفرم جامع وب‌سایت، نوبت‌دهی آنلاین با تقویم جلالی، پورتال بیماران (OTP + پرونده سلامت دندانپزشکی FDI) و پنل مدیریت کلینیک دندانپزشکی.

> **English Summary**: DentFlow is a full-stack Persian (RTL) dental clinic web platform and management system built with React 19, TypeScript (strict), Tailwind CSS v4, Express, Mongoose (with dev in-memory fallback), and Vercel serverless support.

---

## پیش‌نیازها و نصب

1. **نصب وابستگی‌ها**:
   ```bash
   npm install
   ```

2. **تنظیم متغیرهای محیطی**:
   ```bash
   cp .env.example .env
   ```

   | متغیر | الزامی | توضیحات |
   | :--- | :--- | :--- |
   | `MONGODB_URI` | خیر (در تولید بله) | رشته اتصال MongoDB. در نبود آن در محیط توسعه از حافظه موقت استفاده می‌شود. |
   | `JWT_SECRET` | خیر (در تولید بله) | کلید امضای توکن‌های JWT؛ در محیط تولید حتماً مقدار تصادفی امن تنظیم کنید. |
   | `ADMIN_USERNAME` | خیر | نام کاربری مدیر اولیه (پیش‌فرض: `admin`). |
   | `ADMIN_PASSWORD` | خیر | رمز عبور مدیر اولیه (پیش‌فرض توسعه: `DentFlow@2026`). در اولین ورود تغییر رمز اجباری است. |
   | `GEMINI_API_KEY` | خیر | کلید API جمینای در سمت سرور برای دستیار هوشمند و پیش‌نویس مقالات. |
   | `SITE_URL` | خیر | نشانی دامنه اصلی برای CORS، نقشه سایت (`sitemap.xml`) و `robots.txt`. |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | خیر | تنظیمات SMTP برای ارسال ایمیل تایید نوبت و پاسخ پیام‌ها. |
   | `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER` | خیر | تنظیمات پنل پیامک (`kavenegar` / `smsir` / `none`) برای ارسال کد OTP و یادآور نوبت. |
   | `ZARINPAL_MERCHANT_ID` | خیر | مرچنت کد زرین‌پال برای فعال‌سازی درگاه پرداخت آنلاین در پورتال بیماران. |

---

## دستورات اجرا

- `npm run dev` — اجرای هم‌زمان سرور Express و Vite روی پورت `3000`
- `npm run lint` — بررسی سخت‌گیرانه تایپ‌های TypeScript (`tsc --noEmit`)
- `npm run build` — ساخت نسخه نهایی فرانت‌اند در `dist/` و باندل سرور در `dist/server.cjs`
- `npm start` — اجرای نسخه تولیدی از `dist/server.cjs`

---

## ورود اولیه مدیر

در اولین اجرا، یک حساب کاربری مدیر با نام کاربری `ADMIN_USERNAME` (پیش‌فرض: `admin`) و رمز عبور `ADMIN_PASSWORD` (پیش‌فرض توسعه: `DentFlow@2026`) ساخته می‌شود. پس از اولین ورود موفق، سیستم کاربر را ملزم به تغییر کلمه عبور می‌کند.

---

## استقرار روی Vercel

پروژه شامل `vercel.json` و تابع سرورلس `api/index.ts` است. برای استقرار:
1. مخزن را در Vercel متصل کنید.
2. متغیرهای محیطی (`MONGODB_URI`، `JWT_SECRET`، `ADMIN_USERNAME`، `ADMIN_PASSWORD` و `SITE_URL`) را در تنظیمات پروژه ثبت کنید.
3. فرآیند ساخت (`npm run build`) خروجی استاتیک `dist/` و مسیرهای `/api/*`، `/uploads/*`، `/sitemap.xml` و `/robots.txt` را به‌صورت خودکار سرو می‌کند.
