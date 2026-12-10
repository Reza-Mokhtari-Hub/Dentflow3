import React, { useState } from "react";
import { Star, ChevronDown, Send, CheckCircle2 } from "lucide-react";
import { faqData } from "../data";
import type { Testimonial } from "../types/clinic";
import ImageWithFallback from "./ui/ImageWithFallback";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface TestimonialsFaqSectionProps {
  testimonials: Testimonial[];
  onTestimonialSubmitted?: () => void;
}

export default function TestimonialsFaqSection({
  testimonials,
  onTestimonialSubmitted,
}: TestimonialsFaqSectionProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(1);
  const [name, setName] = useState("");
  const [treatment, setTreatment] = useState("ایمپلنت دیجیتال");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !comment.trim()) {
      toast.error("لطفاً نام و متن نظر خود را وارد کنید.");
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/api/testimonials", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          treatment: treatment.trim(),
          rating,
          comment: comment.trim(),
          avatarUrl: "/images/avatar-sara.svg",
        }),
      });
      setSubmitted(true);
      setName("");
      setComment("");
      toast.success("دیدگاه شما ثبت شد و پس از تایید مدیر نمایش داده می‌شود.");
      onTestimonialSubmitted?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت دیدگاه.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="testimonials"
      className="py-16 sm:py-24 border-b border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Testimonials Grid */}
        <div className="space-y-8">
          <div className="text-right space-y-2 max-w-2xl">
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
              تجربه مراجعین دنت فلو
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              دیدگاه بیماران و سوالات متداول
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {testimonials.map((t) => (
              <div
                key={t.id}
                className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-right space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ImageWithFallback
                      src={t.avatarUrl || "/images/avatar-sara.svg"}
                      fallbackSrc="/images/avatar-sara.svg"
                      alt={t.name}
                      className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {t.name}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                        {t.treatment}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-400" aria-label={`امتیاز ${t.rating} از ۵`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${
                          i < t.rating ? "fill-current" : "text-slate-200 dark:text-slate-700"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  «{t.comment}»
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ + Submit Review Split */}
        <div id="faq" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-3 text-right">
            <h3 className="text-xl font-black text-slate-900 dark:text-white mb-4">
              پرسش‌های متداول بیماران
            </h3>
            {faqData.map((item) => {
              const isOpen = openFaq === item.id;
              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : item.id)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-right font-extrabold text-sm text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                        isOpen ? "rotate-180 text-teal-700 dark:text-teal-400" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-right space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              ثبت دیدگاه و تجربه درمانی شما
            </h3>
            {submitted ? (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>سپاسگزاریم! دیدگاه شما پس از بررسی و تایید در سایت منتشر می‌شود.</span>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-3.5">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="نام و نام خانوادگی"
                  aria-label="نام و نام خانوادگی"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
                <input
                  type="text"
                  value={treatment}
                  onChange={(e) => setTreatment(e.target.value)}
                  placeholder="خدمت دریافت شده (مثال: لمینت سرامیکی)"
                  aria-label="خدمت دریافت شده"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
                <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                  <span>امتیاز شما:</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`${star} ستاره`}
                        onClick={() => setRating(star)}
                        className="p-1"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= rating
                              ? "text-amber-400 fill-current"
                              : "text-slate-300 dark:text-slate-700"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={3}
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="تجربه خود را از کیفیت درمان و برخورد کادر کلینیک بنویسید..."
                  aria-label="متن دیدگاه"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600 resize-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? "در حال ارسال..." : "ارسال دیدگاه"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
