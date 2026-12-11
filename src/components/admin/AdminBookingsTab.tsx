import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Bell,
  Calendar,
  Check,
  Edit3,
  List,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X
} from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { formatTimeSlotLabel, normalizeIranianPhone, toPersianDigits } from "../../lib/format";
import { formatIsoDateToJalali } from "../../lib/jalali";
import { toast } from "../../lib/toast";
import { bookingAdminCreateSchema, bookingAdminUpdateSchema } from "../../schemas";
import type { BookingItem, BookingStatus, StaffRole } from "../../types";
import JalaliDateInput from "./JalaliDateInput";

interface PaginatedBookings {
  items: BookingItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface AdminBookingsTabProps {
  role: StaffRole;
  doctorId?: string;
  onOpenPatient: (patientId: string) => void;
}

const STATUS_META: Record<BookingStatus, { label: string; className: string }> = {
  pending: {
    label: "در انتظار تایید",
    className: "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
  },
  approved: {
    label: "تایید‌شده",
    className: "bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800"
  },
  completed: {
    label: "انجام‌شده",
    className: "bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800"
  },
  cancelled: {
    label: "لغو‌شده",
    className: "bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800"
  },
  no_show: {
    label: "عدم حضور",
    className: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
  }
};

function getTodayIsoTehran(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export default function AdminBookingsTab({ role, doctorId, onOpenPatient }: AdminBookingsTabProps) {
  const { data: clinicData } = useClinic();
  const canWriteBookings = role === "admin" || role === "receptionist";

  const [viewMode, setViewMode] = useState<"list" | "schedule">("list");
  const [scheduleDateIso, setScheduleDateIso] = useState<string>(() => getTodayIsoTehran());

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [doctorFilter, setDoctorFilter] = useState<string>("all");
  const [serviceFilter, setServiceFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const [result, setResult] = useState<PaginatedBookings>({
    items: [],
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create Booking Modal
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [newServiceId, setNewServiceId] = useState<string>(clinicData?.services[0]?.id || "");
  const [newDoctorId, setNewDoctorId] = useState<string>(clinicData?.doctors[0]?.id || "");
  const [newDateIso, setNewDateIso] = useState<string>(() => getTodayIsoTehran());
  const [newTimeSlot, setNewTimeSlot] = useState<string>("10:00");
  const [newFullName, setNewFullName] = useState<string>("");
  const [newPhone, setNewPhone] = useState<string>("");
  const [newNationalId, setNewNationalId] = useState<string>("");
  const [newEmail, setNewEmail] = useState<string>("");
  const [newNotes, setNewNotes] = useState<string>("");
  const [creating, setCreating] = useState<boolean>(false);

  // Edit / Reschedule Modal
  const [editTarget, setEditTarget] = useState<BookingItem | null>(null);
  const [editDateIso, setEditDateIso] = useState<string>("");
  const [editTimeSlot, setEditTimeSlot] = useState<string>("");
  const [editStatus, setEditStatus] = useState<BookingStatus>("pending");
  const [editAdminNote, setEditAdminNote] = useState<string>("");
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // Notify Modal
  const [notifyTarget, setNotifyTarget] = useState<BookingItem | null>(null);
  const [notifyChannel, setNotifyChannel] = useState<"sms" | "email" | "both">("sms");
  const [notifyTemplate, setNotifyTemplate] = useState<
    "bookingConfirmed" | "bookingReminder" | "bookingCancelled" | "custom"
  >("bookingConfirmed");
  const [notifyCustomText, setNotifyCustomText] = useState<string>("");
  const [sendingNotify, setSendingNotify] = useState<boolean>(false);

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

  useEffect(() => {
    if (!newServiceId && clinicData?.services[0]?.id) {
      setNewServiceId(clinicData.services[0].id);
    }
    if (!newDoctorId && clinicData?.doctors[0]?.id) {
      setNewDoctorId(clinicData.doctors[0].id);
    }
  }, [clinicData?.services, clinicData?.doctors, newServiceId, newDoctorId]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (viewMode === "schedule") {
        qs.set("dateFrom", scheduleDateIso);
        qs.set("dateTo", scheduleDateIso);
        qs.set("limit", "100");
        qs.set("page", "1");
      } else {
        qs.set("page", String(page));
        qs.set("limit", "15");
        if (statusFilter !== "all") qs.set("status", statusFilter);
        if (doctorFilter !== "all") qs.set("doctorId", doctorFilter);
        if (serviceFilter !== "all") qs.set("serviceId", serviceFilter);
        if (dateFrom) qs.set("dateFrom", dateFrom);
        if (dateTo) qs.set("dateTo", dateTo);
        if (search.trim()) qs.set("search", search.trim());
      }
      const data = await apiGet<PaginatedBookings>(`/api/admin/bookings?${qs.toString()}`);
      setResult(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت فهرست نوبت‌ها.");
    } finally {
      setLoading(false);
    }
  }, [viewMode, scheduleDateIso, page, statusFilter, doctorFilter, serviceFilter, dateFrom, dateTo, search]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleQuickStatus = async (booking: BookingItem, nextStatus: BookingStatus) => {
    setBusyId(booking.id);
    try {
      const updated = await apiPut<BookingItem>(`/api/admin/bookings/${booking.id}`, {
        status: nextStatus
      });
      setResult((prev) => ({
        ...prev,
        items: prev.items.map((b) => (b.id === updated.id ? updated : b))
      }));
      toast.success("وضعیت نوبت به‌روزرسانی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت نوبت.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    const parsed = bookingAdminCreateSchema.safeParse({
      serviceId: newServiceId,
      doctorId: newDoctorId,
      dateIso: newDateIso,
      timeSlot: newTimeSlot,
      fullName: newFullName,
      phone: normalizeIranianPhone(newPhone),
      nationalId: newNationalId.trim() || undefined,
      email: newEmail.trim() || undefined,
      isFirstVisit: false,
      notes: newNotes.trim() || undefined,
      status: "approved"
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "اطلاعات نوبت معتبر نیست.");
      return;
    }

    setCreating(true);
    try {
      await apiPost<BookingItem>("/api/admin/bookings", parsed.data);
      toast.success("نوبت جدید با موفقیت ثبت شد.");
      setCreateOpen(false);
      setNewFullName("");
      setNewPhone("");
      setNewNationalId("");
      setNewEmail("");
      setNewNotes("");
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت نوبت.");
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (bk: BookingItem) => {
    setEditTarget(bk);
    setEditDateIso(bk.dateIso);
    setEditTimeSlot(bk.timeSlot);
    setEditStatus(bk.status);
    setEditAdminNote(bk.adminNote || "");
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget || savingEdit) return;
    const parsed = bookingAdminUpdateSchema.safeParse({
      dateIso: editDateIso,
      timeSlot: editTimeSlot,
      status: editStatus,
      adminNote: editAdminNote.trim()
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "فرمت تاریخ یا ساعت صحیح نیست.");
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await apiPut<BookingItem>(`/api/admin/bookings/${editTarget.id}`, parsed.data);
      setResult((prev) => ({
        ...prev,
        items: prev.items.map((b) => (b.id === updated.id ? updated : b))
      }));
      setEditTarget(null);
      toast.success("تغییرات نوبت ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره نوبت.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConvertToPatient = async (bk: BookingItem) => {
    setBusyId(bk.id);
    try {
      const res = await apiPost<{ patient: { id: string; fullName: string } }>(
        `/api/admin/bookings/${bk.id}/convert-to-patient`
      );
      setResult((prev) => ({
        ...prev,
        items: prev.items.map((b) => (b.id === bk.id ? { ...b, patientId: res.patient.id } : b))
      }));
      toast.success(`پرونده بیمار «${res.patient.fullName}» متصل شد.`);
      onOpenPatient(res.patient.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تبدیل نوبت به پرونده.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSendNotification = async (e: FormEvent) => {
    e.preventDefault();
    if (!notifyTarget || sendingNotify) return;
    setSendingNotify(true);
    try {
      await apiPost(`/api/admin/bookings/${notifyTarget.id}/notify`, {
        channel: notifyChannel,
        templateKey: notifyTemplate,
        customMessage: notifyTemplate === "custom" ? notifyCustomText : undefined
      });
      toast.success("اعلان نوبت ارسال شد.");
      setNotifyTarget(null);
      setNotifyCustomText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال پیام.");
    } finally {
      setSendingNotify(false);
    }
  };

  const handleDeleteBooking = async (id: string) => {
    setBusyId(id);
    try {
      await apiDelete(`/api/admin/bookings/${id}`);
      setResult((prev) => ({
        ...prev,
        items: prev.items.filter((b) => b.id !== id),
        total: Math.max(0, prev.total - 1)
      }));
      setConfirmDeleteId(null);
      toast.success("نوبت حذف شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف نوبت.");
    } finally {
      setBusyId(null);
    }
  };

  const scheduleBookings = useMemo(
    () =>
      [...result.items]
        .filter((b) => b.status !== "cancelled")
        .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)),
    [result.items]
  );

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">مدیریت نوبت‌ها و برنامه روزانه</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            بررسی، تایید، تغییر زمان، تبدیل به پرونده بیمار و ارسال پیامک یادآوری
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-1">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === "list"
                  ? "bg-teal-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>فهرست نوبت‌ها</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("schedule")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === "schedule"
                  ? "bg-teal-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تقویم روزانه</span>
            </button>
          </div>

          {canWriteBookings ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>ثبت نوبت جدید</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Filters or Schedule Date */}
      {viewMode === "schedule" ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">انتخاب روز کاری:</span>
            <div className="w-56">
              <JalaliDateInput value={scheduleDateIso} onChange={setScheduleDateIso} />
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            تعداد نوبت‌های فعال این روز: <span className="font-bold text-slate-900 dark:text-white">{toPersianDigits(scheduleBookings.length)}</span>
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute right-3 top-3" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="جستجو نام، موبایل یا کد رهگیری..."
              className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-white"
          >
            <option value="all">همه وضعیت‌ها</option>
            <option value="pending">در انتظار تایید</option>
            <option value="approved">تایید‌شده</option>
            <option value="completed">انجام‌شده</option>
            <option value="cancelled">لغو‌شده</option>
            <option value="no_show">عدم حضور</option>
          </select>

          {!doctorId ? (
            <select
              value={doctorFilter}
              onChange={(e) => {
                setDoctorFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-white"
            >
              <option value="all">همه پزشکان</option>
              {(clinicData?.doctors ?? []).map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.fullName}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={serviceFilter}
              onChange={(e) => {
                setServiceFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-white"
            >
              <option value="all">همه خدمات</option>
              {(clinicData?.services ?? []).map((srv) => (
                <option key={srv.id} value={srv.id}>
                  {srv.title}
                </option>
              ))}
            </select>
          )}

          <JalaliDateInput
            value={dateFrom}
            onChange={(d) => {
              setDateFrom(d);
              setPage(1);
            }}
            placeholder="از تاریخ"
            allowClear
          />

          <JalaliDateInput
            value={dateTo}
            onChange={(d) => {
              setDateTo(d);
              setPage(1);
            }}
            placeholder="تا تاریخ"
            allowClear
          />
        </div>
      )}

      {/* Bookings Content */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" aria-hidden="true" />
          <span className="text-sm">در حال دریافت نوبت‌ها...</span>
        </div>
      ) : (viewMode === "schedule" ? scheduleBookings : result.items).length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          نوبتی با فیلترهای انتخاب‌شده یافت نشد.
        </div>
      ) : (
        <div className="space-y-3">
          {(viewMode === "schedule" ? scheduleBookings : result.items).map((bk) => {
            const st = STATUS_META[bk.status];
            const isBusy = busyId === bk.id;
            return (
              <div
                key={bk.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{bk.fullName}</h3>
                      <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${st.className}`}>
                        {st.label}
                      </span>
                      <span dir="ltr" className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {bk.trackingCode}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                      موبایل: {toPersianDigits(bk.phone)} · خدمت: {serviceMap.get(bk.serviceId) || "—"} · پزشک:{" "}
                      {doctorMap.get(bk.doctorId) || "—"}
                    </p>
                  </div>

                  <div className="text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums shrink-0">
                    {formatIsoDateToJalali(bk.dateIso)} — {formatTimeSlotLabel(bk.timeSlot)}
                  </div>
                </div>

                {bk.notes || bk.adminNote ? (
                  <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 rounded-xl px-3.5 py-2.5 space-y-1">
                    {bk.notes ? <p>توضیحات بیمار: {bk.notes}</p> : null}
                    {bk.adminNote ? <p className="text-teal-700 dark:text-teal-400">یادداشت کلینیک: {bk.adminNote}</p> : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {bk.status === "pending" ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleQuickStatus(bk, "approved")}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تایید نوبت</span>
                    </button>
                  ) : null}

                  {bk.status === "approved" ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleQuickStatus(bk, "completed")}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                    >
                      ثبت انجام درمان
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openEditModal(bk)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ویرایش / تغییر زمان</span>
                  </button>

                  {canWriteBookings ? (
                    bk.patientId ? (
                      <button
                        type="button"
                        onClick={() => onOpenPatient(bk.patientId!)}
                        className="px-3 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                      >
                        مشاهده پرونده بیمار
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConvertToPatient(bk)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>تشکیل پرونده بیمار</span>
                      </button>
                    )
                  ) : null}

                  {canWriteBookings ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setNotifyTarget(bk);
                        setNotifyChannel(bk.email ? "both" : "sms");
                        setNotifyTemplate("bookingConfirmed");
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1"
                    >
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>ارسال پیامک / ایمیل</span>
                    </button>
                  ) : null}

                  {canWriteBookings ? (
                    confirmDeleteId === bk.id ? (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs">
                        <span className="text-rose-700 dark:text-rose-300">حذف شود؟</span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteBooking(bk.id)}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold"
                        >
                          بله
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 text-slate-600 dark:text-slate-300"
                        >
                          خیر
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(bk.id)}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>حذف</span>
                      </button>
                    )
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {viewMode === "list" && result.totalPages > 1 ? (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="tabular-nums">
            صفحه {toPersianDigits(result.page)} از {toPersianDigits(result.totalPages)} (مجموع{" "}
            {toPersianDigits(result.total)} نوبت)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
            >
              قبلی
            </button>
            <button
              type="button"
              disabled={page >= result.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
            >
              بعدی
            </button>
          </div>
        </div>
      ) : null}

      {/* Create Booking Modal */}
      {createOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateBooking(e)}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">ثبت نوبت حضوری / تلفنی</h3>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="بستن">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">خدمت</label>
                <select
                  value={newServiceId}
                  onChange={(e) => setNewServiceId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm"
                >
                  {(clinicData?.services ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">پزشک</label>
                <select
                  value={newDoctorId}
                  onChange={(e) => setNewDoctorId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm"
                >
                  {(clinicData?.doctors ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">تاریخ شمسی</label>
                <JalaliDateInput value={newDateIso} onChange={setNewDateIso} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">ساعت (HH:mm)</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={newTimeSlot}
                  onChange={(e) => setNewTimeSlot(e.target.value)}
                  placeholder="10:30"
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">نام بیمار *</label>
                <input
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">موبایل *</label>
                <input
                  type="tel"
                  dir="ltr"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">کد ملی (اختیاری)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={newNationalId}
                  onChange={(e) => setNewNationalId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">ایمیل (اختیاری)</label>
                <input
                  type="email"
                  dir="ltr"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">یادداشت</label>
              <textarea
                rows={2}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>ثبت نوبت</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Edit Booking Modal */}
      {editTarget ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                ویرایش نوبت — {editTarget.fullName}
              </h3>
              <button type="button" onClick={() => setEditTarget(null)} aria-label="بستن">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">تاریخ شمسی</label>
                <JalaliDateInput value={editDateIso} onChange={setEditDateIso} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">ساعت (HH:mm)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editTimeSlot}
                  onChange={(e) => setEditTimeSlot(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">وضعیت نوبت</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as BookingStatus)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="pending">در انتظار تایید</option>
                  <option value="approved">تایید‌شده</option>
                  <option value="completed">انجام‌شده</option>
                  <option value="cancelled">لغو‌شده</option>
                  <option value="no_show">عدم حضور</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">یادداشت پذیرش / پزشک</label>
                <textarea
                  rows={2}
                  value={editAdminNote}
                  onChange={(e) => setEditAdminNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>ذخیره تغییرات</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Notify Modal */}
      {notifyTarget ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSendNotification(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                ارسال اعلان به {notifyTarget.fullName}
              </h3>
              <button type="button" onClick={() => setNotifyTarget(null)} aria-label="بستن">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">کانال ارسال</label>
                <select
                  value={notifyChannel}
                  onChange={(e) => setNotifyChannel(e.target.value as "sms" | "email" | "both")}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="sms">پیامک ({toPersianDigits(notifyTarget.phone)})</option>
                  {notifyTarget.email ? <option value="email">ایمیل ({notifyTarget.email})</option> : null}
                  {notifyTarget.email ? <option value="both">پیامک و ایمیل هم‌زمان</option> : null}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">قالب پیام</label>
                <select
                  value={notifyTemplate}
                  onChange={(e) =>
                    setNotifyTemplate(
                      e.target.value as "bookingConfirmed" | "bookingReminder" | "bookingCancelled" | "custom"
                    )
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="bookingConfirmed">تایید نوبت</option>
                  <option value="bookingReminder">یادآوری نوبت</option>
                  <option value="bookingCancelled">اطلاع‌رسانی لغو نوبت</option>
                  <option value="custom">متن دلخواه</option>
                </select>
              </div>
              {notifyTemplate === "custom" ? (
                <div>
                  <label className="block text-xs font-medium mb-1">متن پیام</label>
                  <textarea
                    rows={3}
                    required
                    value={notifyCustomText}
                    onChange={(e) => setNotifyCustomText(e.target.value)}
                    placeholder="می‌توانید از متغیرهای {name}، {date}، {time}، {code} استفاده کنید..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
              ) : null}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNotifyTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={sendingNotify}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {sendingNotify ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>ارسال</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
