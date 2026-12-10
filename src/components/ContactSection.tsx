import React, { useState } from "react";
import { MapPin, Phone, Clock, Send, CheckCircle2, Building2, ExternalLink } from "lucide-react";
import type { ClinicBranch, ClinicConfig } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface ContactSectionProps {
  clinicConfig: ClinicConfig;
  branches?: ClinicBranch[];
}

export default function ContactSection({ clinicConfig, branches = [] }: ContactSectionProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(branches[0]?.id || "");

  const activeBranches = branches.filter((b) => b.active);
  const currentBranch =
    activeBranches.find((b) => b.id === selectedBranchId) || activeBranches[0] || null;
  const coords = currentBranch?.coordinates || clinicConfig.coordinates;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !message.trim()) {
      toast.error("لطفاً نام، شماره تماس و متن پیام را وارد کنید.");
      return;
    }
    setSending(true);
    try {
      await apiFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          subject: subject.trim() || "پیام از فرم تماس سایت",
          message: message.trim(),
        }),
      });
      setSent(true);
      setName("");
      setPhone("");
      setEmail("");
      setSubject("");
      setMessage("");
      toast.success("پیام شما با موفقیت برای پذیرش کلینیک ارسال شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال پیام.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="contact" className="py-16 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 text-right">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
              ارتباط مستقیم با پذیرش
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              نشانی مطب، شعب کلینیک و ارسال پیام
            </h2>
          </div>

          {activeBranches.length > 1 && (
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <select
                value={currentBranch?.id || ""}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                aria-label="انتخاب شعبه کلینیک"
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                {activeBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Details Cards */}
          <div className="lg:col-span-5 space-y-4 text-right">
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  {currentBranch ? currentBranch.name : "آدرس کلینیک"}
                </h3>
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                  {currentBranch ? currentBranch.address : clinicConfig.address}
                </p>
                {coords && (
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span dir="ltr" className="font-mono">
                      {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                    </span>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=16/${coords.lat}/${coords.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      <span>مسیریابی روی نقشه</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  تلفن‌های تماس
                </h3>
                <a
                  href={`tel:${clinicConfig.phoneRaw}`}
                  className="text-sm font-black text-teal-700 dark:text-teal-400 mt-1 block hover:underline tabular-nums"
                >
                  {currentBranch?.phone || clinicConfig.phone}
                </a>
                {clinicConfig.emergencyPhone && (
                  <p className="text-xs text-rose-700 dark:text-rose-400 font-bold mt-1 tabular-nums">
                    اورژانس دندانپزشکی: {clinicConfig.emergencyPhone}
                  </p>
                )}
                {clinicConfig.telegram && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    تلگرام و واتساپ پذیرش: <span dir="ltr">{clinicConfig.telegram}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  ساعات کاری کلینیک
                </h3>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 leading-relaxed">
                  {currentBranch ? currentBranch.workingHours : clinicConfig.workingHours}
                </p>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="lg:col-span-7 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 text-right shadow-sm">
            {sent ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  پیام شما با موفقیت ثبت شد
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  همکاران پذیرش کلینیک در اولین فرصت با شما تماس خواهند گرفت.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold"
                >
                  ارسال پیام دیگر
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  ارسال پیام به پذیرش کلینیک
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="نام و نام خانوادگی *"
                    aria-label="نام و نام خانوادگی"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  />
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09123456789 *"
                    aria-label="شماره تماس"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm font-mono text-left text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ایمیل (اختیاری)"
                    aria-label="ایمیل"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm font-mono text-left text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  />
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="موضوع پیام"
                    aria-label="موضوع پیام"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="متن پرسش یا پیام خود را بنویسید..."
                  aria-label="متن پیام"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 resize-none"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-extrabold text-sm flex items-center gap-2 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span>{sending ? "در حال ارسال..." : "ارسال پیام"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
