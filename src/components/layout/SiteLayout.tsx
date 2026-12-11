import { useState, type ReactNode } from "react";
import {
  Instagram,
  Mail,
  MapPin,
  Menu,
  Moon,
  Phone,
  Send,
  Sun,
  X
} from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { useTheme } from "../../context/ThemeContext";
import { toPersianDigits } from "../../lib/format";
import { useRouter } from "../../lib/router";
import { sanitizeHtml } from "../../lib/sanitizeHtml";
import Link from "../common/Link";
import FloatingAssistantWidget from "../assistant/FloatingAssistantWidget";

const PRIMARY_NAV = [
  { label: "خدمات", to: "/services" },
  { label: "پزشکان", to: "/doctors" },
  { label: "تعرفه‌ها", to: "/pricing" },
  { label: "مجله سلامت", to: "/blog" },
  { label: "تماس با ما", to: "/contact" }
] as const;

const SECONDARY_LINKS = [
  { label: "گالری لبخند", to: "/gallery" },
  { label: "بیمه‌های طرف قرارداد", to: "/insurance" },
  { label: "سوالات متداول", to: "/faq" },
  { label: "درباره کلینیک", to: "/about" },
  { label: "رهگیری نوبت", to: "/booking/track" },
  { label: "دستیار هوشمند", to: "/assistant" }
] as const;

export default function SiteLayout({ children }: { children: ReactNode }) {
  const { data } = useClinic();
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useRouter();
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);

  const settings = data?.siteSettings;
  const clinicName = settings?.clinicName || "کلینیک دندانپزشکی دنت‌فلو";

  return (
    <div className="min-h-screen flex flex-col bg-[#fafbfc] dark:bg-[#070b12] text-slate-800 dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:right-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-teal-600 focus:text-white focus:text-sm focus:font-semibold"
      >
        پرش به محتوای اصلی
      </a>
      {/* Non-sticky top emergency info strip so mobile sticky budget stays minimal */}
      {settings?.emergencyBannerEnabled && settings.emergencyBannerText && !bannerDismissed ? (
        <div className="bg-slate-900 dark:bg-slate-950 text-slate-100 border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-4 text-xs sm:text-sm">
            <p className="truncate">{toPersianDigits(settings.emergencyBannerText)}</p>
            <div className="flex items-center gap-3 shrink-0">
              {settings.emergencyPhone ? (
                <a
                  href={`tel:${settings.emergencyPhone || settings.phoneRaw}`}
                  className="text-teal-400 hover:text-teal-300 font-medium whitespace-nowrap tabular-nums"
                >
                  تماس فوری
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="بستن پیام اضطراری"
                className="p-1 text-slate-400 hover:text-white transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Strict 3-zone top navigation bar */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-[#0b111c]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text-element brand wordmark */}
          <Link
            to="/"
            className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {clinicName}
          </Link>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav aria-label="منوی اصلی" className="hidden md:flex items-center gap-7">
            {PRIMARY_NAV.map((item) => {
              const isActive = pathname === item.to || pathname.startsWith(`${item.to}/`);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 ${
                    isActive
                      ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-400"
                      : "border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA + mobile drawer button */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/booking"
              className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              رزرو نوبت
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "بستن منو" : "باز کردن منو"}
              className="md:hidden inline-flex items-center justify-center h-11 w-11 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b111c] px-4 py-5 space-y-4">
          <nav aria-label="منوی موبایل" className="grid grid-cols-2 gap-2">
            {[...PRIMARY_NAV, ...SECONDARY_LINKS].map((item) => {
              const isActive = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Link
                to="/booking"
                onClick={() => setMobileOpen(false)}
                className="px-4 py-2.5 rounded-lg bg-teal-600 text-white text-sm font-semibold"
              >
                رزرو آنلاین نوبت
              </Link>
              <Link
                to="/portal"
                onClick={() => setMobileOpen(false)}
                className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                پورتال بیماران
              </Link>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="تغییر تم روشن و تاریک"
              className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{theme === "dark" ? "حالت روشن" : "حالت تاریک"}</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Main content */}
      <main id="main-content" className="flex-1">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white dark:bg-[#0b111c] border-t border-slate-200 dark:border-slate-800 mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
            {/* Brand & Story */}
            <div className="space-y-4">
              <Link to="/" className="text-lg font-bold text-slate-900 dark:text-white inline-block">
                {clinicName}
              </Link>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {settings?.tagline || "دندانپزشکی دیجیتال، آرام و مبتنی بر استانداردهای روز"}
              </p>
              <div className="flex items-center gap-3 pt-1">
                {settings?.socialLinks.instagram ? (
                  <a
                    href={settings.socialLinks.instagram}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="اینستاگرام کلینیک"
                    className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-teal-600 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
                  >
                    <Instagram className="h-4 w-4" />
                  </a>
                ) : null}
                {settings?.socialLinks.telegram ? (
                  <a
                    href={settings.socialLinks.telegram}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="تلگرام کلینیک"
                    className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-teal-600 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
                  >
                    <Send className="h-4 w-4" />
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="تغییر تم صفحه"
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                >
                  {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>{theme === "dark" ? "حالت روشن" : "حالت تاریک"}</span>
                </button>
              </div>
            </div>

            {/* Services & Clinical */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">خدمات و نوبت‌دهی</h3>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <Link to="/services" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    فهرست خدمات تخصصی
                  </Link>
                </li>
                <li>
                  <Link to="/doctors" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    تیم پزشکان کلینیک
                  </Link>
                </li>
                <li>
                  <Link to="/gallery" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    گالری نمونه‌کارهای لبخند
                  </Link>
                </li>
                <li>
                  <Link to="/booking" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    رزرو آنلاین نوبت
                  </Link>
                </li>
                <li>
                  <Link to="/booking/track" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    پیگیری و لغو نوبت
                  </Link>
                </li>
              </ul>
            </div>

            {/* Guides & Portals */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">راهنمای مراجعین</h3>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <Link to="/pricing" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    تعرفه‌ها و محاسبه اقساط
                  </Link>
                </li>
                <li>
                  <Link to="/insurance" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    بیمه‌های تکمیلی طرف قرارداد
                  </Link>
                </li>
                <li>
                  <Link to="/blog" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    مجله علمی سلامت دهان
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    پرسش‌های متداول
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
                    درباره کلینیک و استریلیزاسیون
                  </Link>
                </li>
              </ul>
            </div>

            {/* Contact & Portals */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">نشانی و دسترسی سریع</h3>
              <div className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
                {settings?.address ? (
                  <p className="flex items-start gap-2 leading-relaxed">
                    <MapPin className="h-4 w-4 shrink-0 mt-1 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>{settings.address}</span>
                  </p>
                ) : null}
                {settings?.phone ? (
                  <p className="flex items-center gap-2 tabular-nums">
                    <Phone className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <a href={`tel:${settings.phoneRaw || settings.phone}`} className="hover:text-teal-600">
                      {toPersianDigits(settings.phone)}
                    </a>
                  </p>
                ) : null}
                {settings?.email ? (
                  <p className="flex items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <a href={`mailto:${settings.email}`} className="hover:text-teal-600">
                      {settings.email}
                    </a>
                  </p>
                ) : null}
              </div>

              <div className="pt-2 flex flex-wrap gap-2">
                <Link
                  to="/portal"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                >
                  پورتال بیماران
                </Link>
                <Link
                  to="/admin"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                >
                  پنل مدیریت
                </Link>
                <Link
                  to="/assistant"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors"
                >
                  دستیار هوشمند
                </Link>
              </div>

              {settings?.trustBadgeHtml ? (
                <div
                  className="pt-2"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(settings.trustBadgeHtml) }}
                />
              ) : null}
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <p>
              تمامی حقوق این وب‌سایت متعلق به {clinicName} است · اطلاعات ارائه‌شده جنبه آگاهی‌بخشی داشته و جایگزین معاینه بالینی نیست.
            </p>
            <div className="flex items-center gap-4 shrink-0">
              <Link to="/privacy" className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
                حریم خصوصی
              </Link>
              <Link to="/terms" className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
                قوانین و شرایط
              </Link>
            </div>
          </div>
        </div>
      </footer>
      <FloatingAssistantWidget />
    </div>
  );
}
