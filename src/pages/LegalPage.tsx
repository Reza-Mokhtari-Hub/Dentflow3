import { useClinic } from "../context/ClinicContext";
import { sanitizeHtml } from "../lib/sanitizeHtml";
import Link from "../components/common/Link";

export default function LegalPage({ type }: { type: "privacy" | "terms" }) {
  const { data } = useClinic();
  const html =
    type === "privacy"
      ? data?.siteSettings.legalPages.privacyHtml || ""
      : data?.siteSettings.legalPages.termsHtml || "";

  const title = type === "privacy" ? "حریم خصوصی بیماران" : "قوانین و شرایط استفاده از خدمات";

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:text-teal-600">صفحه اصلی</Link>
        <span>/</span>
        <span>{title}</span>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-10 space-y-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">{title}</h1>
        <div
          className="editorial-prose text-sm sm:text-base"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
        />
      </div>
    </div>
  );
}
