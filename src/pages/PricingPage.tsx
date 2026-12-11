import { useEffect, useMemo, useState } from "react";
import { Calculator, Calendar } from "lucide-react";
import { useClinic } from "../context/ClinicContext";
import { formatToman, toPersianDigits } from "../lib/format";
import Link from "../components/common/Link";

export default function PricingPage() {
  const { data, loading } = useClinic();
  const settings = data?.siteSettings;
  const services = data?.services ?? [];

  const minDownPct = settings?.installmentMinDownPaymentPercent ?? 35;
  const maxMonths = settings?.installmentMaxMonths ?? 10;
  const monthlyRatePct = settings?.installmentMonthlyInterestPercent ?? 0;

  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [totalAmount, setTotalAmount] = useState<number>(15000000);
  const [downPercent, setDownPercent] = useState<number>(minDownPct);
  const [months, setMonths] = useState<number>(Math.min(6, maxMonths));

  useEffect(() => {
    setDownPercent((prev) => Math.max(minDownPct, prev));
    setMonths((prev) => Math.min(maxMonths, Math.max(2, prev)));
  }, [minDownPct, maxMonths]);

  const handleSelectService = (id: string) => {
    setSelectedServiceId(id);
    const found = services.find((s) => s.id === id);
    if (found) {
      setTotalAmount(found.priceFrom);
    }
  };

  const calculation = useMemo(() => {
    const safeTotal = Math.max(0, totalAmount);
    const downAmount = Math.round((safeTotal * downPercent) / 100);
    const principal = Math.max(0, safeTotal - downAmount);
    const totalWithInterest = Math.round(principal * (1 + (monthlyRatePct / 100) * months));
    const monthlyInstallment = months > 0 ? Math.round(totalWithInterest / months) : 0;
    return {
      downAmount,
      principal,
      totalWithInterest,
      monthlyInstallment,
      grandTotal: downAmount + totalWithInterest
    };
  }, [totalAmount, downPercent, months, monthlyRatePct]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
      <div className="space-y-3 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          تعرفه خدمات و محاسبه اقساط
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          تعرفه‌های زیر برآورد پایه خدمات در {settings?.clinicName || "کلینیک دندانپزشکی دنت‌فلو"} هستند. هزینه دقیق پس از معاینه بالینی و بررسی رادیوگرافی به صورت مکتوب اعلام می‌شود.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Fee Table */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">جدول تعرفه پایه درمان‌ها</h2>
          </div>

          {loading && !data ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-12 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3.5 px-5 font-semibold">عنوان خدمت</th>
                    <th className="py-3.5 px-4 font-semibold">مدت جلسه</th>
                    <th className="py-3.5 px-5 font-semibold">بازه تعرفه (تومان)</th>
                    <th className="py-3.5 px-4 font-semibold">اقدام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {services.map((srv) => (
                    <tr key={srv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-4 px-5 font-medium text-slate-900 dark:text-white">
                        <Link to={`/services/${srv.slug}`} className="hover:text-teal-700 dark:hover:text-teal-400">
                          {srv.title}
                        </Link>
                      </td>
                      <td className="py-4 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {toPersianDigits(srv.durationMinutes)} دقیقه
                      </td>
                      <td className="py-4 px-5 font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatToman(srv.priceFrom)}
                        {srv.priceTo ? ` تا ${formatToman(srv.priceTo)}` : ""}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSelectService(srv.id)}
                          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          محاسبه قسط
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Installment Calculator */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 sm:p-7 space-y-6 sticky top-24">
            <div className="flex items-center gap-2.5">
              <Calculator className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">محاسبه‌گر اقساط کلینیک</h2>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {toPersianDigits(
                settings?.installmentDescription ||
                  "امکان پرداخت اقساطی بدون کارمزد با چک صیادی معتبر."
              )}
            </p>

            <div className="space-y-4">
              <div>
                <label htmlFor="calc-service" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  انتخاب خدمت (یا وارد کردن مبلغ دلخواه)
                </label>
                <select
                  id="calc-service"
                  value={selectedServiceId}
                  onChange={(e) => handleSelectService(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:border-teal-600"
                >
                  <option value="">مبلغ دلخواه</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({formatToman(s.priceFrom)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="calc-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  مبلغ کل درمان (تومان)
                </label>
                <input
                  id="calc-amount"
                  type="number"
                  min={1000000}
                  step={500000}
                  value={totalAmount}
                  onChange={(e) => {
                    setSelectedServiceId("");
                    setTotalAmount(Number(e.target.value) || 0);
                  }}
                  dir="ltr"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="calc-down" className="font-medium text-slate-700 dark:text-slate-300">
                    درصد پیش‌پرداخت
                  </label>
                  <span className="font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {toPersianDigits(downPercent)}٪
                  </span>
                </div>
                <input
                  id="calc-down"
                  type="range"
                  min={minDownPct}
                  max={80}
                  step={5}
                  value={downPercent}
                  onChange={(e) => setDownPercent(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="calc-months" className="font-medium text-slate-700 dark:text-slate-300">
                    تعداد اقساط ماهانه
                  </label>
                  <span className="font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {toPersianDigits(months)} ماه
                  </span>
                </div>
                <input
                  id="calc-months"
                  type="range"
                  min={2}
                  max={Math.max(2, maxMonths)}
                  step={1}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">پیش‌پرداخت اولیه:</span>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatToman(calculation.downAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">مبلغ هر قسط ماهانه:</span>
                <span className="text-base font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
                  {formatToman(calculation.monthlyInstallment)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>کارمزد ماهانه: {toPersianDigits(monthlyRatePct)}٪</span>
                <span className="tabular-nums">جمع کل: {formatToman(calculation.grandTotal)}</span>
              </div>
            </div>

            <Link
              to="/booking"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>رزرو مشاوره و طرح درمان</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
