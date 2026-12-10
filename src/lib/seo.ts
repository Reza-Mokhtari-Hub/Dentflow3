import type { PublicBootstrapData } from "../types";

interface MetaPayload {
  title: string;
  description: string;
}

const ROUTE_META: Record<string, MetaPayload> = {
  "/": {
    title: "کلینیک دندانپزشکی دنت‌فلو | ایمپلنت، زیبایی و نوبت‌دهی آنلاین",
    description:
      "سایت رسمی کلینیک دندانپزشکی دنت‌فلو؛ ارائه خدمات تخصصی ایمپلنت دیجیتال، لمینت سرامیکی، ارتودنسی و درمان ریشه با نوبت‌دهی آنلاین و تقویم شمسی."
  },
  "/services": {
    title: "خدمات تخصصی و تعرفه‌ها | کلینیک دنت‌فلو",
    description: "آشنایی با فهرست کامل درمان‌های تخصصی دندانپزشکی، مراحل انجام، دوره نقاهت و تعرفه خدمات کلینیک دنت‌فلو."
  },
  "/doctors": {
    title: "تیم پزشکان متخصص | کلینیک دنت‌فلو",
    description: "معرفی دندانپزشکان و متخصصان کلینیک دنت‌فلو همراه با شماره نظام پزشکی، سوابق و برنامه حضور هفتگی."
  },
  "/gallery": {
    title: "گالری نمونه‌کارهای قبل و بعد لبخند | کلینیک دنت‌فلو",
    description: "مشاهده نتایج واقعی و قبل و بعد درمان‌های لمینت، کامپوزیت ونیر، ارتودنسی و بلیچینگ در کلینیک دنت‌فلو."
  },
  "/blog": {
    title: "مجله علمی سلامت دهان و دندان | کلینیک دنت‌فلو",
    description: "مقالات علمی و راهنماهای کاربردی مراقبت از دندان، ایمپلنت، لمینت و بهداشت دهان تالیف تیم پزشکی دنت‌فلو."
  },
  "/faq": {
    title: "پرسش‌های متداول بیماران | کلینیک دنت‌فلو",
    description: "پاسخ روشن و دقیق به سوالات رایج درباره هزینه‌ها، اقساط، بی‌حسی، طول درمان و مراقبت‌های پس از دندانپزشکی."
  },
  "/about": {
    title: "درباره کلینیک و استاندارد استریلیزاسیون | دنت‌فلو",
    description: "معرفی کلینیک دندانپزشکی دنت‌فلو، تجهیزات تصویربرداری دیجیتال سه‌بعدی و پروتکل استریلیزاسیون اتوکلاو کلاس B."
  },
  "/contact": {
    title: "تماس با ما و نشانی کلینیک | دنت‌فلو",
    description: "راه‌های ارتباطی، شماره تلفن مستقیم، ساعات کاری، نقشه دسترسی و فرم ارسال پیام به پذیرش کلینیک دنت‌فلو."
  },
  "/pricing": {
    title: "تعرفه‌ها و ماشین‌حساب اقساط درمان | کلینیک دنت‌فلو",
    description: "برآورد شفاف هزینه خدمات دندانپزشکی و محاسبه آنلاین پیش‌پرداخت و اقساط ماهانه در کلینیک دنت‌فلو."
  },
  "/insurance": {
    title: "بیمه‌های تکمیلی طرف قرارداد | کلینیک دنت‌فلو",
    description: "فهرست بیمه‌های پایه و تکمیلی طرف قرارداد کلینیک دندانپزشکی دنت‌فلو و راهنمای استفاده از معرفی‌نامه."
  },
  "/booking": {
    title: "رزرو نوبت آنلاین با تقویم شمسی | کلینیک دنت‌فلو",
    description: "انتخاب خدمت، پزشک و ساعت خالی به‌صورت آنلاین همراه با دریافت آنی کد رهگیری در کلینیک دنت‌فلو."
  },
  "/booking/track": {
    title: "پیگیری و لغو نوبت آنلاین | کلینیک دنت‌فلو",
    description: "مشاهده وضعیت نوبت ثبت‌شده یا لغو آنلاین با استفاده از کد رهگیری و شماره موبایل."
  },
  "/assistant": {
    title: "دستیار هوشمند راهنمای درمان | کلینیک دنت‌فلو",
    description: "گفت‌وگوی آنلاین با دستیار هوشمند کلینیک دنت‌فلو برای دریافت راهنمایی اولیه درباره درمان‌ها، هزینه‌ها و نوبت‌دهی."
  },
  "/portal": {
    title: "پورتال سلامت بیمار | کلینیک دنت‌فلو",
    description: "مشاهده پرونده بالینی، چارت دندانی FDI، طرح درمان، نسخه‌ها، فاکتورها و پیام مستقیم با کلینیک."
  },
  "/admin": {
    title: "پنل مدیریت کلینیک | دنت‌فلو",
    description: "سامانه مدیریت نوبت‌ها، پرونده بیماران، امور مالی، خدمات و محتوای کلینیک دنت‌فلو."
  },
  "/privacy": {
    title: "حریم خصوصی و محرمانگی پرونده بیماران | دنت‌فلو",
    description: "سیاست‌های حفظ حریم خصوصی، محرمانگی اطلاعات پزشکی و امنیت داده‌های مراجعین کلینیک دنت‌فلو."
  },
  "/terms": {
    title: "قوانین و شرایط نوبت‌دهی و خدمات | دنت‌فلو",
    description: "شرایط و ضوابط رزرو، تغییر زمان یا لغو نوبت و مقررات ارائه خدمات در کلینیک دندانپزشکی دنت‌فلو."
  }
};

function upsertMetaTag(attr: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function upsertCanonical(url: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", url);
}

export function applyRouteSeo(pathname: string, clinicData: PublicBootstrapData | null) {
  const clinicName = clinicData?.siteSettings?.clinicName || "کلینیک دندانپزشکی دنت‌فلو";
  let title = `${clinicName} | DentFlow`;
  let description =
    clinicData?.siteSettings?.heroSubheadline ||
    "سایت رسمی کلینیک دندانپزشکی دنت‌فلو - ارائه خدمات تخصصی ایمپلنت، لمینت، ارتودنسی و نوبت‌دهی آنلاین.";

  if (pathname.startsWith("/services/") && clinicData) {
    const slug = decodeURIComponent(pathname.slice("/services/".length));
    const srv = clinicData.services.find((s) => s.slug === slug || s.id === slug);
    if (srv) {
      title = `${srv.title} | ${clinicName}`;
      description = srv.shortDescription;
    }
  } else if (pathname.startsWith("/doctors/") && clinicData) {
    const slug = decodeURIComponent(pathname.slice("/doctors/".length));
    const doc = clinicData.doctors.find((d) => d.slug === slug || d.id === slug);
    if (doc) {
      title = `${doc.fullName} — ${doc.specialty} | ${clinicName}`;
      description = doc.bio.slice(0, 155);
    }
  } else if (pathname.startsWith("/blog/") && clinicData) {
    const slug = decodeURIComponent(pathname.slice("/blog/".length));
    const art = clinicData.recentArticles.find((a) => a.slug === slug || a.id === slug);
    if (art) {
      title = `${art.seoTitle || art.title} | ${clinicName}`;
      description = art.seoDescription || art.excerpt;
    }
  } else {
    const baseKey = pathname.startsWith("/admin/") ? "/admin" : pathname;
    const matched = ROUTE_META[baseKey];
    if (matched) {
      title = matched.title.replace("دنت‌فلو", clinicName.replace("کلینیک دندانپزشکی ", ""));
      description = matched.description;
    }
  }

  document.title = title;
  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
  upsertCanonical(canonicalUrl);
  upsertMetaTag("name", "description", description);
  upsertMetaTag("property", "og:title", title);
  upsertMetaTag("property", "og:description", description);
  upsertMetaTag("property", "og:url", canonicalUrl);
  upsertMetaTag("name", "twitter:title", title);
  upsertMetaTag("name", "twitter:description", description);
}

export function applyClinicStructuredData(clinicData: PublicBootstrapData) {
  const { siteSettings, services } = clinicData;
  const origin = window.location.origin;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Dentist",
    name: siteSettings.clinicName,
    description: siteSettings.heroSubheadline,
    url: origin,
    telephone: siteSettings.phoneRaw,
    email: siteSettings.email,
    image: `${origin}/og-image.svg`,
    address: {
      "@type": "PostalAddress",
      streetAddress: siteSettings.address,
      addressCountry: "IR"
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: siteSettings.latitude,
      longitude: siteSettings.longitude
    },
    openingHours: siteSettings.workingHoursText,
    medicalSpecialty: "Dentistry",
    availableService: services.slice(0, 8).map((s) => ({
      "@type": "MedicalProcedure",
      name: s.title,
      description: s.shortDescription
    }))
  };

  let script = document.head.querySelector<HTMLScriptElement>('script[data-dentflow-ld="clinic"]');
  if (!script) {
    script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-dentflow-ld", "clinic");
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(jsonLd);
}
