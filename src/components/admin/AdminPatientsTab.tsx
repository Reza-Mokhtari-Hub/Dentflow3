import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileImage,
  Loader2,
  MessageSquare,
  Pill,
  Plus,
  Search,
  Send,
  Stethoscope,
  Trash2,
  Upload,
  UserPlus,
  X
} from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../../lib/api";
import { formatTimeSlotLabel, formatToman, normalizeIranianPhone, toPersianDigits } from "../../lib/format";
import { formatIsoDateTimeToJalali, formatIsoDateToJalali } from "../../lib/jalali";
import { toast } from "../../lib/toast";
import { uploadAdminImage } from "../../lib/uploadImage";
import {
  clinicalVisitNoteSchema,
  patientCreateSchema,
  patientDocumentCreateSchema,
  prescriptionCreateSchema,
  treatmentItemSchema
} from "../../schemas";
import type {
  BookingItem,
  DentalChartMap,
  InvoiceItem,
  PatientDocument,
  PatientRecord,
  StaffRole,
  ToothStatus,
  ToothSurface,
  TransactionItem,
  TreatmentPriority,
  TreatmentStatus
} from "../../types";
import SmartImage from "../common/SmartImage";
import OdontogramChart, { getFdiToothLabel, TOOTH_STATUS_META } from "../portal/OdontogramChart";
import JalaliDateInput from "./JalaliDateInput";

interface PaginatedPatients {
  items: PatientRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface PatientDetailResponse {
  patient: PatientRecord;
  bookings: BookingItem[];
  transactions: TransactionItem[];
  invoices: InvoiceItem[];
}

interface AdminPatientsTabProps {
  role: StaffRole;
  initialPatientId?: string | null;
  onClearInitialPatient?: () => void;
}

type PatientSubTab = "chart" | "notes" | "documents" | "chat" | "history";

const SURFACES: ToothSurface[] = ["M", "O", "D", "B", "L"];

function getTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export default function AdminPatientsTab({
  role,
  initialPatientId,
  onClearInitialPatient
}: AdminPatientsTabProps) {
  const canEditClinical = role === "admin" || role === "doctor";

  // List state
  const [search, setSearch] = useState<string>("");
  const [genderFilter, setGenderFilter] = useState<string>("all");
  const [sort, setSort] = useState<string>("newest");
  const [page, setPage] = useState<number>(1);
  const [listData, setListData] = useState<PaginatedPatients>({
    items: [],
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1
  });
  const [listLoading, setListLoading] = useState<boolean>(true);

  // Selected patient workspace
  const [detail, setDetail] = useState<PatientDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [subTab, setSubTab] = useState<PatientSubTab>("chart");
  const [confirmDeletePatient, setConfirmDeletePatient] = useState<boolean>(false);

  // Create/Edit Patient Modal
  const [patientModalMode, setPatientModalMode] = useState<"create" | "edit" | null>(null);
  const [formFullName, setFormFullName] = useState<string>("");
  const [formPhone, setFormPhone] = useState<string>("");
  const [formNationalId, setFormNationalId] = useState<string>("");
  const [formEmail, setFormEmail] = useState<string>("");
  const [formAge, setFormAge] = useState<string>("");
  const [formGender, setFormGender] = useState<"female" | "male" | "other">("female");
  const [formBloodType, setFormBloodType] = useState<string>("");
  const [formAllergies, setFormAllergies] = useState<string>("");
  const [formMedications, setFormMedications] = useState<string>("");
  const [formDiseases, setFormDiseases] = useState<string>("");
  const [formSmoking, setFormSmoking] = useState<boolean>(false);
  const [formPregnancy, setFormPregnancy] = useState<boolean>(false);
  const [formMedNotes, setFormMedNotes] = useState<string>("");
  const [savingPatient, setSavingPatient] = useState<boolean>(false);

  // Odontogram Editor State
  const [draftChart, setDraftChart] = useState<DentalChartMap>({});
  const [selectedTooth, setSelectedTooth] = useState<string>("16");
  const [savingChart, setSavingChart] = useState<boolean>(false);

  // Treatment Plan Form
  const [tpTitle, setTpTitle] = useState<string>("");
  const [tpTeeth, setTpTeeth] = useState<string>("");
  const [tpPrice, setTpPrice] = useState<string>("");
  const [tpPriority, setTpPriority] = useState<TreatmentPriority>("medium");
  const [addingTp, setAddingTp] = useState<boolean>(false);

  // Visit Note Form
  const [vnDateIso, setVnDateIso] = useState<string>(() => getTodayIso());
  const [vnDoctorName, setVnDoctorName] = useState<string>("");
  const [vnTeeth, setVnTeeth] = useState<string>("");
  const [vnSummary, setVnSummary] = useState<string>("");
  const [addingVn, setAddingVn] = useState<boolean>(false);

  // Prescription Form
  const [rxDateIso, setRxDateIso] = useState<string>(() => getTodayIso());
  const [rxDoctorName, setRxDoctorName] = useState<string>("");
  const [rxDiagnosis, setRxDiagnosis] = useState<string>("");
  const [rxDrugs, setRxDrugs] = useState<
    Array<{ name: string; dose: string; duration: string; instructions: string }>
  >([{ name: "", dose: "", duration: "", instructions: "" }]);
  const [addingRx, setAddingRx] = useState<boolean>(false);

  // Document Form
  const [docTitle, setDocTitle] = useState<string>("");
  const [docCategory, setDocCategory] = useState<PatientDocument["category"]>("xray");
  const [docUrl, setDocUrl] = useState<string>("");
  const [uploadingDoc, setUploadingDoc] = useState<boolean>(false);
  const [addingDoc, setAddingDoc] = useState<boolean>(false);
  const [previewDoc, setPreviewDoc] = useState<PatientDocument | null>(null);

  // Chat State
  const [chatText, setChatText] = useState<string>("");
  const [sendingChat, setSendingChat] = useState<boolean>(false);

  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "15",
        sort
      });
      if (genderFilter !== "all") qs.set("gender", genderFilter);
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiGet<PaginatedPatients>(`/api/admin/patients?${qs.toString()}`);
      setListData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت فهرست بیماران.");
    } finally {
      setListLoading(false);
    }
  }, [page, sort, genderFilter, search]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openPatientDetail = useCallback(async (patientId: string) => {
    setDetailLoading(true);
    setConfirmDeletePatient(false);
    try {
      const res = await apiGet<PatientDetailResponse>(`/api/admin/patients/${patientId}`);
      setDetail(res);
      setDraftChart(res.patient.dentalChart || {});
      const firstKey = Object.keys(res.patient.dentalChart || {})[0] || "16";
      setSelectedTooth(firstKey);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت پرونده بیمار.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialPatientId) {
      void openPatientDetail(initialPatientId);
      onClearInitialPatient?.();
    }
  }, [initialPatientId, openPatientDetail, onClearInitialPatient]);

  const openCreateModal = () => {
    setPatientModalMode("create");
    setFormFullName("");
    setFormPhone("");
    setFormNationalId("");
    setFormEmail("");
    setFormAge("");
    setFormGender("female");
    setFormBloodType("");
    setFormAllergies("");
    setFormMedications("");
    setFormDiseases("");
    setFormSmoking(false);
    setFormPregnancy(false);
    setFormMedNotes("");
  };

  const openEditModal = (p: PatientRecord) => {
    setPatientModalMode("edit");
    setFormFullName(p.fullName);
    setFormPhone(p.phone);
    setFormNationalId(p.nationalId || "");
    setFormEmail(p.email || "");
    setFormAge(p.age ? String(p.age) : "");
    setFormGender(p.gender || "female");
    setFormBloodType(p.bloodType || "");
    setFormAllergies(p.medicalHistory?.allergies || "");
    setFormMedications(p.medicalHistory?.medications || "");
    setFormDiseases((p.medicalHistory?.systemicDiseases || []).join("، "));
    setFormSmoking(Boolean(p.medicalHistory?.smoking));
    setFormPregnancy(Boolean(p.medicalHistory?.pregnancy));
    setFormMedNotes(p.medicalHistory?.notes || "");
  };

  const handleSavePatient = async (e: FormEvent) => {
    e.preventDefault();
    if (savingPatient) return;

    const payloadRaw = {
      fullName: formFullName,
      phone: normalizeIranianPhone(formPhone),
      nationalId: formNationalId.trim() || undefined,
      email: formEmail.trim() || undefined,
      age: formAge.trim() ? Number(formAge) : undefined,
      gender: formGender,
      bloodType: formBloodType.trim() || undefined,
      medicalHistory: {
        allergies: formAllergies.trim(),
        medications: formMedications.trim(),
        systemicDiseases: formDiseases
          .split(/[،,]/)
          .map((x) => x.trim())
          .filter(Boolean),
        smoking: formSmoking,
        pregnancy: formPregnancy,
        notes: formMedNotes.trim() || undefined
      }
    };

    const parsed = patientCreateSchema.safeParse(payloadRaw);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "اطلاعات پرونده معتبر نیست.");
      return;
    }

    setSavingPatient(true);
    try {
      if (patientModalMode === "create") {
        const created = await apiPost<PatientRecord>("/api/admin/patients", parsed.data);
        toast.success("پرونده بیمار با موفقیت ایجاد شد.");
        setPatientModalMode(null);
        await loadList();
        await openPatientDetail(created.id);
      } else if (patientModalMode === "edit" && detail) {
        const updated = await apiPut<PatientRecord>(
          `/api/admin/patients/${detail.patient.id}`,
          parsed.data
        );
        setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
        setPatientModalMode(null);
        toast.success("اطلاعات بیمار به‌روزرسانی شد.");
        await loadList();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره پرونده بیمار.");
    } finally {
      setSavingPatient(false);
    }
  };

  const handleDeletePatient = async () => {
    if (!detail) return;
    try {
      await apiDelete(`/api/admin/patients/${detail.patient.id}`);
      toast.success("پرونده بیمار حذف شد.");
      setDetail(null);
      setConfirmDeletePatient(false);
      await loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف پرونده.");
    }
  };

  // Odontogram handlers
  const activeToothRecord = draftChart[selectedTooth] || { status: "healthy" as ToothStatus };

  const setToothStatus = (status: ToothStatus) => {
    setDraftChart((prev) => ({
      ...prev,
      [selectedTooth]: {
        ...(prev[selectedTooth] || {}),
        status,
        updatedAt: new Date().toISOString()
      }
    }));
  };

  const toggleToothSurface = (surface: ToothSurface) => {
    setDraftChart((prev) => {
      const curr = prev[selectedTooth] || { status: "decayed" as ToothStatus };
      const currSurfaces = { ...(curr.surfaces || {}) };
      if (currSurfaces[surface]) {
        delete currSurfaces[surface];
      } else {
        currSurfaces[surface] = curr.status === "healthy" ? "decayed" : curr.status;
      }
      return {
        ...prev,
        [selectedTooth]: {
          ...curr,
          surfaces: currSurfaces,
          updatedAt: new Date().toISOString()
        }
      };
    });
  };

  const setToothNote = (note: string) => {
    setDraftChart((prev) => ({
      ...prev,
      [selectedTooth]: {
        ...(prev[selectedTooth] || { status: "healthy" as ToothStatus }),
        note,
        updatedAt: new Date().toISOString()
      }
    }));
  };

  const handleSaveOdontogram = async () => {
    if (!detail || savingChart) return;
    setSavingChart(true);
    try {
      const updated = await apiPut<PatientRecord>(
        `/api/admin/patients/${detail.patient.id}/odontogram`,
        { dentalChart: draftChart }
      );
      setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
      toast.success("چارت دندانپزشکی بیمار ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره چارت دندان.");
    } finally {
      setSavingChart(false);
    }
  };

  // Treatment plan handlers
  const handleAddTreatment = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || addingTp) return;
    const parsed = treatmentItemSchema.safeParse({
      title: tpTitle,
      toothNumbers: tpTeeth
        .split(/[،,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      price: Number(tpPrice || 0),
      status: "planned",
      priority: tpPriority
    });
    if (!parsed.success) {
      toast.error("عنوان و هزینه طرح درمان را با دقت وارد کنید.");
      return;
    }

    setAddingTp(true);
    try {
      const updated = await apiPost<PatientRecord>(
        `/api/admin/patients/${detail.patient.id}/treatments`,
        parsed.data
      );
      setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
      setTpTitle("");
      setTpTeeth("");
      setTpPrice("");
      toast.success("مرحله به طرح درمان اضافه شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در افزودن طرح درمان.");
    } finally {
      setAddingTp(false);
    }
  };

  const handleUpdateTreatmentStatus = async (treatmentId: string, status: TreatmentStatus) => {
    if (!detail) return;
    try {
      const updated = await apiPut<PatientRecord>(
        `/api/admin/patients/${detail.patient.id}/treatments/${treatmentId}`,
        { status }
      );
      setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
      toast.success("وضعیت طرح درمان به‌روزرسانی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در تغییر وضعیت.");
    }
  };

  const handleDeleteTreatment = async (treatmentId: string) => {
    if (!detail) return;
    try {
      const updated = await apiDelete<PatientRecord>(
        `/api/admin/patients/${detail.patient.id}/treatments/${treatmentId}`
      );
      setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
      toast.success("مورد از طرح درمان حذف شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف مورد.");
    }
  };

  // Visit Note Handler
  const handleAddVisitNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || addingVn) return;
    const parsed = clinicalVisitNoteSchema.safeParse({
      dateIso: vnDateIso,
      doctorName: vnDoctorName,
      summary: vnSummary,
      toothNumbers: vnTeeth
        .split(/[،,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    });
    if (!parsed.success) {
      toast.error("لطفاً تاریخ، نام پزشک و خلاصه ویزیت را وارد کنید.");
      return;
    }
    setAddingVn(true);
    try {
      const updated = await apiPost<PatientRecord>(
        `/api/admin/patients/${detail.patient.id}/visit-notes`,
        parsed.data
      );
      setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
      setVnSummary("");
      setVnTeeth("");
      toast.success("گزارش ویزیت ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت گزارش ویزیت.");
    } finally {
      setAddingVn(false);
    }
  };

  // Prescription Handler
  const handleAddPrescription = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || addingRx) return;
    const validDrugs = rxDrugs.filter((d) => d.name.trim() && d.dose.trim() && d.duration.trim());
    const parsed = prescriptionCreateSchema.safeParse({
      dateIso: rxDateIso,
      doctorName: rxDoctorName,
      diagnosis: rxDiagnosis,
      drugs: validDrugs
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "لطفاً مشخصات نسخه و حداقل یک دارو را کامل کنید.");
      return;
    }
    setAddingRx(true);
    try {
      const updated = await apiPost<PatientRecord>(
        `/api/admin/patients/${detail.patient.id}/prescriptions`,
        parsed.data
      );
      setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
      setRxDiagnosis("");
      setRxDrugs([{ name: "", dose: "", duration: "", instructions: "" }]);
      toast.success("نسخه دارویی ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت نسخه.");
    } finally {
      setAddingRx(false);
    }
  };

  // Document Upload & Add
  const handleDocFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const url = await uploadAdminImage(file);
      setDocUrl(url);
      if (!docTitle.trim()) {
        setDocTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
      toast.success("تصویر با موفقیت بارگذاری شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در آپلود تصویر.");
    } finally {
      setUploadingDoc(false);
      e.target.value = "";
    }
  };

  const handleAddDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || addingDoc) return;
    const parsed = patientDocumentCreateSchema.safeParse({
      title: docTitle,
      category: docCategory,
      url: docUrl
    });
    if (!parsed.success) {
      toast.error("عنوان و تصویر مدرک را وارد یا آپلود کنید.");
      return;
    }
    setAddingDoc(true);
    try {
      const updated = await apiPost<PatientRecord>(
        `/api/admin/patients/${detail.patient.id}/documents`,
        parsed.data
      );
      setDetail((prev) => (prev ? { ...prev, patient: updated } : prev));
      setDocTitle("");
      setDocUrl("");
      toast.success("مدرک در پرونده بیمار ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت مدرک.");
    } finally {
      setAddingDoc(false);
    }
  };

  // Chat Handlers
  const handleMarkChatRead = async () => {
    if (!detail) return;
    try {
      await apiPost(`/api/admin/patients/${detail.patient.id}/chat/read`);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              patient: {
                ...prev.patient,
                chat: prev.patient.chat.map((m) => ({ ...m, read: true }))
              }
            }
          : prev
      );
      toast.success("پیام‌ها به‌عنوان خوانده‌شده علامت‌گذاری شدند.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در به‌روزرسانی پیام‌ها.");
    }
  };

  const handleSendClinicChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || sendingChat || !chatText.trim()) return;
    setSendingChat(true);
    try {
      const msg = await apiPost<{
        id: string;
        sender: "clinic";
        text: string;
        createdAt: string;
        read: boolean;
      }>(`/api/admin/patients/${detail.patient.id}/chat`, { text: chatText.trim() });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              patient: {
                ...prev.patient,
                chat: [
                  ...prev.patient.chat.map((m) =>
                    m.sender === "patient" ? { ...m, read: true } : m
                  ),
                  msg
                ]
              }
            }
          : prev
      );
      setChatText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال پیام.");
    } finally {
      setSendingChat(false);
    }
  };

  // Patient Detail Workspace View
  if (detailLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
        <span className="text-sm">در حال بارگذاری پرونده بیمار...</span>
      </div>
    );
  }

  if (detail) {
    const p = detail.patient;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setDetail(null)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            <span>بازگشت به فهرست بیماران</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openEditModal(p)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ویرایش مشخصات و شرح حال</span>
            </button>

            {role === "admin" ? (
              confirmDeletePatient ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs">
                  <span className="text-rose-700 dark:text-rose-300">حذف پرونده؟</span>
                  <button
                    type="button"
                    onClick={() => void handleDeletePatient()}
                    className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold"
                  >
                    تایید
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePatient(false)}
                    className="px-2 py-1 text-slate-600 dark:text-slate-300"
                  >
                    انصراف
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeletePatient(true)}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-400 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>حذف پرونده</span>
                </button>
              )
            ) : null}
          </div>
        </div>

        {/* Patient Summary Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{p.fullName}</h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 tabular-nums mt-1">
                موبایل: {toPersianDigits(p.phone)} · کد ملی:{" "}
                {p.nationalId ? toPersianDigits(p.nationalId) : "ثبت‌نشده"} · جنسیت:{" "}
                {p.gender === "female" ? "خانم" : p.gender === "male" ? "آقا" : "سایر"}
                {p.age ? ` · ${toPersianDigits(p.age)} ساله` : ""}
                {p.bloodType ? ` · گروه خونی ${p.bloodType}` : ""}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3">
              <span className="text-slate-500 dark:text-slate-400 block mb-0.5">حساسیت‌ها:</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {p.medicalHistory?.allergies || "ندارد"}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3">
              <span className="text-slate-500 dark:text-slate-400 block mb-0.5">داروهای مصرفی:</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {p.medicalHistory?.medications || "ندارد"}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3">
              <span className="text-slate-500 dark:text-slate-400 block mb-0.5">بیماری‌های زمینه‌ای:</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {(p.medicalHistory?.systemicDiseases ?? []).length > 0
                  ? p.medicalHistory.systemicDiseases.join("، ")
                  : "ثبت‌نشده"}
              </span>
            </div>
          </div>
        </div>

        {/* Workspace Sub-tabs */}
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-2 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a]">
            {[
              { id: "chart" as const, label: "چارت دندان و طرح درمان" },
              { id: "notes" as const, label: "گزارش ویزیت و نسخه‌ها" },
              { id: "documents" as const, label: "مدارک و رادیوگرافی" },
              { id: "chat" as const, label: "گفتگو با بیمار" },
              { id: "history" as const, label: "نوبت‌ها و فاکتورها" }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  subTab === t.id
                    ? "bg-teal-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* SubTab 1: Editable Odontogram & Treatment Plan */}
        {subTab === "chart" ? (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    ویرایش چارت دندانپزشکی (FDI)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    روی هر دندان کلیک کنید تا وضعیت، سطوح و یادداشت بالینی آن را تنظیم نمایید.
                  </p>
                </div>
                {canEditClinical ? (
                  <button
                    type="button"
                    disabled={savingChart}
                    onClick={() => void handleSaveOdontogram()}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {savingChart ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    <span>ذخیره تغییرات چارت</span>
                  </button>
                ) : null}
              </div>

              <OdontogramChart
                dentalChart={draftChart}
                selectedTooth={selectedTooth}
                onSelectTooth={setSelectedTooth}
                showInspector={!canEditClinical}
              />

              {canEditClinical ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      دندان انتخاب‌شده: {toPersianDigits(selectedTooth)} — {getFdiToothLabel(selectedTooth)}
                    </h4>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      وضعیت دندان:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(TOOTH_STATUS_META) as ToothStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setToothStatus(st)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                            activeToothRecord.status === st
                              ? "border-teal-600 bg-teal-600 text-white"
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {TOOTH_STATUS_META[st].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                      سطوح درگیر (M/O/D/B/L):
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {SURFACES.map((sf) => {
                        const active = Boolean(activeToothRecord.surfaces?.[sf]);
                        return (
                          <button
                            key={sf}
                            type="button"
                            onClick={() => toggleToothSurface(sf)}
                            className={`h-9 w-11 rounded-lg border text-xs font-bold transition-colors ${
                              active
                                ? "bg-sky-600 text-white border-sky-600"
                                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {sf}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      یادداشت بالینی دندان:
                    </label>
                    <input
                      type="text"
                      value={activeToothRecord.note || ""}
                      onChange={(e) => setToothNote(e.target.value)}
                      placeholder="مثلاً: نیاز به روکش سرامیکی پس از عصب‌کشی..."
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            {/* Treatment Plan */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-5">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">طرح درمان بیمار</h3>
              </div>

              {canEditClinical ? (
                <form
                  onSubmit={(e) => void handleAddTreatment(e)}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50/70 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <input
                    type="text"
                    required
                    value={tpTitle}
                    onChange={(e) => setTpTitle(e.target.value)}
                    placeholder="عنوان درمان (مثلاً: ترمیم کامپوزیت دندان ۲۵)"
                    className="sm:col-span-5 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={tpTeeth}
                    onChange={(e) => setTpTeeth(e.target.value)}
                    placeholder="دندان‌ها (25, 26)"
                    className="sm:col-span-2 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm text-left"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={tpPrice}
                    onChange={(e) => setTpPrice(e.target.value)}
                    placeholder="هزینه (تومان)"
                    className="sm:col-span-2 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
                  />
                  <select
                    value={tpPriority}
                    onChange={(e) => setTpPriority(e.target.value as TreatmentPriority)}
                    className="sm:col-span-2 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                  >
                    <option value="high">اولویت بالا</option>
                    <option value="medium">اولویت متوسط</option>
                    <option value="low">اولویت عادی</option>
                  </select>
                  <button
                    type="submit"
                    disabled={addingTp}
                    className="sm:col-span-1 h-10 rounded-lg bg-teal-600 text-white text-xs font-semibold flex items-center justify-center disabled:opacity-50"
                  >
                    {addingTp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  </button>
                </form>
              ) : null}

              <div className="space-y-2.5">
                {p.treatmentPlan.length === 0 ? (
                  <p className="text-sm text-slate-500">موردی ثبت نشده است.</p>
                ) : (
                  p.treatmentPlan.map((tp) => (
                    <div
                      key={tp.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{tp.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          هزینه: {formatToman(tp.price)}
                          {tp.toothNumbers.length > 0
                            ? ` · دندان‌ها: ${tp.toothNumbers.map((t) => toPersianDigits(t)).join("، ")}`
                            : ""}
                        </p>
                      </div>

                      {canEditClinical ? (
                        <div className="flex items-center gap-2">
                          <select
                            value={tp.status}
                            onChange={(e) =>
                              void handleUpdateTreatmentStatus(tp.id, e.target.value as TreatmentStatus)
                            }
                            className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs"
                          >
                            <option value="planned">برنامه‌ریزی‌شده</option>
                            <option value="in_progress">در حال انجام</option>
                            <option value="completed">تکمیل‌شده</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTreatment(tp.id)}
                            aria-label="حذف مورد طرح درمان"
                            className="h-9 w-9 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}

        {/* SubTab 2: Visit Notes & Prescriptions */}
        {subTab === "notes" ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Visit Notes */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Stethoscope className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">گزارش جلسات بالینی</h3>
              </div>

              {canEditClinical ? (
                <form
                  onSubmit={(e) => void handleAddVisitNote(e)}
                  className="space-y-3 bg-slate-50/70 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <JalaliDateInput value={vnDateIso} onChange={setVnDateIso} />
                    <input
                      type="text"
                      required
                      value={vnDoctorName}
                      onChange={(e) => setVnDoctorName(e.target.value)}
                      placeholder="نام پزشک معالج"
                      className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    dir="ltr"
                    value={vnTeeth}
                    onChange={(e) => setVnTeeth(e.target.value)}
                    placeholder="دندان‌ها (اختیاری، مثلاً 36, 37)"
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm text-left"
                  />
                  <textarea
                    rows={2}
                    required
                    value={vnSummary}
                    onChange={(e) => setVnSummary(e.target.value)}
                    placeholder="شرح اقدامات انجام‌شده در این جلسه..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm"
                  />
                  <button
                    type="submit"
                    disabled={addingVn}
                    className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {addingVn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    <span>ثبت گزارش ویزیت</span>
                  </button>
                </form>
              ) : null}

              <div className="space-y-3">
                {p.visitNotes.length === 0 ? (
                  <p className="text-sm text-slate-500">گزارش ویزیتی ثبت نشده است.</p>
                ) : (
                  p.visitNotes.map((vn) => (
                    <div
                      key={vn.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{vn.doctorName}</span>
                        <span className="tabular-nums">{formatIsoDateToJalali(vn.dateIso)}</span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{vn.summary}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Prescriptions */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Pill className="h-5 w-5 text-teal-600" aria-hidden="true" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">ثبت و سوابق نسخه‌ها</h3>
              </div>

              {canEditClinical ? (
                <form
                  onSubmit={(e) => void handleAddPrescription(e)}
                  className="space-y-3 bg-slate-50/70 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <JalaliDateInput value={rxDateIso} onChange={setRxDateIso} />
                    <input
                      type="text"
                      required
                      value={rxDoctorName}
                      onChange={(e) => setRxDoctorName(e.target.value)}
                      placeholder="نام پزشک تجویزکننده"
                      className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={rxDiagnosis}
                    onChange={(e) => setRxDiagnosis(e.target.value)}
                    placeholder="تشخیص / علت تجویز"
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
                  />

                  <div className="space-y-2">
                    {rxDrugs.map((drug, idx) => (
                      <div key={idx} className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          required
                          value={drug.name}
                          onChange={(e) =>
                            setRxDrugs((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, name: e.target.value } : d))
                            )
                          }
                          placeholder="نام دارو"
                          className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                        />
                        <input
                          type="text"
                          required
                          value={drug.dose}
                          onChange={(e) =>
                            setRxDrugs((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, dose: e.target.value } : d))
                            )
                          }
                          placeholder="دوز / نحوه مصرف"
                          className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                        />
                        <input
                          type="text"
                          required
                          value={drug.duration}
                          onChange={(e) =>
                            setRxDrugs((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, duration: e.target.value } : d))
                            )
                          }
                          placeholder="مدت (مثلاً ۷ روز)"
                          className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setRxDrugs((prev) => [
                          ...prev,
                          { name: "", dose: "", duration: "", instructions: "" }
                        ])
                      }
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400"
                    >
                      + افزودن ردیف دارو
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={addingRx}
                    className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {addingRx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    <span>ثبت نسخه</span>
                  </button>
                </form>
              ) : null}

              <div className="space-y-3">
                {p.prescriptions.length === 0 ? (
                  <p className="text-sm text-slate-500">نسخه‌ای ثبت نشده است.</p>
                ) : (
                  p.prescriptions.map((rx) => (
                    <div
                      key={rx.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">{rx.diagnosis}</span>
                        <span className="text-slate-500 tabular-nums">
                          {rx.doctorName} · {formatIsoDateToJalali(rx.dateIso)}
                        </span>
                      </div>
                      {rx.drugs.map((d, idx) => (
                        <p key={idx} className="text-slate-600 dark:text-slate-300">
                          • {d.name} — {toPersianDigits(d.dose)} ({toPersianDigits(d.duration)})
                        </p>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}

        {/* SubTab 3: Documents & X-rays */}
        {subTab === "documents" ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-6">
            <div className="flex items-center gap-2">
              <FileImage className="h-5 w-5 text-teal-600" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                بارگذاری تصاویر رادیوگرافی و مدارک
              </h3>
            </div>

            <form
              onSubmit={(e) => void handleAddDocument(e)}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50/70 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="عنوان مدرک (مثلاً گرافی OPG فک)"
                className="sm:col-span-4 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm"
              />
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as PatientDocument["category"])}
                className="sm:col-span-2 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
              >
                <option value="xray">رادیوگرافی / OPG</option>
                <option value="photo">فوتوگرافی</option>
                <option value="lab">آزمایش</option>
                <option value="other">سایر</option>
              </select>
              <input
                type="text"
                dir="ltr"
                required
                value={docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                placeholder="آدرس تصویر یا آپلود فایل"
                className="sm:col-span-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-left"
              />
              <label className="sm:col-span-2 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:border-teal-600">
                {uploadingDoc ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>آپلود تصویر</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleDocFileSelect(e)}
                />
              </label>
              <button
                type="submit"
                disabled={addingDoc || uploadingDoc}
                className="sm:col-span-1 h-10 rounded-lg bg-teal-600 text-white text-xs font-semibold flex items-center justify-center disabled:opacity-50"
              >
                {addingDoc ? <Loader2 className="h-4 w-4 animate-spin" /> : "ثبت"}
              </button>
            </form>

            {p.documents.length === 0 ? (
              <p className="text-sm text-slate-500">تصویر یا مدرکی ثبت نشده است.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {p.documents.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setPreviewDoc(d)}
                    className="text-right rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden hover:border-teal-600 transition-colors"
                  >
                    <div className="aspect-video overflow-hidden border-b border-slate-200 dark:border-slate-800">
                      <SmartImage
                        src={d.url}
                        alt={d.title}
                        fallbackTitle={d.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{d.title}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {formatIsoDateTimeToJalali(d.uploadedAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* SubTab 4: Clinic-Patient Chat */}
        {subTab === "chat" ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-teal-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">گفتگو با بیمار</h3>
              </div>
              <button
                type="button"
                onClick={() => void handleMarkChatRead()}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                <span>علامت‌گذاری خوانده‌شده</span>
              </button>
            </div>

            <div className="p-5 space-y-3 min-h-[260px] max-h-[420px] overflow-y-auto bg-slate-50/50 dark:bg-[#0b111c]/50">
              {p.chat.length === 0 ? (
                <p className="text-sm text-center text-slate-500 py-8">پیامی ثبت نشده است.</p>
              ) : (
                p.chat.map((m) => {
                  const isClinic = m.sender === "clinic";
                  return (
                    <div key={m.id} className={`flex flex-col ${isClinic ? "items-start" : "items-end"}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm space-y-1 ${
                          isClinic
                            ? "bg-teal-600 text-white"
                            : "bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                        }`}
                      >
                        <p className="text-[11px] font-bold opacity-80">
                          {isClinic ? "تیم کلینیک" : p.fullName}
                        </p>
                        <p>{m.text}</p>
                        <p className="text-[10px] opacity-75 tabular-nums">
                          {formatIsoDateTimeToJalali(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={(e) => void handleSendClinicChat(e)} className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                disabled={sendingChat}
                placeholder="پاسخ کلینیک به بیمار..."
                className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatText.trim()}
                className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {sendingChat ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                <span>ارسال</span>
              </button>
            </form>
          </div>
        ) : null}

        {/* SubTab 5: Bookings & Invoices summary */}
        {subTab === "history" ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">سوابق نوبت‌ها</h3>
              {detail.bookings.length === 0 ? (
                <p className="text-sm text-slate-500">نوبتی ثبت نشده است.</p>
              ) : (
                detail.bookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs flex items-center justify-between"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatIsoDateToJalali(bk.dateIso)} — {formatTimeSlotLabel(bk.timeSlot)}
                    </span>
                    <span className="text-slate-500">{bk.trackingCode}</span>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">فاکتورهای صادرشده</h3>
              {detail.invoices.length === 0 ? (
                <p className="text-sm text-slate-500">فاکتوری ثبت نشده است.</p>
              ) : (
                detail.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs flex items-center justify-between"
                  >
                    <span className="font-semibold tabular-nums">{formatIsoDateToJalali(inv.createdAt)}</span>
                    <span className="font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                      {formatToman(inv.total)} (پرداختی: {formatToman(inv.paidAmount)})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {/* Document Lightbox */}
        {previewDoc ? (
          <div
            className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
            onClick={() => setPreviewDoc(null)}
          >
            <div
              className="max-w-3xl w-full rounded-2xl bg-white dark:bg-[#0f172a] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-bold">{previewDoc.title}</span>
                <button type="button" onClick={() => setPreviewDoc(null)}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="bg-slate-950 flex justify-center p-2">
                <SmartImage
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  fallbackTitle={previewDoc.title}
                  className="max-h-[75vh] object-contain"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // Main Patients Directory List
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">پرونده الکترونیک بیماران</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            مدیریت پرونده‌ها، چارت دندانپزشکی، طرح درمان، نسخه‌ها و تصاویر رادیوگرافی
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>تشکیل پرونده بیمار جدید</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="h-4 w-4 text-slate-400 absolute right-3 top-3" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="جستجو نام، موبایل یا کد ملی..."
            className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 text-xs sm:text-sm"
          />
        </div>
        <select
          value={genderFilter}
          onChange={(e) => {
            setGenderFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm"
        >
          <option value="all">همه مراجعین</option>
          <option value="female">خانم</option>
          <option value="male">آقا</option>
          <option value="other">سایر</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm"
        >
          <option value="newest">جدیدترین پرونده‌ها</option>
          <option value="name">مرتب‌سازی بر اساس نام</option>
        </select>
      </div>

      {listLoading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          <span className="text-sm">در حال دریافت فهرست بیماران...</span>
        </div>
      ) : listData.items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-10 text-center text-sm text-slate-500">
          پرونده‌ای با این مشخصات یافت نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listData.items.map((patient) => (
            <button
              key={patient.id}
              type="button"
              onClick={() => void openPatientDetail(patient.id)}
              className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 hover:border-teal-600 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{patient.fullName}</h3>
                <span className="text-xs text-teal-700 dark:text-teal-400 font-semibold">باز کردن پرونده</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                موبایل: {toPersianDigits(patient.phone)}
                {patient.nationalId ? ` · کد ملی: ${toPersianDigits(patient.nationalId)}` : ""}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                مراحل طرح درمان: {toPersianDigits(patient.treatmentPlan.length)} · پیام‌ها:{" "}
                {toPersianDigits(patient.chat.length)}
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Create/Edit Patient Modal */}
      {patientModalMode ? (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSavePatient(e)}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {patientModalMode === "create" ? "تشکیل پرونده بیمار جدید" : "ویرایش اطلاعات پرونده"}
              </h3>
              <button type="button" onClick={() => setPatientModalMode(null)} aria-label="بستن">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">نام و نام خانوادگی *</label>
                <input
                  type="text"
                  required
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">شماره موبایل *</label>
                <input
                  type="tel"
                  dir="ltr"
                  required
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">کد ملی (۱۰ رقم)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={formNationalId}
                  onChange={(e) => setFormNationalId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">ایمیل</label>
                <input
                  type="email"
                  dir="ltr"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">جنسیت</label>
                <select
                  value={formGender}
                  onChange={(e) => setFormGender(e.target.value as "female" | "male" | "other")}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                >
                  <option value="female">خانم</option>
                  <option value="male">آقا</option>
                  <option value="other">سایر</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium mb-1">سن</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={formAge}
                    onChange={(e) => setFormAge(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">گروه خونی</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formBloodType}
                    onChange={(e) => setFormBloodType(e.target.value)}
                    placeholder="A+"
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-left"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">حساسیت‌های دارویی</label>
                <input
                  type="text"
                  value={formAllergies}
                  onChange={(e) => setFormAllergies(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">داروهای مصرفی فعلی</label>
                <input
                  type="text"
                  value={formMedications}
                  onChange={(e) => setFormMedications(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">بیماری‌های زمینه‌ای (با ویرگول جدا کنید)</label>
              <input
                type="text"
                value={formDiseases}
                onChange={(e) => setFormDiseases(e.target.value)}
                placeholder="مثلاً: دیابت، فشار خون"
                className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-5 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formSmoking}
                  onChange={(e) => setFormSmoking(e.target.checked)}
                />
                <span>مصرف دخانیات</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formPregnancy}
                  onChange={(e) => setFormPregnancy(e.target.checked)}
                />
                <span>بارداری</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">یادداشت پزشکی</label>
              <textarea
                rows={2}
                value={formMedNotes}
                onChange={(e) => setFormMedNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPatientModalMode(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingPatient}
                className="px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingPatient ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>ذخیره پرونده</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
