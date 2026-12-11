import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { CalendarOff, Edit3, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { useClinic } from "../../context/ClinicContext";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { toPersianDigits } from "../../lib/format";
import { formatIsoDateToJalali, JALALI_WEEKDAYS } from "../../lib/jalali";
import { CLINIC_IMAGES } from "../../lib/images";
import { toast } from "../../lib/toast";
import { uploadAdminImage } from "../../lib/uploadImage";
import { doctorUpsertSchema, scheduleSettingsSchema } from "../../schemas";
import type { DoctorItem, ScheduleSettings, ServiceItem, WeeklyScheduleDay } from "../../types";
import SmartImage from "../common/SmartImage";
import JalaliDateInput from "./JalaliDateInput";

function buildDefaultSchedule(): WeeklyScheduleDay[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    enabled: dayOfWeek < 5,
    startTime: "09:00",
    endTime: "20:00",
    breakStart: "13:30",
    breakEnd: "14:30",
    slotDurationMinutes: 30
  }));
}

export default function AdminDoctorsTab() {
  const { refresh } = useClinic();
  const [doctors, setDoctors] = useState<DoctorItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [scheduleSettings, setScheduleSettings] = useState<ScheduleSettings>({
    closedDatesIso: [],
    bookingWindowDays: 45,
    minNoticeHours: 2,
    defaultSlotDurationMinutes: 30
  });
  const [newHolidayIso, setNewHolidayIso] = useState<string>("");
  const [savingSchedule, setSavingSchedule] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Doctor modal
  const [editingId, setEditingId] = useState<string | null | "new">(null);
  const [slug, setSlug] = useState<string>("");
  const [fullName, setFullName] = useState<string>("");
  const [specialty, setSpecialty] = useState<string>("");
  const [medicalCouncilNumber, setMedicalCouncilNumber] = useState<string>("");
  const [education, setEducation] = useState<string>("");
  const [experienceYears, setExperienceYears] = useState<string>("5");
  const [bio, setBio] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string>(CLINIC_IMAGES.doctorPortrait);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyScheduleDay[]>(buildDefaultSchedule());
  const [daysOff, setDaysOff] = useState<string[]>([]);
  const [newDayOffIso, setNewDayOffIso] = useState<string>("");
  const [active, setActive] = useState<boolean>(true);
  const [uploading, setUploading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [docs, srvs, sched] = await Promise.all([
        apiGet<DoctorItem[]>("/api/admin/content/doctors"),
        apiGet<ServiceItem[]>("/api/admin/content/services"),
        apiGet<ScheduleSettings>("/api/admin/content/schedule")
      ]);
      setDoctors(docs);
      setServices(srvs);
      setScheduleSettings(sched);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت اطلاعات پزشکان.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openNew = () => {
    setEditingId("new");
    setSlug("");
    setFullName("");
    setSpecialty("");
    setMedicalCouncilNumber("");
    setEducation("");
    setExperienceYears("5");
    setBio("");
    setAvatarUrl(CLINIC_IMAGES.doctorPortrait);
    setServiceIds(services.map((s) => s.id));
    setWeeklySchedule(buildDefaultSchedule());
    setDaysOff([]);
    setActive(true);
  };

  const openEdit = (doc: DoctorItem) => {
    setEditingId(doc.id);
    setSlug(doc.slug);
    setFullName(doc.fullName);
    setSpecialty(doc.specialty);
    setMedicalCouncilNumber(doc.medicalCouncilNumber);
    setEducation(doc.education);
    setExperienceYears(String(doc.experienceYears));
    setBio(doc.bio);
    setAvatarUrl(doc.avatarUrl);
    setServiceIds(doc.serviceIds);
    const defaults = buildDefaultSchedule();
    const mergedSchedule = defaults.map((def) => {
      const existing = (doc.weeklySchedule || []).find((d) => d.dayOfWeek === def.dayOfWeek);
      return existing ? { ...def, ...existing } : def;
    });
    setWeeklySchedule(mergedSchedule);
    setDaysOff(doc.daysOff || []);
    setActive(doc.active);
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadAdminImage(file);
      setAvatarUrl(url);
      toast.success("تصویر پزشک بارگذاری شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در آپلود تصویر.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveDoctor = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const rawSlug = slug.trim().toLowerCase();
    const finalSlug = /^[a-z0-9-]+$/.test(rawSlug) ? rawSlug : `dr-${Date.now().toString(36)}`;

    const parsed = doctorUpsertSchema.safeParse({
      slug: finalSlug,
      fullName: fullName.trim(),
      specialty: specialty.trim(),
      medicalCouncilNumber: medicalCouncilNumber.trim(),
      bio: bio.trim(),
      education: education.trim(),
      experienceYears: Number(experienceYears || 0),
      avatarUrl: avatarUrl.trim(),
      serviceIds,
      weeklySchedule: weeklySchedule.map((d) => ({
        ...d,
        breakStart: d.breakStart?.trim() || undefined,
        breakEnd: d.breakEnd?.trim() || undefined
      })),
      daysOff,
      active
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "اطلاعات پزشک یا برنامه هفتگی نامعتبر است.");
      return;
    }

    setSaving(true);
    try {
      if (editingId === "new") {
        await apiPost("/api/admin/content/doctors", parsed.data);
        toast.success("پزشک جدید اضافه شد.");
      } else if (editingId) {
        await apiPut(`/api/admin/content/doctors/${editingId}`, parsed.data);
        toast.success("اطلاعات پزشک به‌روزرسانی شد.");
      }
      setEditingId(null);
      await Promise.all([loadAll(), refresh()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره پزشک.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDoctor = async (id: string) => {
    try {
      await apiDelete(`/api/admin/content/doctors/${id}`);
      setConfirmDeleteId(null);
      toast.success("پزشک حذف شد.");
      await Promise.all([loadAll(), refresh()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف پزشک.");
    }
  };

  const handleSaveScheduleSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSchedule) return;
    const parsed = scheduleSettingsSchema.safeParse(scheduleSettings);
    if (!parsed.success) {
      toast.error("تنظیمات تقویم کلینیک معتبر نیست.");
      return;
    }
    setSavingSchedule(true);
    try {
      await apiPut("/api/admin/content/schedule", parsed.data);
      toast.success("تنظیمات روزهای تعطیل و بازه نوبت‌دهی ذخیره شد.");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره تنظیمات تقویم.");
    } finally {
      setSavingSchedule(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            مدیریت پزشکان، شیفت‌ها و تعطیلات
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            تنظیم تخصص‌ها، برنامه هفتگی هر پزشک، روزهای مرخصی و تعطیلات عمومی کلینیک
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>افزودن پزشک جدید</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm">در حال دریافت اطلاعات پزشکان...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {doctors.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 space-y-4"
            >
              <div className="flex items-start gap-4">
                <div className="h-16 w-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 shrink-0">
                  <SmartImage
                    src={doc.avatarUrl}
                    alt={doc.fullName}
                    fallbackTitle={doc.fullName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {doc.fullName}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        doc.active
                          ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {doc.active ? "فعال" : "غیرفعال"}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400">{doc.specialty}</p>
                  {doc.medicalCouncilNumber || doc.experienceYears > 0 ? (
                    <p className="text-xs text-slate-500 tabular-nums">
                      {doc.medicalCouncilNumber ? `نظام پزشکی: ${toPersianDigits(doc.medicalCouncilNumber)}` : ""}
                      {doc.medicalCouncilNumber && doc.experienceYears > 0 ? " · " : ""}
                      {doc.experienceYears > 0 ? `${toPersianDigits(doc.experienceYears)} سال سابقه` : ""}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEdit(doc)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>ویرایش و برنامه کاری</span>
                </button>
                {confirmDeleteId === doc.id ? (
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleDeleteDoctor(doc.id)}
                      className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold"
                    >
                      حذف
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)}>
                      لغو
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(doc.id)}
                    aria-label="حذف پزشک"
                    className="h-8 w-8 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Clinic-wide Schedule & Holidays */}
      <form
        onSubmit={(e) => void handleSaveScheduleSettings(e)}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-5"
      >
        <div className="flex items-center gap-2">
          <CalendarOff className="h-5 w-5 text-teal-600" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            تقویم تعطیلات عمومی و بازه نوبت‌دهی آنلاین
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">حداکثر روز مجاز رزرو پیش‌رو</label>
            <input
              type="number"
              min={1}
              max={180}
              value={scheduleSettings.bookingWindowDays}
              onChange={(e) =>
                setScheduleSettings((prev) => ({
                  ...prev,
                  bookingWindowDays: Number(e.target.value || 45)
                }))
              }
              className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">حداقل فاصله زمانی پیش از نوبت (ساعت)</label>
            <input
              type="number"
              min={0}
              max={72}
              value={scheduleSettings.minNoticeHours}
              onChange={(e) =>
                setScheduleSettings((prev) => ({
                  ...prev,
                  minNoticeHours: Number(e.target.value || 0)
                }))
              }
              className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">بازه پیش‌فرض هر نوبت (دقیقه)</label>
            <input
              type="number"
              min={15}
              max={120}
              value={scheduleSettings.defaultSlotDurationMinutes}
              onChange={(e) =>
                setScheduleSettings((prev) => ({
                  ...prev,
                  defaultSlotDurationMinutes: Number(e.target.value || 30)
                }))
              }
              className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            روزهای تعطیل رسمی کلینیک (عدم پذیرش آنلاین):
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <JalaliDateInput value={newHolidayIso} onChange={setNewHolidayIso} placeholder="انتخاب روز تعطیل" />
            </div>
            <button
              type="button"
              onClick={() => {
                if (newHolidayIso && !scheduleSettings.closedDatesIso.includes(newHolidayIso)) {
                  setScheduleSettings((prev) => ({
                    ...prev,
                    closedDatesIso: [...prev.closedDatesIso, newHolidayIso].sort()
                  }));
                  setNewHolidayIso("");
                }
              }}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              افزودن تعطیلی
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {scheduleSettings.closedDatesIso.map((d) => (
              <span
                key={d}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs tabular-nums"
              >
                <span>{formatIsoDateToJalali(d)}</span>
                <button
                  type="button"
                  onClick={() =>
                    setScheduleSettings((prev) => ({
                      ...prev,
                      closedDatesIso: prev.closedDatesIso.filter((x) => x !== d)
                    }))
                  }
                  aria-label="حذف تاریخ"
                >
                  <X className="h-3.5 w-3.5 text-rose-500" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={savingSchedule}
          className="px-5 py-2.5 rounded-xl bg-teal-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
        >
          {savingSchedule ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span>ذخیره تنظیمات تقویم کلینیک</span>
        </button>
      </form>

      {/* Doctor Editor Modal */}
      {editingId ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveDoctor(e)}
            className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingId === "new" ? "افزودن پزشک جدید" : "ویرایش پزشک و برنامه کاری"}
              </h3>
              <button type="button" onClick={() => setEditingId(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">نام و عنوان کامل *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">شناسه URL (اختیاری - انگلیسی)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="dr-sample"
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">تخصص *</label>
                <input
                  type="text"
                  required
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium mb-1">کد نظام پزشکی</label>
                  <input
                    type="text"
                    value={medicalCouncilNumber}
                    onChange={(e) => setMedicalCouncilNumber(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">سابقه (سال)</label>
                  <input
                    type="number"
                    min={0}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">تحصیلات و مدارک علمی</label>
              <input
                type="text"
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-9">
                <label className="block text-xs font-medium mb-1">تصویر پروفایل پزشک</label>
                <input
                  type="text"
                  dir="ltr"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-left"
                />
              </div>
              <label className="sm:col-span-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                <span>آپلود تصویر</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleAvatarUpload(e)}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">بیوگرافی حرفه‌ای</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            {/* Services linked */}
            <div className="space-y-2">
              <span className="text-xs font-semibold block">خدمات قابل ارائه توسط این پزشک:</span>
              <div className="flex flex-wrap gap-2">
                {services.map((srv) => {
                  const checked = serviceIds.includes(srv.id);
                  return (
                    <label
                      key={srv.id}
                      className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer inline-flex items-center gap-1.5 ${
                        checked
                          ? "border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300"
                          : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setServiceIds((prev) =>
                            prev.includes(srv.id) ? prev.filter((id) => id !== srv.id) : [...prev, srv.id]
                          )
                        }
                      />
                      <span>{srv.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Weekly schedule */}
            <div className="space-y-2">
              <span className="text-xs font-semibold block">برنامه حضور هفتگی:</span>
              <div className="space-y-2">
                {weeklySchedule.map((day, idx) => (
                  <div
                    key={day.dayOfWeek}
                    className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-xs"
                  >
                    <label className="col-span-3 inline-flex items-center gap-1.5 font-semibold">
                      <input
                        type="checkbox"
                        checked={day.enabled}
                        onChange={(e) =>
                          setWeeklySchedule((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, enabled: e.target.checked } : d))
                          )
                        }
                      />
                      <span>{JALALI_WEEKDAYS[day.dayOfWeek]}</span>
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={!day.enabled}
                      value={day.startTime}
                      onChange={(e) =>
                        setWeeklySchedule((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, startTime: e.target.value } : d))
                        )
                      }
                      placeholder="09:00"
                      className="col-span-3 h-8 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-center disabled:opacity-40"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      disabled={!day.enabled}
                      value={day.endTime}
                      onChange={(e) =>
                        setWeeklySchedule((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, endTime: e.target.value } : d))
                        )
                      }
                      placeholder="20:00"
                      className="col-span-3 h-8 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-center disabled:opacity-40"
                    />
                    <input
                      type="number"
                      min={15}
                      max={120}
                      disabled={!day.enabled}
                      value={day.slotDurationMinutes}
                      onChange={(e) =>
                        setWeeklySchedule((prev) =>
                          prev.map((d, i) =>
                            i === idx ? { ...d, slotDurationMinutes: Number(e.target.value || 30) } : d
                          )
                        )
                      }
                      className="col-span-3 h-8 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 text-center disabled:opacity-40"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Days off */}
            <div className="space-y-2">
              <span className="text-xs font-semibold block">روزهای مرخصی پزشک:</span>
              <div className="flex items-center gap-2">
                <div className="w-48">
                  <JalaliDateInput value={newDayOffIso} onChange={setNewDayOffIso} placeholder="انتخاب تاریخ" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (newDayOffIso && !daysOff.includes(newDayOffIso)) {
                      setDaysOff((prev) => [...prev, newDayOffIso].sort());
                      setNewDayOffIso("");
                    }
                  }}
                  className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  افزودن
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {daysOff.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs"
                  >
                    <span>{formatIsoDateToJalali(d)}</span>
                    <button
                      type="button"
                      onClick={() => setDaysOff((prev) => prev.filter((x) => x !== d))}
                    >
                      <X className="h-3 w-3 text-rose-500" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span>پزشک فعال و قابل انتخاب در رزرو آنلاین باشد</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>ذخیره پزشک</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
