# کلینیک دندانپزشکی دنت فلو | DentFlow Platform (Phase 2)

پلتفرم جامع مدیریت کلینیک دندانپزشکی، پرونده بالینی الکترونیک (EHR)، مالی و صندوق، انبار و استریلیزاسیون، لابراتوار دندانسازی، داشبورد هوش تجاری (BI)، وب‌سایت عمومی کلینیک و پورتال خودخدمت بیمار — طراحی‌شده با رابط فارسی راست‌به‌چپ (RTL)، تم روشن و تاریک و معماری Full-Stack TypeScript.

---

## معماری و فناوری‌ها

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `@fontsource/vazirmatn`, Lucide React, Motion, Recharts, React Quill, DOMPurify
- **Backend:** Express.js (`server.ts` + ماژول‌های `server/routes/*`), Zod validation, Helmet security headers, `express-rate-limit`, `bcryptjs` (cost 12), HMAC-SHA256 HttpOnly Session Cookies + Bearer token, RFC 6238 TOTP MFA
- **Database:** MongoDB + Mongoose (`server/models.ts`, `server/db.ts`) با Seed غیرمخرب و حالت Demo حافظه (`demo-in-memory`) در نبود MongoDB
- **Testing:** Vitest + Supertest + Testing Library (`npm test`)

---

## نقش‌ها و کنترل دسترسی (RBAC)

۸ نقش عملیاتی با ۲۸ مجوز دانه‌درشت در سمت سرور (`server/auth.ts`):
1. `owner` (مالک / مدیرکل)
2. `clinic_manager` (مدیر داخلی کلینیک)
3. `receptionist` (پذیرش و نوبت‌دهی — بدون دسترسی به یادداشت‌های حساس بالینی و گزارش‌های مالی کلان)
4. `dentist` (دندانپزشک — تنها مجاز به تایید بالینی نسخه‌ها `prescriptions:approve`)
5. `dental_assistant` (دستیار دندانپزشک — ثبت چرخه اتوکلاو کلاس B و پشتیبانی چارت بدون مجوز تایید نسخه)
6. `accountant` (حسابدار — فاکتور، پرداخت، استرداد سقف‌دار، بستن صندوق، خروجی CSV)
7. `content_manager` (مدیر محتوا — مقالات، خدمات، صفحات CMS و دیدگاه‌ها بدون دسترسی به پرونده بیماران)
8. `inventory_manager` (مدیر انبار و تجهیزات — انبارداری، سفارش خرید، تجهیزات و نگهداری بدون دسترسی به اطلاعات پزشکی)

---

## متغیرهای محیطی (`.env.example`)

| متغیر | توضیح |
| --- | --- |
| `MONGODB_URI` | رشته اتصال MongoDB Atlas یا محلی (در صورت نبود آن، حالت `demo-in-memory` فعال است) |
| `SESSION_SECRET` | کلید تصادفی حداقل ۳۲ کاراکتری برای امضای نشست و لینک فایل‌های خصوصی |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | راه‌اندازی خودکار حساب مالک در اولین اجرا (یا استفاده از فرم راه‌اندازی اولیه) |
| `GEMINI_API_KEY` | کلید API سرویس Gemini (تنها در سمت سرور) |
| `GMAIL_USER` / `GMAIL_PASS` | تنظیمات ارسال واقعی ایمیل / OTP از طریق SMTP جیمیل |
| `SMS_WEBHOOK_URL` / `SMS_API_KEY` | وب‌هوک و کلید درگاه پیامک |
| `WHATSAPP_WEBHOOK_URL` / `WHATSAPP_API_TOKEN` | وب‌هوک و توکن درگاه واتساپ |
| `STORAGE_PROVIDER` / `STORAGE_BUCKET` / `STORAGE_ENDPOINT` / `STORAGE_ACCESS_KEY` | تنظیمات مخزن فایل‌های محرمانه بالینی |
| `APP_URL` | آدرس دامنه سایت برای `sitemap.xml`، `robots.txt` و بررسی CSRF |

---

## دستورات اجرا و آزمایش

```bash
npm install
npm run dev      # سرور توسعه روی پورت 3000
npm run lint     # بررسی تایپ‌اسکریپت
npm test         # اجرای کامل تست‌های فاز ۱ و فاز ۲
npm run build    # ساخت کلاینت و سرور
npm start        # اجرای نسخه تولیدی
```
