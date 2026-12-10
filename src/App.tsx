import React, { useState, useEffect, Suspense, lazy } from "react";
import {
  Menu,
  X,
  Calendar,
  User,
  Shield,
  Sun,
  Moon,
  ArrowRight,
  Phone,
  MapPin,
  Clock,
  Instagram,
  Send,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import {
  servicesData as fallbackServices,
  blogPosts as fallbackPosts,
  testimonialsData as fallbackTestimonials,
  smileCases as fallbackSmileCases,
  defaultDoctorsList,
  defaultBranchesList,
} from "./data";
import type {
  AiConfig,
  BlogPost,
  ClinicBranch,
  ClinicConfig,
  DoctorProfile,
  Service,
  Testimonial,
} from "./types/clinic";
import { apiFetch } from "./lib/api";

import HeroSection from "./components/HeroSection";
import ServicesSection from "./components/ServicesSection";
import AiAssistantSection from "./components/AiAssistantSection";
import AboutSection from "./components/AboutSection";
import TeamSection from "./components/TeamSection";
import GallerySection from "./components/GallerySection";
import ArticlesSection from "./components/ArticlesSection";
import BookingSection from "./components/BookingSection";
import TestimonialsFaqSection from "./components/TestimonialsFaqSection";
import ContactSection from "./components/ContactSection";
import LegalModal, { type LegalDocType } from "./components/LegalModal";
import ToastContainer from "./components/ToastContainer";

const AdminPanel = lazy(() => import("./components/AdminPanel"));
const PatientPortal = lazy(() => import("./components/PatientPortal"));

const DEFAULT_CLINIC_CONFIG: ClinicConfig = {
  doctorName: "دکتر رضا مختاری",
  doctorTitle: "جراح دندانپزشک و مسئول بخش ایمپلنت و زیبایی",
  phone: "۰۲۱-۲۲۰۰۰۰۰۰ | ۰۲۱-۲۲۰۰۰۰۰۱",
  phoneRaw: "02122000000",
  telegram: "09123456789",
  instagram: "dentflow_clinic",
  workingHours: "شنبه تا چهارشنبه: ۹:۰۰ الی ۲۰:۰۰ | پنج‌شنبه‌ها: ۹:۰۰ الی ۱۵:۰۰",
  address: "تهران، خیابان ولیعصر، بالاتر از پارک ساعی، پلاک ۱۲۳۴، ساختمان پزشکان دی، طبقه ۴",
  aboutDesc:
    "کلینیک دندانپزشکی دیجیتال دنت فلو با بهره‌گیری از برترین متریال سوئیسی و آلمانی، استریلیزاسیون اتوکلاو کلاس B و طراحی لبخند سه‌بعدی خدمات تخصصی دندانپزشکی ارائه می‌دهد.",
  installmentInfo:
    "امکان پرداخت اقساطی ۳۰ تا ۴۰ درصد پیش‌پرداخت و مابقی طی اقساط ۶ تا ۱۲ ماهه با چک صیادی بدون بهره.",
  shiftMorningName: "شیفت صبح",
  shiftMorningCapacity: 10,
  shiftAfternoonName: "شیفت عصر",
  shiftAfternoonCapacity: 10,
  smileCases: fallbackSmileCases,
};

const DEFAULT_AI_CONFIG: AiConfig = {
  name: "دستیار هوشمند دنت فلو",
  greeting:
    "سلام! من دستیار هوشمند کلینیک دنت فلو هستم. هر سوالی درباره خدمات، هزینه‌ها، اقساط یا مراقبت‌های بعد از درمان دارید بپرسید.",
  prompt: "",
};

type ViewMode = "public" | "admin" | "patient";

export function App() {
  const [viewMode, setViewMode] = useState<ViewMode>("public");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("dentflow_theme") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem("dentflow_theme", darkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const [services, setServices] = useState<Service[]>(fallbackServices);
  const [selectedService, setSelectedService] = useState<string>(
    fallbackServices[0]?.id || "implant"
  );
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(fallbackPosts);
  const [testimonials, setTestimonials] = useState<Testimonial[]>(fallbackTestimonials);
  const [doctors, setDoctors] = useState<DoctorProfile[]>(defaultDoctorsList);
  const [branches, setBranches] = useState<ClinicBranch[]>(defaultBranchesList);
  const [clinicConfig, setClinicConfig] = useState<ClinicConfig>(DEFAULT_CLINIC_CONFIG);
  const [aiConfig, setAiConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchPublicState = async () => {
    setLoadError(null);
    try {
      const data = await apiFetch<{
        clinicConfig?: ClinicConfig;
        services?: Service[];
        testimonials?: Testimonial[];
        blogPosts?: BlogPost[];
        doctors?: DoctorProfile[];
        branches?: ClinicBranch[];
        aiConfig?: { name: string; greeting: string };
      }>("/api/public-state");

      if (data.clinicConfig) setClinicConfig((prev) => ({ ...prev, ...data.clinicConfig }));
      if (Array.isArray(data.services) && data.services.length > 0) setServices(data.services);
      if (Array.isArray(data.testimonials)) setTestimonials(data.testimonials);
      if (Array.isArray(data.blogPosts)) setBlogPosts(data.blogPosts);
      if (Array.isArray(data.doctors) && data.doctors.length > 0) setDoctors(data.doctors);
      if (Array.isArray(data.branches) && data.branches.length > 0) setBranches(data.branches);
      if (data.aiConfig) {
        setAiConfig((prev) => ({
          ...prev,
          name: data.aiConfig?.name || prev.name,
          greeting: data.aiConfig?.greeting || prev.greeting,
        }));
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات کلینیک از سرور.");
    }
  };

  useEffect(() => {
    void fetchPublicState();
  }, []);

  const scrollToSection = (id: string) => {
    setMobileNavOpen(false);
    if (viewMode !== "public") {
      setViewMode("public");
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 80);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const navLinks = [
    { id: "services", label: "خدمات" },
    { id: "team", label: "تیم درمان" },
    { id: "ai-assistant", label: "مشاوره هوشمند" },
    { id: "gallery", label: "گالری لبخند" },
    { id: "articles", label: "مقالات" },
    { id: "contact", label: "تماس با ما" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#fafbf9] dark:bg-[#0b1114] text-slate-900 dark:text-slate-100">
      <ToastContainer />
      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} clinicConfig={clinicConfig} />

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0e161a]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Zone */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setViewMode("public");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="flex items-center gap-2.5 text-right"
            >
              <div className="w-9 h-9 rounded-xl bg-teal-700 text-white font-black text-base flex items-center justify-center">
                D
              </div>
              <div>
                <span className="font-black text-sm sm:text-base text-slate-900 dark:text-white block leading-none">
                  دنت فلو
                </span>
                <span className="text-[10px] font-bold text-teal-700 dark:text-teal-400">
                  DentFlow Clinic
                </span>
              </div>
            </button>
          </div>

          {/* Center Navigation Links (Desktop) */}
          {viewMode === "public" && (
            <nav aria-label="منوی اصلی" className="hidden lg:flex items-center gap-6">
              {navLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  className="text-xs font-extrabold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                >
                  {link.label}
                </button>
              ))}
            </nav>
          )}

          {/* Actions Zone */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label={darkMode ? "فعال‌سازی حالت روز" : "فعال‌سازی حالت شب"}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {viewMode !== "public" ? (
              <button
                type="button"
                onClick={() => {
                  setViewMode("public");
                  void fetchPublicState();
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>بازگشت به سایت</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setViewMode("patient")}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:border-teal-600"
                >
                  <User className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>پورتال بیمار</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode("admin")}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:border-teal-600"
                >
                  <Shield className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>پنل مدیریت</span>
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection("booking")}
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>رزرو نوبت</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileNavOpen((v) => !v)}
                  aria-label="منوی موبایل"
                  className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700"
                >
                  {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && viewMode === "public" && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e161a] px-4 py-4 space-y-2 text-right">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="w-full text-right px-3 py-2 rounded-lg text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 block"
              >
                {link.label}
              </button>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setViewMode("patient");
                }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <User className="w-3.5 h-3.5" />
                <span>پورتال بیمار</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setViewMode("admin");
                }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>پنل مدیریت</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {loadError && viewMode === "public" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void fetchPublicState()}
                className="px-3 py-1 rounded-lg bg-amber-200/70 dark:bg-amber-900 text-xs font-extrabold"
              >
                تلاش مجدد
              </button>
            </div>
          </div>
        )}

        {viewMode === "public" && (
          <>
            <HeroSection clinicConfig={clinicConfig} scrollToSection={scrollToSection} />
            <ServicesSection
              services={services}
              doctors={doctors}
              setSelectedService={setSelectedService}
              setSelectedDoctorId={setSelectedDoctorId}
              scrollToSection={scrollToSection}
            />
            <AiAssistantSection aiName={aiConfig.name} aiGreeting={aiConfig.greeting} />
            <AboutSection clinicConfig={clinicConfig} scrollToSection={scrollToSection} />
            <TeamSection
              doctors={doctors}
              branches={branches}
              services={services}
              onBookDoctor={(doctorId, serviceId) => {
                setSelectedDoctorId(doctorId);
                if (serviceId) setSelectedService(serviceId);
                scrollToSection("booking");
              }}
            />
            <GallerySection
              cases={clinicConfig.smileCases?.length ? clinicConfig.smileCases : fallbackSmileCases}
              scrollToSection={scrollToSection}
            />
            <ArticlesSection posts={blogPosts} />
            <BookingSection
              services={services}
              selectedService={selectedService}
              setSelectedService={setSelectedService}
              clinicConfig={clinicConfig}
              doctors={doctors}
              branches={branches}
              selectedDoctorId={selectedDoctorId}
              setSelectedDoctorId={setSelectedDoctorId}
            />
            <TestimonialsFaqSection testimonials={testimonials} />
            <ContactSection clinicConfig={clinicConfig} branches={branches} />
          </>
        )}

        {viewMode === "admin" && (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-teal-700" />
              </div>
            }
          >
            <AdminPanel
              clinicConfig={clinicConfig}
              setClinicConfig={setClinicConfig}
              aiConfig={aiConfig}
              setAiConfig={setAiConfig}
              services={services}
              setServices={setServices}
              blogPosts={blogPosts}
              setBlogPosts={setBlogPosts}
              testimonials={testimonials}
              setTestimonials={setTestimonials}
              onExitToPublic={() => {
                setViewMode("public");
                void fetchPublicState();
              }}
            />
          </Suspense>
        )}

        {viewMode === "patient" && (
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-teal-700" />
              </div>
            }
          >
            <PatientPortal
              services={services}
              clinicConfig={clinicConfig}
              onExitToPublic={() => setViewMode("public")}
            />
          </Suspense>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 dark:bg-[#070b0d] text-slate-300 border-t border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-right text-xs sm:text-sm">
          <div className="space-y-3">
            <h3 className="text-base font-black text-white">کلینیک دندانپزشکی دنت فلو</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{clinicConfig.aboutDesc}</p>
            <div className="flex items-center gap-3 pt-1">
              {clinicConfig.instagram && (
                <a
                  href={`https://instagram.com/${clinicConfig.instagram}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="اینستاگرام کلینیک"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-teal-700 text-white transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                </a>
              )}
              {clinicConfig.telegram && (
                <a
                  href={`https://t.me/${clinicConfig.telegram}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="تلگرام کلینیک"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-teal-700 text-white transition-colors"
                >
                  <Send className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-sm font-extrabold text-white">دسترسی سریع</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              {navLinks.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => scrollToSection(l.id)}
                    className="hover:text-teal-400 transition-colors"
                  >
                    {l.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-sm font-extrabold text-white">قوانین و راهنمای بیمار</h4>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li>
                <button type="button" onClick={() => setLegalDoc("privacy")} className="hover:text-teal-400 transition-colors">
                  حفظ حریم خصوصی و محرمانگی
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setLegalDoc("terms")} className="hover:text-teal-400 transition-colors">
                  شرایط استفاده و پذیرش
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setLegalDoc("cancellation")} className="hover:text-teal-400 transition-colors">
                  قوانین لغو و تغییر نوبت
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setLegalDoc("accessibility")} className="hover:text-teal-400 transition-colors">
                  بیانیه دسترسی‌پذیری
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-xs text-slate-400">
            <h4 className="text-sm font-extrabold text-white">اطلاعات تماس</h4>
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>{clinicConfig.address}</span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-teal-400 shrink-0" />
              <span className="tabular-nums">{clinicConfig.phone}</span>
            </p>
            <p className="flex items-start gap-2">
              <Clock className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>{clinicConfig.workingHours}</span>
            </p>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 text-center text-[11px] text-slate-500">
          تمامی حقوق برای کلینیک دندانپزشکی دنت فلو (DentFlow) محفوظ است.
        </div>
      </footer>
    </div>
  );
}

export default App;
