import React, { useEffect, useState } from "react";
import { Activity, BarChart3, Users, Wallet, Filter } from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import type { Booking, DoctorProfile, Patient, Service, Transaction } from "../types/clinic";
import { apiFetch } from "../lib/api";
import { formatToman } from "../lib/finance";
import { toPersianDigits } from "../lib/jalali";
import StatCard from "./ui/StatCard";
import EmptyState from "./ui/EmptyState";

interface AnalyticsTabProps {
  bookings: Booking[];
  services: Service[];
  transactions: Transaction[];
  patients: Patient[];
  doctors?: DoctorProfile[];
}

interface BiMetrics {
  revenueTotal: number;
  expenseTotal: number;
  netProfit: number;
  totalInvoiced: number;
  totalCollected: number;
  unpaidBalance: number;
  refundedTotal: number;
  bookingsCount: number;
  noShowRatePercent: number;
  cancellationRatePercent: number;
  revenueByService: Array<{ serviceId: string; title: string; bookings: number }>;
  revenueByDentist: Array<{ doctorId: string; fullName: string; bookings: number; revenue: number }>;
  paymentMethodBreakdown: Array<{ method: string; amount: number }>;
  operationalSnapshot: {
    waitingCount: number;
    inTreatmentCount: number;
    pendingApprovalPlans: number;
    lowStockCount: number;
    maintenanceDueCount: number;
    overdueLabCasesCount: number;
    unreadStaffNotifications: number;
  };
}

const CHART_COLORS = ["#0f766e", "#0284c7", "#2563eb", "#7c3aed", "#db2777", "#d97706", "#059669"];

export default function AnalyticsTab({
  bookings,
  services,
  transactions,
  patients,
  doctors = [],
}: AnalyticsTabProps) {
  const [dentistId, setDentistId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [bi, setBi] = useState<BiMetrics | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (dentistId) params.set("dentistId", dentistId);
    if (serviceId) params.set("serviceId", serviceId);
    if (statusFilter) params.set("status", statusFilter);
    if (paymentMethod) params.set("paymentMethod", paymentMethod);
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);

    apiFetch<{ ok: boolean; metrics: BiMetrics }>(`/api/admin/bi?${params.toString()}`)
      .then((res) => {
        if (res.metrics) setBi(res.metrics);
      })
      .catch(() => {
        // fallback gracefully if bi:read absent
      });
  }, [dentistId, serviceId, statusFilter, paymentMethod, fromDate, toDate]);

  const serviceDistribution = bi
    ? bi.revenueByService
        .filter((s) => s.bookings > 0)
        .map((s) => ({ name: s.title, value: s.bookings }))
    : Object.entries(
        bookings.reduce<Record<string, number>>((acc, b) => {
          acc[b.serviceId] = (acc[b.serviceId] || 0) + 1;
          return acc;
        }, {})
      ).map(([id, value]) => ({
        name: services.find((s) => s.id === id)?.title || id,
        value,
      }));

  const bookingStatusData = [
    { name: "تایید شده", count: bookings.filter((b) => b.status === "approved").length, color: "#0f766e" },
    { name: "در انتظار", count: bookings.filter((b) => b.status === "pending").length, color: "#d97706" },
    { name: "لغو شده", count: bookings.filter((b) => b.status === "cancelled").length, color: "#e11d48" },
  ];

  const incomeTotal =
    bi?.revenueTotal ??
    transactions.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className="space-y-6 text-right" id="analytics-tab">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          <span>داشبورد هوش تجاری (BI) و تحلیل عملکرد کلینیک</span>
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          پایش زنده شاخص‌های مالی، عملیاتی، عملکرد پزشکان و نرخ لغو یا عدم حضور بر اساس داده‌های واقعی پایگاه داده
        </p>
      </div>

      {/* Filters */}
      <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs items-center">
        <div className="flex items-center gap-1.5 font-extrabold text-slate-700 dark:text-slate-200">
          <Filter className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <span>فیلتر گزارش:</span>
        </div>
        <select
          value={dentistId}
          onChange={(e) => setDentistId(e.target.value)}
          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
        >
          <option value="">همه پزشکان</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.fullName}
            </option>
          ))}
        </select>
        <select
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
        >
          <option value="">همه خدمات</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <select
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
        >
          <option value="">همه روش‌های پرداخت</option>
          <option value="pos">کارتخوان (POS)</option>
          <option value="cash">نقد</option>
          <option value="transfer">انتقال بانکی</option>
        </select>
        <input
          type="text"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          placeholder="از تاریخ (1405/01/01)"
          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
        />
        <input
          type="text"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          placeholder="تا تاریخ (1405/12/29)"
          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
        />
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="کل درآمدهای وصول‌شده"
          value={formatToman(incomeTotal)}
          unit="تومان"
          tone="teal"
          icon={<Wallet className="w-5 h-5" />}
        />
        <StatCard
          label="مطالبات معوق (مانده فاکتور)"
          value={formatToman(bi?.unpaidBalance ?? 0)}
          unit="تومان"
          tone="amber"
          icon={<BarChart3 className="w-5 h-5" />}
        />
        <StatCard
          label="نرخ لغو / عدم حضور"
          value={toPersianDigits(`${bi?.cancellationRatePercent ?? 0}% / ${bi?.noShowRatePercent ?? 0}%`)}
          unit="از نوبت‌ها"
          icon={<Activity className="w-5 h-5" />}
        />
        <StatCard
          label="تعداد کل پرونده بیماران"
          value={toPersianDigits(patients.length)}
          unit="پرونده"
          icon={<Users className="w-5 h-5" />}
        />
      </div>

      {/* Operational Snapshot Cards */}
      {bi?.operationalSnapshot && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900">
            <span className="text-slate-500 block">بیماران در سالن انتظار</span>
            <strong className="text-base font-black text-teal-800 dark:text-teal-300">
              {toPersianDigits(bi.operationalSnapshot.waitingCount)}
            </strong>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 block">در اتاق درمان</span>
            <strong className="text-base font-black">{toPersianDigits(bi.operationalSnapshot.inTreatmentCount)}</strong>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 block">طرح درمان منتظر تایید</span>
            <strong className="text-base font-black">{toPersianDigits(bi.operationalSnapshot.pendingApprovalPlans)}</strong>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
            <span className="text-amber-700 dark:text-amber-300 block">کالای رو به اتمام انبار</span>
            <strong className="text-base font-black">{toPersianDigits(bi.operationalSnapshot.lowStockCount)}</strong>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 block">تجهیز نیازمند سرویس</span>
            <strong className="text-base font-black">{toPersianDigits(bi.operationalSnapshot.maintenanceDueCount)}</strong>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 block">سفارش لابراتوار باز</span>
            <strong className="text-base font-black">{toPersianDigits(bi.operationalSnapshot.overdueLabCasesCount)}</strong>
          </div>
        </div>
      )}

      {bookings.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-6 h-6" />}
          title="هنوز نوبتی ثبت نشده است"
          description="پس از ثبت اولین نوبت، نمودارهای توزیع خدمات و وضعیت پذیرش به صورت خودکار ترسیم می‌شوند."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              توزیع نوبت‌ها بر اساس نوع خدمت
            </h4>
            <div className="h-[280px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={serviceDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {serviceDistribution.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => `${val} نوبت`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              وضعیت پذیرش نوبت‌ها
            </h4>
            <div className="h-[280px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bookingStatusData}>
                  <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                  <YAxis allowDecimals={false} stroke="#64748b" fontSize={12} />
                  <Tooltip formatter={(val: unknown) => `${val} مورد`} />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                    {bookingStatusData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {bi && bi.revenueByDentist.length > 0 && (
        <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">عملکرد پزشکان (تعداد نوبت و درآمد وصول‌شده)</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {bi.revenueByDentist.map((doc) => (
              <div key={doc.doctorId} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <div>
                  <p className="font-extrabold">{doc.fullName}</p>
                  <span className="text-slate-500">{toPersianDigits(doc.bookings)} نوبت</span>
                </div>
                <span className="font-black text-teal-700 dark:text-teal-400 tabular-nums">
                  {formatToman(doc.revenue)} تومان
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
