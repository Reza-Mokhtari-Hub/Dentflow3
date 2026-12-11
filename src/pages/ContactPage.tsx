import { useState, type FormEvent } from "react";
import { CheckCircle2, Clock, Mail, MapPin, Phone, ShieldAlert } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { apiPost } from "../lib/api";
import { normalizeIranianPhone, toPersianDigits } from "../lib/format";
import { toast } from "../lib/toast";
import { contactMessageSchema } from "../schemas";
import ClinicMap from "../components/contact/ClinicMap";

export default function ContactPage() {
  const { data } = useClinic();
  const settings = data?.siteSettings;

  const [name, setName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [subject, setSubject] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sentSuccess, setSentSuccess] = useState<boolean>(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const normalizedPhone = normalizeIranianPhone(phone);
    const parsed = contactMessageSchema.safeParse({
      name,
      phone: normalizedPhone,
      email: email.trim() || undefined,
      subject,
      message
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "لطفاً اطلاعات فرم را بررسی کنید.");
      return;
    }

    setSubmitting(true);
    try {
      await apiPost("/api/public/contact", parsed.data);
      toast.success("پیام شما با موفقیت ارسال شد. کارشناسان پذیرش با شما تماس می‌گیرند.");
      setSentSuccess(true);
      setName("");
      setPhone("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال پیام");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="space-y-3 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          تماس با {settings?.clinicName || "کلینیک دندانپزشکی دنت‌فلو"}
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          برای مشاوره، استعلام شرایط اقساط، هماهنگی مدارک بیمه یا ارسال پیام مستقیم با پذیرش از فرم زیر استفاده کنید.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Contact Details */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">راه‌های ارتباطی و نشانی</h2>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
              {settings?.address ? (
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-0.5">نشانی کلینیک</div>
                    <p className="leading-relaxed">{settings.address}</p>
                  </div>
                </div>
              ) : null}

              {settings?.phone ? (
                <div className="flex items-start gap-3">
                  <Phone className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-0.5">تلفن پذیرش</div>
                    <a
                      href={`tel:${settings.phoneRaw || settings.phone}`}
                      className="hover:text-teal-600 tabular-nums"
                    >
                      {toPersianDigits(settings.phone)}
                    </a>
                  </div>
                </div>
              ) : null}

              {settings?.emergencyPhone ? (
                <div className="flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-0.5">خط اورژانس دندانپزشکی</div>
                    <span className="tabular-nums">{toPersianDigits(settings.emergencyPhone)}</span>
                  </div>
                </div>
              ) : null}

              {settings?.email ? (
                <div className="flex items-start gap-3">
                  <Mail className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-0.5">پست الکترونیک</div>
                    <a href={`mailto:${settings.email}`} className="hover:text-teal-600">
                      {settings.email}
                    </a>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Clock className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <h2>ساعات کاری کلینیک</h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {(settings?.workingHoursStructured ?? []).map((row, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-slate-700 dark:text-slate-300">{row.days}</span>
                  <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                    {toPersianDigits(row.hours)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">ارسال پیام به کلینیک</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                پاسخگویی در ساعات کاری معمولاً کمتر از ۲ ساعت انجام می‌شود.
              </p>
            </div>

            {sentSuccess ? (
              <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 p-5 flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-2 text-sm">
                  <p className="font-semibold text-slate-900 dark:text-white">پیام شما با موفقیت دریافت شد.</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    در صورت ثبت ایمیل، پاسخ نیز به نشانی ایمیل شما ارسال خواهد شد.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSentSuccess(false)}
                    className="text-teal-700 dark:text-teal-400 font-semibold hover:underline"
                  >
                    ارسال پیام جدید
                  </button>
                </div>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    نام و نام خانوادگی *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="نام کامل شما"
                    required
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    شماره موبایل *
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09123456789"
                    required
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    ایمیل (اختیاری)
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-left focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    موضوع پیام *
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="مثلاً: استعلام هزینه لمینت یا هماهنگی نوبت"
                    required
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  متن پیام *
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="سوال یا توضیحات خود را بنویسید..."
                  required
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? "در حال ارسال..." : "ارسال پیام"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <ClinicMap
        clinicName={settings?.clinicName || "کلینیک دندانپزشکی دنت‌فلو"}
        address={settings?.address || ""}
        latitude={settings?.latitude ?? 35.7448}
        longitude={settings?.longitude ?? 51.4105}
      />
    </div>
  );
}
