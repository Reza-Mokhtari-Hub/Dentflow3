import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
  Star
} from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { apiPost } from "../lib/api";
import { formatToman, toPersianDigits } from "../lib/format";
import { CLINIC_IMAGES } from "../lib/images";
import { formatDateToJalaliString } from "../lib/jalali";
import { toast } from "../lib/toast";
import { testimonialCreateSchema } from "../schemas";
import Link from "../components/common/Link";
import ServiceIcon from "../components/common/ServiceIcon";
import SmartImage from "../components/common/SmartImage";
import GallerySection from "../components/gallery/GallerySection";

export default function HomePage() {
  const { data, loading, error, refresh } = useClinic();
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [reviewFormOpen, setReviewFormOpen] = useState<boolean>(false);
  const [reviewName, setReviewName] = useState<string>("");
  const [reviewTreatment, setReviewTreatment] = useState<string>("");
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-12 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-20 w-5/6 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-11 w-44 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
          <div className="lg:col-span-6 h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">خطا در بارگذاری اطلاعات کلینیک</h1>
        <p className="text-slate-600 dark:text-slate-400">{error || "لطفاً دوباره تلاش کنید."}</p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="px-5 py-2.5 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
        >
          تلاش مجدد
        </button>
      </div>
    );
  }

  const { siteSettings, services, doctors, gallery, testimonials, faqs, recentArticles } = data;
  const featuredServices = services.slice(0, 6);
  const homeTestimonials = testimonials.filter((t) => t.showOnHome).slice(0, 4);
  const homeFaqs = faqs.slice(0, 5);

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = testimonialCreateSchema.safeParse({
      name: reviewName,
      treatment: reviewTreatment || (services[0]?.title ?? "خدمات دندانپزشکی"),
      rating: reviewRating,
      comment: reviewComment
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "لطفاً اطلاعات نظر را کامل و صحیح وارد کنید.");
      return;
    }

    setReviewSubmitting(true);
    try {
      await apiPost("/api/public/testimonials", parsed.data);
      toast.success("دیدگاه شما ثبت شد و پس از تایید مدیر در سایت نمایش داده می‌شود.");
      setReviewName("");
      setReviewTreatment("");
      setReviewRating(5);
      setReviewComment("");
      setReviewFormOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت دیدگاه");
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div>
      {/* Section 1: Hero Split + 4-column Trust Stats */}
      <section className="bg-white dark:bg-[#0b111c] border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              {siteSettings.heroBadgeText || siteSettings.heroRatingText ? (
                <p className="text-xs sm:text-sm font-medium text-teal-700 dark:text-teal-400 flex flex-wrap items-center gap-2">
                  {siteSettings.heroBadgeText ? <span>{toPersianDigits(siteSettings.heroBadgeText)}</span> : null}
                  {siteSettings.heroBadgeText && siteSettings.heroRatingText ? <span aria-hidden="true">·</span> : null}
                  {siteSettings.heroRatingText ? (
                    <span className="text-slate-600 dark:text-slate-400">{toPersianDigits(siteSettings.heroRatingText)}</span>
                  ) : null}
                </p>
              ) : null}

              <h1 className="text-[clamp(2rem,3.6vw,3.15rem)] font-extrabold leading-[1.25] tracking-tight text-slate-900 dark:text-white text-balance">
                {siteSettings.heroHeadline}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-[1.85] max-w-2xl">
                {siteSettings.heroSubheadline}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  to="/booking"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 font-semibold text-sm sm:text-base transition-colors whitespace-nowrap"
                >
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <span>رزرو آنلاین نوبت</span>
                </Link>
                <Link
                  to="/services"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-teal-600 dark:hover:border-teal-400 font-medium text-sm sm:text-base transition-colors whitespace-nowrap"
                >
                  <span>مشاهده خدمات و تعرفه</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>{toPersianDigits(siteSettings.workingHoursText)}</span>
                </span>
                <a
                  href={`tel:${siteSettings.phoneRaw}`}
                  className="flex items-center gap-1.5 hover:text-teal-700 dark:hover:text-teal-300 tabular-nums"
                >
                  <Phone className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>{toPersianDigits(siteSettings.phone)}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                <SmartImage
                  src={CLINIC_IMAGES.heroOffice}
                  alt={siteSettings.clinicName}
                  fallbackTitle={siteSettings.clinicName}
                  loading="eager"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-5 sm:p-6">
                  <p className="text-xs text-teal-300 font-medium">محیط استاندارد و استریل</p>
                  <p className="text-sm sm:text-base font-semibold text-white mt-1">
                    اسکن دیجیتال سه‌بعدی · اتوکلاو کلاس B · پذیرش با نوبت‌دهی دقیق
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Trust Stats Bar */}
          {siteSettings.trustStats.length > 0 ? (
            <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
              {siteSettings.trustStats.slice(0, 4).map((stat, idx) => (
                <div key={`${stat.label}-${idx}`} className="space-y-1">
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {toPersianDigits(stat.value)}
                  </div>
                  <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* Section 2: Core Dental Services Bento Grid */}
      {featuredServices.length > 0 ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                خدمات تخصصی دندانپزشکی
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
                تمامی خدمات با طرح درمان شفاف، برآورد هزینه پیش از شروع کار و امکان پرداخت اقساطی ارائه می‌شوند.
              </p>
            </div>
            <Link
              to="/services"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>فهرست کامل خدمات</span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredServices.map((srv, index) => {
              const num = toPersianDigits(String(index + 1).padStart(2, "0"));
              const isFeaturedWide = index === 0 && featuredServices.length > 2;
              return (
                <Link
                  key={srv.id}
                  to={`/services/${srv.slug}`}
                  className={`group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden hover:border-teal-500 dark:hover:border-teal-500 transition-colors flex flex-col ${
                    isFeaturedWide ? "lg:col-span-2 lg:grid lg:grid-cols-12" : ""
                  }`}
                >
                  <div className={`${isFeaturedWide ? "lg:col-span-5 h-56 lg:h-full" : "h-48"} overflow-hidden`}>
                    <SmartImage
                      src={srv.coverImage}
                      alt={srv.title}
                      fallbackTitle={srv.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className={`p-6 flex flex-col justify-between gap-4 ${isFeaturedWide ? "lg:col-span-7" : "flex-1"}`}>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{num}.</span>
                        <span className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
                          <ServiceIcon name={srv.iconName} className="h-4 w-4" />
                          <span className="tabular-nums">{toPersianDigits(srv.durationMinutes)} دقیقه</span>
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                        {srv.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {srv.shortDescription}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        از {formatToman(srv.priceFrom)}
                      </span>
                      <span className="text-xs font-medium text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                        <span>جزئیات و مراحل</span>
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Section 3: Clinical Standards & Doctors */}
      <section className="bg-white dark:bg-[#0b111c] border-y border-slate-200 dark:border-slate-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[280px]">
              <SmartImage
                src={CLINIC_IMAGES.digitalDiagnosis}
                alt="تجهیزات دیجیتال و استریلیزاسیون کلینیک"
                fallbackTitle="تجهیزات دیجیتال دنت‌فلو"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>استاندارد استریلیزاسیون و دقت تشخیصی</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                چرا بیماران {siteSettings.clinicName} را انتخاب می‌کنند؟
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {siteSettings.sterilizationProtocol}
              </p>
              {siteSettings.equipmentHighlights.length > 0 ? (
                <ul className="space-y-2.5">
                  {siteSettings.equipmentHighlights.slice(0, 4).map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                      <Check className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="pt-2">
                <Link
                  to="/about"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  <span>آشنایی کامل با کلینیک و تجهیزات</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Team of Doctors */}
          {doctors.length > 0 ? (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">پزشکان متخصص کلینیک</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    پزشکان دارای پروانه معتبر نظام پزشکی و سابقه تخصصی در درمان‌های زیبایی، ایمپلنت و اندودانتیکس
                  </p>
                </div>
                <Link
                  to="/doctors"
                  className="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>مشاهده همه پزشکان</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {doctors.map((doc) => (
                  <Link
                    key={doc.id}
                    to={`/doctors/${doc.slug}`}
                    className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fafbfc] dark:bg-[#0f172a] p-5 flex flex-col sm:flex-row gap-5 hover:border-teal-500 transition-colors"
                  >
                    <div className="w-full sm:w-32 h-44 sm:h-36 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                      <SmartImage
                        src={doc.avatarUrl}
                        alt={doc.fullName}
                        fallbackTitle={doc.fullName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-col justify-between flex-1 space-y-2">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                          {doc.fullName}
                        </h3>
                        <p className="text-sm text-teal-700 dark:text-teal-400 font-medium mt-0.5">{doc.specialty}</p>
                        {doc.medicalCouncilNumber || doc.experienceYears > 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                            {doc.medicalCouncilNumber
                              ? `شماره نظام پزشکی: ${toPersianDigits(doc.medicalCouncilNumber)}`
                              : ""}
                            {doc.medicalCouncilNumber && doc.experienceYears > 0 ? " · " : ""}
                            {doc.experienceYears > 0 ? `${toPersianDigits(doc.experienceYears)} سال سابقه` : ""}
                          </p>
                        ) : null}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {doc.bio}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Section 4: Original Before/After Smile Gallery & Testimonials */}
      <section className="py-12 space-y-16">
        {gallery.length > 0 ? <GallerySection cases={gallery} /> : null}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">تجربه مراجعین کلینیک</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                دیدگاه‌های ثبت‌شده پس از بررسی و تایید در سایت منتشر می‌شوند
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewFormOpen((v) => !v)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600 transition-colors self-start sm:self-auto"
            >
              {reviewFormOpen ? "بستن فرم دیدگاه" : "ثبت تجربه شما"}
            </button>
          </div>

          {reviewFormOpen ? (
            <form
              onSubmit={handleReviewSubmit}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white">ثبت نظر جدید</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    نام و نام خانوادگی
                  </label>
                  <input
                    type="text"
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    placeholder="مثلاً: سارا محمدی"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    درمان انجام‌شده
                  </label>
                  <input
                    type="text"
                    value={reviewTreatment}
                    onChange={(e) => setReviewTreatment(e.target.value)}
                    placeholder="مثلاً: ایمپلنت دندان"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    امتیاز رضایت (۱ تا ۵)
                  </label>
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {toPersianDigits(n)} از ۵ ستاره
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  متن دیدگاه شما
                </label>
                <textarea
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="تجربه خود از کیفیت درمان، برخورد کادر و فضای کلینیک را بنویسید..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                  required
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {reviewSubmitting ? "در حال ارسال..." : "ارسال دیدگاه"}
                </button>
              </div>
            </form>
          ) : null}

          {homeTestimonials.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {homeTestimonials.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 text-amber-500" aria-label={`امتیاز ${item.rating} از ۵`}>
                      {Array.from({ length: item.rating }).map((_, idx) => (
                        <Star key={idx} className="h-4 w-4 fill-current" aria-hidden="true" />
                      ))}
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {item.treatment}
                      {item.isDemo ? " · نمونه نمایشی" : ""}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{item.comment}</p>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white pt-1">{item.name}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* Section 5: Installment & Insurance Banner + Recent Articles + Top FAQs */}
      <section className="bg-white dark:bg-[#0b111c] border-y border-slate-200 dark:border-slate-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          {/* Pricing & Insurance Strip */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fafbfc] dark:bg-[#0f172a] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                پرداخت اقساطی بدون کارمزد و پذیرش بیمه‌های تکمیلی
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {toPersianDigits(siteSettings.installmentDescription)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/pricing"
                className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                محاسبه‌گر اقساط و تعرفه‌ها
              </Link>
              <Link
                to="/insurance"
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium hover:border-teal-600 transition-colors whitespace-nowrap"
              >
                فهرست بیمه‌ها
              </Link>
            </div>
          </div>

          {/* Recent Articles */}
          {recentArticles.length > 0 ? (
            <div className="space-y-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">مجله سلامت دهان و دندان</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    مقالات علمی و راهنمای مراقبت‌های پیش و پس از درمان
                  </p>
                </div>
                <Link
                  to="/blog"
                  className="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>همه مقالات</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {recentArticles.map((art) => (
                  <Link
                    key={art.id}
                    to={`/blog/${art.slug}`}
                    className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fafbfc] dark:bg-[#0f172a] overflow-hidden flex flex-col hover:border-teal-500 transition-colors"
                  >
                    <div className="h-44 overflow-hidden">
                      <SmartImage
                        src={art.coverImage}
                        alt={art.title}
                        fallbackTitle={art.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-5 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>{art.category}</span>
                          {(() => {
                            const dt = art.publishedAt ? new Date(art.publishedAt) : null;
                            return dt && !Number.isNaN(dt.getTime()) ? (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{toPersianDigits(formatDateToJalaliString(dt))}</span>
                              </>
                            ) : null;
                          })()}
                          <span aria-hidden="true"> · </span>
                          <span>{toPersianDigits(art.readTimeMinutes)} دقیقه مطالعه</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors line-clamp-2">
                          {art.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {art.excerpt}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-teal-700 dark:text-teal-400 pt-2">
                        مطالعه مقاله
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {/* Top FAQs */}
          {homeFaqs.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-4 space-y-3">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">پرسش‌های متداول</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  پاسخ روشن به سوالاتی که مراجعین پیش از رزرو نوبت یا شروع درمان می‌پرسند.
                </p>
                <Link
                  to="/faq"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline pt-1"
                >
                  <span>مشاهده همه سوالات ({toPersianDigits(faqs.length)})</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="lg:col-span-8 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-[#fafbfc] dark:bg-[#0f172a]">
                {homeFaqs.map((faq) => {
                  const isOpen = openFaqId === faq.id;
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                        className="w-full px-5 py-4 text-right flex items-center justify-between gap-4 hover:bg-slate-100/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen ? (
                        <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {faq.answer}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Section 6: Final CTA & Quick Contact */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              آماده برنامه‌ریزی معاینه یا مشاوره تخصصی هستید؟
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 flex items-start gap-2">
              <MapPin className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
              <span>{siteSettings.address}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/booking"
              className="px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              رزرو نوبت آنلاین
            </Link>
            <Link
              to="/contact"
              className="px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium hover:border-teal-600 transition-colors whitespace-nowrap"
            >
              تماس و ارسال پیام
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
