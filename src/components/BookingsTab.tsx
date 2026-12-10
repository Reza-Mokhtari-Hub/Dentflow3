import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Trash2,
  Mail,
  Search,
  Calendar,
  Phone,
  MessageSquare,
  Clock,
  UserCheck,
  Building2,
  Plus,
} from "lucide-react";
import type {
  Booking,
  BookingLifecycleStatus,
  ClinicBranch,
  ClinicConfig,
  DoctorProfile,
  RoomUnit,
  Service,
  StaffSchedule,
  WaitingListEntry,
} from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import { toPersianDigits } from "../lib/jalali";
import StatusBadge from "./ui/StatusBadge";
import EmptyState from "./ui/EmptyState";
import ConfirmDialog from "./ui/ConfirmDialog";

interface BookingsTabProps {
  bookings: Booking[];
  setBookings: React.Dispatch<React.SetStateAction<Booking[]>>;
  services: Service[];
  clinicConfig: ClinicConfig;
  adminToken: string | null;
  branches?: ClinicBranch[];
  doctors?: DoctorProfile[];
  rooms?: RoomUnit[];
  schedules?: StaffSchedule[];
  waitingList?: WaitingListEntry[];
  canWriteBookings?: boolean;
  canManageOperations?: boolean;
}

const LIFECYCLE_LABELS: Record<BookingLifecycleStatus, string> = {
  requested: "ثبت‌شده",
  confirmed: "تاییدشده",
  checked_in: "ورود و پذیرش",
  waiting: "در سالن انتظار",
  in_treatment: "در اتاق درمان",
  completed: "تکمیل شده",
  cancelled: "لغو شده",
  no_show: "عدم حضور",
  rescheduled: "درخواست جابجایی",
};

const WEEK_DAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه"];

export default function BookingsTab({
  bookings,
  setBookings,
  services,
  clinicConfig,
  adminToken,
  branches: initialBranches = [],
  doctors: initialDoctors = [],
  rooms: initialRooms = [],
  schedules: initialSchedules = [],
  waitingList: initialWaiting = [],
  canWriteBookings = true,
  canManageOperations = true,
}: BookingsTabProps) {
  const [subTab, setSubTab] = useState<"bookings" | "waiting" | "operations">("bookings");
  const [filterStatus, setFilterStatus] = useState<"all" | "pending" | "approved" | "cancelled">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);

  const [branches, setBranches] = useState<ClinicBranch[]>(initialBranches);
  const [doctors, setDoctors] = useState<DoctorProfile[]>(initialDoctors);
  const [rooms, setRooms] = useState<RoomUnit[]>(initialRooms);
  const [schedules, setSchedules] = useState<StaffSchedule[]>(initialSchedules);
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>(initialWaiting);

  // Waiting List Form
  const [wlName, setWlName] = useState("");
  const [wlPhone, setWlPhone] = useState("");
  const [wlServiceId, setWlServiceId] = useState(services[0]?.id || "implant");
  const [wlDate, setWlDate] = useState("1405/04/20");
  const [wlSlot, setWlSlot] = useState<"morning" | "afternoon" | "any">("any");
  const [wlPriority, setWlPriority] = useState<"normal" | "urgent">("normal");

  // Operations Forms
  const [roomName, setRoomName] = useState("");
  const [roomUnitNumber, setRoomUnitNumber] = useState("");
  const [roomType, setRoomType] = useState<RoomUnit["type"]>("general");
  const [schDoctorId, setSchDoctorId] = useState(initialDoctors[0]?.id || "doc-mokhtari");
  const [schDay, setSchDay] = useState("0");
  const [schShift, setSchShift] = useState<"morning" | "afternoon">("morning");
  const [schStart, setSchStart] = useState("09:00");
  const [schEnd, setSchEnd] = useState("13:00");

  useEffect(() => {
    apiFetch<{
      ok: boolean;
      branches: ClinicBranch[];
      doctors: DoctorProfile[];
      rooms: RoomUnit[];
      schedules: StaffSchedule[];
      waitingList: WaitingListEntry[];
    }>("/api/operations/overview", { token: adminToken })
      .then((res) => {
        if (res.branches) setBranches(res.branches);
        if (res.doctors) setDoctors(res.doctors);
        if (res.rooms) setRooms(res.rooms);
        if (res.schedules) setSchedules(res.schedules);
        if (res.waitingList) setWaitingList(res.waitingList);
      })
      .catch(() => {
        // ignore
      });
  }, [adminToken]);

  const filtered = bookings.filter((b) => {
    if (filterStatus !== "all" && b.status !== filterStatus) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      b.fullName.toLowerCase().includes(q) ||
      b.phone.includes(q) ||
      b.id.toLowerCase().includes(q) ||
      b.date.includes(q)
    );
  });

  const handleStatusUpdate = async (booking: Booking, status: "pending" | "approved" | "cancelled") => {
    setBusyId(booking.id);
    const adminComment = commentMap[booking.id] ?? booking.adminComment ?? "";
    try {
      const res = await apiFetch<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PUT",
        token: adminToken,
        body: JSON.stringify({ status, adminComment }),
      });
      setBookings((prev) => prev.map((item) => (item.id === booking.id ? res.booking : item)));
      toast.success(
        status === "approved"
          ? "نوبت با موفقیت تایید شد."
          : status === "cancelled"
          ? "نوبت لغو شد."
          : "وضعیت نوبت بروزرسانی شد."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت نوبت.");
    } finally {
      setBusyId(null);
    }
  };

  const handleLifecycleUpdate = async (
    booking: Booking,
    updates: {
      lifecycleStatus?: BookingLifecycleStatus;
      doctorId?: string;
      roomId?: string;
      branchId?: string;
    }
  ) => {
    setBusyId(booking.id);
    try {
      const res = await apiFetch<{ booking: Booking }>(
        `/api/operations/bookings/${encodeURIComponent(booking.id)}/lifecycle`,
        {
          method: "PATCH",
          token: adminToken,
          body: JSON.stringify(updates),
        }
      );
      setBookings((prev) => prev.map((item) => (item.id === booking.id ? res.booking : item)));
      toast.success("اطلاعات عملیاتی نوبت بروزرسانی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تداخل یا خطا در بروزرسانی نوبت.");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await apiFetch(`/api/bookings/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
        token: adminToken,
      });
      setBookings((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast.success("نوبت با موفقیت حذف شد.");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف نوبت.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSendEmailNotification = async (booking: Booking) => {
    if (!booking.email) {
      toast.warning("برای این نوبت ایمیلی ثبت نشده است.");
      return;
    }
    setBusyId(booking.id);
    try {
      const statusLabel =
        booking.status === "approved"
          ? "تایید شده"
          : booking.status === "cancelled"
          ? "لغو شده"
          : "در انتظار بررسی";
      const srvTitle = services.find((s) => s.id === booking.serviceId)?.title || booking.serviceId;
      await apiFetch("/api/send-email", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          to: booking.email,
          subject: `اطلاع‌رسانی نوبت کلینیک دنت فلو (${booking.id})`,
          body: `<div dir="rtl"><p>${booking.fullName} عزیز،</p><p>وضعیت نوبت شما با کد رهگیری <strong>${booking.id}</strong> برای خدمت <strong>${srvTitle}</strong> در تاریخ ${booking.date}: <strong>${statusLabel}</strong></p>${
            booking.adminComment ? `<p>توضیح پذیرش: ${booking.adminComment}</p>` : ""
          }</div>`,
        }),
      });
      toast.success(`ایمیل اطلاع‌رسانی به ${booking.email} ارسال شد.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال ایمیل.");
    } finally {
      setBusyId(null);
    }
  };

  const handleAddWaitingList = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ entry: WaitingListEntry }>("/api/operations/waiting-list", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          fullName: wlName.trim(),
          phone: wlPhone.trim(),
          serviceId: wlServiceId,
          preferredDate: wlDate.trim(),
          preferredSlot: wlSlot,
          priority: wlPriority,
        }),
      });
      setWaitingList((prev) => [res.entry, ...prev]);
      setWlName("");
      setWlPhone("");
      toast.success("بیمار به لیست انتظار اضافه شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در افزودن به لیست انتظار.");
    }
  };

  const handleWaitingStatus = async (id: string, status: WaitingListEntry["status"]) => {
    try {
      const res = await apiFetch<{ entry: WaitingListEntry }>(
        `/api/operations/waiting-list/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          token: adminToken,
          body: JSON.stringify({ status }),
        }
      );
      setWaitingList((prev) => prev.map((w) => (w.id === id ? res.entry : w)));
      toast.success("وضعیت لیست انتظار بروزرسانی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت.");
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ room: RoomUnit }>("/api/operations/rooms", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          name: roomName.trim(),
          unitNumber: roomUnitNumber.trim(),
          type: roomType,
          branchId: branches[0]?.id || "branch-main",
          status: "available",
        }),
      });
      setRooms((prev) => [...prev, res.room]);
      setRoomName("");
      setRoomUnitNumber("");
      toast.success("اتاق / یونیت جدید ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت یونیت.");
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const doc = doctors.find((d) => d.id === schDoctorId);
    try {
      const res = await apiFetch<{ schedule: StaffSchedule }>("/api/operations/schedules", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          staffId: schDoctorId,
          doctorId: schDoctorId,
          staffName: doc?.fullName || "دندانپزشک",
          branchId: branches[0]?.id || "branch-main",
          dayOfWeek: Number(schDay),
          shift: schShift,
          startTime: schStart,
          endTime: schEnd,
          maxBookings: 8,
          active: true,
        }),
      });
      setSchedules((prev) => [...prev, res.schedule]);
      toast.success("شیفت کاری پزشک ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تداخل در ثبت برنامه پزشک.");
    }
  };

  return (
    <div className="space-y-6 text-right" id="bookings-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            مدیریت نوبت‌ها، پذیرش و زمان‌بندی کلینیک
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            گردش‌کار کامل پذیرش بیمار، تخصیص پزشک و یونیت، لیست انتظار و برنامه شیفت پزشکان ({toPersianDigits(bookings.length)} نوبت)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("bookings")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
              subTab === "bookings"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
            }`}
          >
            لیست نوبت‌ها ({toPersianDigits(bookings.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("waiting")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 ${
              subTab === "waiting"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>لیست انتظار ({toPersianDigits(waitingList.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("operations")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 ${
              subTab === "operations"
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>اتاق‌ها، شعب و برنامه پزشکان</span>
          </button>
        </div>
      </div>

      {subTab === "bookings" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="جستجو بر اساس نام، موبایل، تاریخ یا کد رهگیری..."
                className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["all", "pending", "approved", "cancelled"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilterStatus(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    filterStatus === status
                      ? "bg-teal-700 text-white border-teal-700"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {status === "all" && `همه (${toPersianDigits(bookings.length)})`}
                  {status === "pending" &&
                    `معلق (${toPersianDigits(bookings.filter((b) => b.status === "pending").length)})`}
                  {status === "approved" &&
                    `تایید شده (${toPersianDigits(bookings.filter((b) => b.status === "approved").length)})`}
                  {status === "cancelled" &&
                    `لغو شده (${toPersianDigits(bookings.filter((b) => b.status === "cancelled").length)})`}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Calendar className="w-6 h-6" />}
              title="نوبتی یافت نشد"
              description="هیچ نوبتی با فیلتر انتخاب‌شده وجود ندارد."
            />
          ) : (
            <div className="space-y-4">
              {filtered.map((b) => {
                const serviceTitle = services.find((s) => s.id === b.serviceId)?.title || b.serviceId;
                const commentVal = commentMap[b.id] ?? b.adminComment ?? "";
                const isBusy = busyId === b.id;
                const lifecycle: BookingLifecycleStatus =
                  b.lifecycleStatus ||
                  (b.status === "approved" ? "confirmed" : b.status === "cancelled" ? "cancelled" : "requested");

                return (
                  <div
                    key={b.id}
                    className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-xs font-black text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-0.5 rounded-md">
                            {b.id}
                          </span>
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {b.fullName}
                          </h4>
                          <StatusBadge status={b.status} customLabel={LIFECYCLE_LABELS[lifecycle] || undefined} />
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 font-semibold pt-1">
                          <span className="inline-flex items-center gap-1 tabular-nums" dir="ltr">
                            <Phone className="w-3.5 h-3.5" />
                            {b.phone}
                          </span>
                          <span className="tabular-nums">
                            {toPersianDigits(b.date)} —{" "}
                            {b.timeSlot === "morning"
                              ? clinicConfig.shiftMorningName
                              : clinicConfig.shiftAfternoonName}
                          </span>
                          <span className="text-teal-700 dark:text-teal-400 font-bold">
                            {serviceTitle}
                          </span>
                        </div>
                      </div>

                      {canWriteBookings && (
                        <div className="flex flex-wrap items-center gap-2">
                          {b.status !== "approved" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusUpdate(b, "approved")}
                              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تایید نوبت</span>
                            </button>
                          )}
                          {lifecycle !== "checked_in" && lifecycle !== "completed" && b.status !== "cancelled" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleLifecycleUpdate(b, { lifecycleStatus: "checked_in" })}
                              className="px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>اعلام ورود (Check-in)</span>
                            </button>
                          )}
                          {b.status !== "cancelled" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusUpdate(b, "cancelled")}
                              className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>لغو</span>
                            </button>
                          )}
                          {b.email && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSendEmailNotification(b)}
                              title="ارسال ایمیل اطلاع‌رسانی"
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              <Mail className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(b)}
                            aria-label="حذف نوبت"
                            className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Lifecycle + Doctor + Room Assignments */}
                    {canWriteBookings && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <select
                          value={lifecycle}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleLifecycleUpdate(b, {
                              lifecycleStatus: e.target.value as BookingLifecycleStatus,
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                        >
                          {Object.entries(LIFECYCLE_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              مرحله: {v}
                            </option>
                          ))}
                        </select>

                        <select
                          value={b.doctorId || ""}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleLifecycleUpdate(b, { doctorId: e.target.value || undefined })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        >
                          <option value="">پزشک معالج: نامشخص</option>
                          {doctors.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.fullName}
                            </option>
                          ))}
                        </select>

                        <select
                          value={b.roomId || ""}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleLifecycleUpdate(b, { roomId: e.target.value || undefined })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        >
                          <option value="">یونیت / اتاق درمان: نامشخص</option>
                          {rooms.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.unitNumber}) {r.status === "maintenance" ? "- در تعمیر" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {b.rescheduleReason && (
                      <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800">
                        درخواست تغییر از پورتال بیمار: {b.rescheduleReason}
                        {b.rescheduleRequestedDate ? ` (تاریخ پیشنهادی: ${b.rescheduleRequestedDate})` : ""}
                      </p>
                    )}

                    {b.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                        یادداشت بیمار: {b.notes}
                      </p>
                    )}

                    {canWriteBookings && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3" />
                          <input
                            type="text"
                            value={commentVal}
                            onChange={(e) =>
                              setCommentMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                            }
                            placeholder="یادداشت پذیرش / ساعت دقیق حضور بیمار..."
                            className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusUpdate(b, b.status)}
                          className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold shrink-0"
                        >
                          ذخیره یادداشت
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {subTab === "waiting" && (
        <div className="space-y-5">
          {canWriteBookings && (
            <form onSubmit={handleAddWaitingList} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-xs">
              <input
                type="text"
                required
                value={wlName}
                onChange={(e) => setWlName(e.target.value)}
                placeholder="نام متقاضی"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="tel"
                required
                dir="ltr"
                value={wlPhone}
                onChange={(e) => setWlPhone(e.target.value)}
                placeholder="0912..."
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
              />
              <select
                value={wlServiceId}
                onChange={(e) => setWlServiceId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={wlDate}
                onChange={(e) => setWlDate(e.target.value)}
                placeholder="تاریخ (1405/04/20)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              />
              <select
                value={wlPriority}
                onChange={(e) => setWlPriority(e.target.value as "normal" | "urgent")}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
              >
                <option value="normal">اولویت عادی</option>
                <option value="urgent">فوری / کنسلی</option>
              </select>
              <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold flex items-center justify-center gap-1">
                <Plus className="w-4 h-4" />
                <span>ثبت در صف</span>
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {waitingList.map((item) => (
              <div key={item.id} className="p-4 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-extrabold text-slate-900 dark:text-white ml-2">{item.fullName}</span>
                  <span className="font-mono text-slate-500 ml-2" dir="ltr">{item.phone}</span>
                  <span className="text-teal-700 dark:text-teal-400 font-bold">
                    تاریخ مطلوب: {toPersianDigits(item.preferredDate)}
                  </span>
                </div>
                {canWriteBookings && (
                  <select
                    value={item.status}
                    onChange={(e) => void handleWaitingStatus(item.id, e.target.value as WaitingListEntry["status"])}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="waiting">در انتظار تماس</option>
                    <option value="contacted">تماس گرفته شد</option>
                    <option value="converted">تبدیل به نوبت قطعی</option>
                    <option value="closed">بسته‌شده</option>
                  </select>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "operations" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="space-y-4">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">اتاق‌ها و یونیت‌های درمانی ({rooms.length})</h4>
            {canManageOperations && (
              <form onSubmit={handleCreateRoom} className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="نام اتاق / یونیت"
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="text"
                  required
                  value={roomUnitNumber}
                  onChange={(e) => setRoomUnitNumber(e.target.value)}
                  placeholder="شماره یونیت (U-4)"
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                />
                <button type="submit" className="px-3 py-2 rounded-lg bg-teal-700 text-white font-extrabold">
                  افزودن یونیت
                </button>
              </form>
            )}
            <div className="space-y-2">
              {rooms.map((r) => (
                <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-extrabold">{r.name}</span>
                    <span className="font-mono text-slate-400 mr-2">({r.unitNumber})</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                    {r.status === "available" ? "آماده بهره‌برداری" : r.status === "occupied" ? "در حال درمان" : "در تعمیر"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">برنامه هفتگی شیفت پزشکان ({schedules.length})</h4>
            {canManageOperations && (
              <form onSubmit={handleCreateSchedule} className="grid grid-cols-4 gap-2 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <select
                  value={schDoctorId}
                  onChange={(e) => setSchDoctorId(e.target.value)}
                  className="col-span-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
                <select
                  value={schDay}
                  onChange={(e) => setSchDay(e.target.value)}
                  className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                >
                  {WEEK_DAYS.map((day, idx) => (
                    <option key={idx} value={idx}>
                      {day}
                    </option>
                  ))}
                </select>
                <select
                  value={schShift}
                  onChange={(e) => setSchShift(e.target.value as "morning" | "afternoon")}
                  className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                >
                  <option value="morning">صبح</option>
                  <option value="afternoon">عصر</option>
                </select>
                <input
                  type="text"
                  value={schStart}
                  onChange={(e) => setSchStart(e.target.value)}
                  placeholder="09:00"
                  className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono"
                />
                <input
                  type="text"
                  value={schEnd}
                  onChange={(e) => setSchEnd(e.target.value)}
                  placeholder="13:00"
                  className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono"
                />
                <button type="submit" className="col-span-2 px-3 py-2 rounded-lg bg-teal-700 text-white font-extrabold">
                  ثبت شیفت پزشک
                </button>
              </form>
            )}
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {schedules.map((s) => (
                <div key={s.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-extrabold">{s.staffName}</span>
                    <span className="text-slate-500 mr-2">
                      {WEEK_DAYS[s.dayOfWeek] || s.dayOfWeek} ({s.shift === "morning" ? "صبح" : "عصر"})
                    </span>
                  </div>
                  <span className="font-mono text-teal-700 dark:text-teal-400">
                    {s.startTime} - {s.endTime}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="حذف نوبت"
        message={`آیا از حذف دائمی نوبت «${deleteTarget?.fullName || ""}» با کد ${deleteTarget?.id || ""} اطمینان دارید؟`}
        confirmLabel="حذف نوبت"
        loading={busyId === deleteTarget?.id}
      />
    </div>
  );
}
