import { useEffect } from "react";
import ToastContainer from "./components/common/ToastContainer";
import SiteLayout from "./components/layout/SiteLayout";
import { AssistantProvider } from "./context/AssistantContext";
import { ClinicProvider, useClinic } from "./context/ClinicContext";
import { ThemeProvider } from "./context/ThemeContext";
import { RouterProvider, useRouter } from "./lib/router";
import { applyClinicStructuredData, applyRouteSeo } from "./lib/seo";
import AboutPage from "./pages/AboutPage";
import AdminPage from "./pages/AdminPage";
import ArticleDetailPage from "./pages/ArticleDetailPage";
import AssistantPage from "./pages/AssistantPage";
import BlogPage from "./pages/BlogPage";
import BookingPage from "./pages/BookingPage";
import BookingTrackPage from "./pages/BookingTrackPage";
import ContactPage from "./pages/ContactPage";
import DoctorDetailPage from "./pages/DoctorDetailPage";
import DoctorsPage from "./pages/DoctorsPage";
import FaqPage from "./pages/FaqPage";
import GalleryPage from "./pages/GalleryPage";
import HomePage from "./pages/HomePage";
import InsurancePage from "./pages/InsurancePage";
import LegalPage from "./pages/LegalPage";
import ModuleRoutePage from "./pages/ModuleRoutePage";
import PatientPortalPage from "./pages/PatientPortalPage";
import PricingPage from "./pages/PricingPage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import ServicesPage from "./pages/ServicesPage";

function RouteSwitch() {
  const { pathname } = useRouter();
  const { data } = useClinic();

  useEffect(() => {
    applyRouteSeo(pathname, data);
  }, [pathname, data]);

  useEffect(() => {
    if (data) {
      applyClinicStructuredData(data);
    }
  }, [data]);

  if (pathname === "/") {
    return <HomePage />;
  }
  if (pathname === "/services") {
    return <ServicesPage />;
  }
  if (pathname.startsWith("/services/")) {
    const slug = decodeURIComponent(pathname.slice("/services/".length));
    return <ServiceDetailPage slug={slug} />;
  }
  if (pathname === "/doctors") {
    return <DoctorsPage />;
  }
  if (pathname.startsWith("/doctors/")) {
    const slug = decodeURIComponent(pathname.slice("/doctors/".length));
    return <DoctorDetailPage slug={slug} />;
  }
  if (pathname === "/gallery") {
    return <GalleryPage />;
  }
  if (pathname === "/blog") {
    return <BlogPage />;
  }
  if (pathname.startsWith("/blog/")) {
    const slug = decodeURIComponent(pathname.slice("/blog/".length));
    return <ArticleDetailPage slug={slug} />;
  }
  if (pathname === "/faq") {
    return <FaqPage />;
  }
  if (pathname === "/about") {
    return <AboutPage />;
  }
  if (pathname === "/contact") {
    return <ContactPage />;
  }
  if (pathname === "/pricing") {
    return <PricingPage />;
  }
  if (pathname === "/insurance") {
    return <InsurancePage />;
  }
  if (pathname === "/privacy") {
    return <LegalPage type="privacy" />;
  }
  if (pathname === "/terms") {
    return <LegalPage type="terms" />;
  }
  if (pathname === "/booking") {
    return <BookingPage />;
  }
  if (pathname === "/booking/track") {
    return <BookingTrackPage />;
  }
  if (pathname === "/assistant") {
    return <AssistantPage />;
  }
  if (pathname === "/portal") {
    return <PatientPortalPage />;
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return <AdminPage />;
  }

  return (
    <ModuleRoutePage
      isNotFound
      title="صفحه مورد نظر یافت نشد"
      description="نشانی واردشده معتبر نیست یا این صفحه جابه‌جا شده است."
    />
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ClinicProvider>
        <RouterProvider>
          <AssistantProvider>
            <SiteLayout>
              <RouteSwitch />
            </SiteLayout>
            <ToastContainer />
          </AssistantProvider>
        </RouterProvider>
      </ClinicProvider>
    </ThemeProvider>
  );
}
