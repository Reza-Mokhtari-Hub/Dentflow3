import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  TrendingUp,
  Users
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { useClinic } from "../../context/ClinicContext";
import { apiGet } from "../../lib/api";
import { formatTimeSlotLabel, formatToman, toPersianDigits } from "../../lib/format";
import { toast } from "../../lib/toast";
import type { BookingStatus, DashboardStats, StaffRole } from "../../types";

interface AdminDashboardTabProps {
  role: StaffRole;
  onNavigateTab: (tab: "bookings" | "patients" | "finance" | "messages" | "reviews") => void;
}

const CHART_COLORS = ["#0d9488", "#0284c7", "#6366f1", "#d97706", "#e11d48", "#64748b"];

const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  pending: "در انتظار تایید",
  approved: "تایید‌شده",
  completed: "انجام‌شده",
  cancelled: "لغو‌شده",
  no_show: "عدم حضور"
};

export default function AdminDashboardTab({ role, onNavigateTab }: AdminDashboardTabProps) {
  const { data: clinicData } = useClinic();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const serviceMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of clinicData?.services ?? []) map.set(s.id, s.title);
    return map;
  }, [clinicData?.services]);

  const doctorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of clinicData?.doctors ?? []) map.set(d.id, d.fullName);
    return map;
  }, [clinicData?.doctors]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<DashboardStats>("/api/admin/dashboard");
      setStats(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت آمار داشبورد.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (loading && !stats) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-teal-600" aria-hidden="true" />
        <span className="text-sm">در حال بارگذاری گزارش‌های داشبورد...</span>
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">نمای کلی کلینیک</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            گزارش لحظه‌ای نوبت‌های امروز، مراجعین جدید و شاخص‌های عملکرد
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={loading}
          className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>به‌روزرسانی</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab("bookings")}
          className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 hover:border-teal-600 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">نوبت‌های امروز</span>
            <Calendar className="h-4 w-4 text-teal-600" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {toPersianDigits(stats.todayBookingsCount)} نوبت
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("bookings")}
          className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 hover:border-amber-500 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">نوبت‌های در انتظار تایید</span>
            <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
            {toPersianDigits(stats.pendingBookingsCount)} نوبت
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("patients")}
          className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 hover:border-teal-600 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">بیماران جدید این ماه</span>
            <Users className="h-4 w-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {toPersianDigits(stats.newPatientsThisMonth)} پرونده
          </p>
        </button>

        {role === "admin" ? (
          <button
            type="button"
            onClick={() => onNavigateTab("finance")}
            className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 hover:border-teal-600 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-medium">درآمد ماه جاری</span>
              <TrendingUp className="h-4 w-4 text-teal-600" aria-hidden="true" />
            </div>
            <p className="text-xl font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
              {formatToman(stats.monthIncome)}
            </p>
          </button>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-2">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-medium">پیام‌های خوانده‌نشده</span>
              <Mail className="h-4 w-4 text-teal-600" aria-hidden="true" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {toPersianDigits(stats.unreadMessagesCount)} پیام
            </p>
          </div>
        )}
      </div>

      {role === "admin" ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">هزینه‌های ماه جاری</span>
            <span className="text-sm font-bold text-rose-700 dark:text-rose-400 tabular-nums">
              {formatToman(stats.monthExpense)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("messages")}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex items-center justify-between hover:border-teal-600"
          >
            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              پیام‌های تماس خوانده‌نشده
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {toPersianDigits(stats.unreadMessagesCount)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("reviews")}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex items-center justify-between hover:border-teal-600"
          >
            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              دیدگاه‌های در انتظار تایید
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {toPersianDigits(stats.pendingReviewsCount)}
            </span>
          </button>
        </div>
      ) : null}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {role === "admin" ? (
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              روند درآمد و هزینه ۶ ماه اخیر (تومان)
            </h3>
            <div className="h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.revenueByMonth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.25} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v: number) => `${toPersianDigits(Math.round(v / 1000000))}M`}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      formatToman(Number(val ?? 0)),
                      name === "income" ? "درآمد" : "هزینه"
                    ]}
                  />
                  <Bar dataKey="income" name="income" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" name="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : null}

        <div
          className={`${
            role === "admin" ? "lg:col-span-5" : "lg:col-span-12"
          } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4`}
        >
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            سهم نوبت‌ها بر اساس نوع خدمت
          </h3>
          {stats.bookingsByService.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">داده‌ای برای نمایش وجود ندارد.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.bookingsByService}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {stats.bookingsByService.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => [`${toPersianDigits(Number(val ?? 0))} نوبت`, "تعداد"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {stats.bookingsByService.map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 truncate">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {toPersianDigits(item.count)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Today's Bookings */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">برنامه نوبت‌های امروز</h3>
          <button
            type="button"
            onClick={() => onNavigateTab("bookings")}
            className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
          >
            <span>مدیریت کامل نوبت‌ها</span>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {stats.todayBookings.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            برای امروز نوبت فعالی ثبت نشده است.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {stats.todayBookings.map((bk) => (
              <div
                key={bk.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {bk.fullName}{" "}
                    <span className="font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                      ({toPersianDigits(bk.phone)})
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {serviceMap.get(bk.serviceId) || "خدمات دندانپزشکی"} ·{" "}
                    {doctorMap.get(bk.doctorId) || "پزشک کلینیک"}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                    {BOOKING_STATUS_LABEL[bk.status]}
                  </span>
                  <span className="font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {formatTimeSlotLabel(bk.timeSlot)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
