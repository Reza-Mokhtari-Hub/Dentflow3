import { ArrowRight } from "lucide-react";
import Link from "../components/common/Link";

interface ModuleRoutePageProps {
  title: string;
  description: string;
  isNotFound?: boolean;
}

export default function ModuleRoutePage({ title, description, isNotFound = false }: ModuleRoutePageProps) {
  return (
    <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-8 sm:p-10 space-y-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          {isNotFound ? "صفحه مورد نظر یافت نشد" : title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            <span>بازگشت به صفحه اصلی</span>
          </Link>
          <Link
            to="/services"
            className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600"
          >
            مشاهده خدمات
          </Link>
          <Link
            to="/contact"
            className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600"
          >
            تماس با ما
          </Link>
        </div>
      </div>
    </div>
  );
}
