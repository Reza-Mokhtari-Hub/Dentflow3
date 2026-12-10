import React, { useEffect, useState } from "react";
import {
  UserPlus,
  Search,
  Trash2,
  Stethoscope,
  ClipboardList,
  Pill,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Send,
  Upload,
  Eye,
  Save,
  AlertTriangle,
  FileCheck2,
  FileText,
  Activity,
  Lock,
  CheckCircle2,
  History,
  Printer,
} from "lucide-react";
import type {
  ConsentDocument,
  ConsentTemplate,
  Patient,
  PeriodontalRecord,
  Prescription,
  PrivateFileItem,
  StaffMember,
  ToothCondition,
  ToothSurface,
  TreatmentPlanItem,
  TreatmentPlanRecord,
} from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";
import { formatToman } from "../lib/finance";
import DentalOdontogram from "./DentalOdontogram";
import StatusBadge from "./ui/StatusBadge";
import ConfirmDialog from "./ui/ConfirmDialog";
import Modal from "./ui/Modal";
import ImageLightbox from "./ui/ImageLightbox";
import ImageWithFallback from "./ui/ImageWithFallback";

interface PatientsTabProps {
  patients: Patient[];
  setPatients: React.Dispatch<React.SetStateAction<Patient[]>>;
  adminToken: string | null;
  currentStaff?: StaffMember | null;
  canWritePatient?: boolean;
  canReadClinical?: boolean;
  canWriteClinical?: boolean;
  canApproveRx?: boolean;
  canAccessPrivateStorage?: boolean;
  treatmentPlans?: TreatmentPlanRecord[];
  setTreatmentPlans?: React.Dispatch<React.SetStateAction<TreatmentPlanRecord[]>>;
  onRefreshAdminState?: () => Promise<void>;
}

const CONDITION_CYCLE: ToothCondition[] = ["healthy", "filled", "decayed", "crowned", "missing"];
const SURFACES: ToothSurface[] = ["M", "O", "D", "B", "L"];

export default function PatientsTab({
  patients,
  setPatients,
  adminToken,
  canWritePatient = true,
  canReadClinical = true,
  canWriteClinical = true,
  canApproveRx = true,
  canAccessPrivateStorage = true,
  treatmentPlans: initialPlans = [],
  setTreatmentPlans: setParentPlans,
  onRefreshAdminState,
}: PatientsTabProps) {
  const [selectedId, setSelectedId] = useState<string>(patients[0]?.id || "");
  const [search, setSearch] = useState("");
  const [subTab, setSubTab] = useState<
    "chart" | "notes" | "perio" | "plan" | "rx" | "consents" | "photos" | "chat"
  >(canReadClinical ? "chart" : "chat");
  const [saving, setSaving] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newPatient, setNewPatient] = useState({
    fullName: "",
    phone: "",
    email: "",
    nationalId: "",
    age: 30,
    gender: "female" as "female" | "male",
    bloodType: "O+",
    history: "",
  });

  const [deleteTarget, setDeleteTarget] = useState<Patient | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

  // Medical Alerts form
  const [alertType, setAlertType] = useState<"allergy" | "medication" | "condition" | "warning">("allergy");
  const [alertTitle, setAlertTitle] = useState("");
  const [alertSeverity, setAlertSeverity] = useState<"low" | "moderate" | "critical">("critical");

  // Tooth Surface Editor
  const [surfaceTooth, setSurfaceTooth] = useState(14);
  const [surfaceCode, setSurfaceCode] = useState<ToothSurface>("O");
  const [surfaceCond, setSurfaceCond] = useState<ToothCondition>("decayed");
  const [surfaceStatus, setSurfaceStatus] = useState<"planned" | "completed">("planned");
  const [surfaceProc, setSurfaceProc] = useState("ترمیم کامپوزیت");

  // Clinical Versioned Notes
  const [noteChief, setNoteChief] = useState("");
  const [noteText, setNoteText] = useState("");
  const [amendingNoteId, setAmendingNoteId] = useState<string | null>(null);
  const [amendText, setAmendText] = useState("");
  const [amendReason, setAmendReason] = useState("");

  // Periodontal Chart
  const [perioRecords, setPerioRecords] = useState<PeriodontalRecord[]>([]);
  const [perioTooth, setPerioTooth] = useState(16);
  const [perioPlaque, setPerioPlaque] = useState("22");
  const [perioBleeding, setPerioBleeding] = useState("15");
  const [perioDepths, setPerioDepths] = useState<[number, number, number, number, number, number]>([3, 2, 3, 3, 2, 4]);
  const [perioSummary, setPerioSummary] = useState("");

  // Consents
  const [consentTemplates, setConsentTemplates] = useState<ConsentTemplate[]>([]);
  const [consentDocs, setConsentDocs] = useState<ConsentDocument[]>([]);
  const [selectedTplKey, setSelectedTplKey] = useState("implant_surgery");

  // Structured Treatment Plans
  const [structuredPlans, setStructuredPlans] = useState<TreatmentPlanRecord[]>(initialPlans);
  const [planTitle, setPlanTitle] = useState("");
  const [planCost, setPlanCost] = useState("");

  // Prescription form
  const [rxDiagnosis, setRxDiagnosis] = useState("");
  const [rxDrugName, setRxDrugName] = useState("");
  const [rxDrugDose, setRxDrugDose] = useState("هر ۸ ساعت یک عدد");
  const [rxDrugDuration, setRxDrugDuration] = useState("۵ روز");

  // Photo & Private Vault upload
  const [photoTitle, setPhotoTitle] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [privateFiles, setPrivateFiles] = useState<PrivateFileItem[]>([]);

  // Chat reply
  const [chatText, setChatText] = useState("");

  const activePatient = patients.find((p) => p.id === selectedId) || patients[0] || null;

  useEffect(() => {
    if (!activePatient) return;
    if (canReadClinical) {
      apiFetch<{ records: PeriodontalRecord[] }>(
        `/api/clinical/patients/${encodeURIComponent(activePatient.id)}/periodontal`,
        { token: adminToken }
      )
        .then((res) => setPerioRecords(res.records || []))
        .catch(() => setPerioRecords([]));

      apiFetch<{ plans: TreatmentPlanRecord[] }>(
        `/api/clinical/treatment-plans?patientId=${encodeURIComponent(activePatient.id)}`,
        { token: adminToken }
      )
        .then((res) => setStructuredPlans(res.plans || []))
        .catch(() => {});
    }

    apiFetch<{ templates: ConsentTemplate[]; documents: ConsentDocument[] }>(
      `/api/clinical/consents/${encodeURIComponent(activePatient.id)}`,
      { token: adminToken }
    )
      .then((res) => {
        setConsentTemplates(res.templates || []);
        setConsentDocs(res.documents || []);
        if (res.templates?.[0]?.key) setSelectedTplKey(res.templates[0].key);
      })
      .catch(() => {});

    if (canAccessPrivateStorage && canReadClinical) {
      apiFetch<{ files: PrivateFileItem[] }>(
        `/api/storage/private/patient/${encodeURIComponent(activePatient.id)}`,
        { token: adminToken }
      )
        .then((res) => setPrivateFiles(res.files || []))
        .catch(() => setPrivateFiles([]));
    }
  }, [activePatient?.id, adminToken, canReadClinical, canAccessPrivateStorage]);

  const filteredPatients = patients.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.phone.includes(q) ||
      p.nationalId.includes(q) ||
      p.id.toLowerCase().includes(q)
    );
  });

  const persistPatientUpdates = async (patientId: string, updates: Partial<Patient>) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ patient: Patient }>(
        `/api/patients/${encodeURIComponent(patientId)}`,
        {
          method: "PUT",
          token: adminToken,
          body: JSON.stringify(updates),
        }
      );
      setPatients((prev) => prev.map((p) => (p.id === patientId ? res.patient : p)));
      toast.success("تغییرات پرونده بالینی ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ذخیره‌سازی پرونده بیمار.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ patient: Patient }>("/api/patients", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify(newPatient),
      });
      setPatients((prev) => [...prev, res.patient]);
      setSelectedId(res.patient.id);
      setShowAddModal(false);
      setNewPatient({
        fullName: "",
        phone: "",
        email: "",
        nationalId: "",
        age: 30,
        gender: "female",
        bloodType: "O+",
        history: "",
      });
      toast.success(`پرونده ${res.patient.fullName} با موفقیت ایجاد شد.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ایجاد پرونده.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePatient = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/api/patients/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
        token: adminToken,
      });
      const remaining = patients.filter((p) => p.id !== deleteTarget.id);
      setPatients(remaining);
      if (selectedId === deleteTarget.id) setSelectedId(remaining[0]?.id || "");
      setDeleteTarget(null);
      toast.success("پرونده بیمار حذف شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در حذف پرونده.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddMedicalAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !alertTitle.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ medicalAlerts: NonNullable<Patient["medicalAlerts"]> }>(
        `/api/clinical/patients/${encodeURIComponent(activePatient.id)}/alerts`,
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({
            type: alertType,
            title: alertTitle.trim(),
            severity: alertSeverity,
          }),
        }
      );
      setPatients((prev) =>
        prev.map((p) => (p.id === activePatient.id ? { ...p, medicalAlerts: res.medicalAlerts } : p))
      );
      setAlertTitle("");
      toast.success("هشدار پزشکی در پرونده ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت هشدار.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTooth = (toothNum: number) => {
    if (!activePatient || !canWriteClinical) return;
    const key = String(toothNum);
    const current = activePatient.dentalChart?.[key] || "healthy";
    const next = CONDITION_CYCLE[(CONDITION_CYCLE.indexOf(current) + 1) % CONDITION_CYCLE.length];
    const nextChart = { ...(activePatient.dentalChart || {}), [key]: next };
    setPatients((prev) =>
      prev.map((p) => (p.id === activePatient.id ? { ...p, dentalChart: nextChart } : p))
    );
  };

  const handleSaveSurfaceMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ surfaceChart: Patient["surfaceChart"] }>(
        `/api/clinical/patients/${encodeURIComponent(activePatient.id)}/surface-chart`,
        {
          method: "PUT",
          token: adminToken,
          body: JSON.stringify({
            toothNumber: surfaceTooth,
            surface: surfaceCode,
            condition: surfaceCond,
            status: surfaceStatus,
            procedure: surfaceProc.trim() || undefined,
          }),
        }
      );
      setPatients((prev) =>
        prev.map((p) => (p.id === activePatient.id ? { ...p, surfaceChart: res.surfaceChart } : p))
      );
      toast.success(`سطح ${surfaceCode} دندان ${surfaceTooth} ذخیره شد.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت سطح دندان.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !noteText.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ clinicalNotes: Patient["clinicalNotes"] }>(
        `/api/clinical/patients/${encodeURIComponent(activePatient.id)}/notes`,
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({
            visitDate: new Intl.DateTimeFormat("fa-IR-u-nu-latn").format(new Date()),
            chiefComplaint: noteChief.trim() || undefined,
            text: noteText.trim(),
          }),
        }
      );
      setPatients((prev) =>
        prev.map((p) => (p.id === activePatient.id ? { ...p, clinicalNotes: res.clinicalNotes } : p))
      );
      setNoteChief("");
      setNoteText("");
      toast.success("یادداشت بالینی نسخه ۱ با ثبت تاریخچه ذخیره شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت یادداشت.");
    } finally {
      setSaving(false);
    }
  };

  const handleAmendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !amendingNoteId || !amendText.trim() || !amendReason.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ clinicalNotes: Patient["clinicalNotes"] }>(
        `/api/clinical/patients/${encodeURIComponent(activePatient.id)}/notes/${encodeURIComponent(amendingNoteId)}`,
        {
          method: "PUT",
          token: adminToken,
          body: JSON.stringify({ text: amendText.trim(), reason: amendReason.trim() }),
        }
      );
      setPatients((prev) =>
        prev.map((p) => (p.id === activePatient.id ? { ...p, clinicalNotes: res.clinicalNotes } : p))
      );
      setAmendingNoteId(null);
      setAmendText("");
      setAmendReason("");
      toast.success("اصلاحیه یادداشت بالینی با حفظ نسخه‌های قبلی ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در اصلاح یادداشت.");
    } finally {
      setSaving(false);
    }
  };

  const handleSavePerio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ record: PeriodontalRecord }>(
        `/api/clinical/patients/${encodeURIComponent(activePatient.id)}/periodontal`,
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({
            visitDate: new Intl.DateTimeFormat("fa-IR-u-nu-latn").format(new Date()),
            plaqueIndexPercent: Number(perioPlaque) || 0,
            bleedingIndexPercent: Number(perioBleeding) || 0,
            summaryNotes: perioSummary.trim() || undefined,
            entries: [
              {
                toothNumber: perioTooth,
                probingDepthMm: perioDepths,
                bleedingOnProbing: perioDepths.some((d) => d >= 4),
                recessionMm: 0,
                mobilityGrade: 0,
                furcationGrade: 0,
              },
            ],
          }),
        }
      );
      setPerioRecords((prev) => [res.record, ...prev]);
      setPerioSummary("");
      toast.success("چارت پریودنتال ثبت شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت پریودنتال.");
    } finally {
      setSaving(false);
    }
  };

  const handleIssueConsent = async () => {
    if (!activePatient) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ document: ConsentDocument }>(
        `/api/clinical/consents/${encodeURIComponent(activePatient.id)}`,
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({
            templateKey: selectedTplKey,
            acknowledgedByPatient: false,
            confirmationMethod: "pending",
          }),
        }
      );
      setConsentDocs((prev) => [res.document, ...prev]);
      toast.success("فرم رضایت‌نامه برای تایید بیمار صادر شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در صدور فرم رضایت‌نامه.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddTreatmentPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !planTitle.trim()) return;
    const costNum = Math.max(0, Number(planCost) || 0);
    const item: TreatmentPlanItem = {
      id: Date.now(),
      title: planTitle.trim(),
      cost: costNum,
      status: "planned",
    };
    const nextPlan = [...(activePatient.treatmentPlan || []), item];
    setPlanTitle("");
    setPlanCost("");
    await persistPatientUpdates(activePatient.id, { treatmentPlan: nextPlan });

    try {
      const res = await apiFetch<{ plan: TreatmentPlanRecord }>("/api/clinical/treatment-plans", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({
          patientId: activePatient.id,
          title: item.title,
          status: "awaiting_approval",
          items: [{ title: item.title, cost: costNum, status: "planned" }],
        }),
      });
      setStructuredPlans((prev) => [res.plan, ...prev]);
      setParentPlans?.((prev) => [res.plan, ...prev]);
    } catch {
      // keep legacy plan save cleanly
    }
  };

  const handleCreateInvoiceFromPlan = async (planId: string) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ invoice: { id: string; invoiceNumber: string } }>(
        `/api/clinical/treatment-plans/${encodeURIComponent(planId)}/create-invoice`,
        { method: "POST", token: adminToken, body: JSON.stringify({}) }
      );
      setStructuredPlans((prev) =>
        prev.map((tp) => (tp.id === planId ? { ...tp, invoiceId: res.invoice.id } : tp))
      );
      await onRefreshAdminState?.();
      toast.success(`فاکتور ${res.invoice.invoiceNumber} از طرح درمان صادر شد.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در صدور فاکتور از طرح درمان.");
    } finally {
      setSaving(false);
    }
  };

  const handleCyclePlanStatus = async (itemId: string | number) => {
    if (!activePatient) return;
    const order: TreatmentPlanItem["status"][] = ["planned", "in_progress", "completed"];
    const nextPlan = activePatient.treatmentPlan.map((item) => {
      if (item.id !== itemId) return item;
      const nextStatus = order[(order.indexOf(item.status) + 1) % order.length];
      return { ...item, status: nextStatus };
    });
    await persistPatientUpdates(activePatient.id, { treatmentPlan: nextPlan });
  };

  const handleAddPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !rxDiagnosis.trim() || !rxDrugName.trim()) return;
    const rx: Prescription = {
      id: `RX-${Date.now().toString().slice(-4)}`,
      date: new Intl.DateTimeFormat("fa-IR-u-nu-latn").format(new Date()),
      diagnosis: rxDiagnosis.trim(),
      reviewStatus: "draft",
      drugs: [
        {
          name: rxDrugName.trim(),
          dose: rxDrugDose.trim(),
          duration: rxDrugDuration.trim(),
        },
      ],
    };
    const nextRx = [rx, ...(activePatient.prescriptions || [])];
    setRxDiagnosis("");
    setRxDrugName("");
    await persistPatientUpdates(activePatient.id, { prescriptions: nextRx });
  };

  const handleApprovePrescription = async (rxId: string) => {
    if (!activePatient) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ prescription: Prescription }>(
        `/api/clinical/patients/${encodeURIComponent(activePatient.id)}/prescriptions/${encodeURIComponent(rxId)}/approve`,
        { method: "POST", token: adminToken }
      );
      setPatients((prev) =>
        prev.map((p) =>
          p.id === activePatient.id
            ? {
                ...p,
                prescriptions: (p.prescriptions || []).map((r) => (r.id === rxId ? res.prescription : r)),
              }
            : p
        )
      );
      toast.success("نسخه توسط دندانپزشک تایید بالینی شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "شما مجوز تایید نسخه ندارید.");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadPrivatePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activePatient) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("حجم فایل نباید بیش از ۵ مگابایت باشد.");
      return;
    }
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const res = await apiFetch<{ fileId: string; fileName: string; signedUrl: string }>(
          "/api/storage/private/upload",
          {
            method: "POST",
            token: adminToken,
            body: JSON.stringify({
              patientId: activePatient.id,
              category: "radiograph",
              file: reader.result,
              fileName: file.name,
            }),
          }
        );
        setPrivateFiles((prev) => [
          {
            id: res.fileId,
            fileName: res.fileName,
            mimeType: file.type,
            patientId: activePatient.id,
            category: "radiograph",
            provider: "local_private",
            uploadedBy: "staff",
            createdAt: new Date().toISOString(),
            signedUrl: res.signedUrl,
          },
          ...prev,
        ]);
        toast.success("فایل محرمانه در مخزن امن با لینک امضاشده ذخیره شد.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "خطا در آپلود فایل محرمانه.");
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadMedicalPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("حجم فایل تصویر نباید بیش از ۵ مگابایت باشد.");
      return;
    }
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const res = await apiFetch<{ url: string }>("/api/upload", {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({ file: reader.result, fileName: file.name }),
        });
        setPhotoUrl(res.url);
        toast.success("تصویر رادیولوژی/کلینیکی آپلود شد.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "خطا در آپلود تصویر.");
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveMedicalPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !photoUrl) {
      toast.error("ابتدا یک تصویر آپلود کنید.");
      return;
    }
    const nextPhotos = [
      {
        id: `IMG-${Date.now()}`,
        title: photoTitle.trim() || "تصویر رادیوگرافی",
        date: new Intl.DateTimeFormat("fa-IR-u-nu-latn").format(new Date()),
        imageUrl: photoUrl,
      },
      ...(activePatient.medicalPhotos || []),
    ];
    setPhotoTitle("");
    setPhotoUrl("");
    await persistPatientUpdates(activePatient.id, { medicalPhotos: nextPhotos });
  };

  const handleSendChatReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !chatText.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ newMessage: NonNullable<Patient["chat"]>[number] }>(
        "/api/admin/send-chat",
        {
          method: "POST",
          token: adminToken,
          body: JSON.stringify({ patientId: activePatient.id, message: chatText.trim() }),
        }
      );
      setPatients((prev) =>
        prev.map((p) =>
          p.id === activePatient.id
            ? { ...p, chat: [...(p.chat || []), res.newMessage] }
            : p
        )
      );
      setChatText("");
      toast.success("پاسخ برای بیمار ارسال شد.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ارسال پیام.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-right" id="patients-tab">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            پرونده جامع الکترونیک بیماران (Clinical EHR)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            اودونتوگرام سطوح دندان (M/O/D/B/L)، چارت پریودنتال، یادداشت‌های تاریخچه‌دار، هشدار پزشکی، رضایت‌نامه و مخزن فایل محرمانه
          </p>
        </div>
        {canWritePatient && (
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center gap-2 self-start"
          >
            <UserPlus className="w-4 h-4" />
            <span>تشکیل پرونده جدید</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو نام، کد ملی یا موبایل..."
              className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto">
            {filteredPatients.map((p) => {
              const unreadChat = (p.chat || []).filter((c) => c.sender === "patient" && !c.read).length;
              const isSelected = activePatient?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full p-3.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                    isSelected
                      ? "bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-950 dark:text-white"
                      : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800 hover:border-teal-400"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm">{p.fullName}</span>
                      <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                        {p.id}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono block mt-0.5" dir="ltr">
                      {p.phone}
                    </span>
                  </div>
                  {unreadChat > 0 && (
                    <span className="text-[10px] font-black bg-rose-600 text-white px-2 py-0.5 rounded-full">
                      {unreadChat}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8">
          {activePatient ? (
            <div className="bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      {activePatient.fullName}
                    </h4>
                    <span className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400">
                      {activePatient.id}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    کد ملی: <span dir="ltr">{activePatient.nationalId}</span> • سن: {activePatient.age} سال • گروه خونی: {activePatient.bloodType}
                  </p>
                  {activePatient.history && (
                    <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 mt-2">
                      شرح حال: {activePatient.history}
                    </p>
                  )}
                </div>

                {canWritePatient && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(activePatient)}
                    className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1 self-start"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف پرونده</span>
                  </button>
                )}
              </div>

              {/* Medical Alerts Strip */}
              {canReadClinical && (
                <div className="space-y-2.5">
                  {(activePatient.medicalAlerts || []).length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {(activePatient.medicalAlerts || []).map((al) => (
                        <span
                          key={al.id}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                            al.severity === "critical"
                              ? "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                              : "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{al.title}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {canWriteClinical && (
                    <form onSubmit={handleAddMedicalAlert} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                      <select
                        value={alertType}
                        onChange={(e) => setAlertType(e.target.value as typeof alertType)}
                        className="sm:col-span-3 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="allergy">حساسیت دارویی</option>
                        <option value="medication">تداخل دارو</option>
                        <option value="condition">بیماری زمینه‌ای</option>
                        <option value="warning">هشدار ویژه</option>
                      </select>
                      <select
                        value={alertSeverity}
                        onChange={(e) => setAlertSeverity(e.target.value as typeof alertSeverity)}
                        className="sm:col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="critical">بحرانی</option>
                        <option value="moderate">متوسط</option>
                        <option value="low">ملایم</option>
                      </select>
                      <input
                        type="text"
                        value={alertTitle}
                        onChange={(e) => setAlertTitle(e.target.value)}
                        placeholder="ثبت هشدار پزشکی جدید (مثلاً حساسیت به پنی‌سیلین)..."
                        className="sm:col-span-5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                      <button type="submit" disabled={saving || !alertTitle.trim()} className="sm:col-span-2 px-3 py-2 rounded-xl bg-rose-600 text-white font-extrabold">
                        افزودن هشدار
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Sub-Navigation */}
              <div className="flex flex-wrap gap-2">
                {[
                  ...(canReadClinical
                    ? [
                        { id: "chart", label: "اودونتوگرام و سطوح", icon: Stethoscope },
                        { id: "notes", label: "یادداشت بالینی", icon: FileText },
                        { id: "perio", label: "پریودنتال", icon: Activity },
                        { id: "plan", label: "طرح درمان", icon: ClipboardList },
                        { id: "rx", label: "نسخه و تایید", icon: Pill },
                        { id: "photos", label: "رادیوگرافی و مخزن امن", icon: ImageIcon },
                      ]
                    : []),
                  { id: "consents", label: "رضایت‌نامه‌ها", icon: FileCheck2 },
                  { id: "chat", label: "پیام‌رسان بیمار", icon: MessageSquare },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSubTab(tab.id as typeof subTab)}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition-colors ${
                        subTab === tab.id
                          ? "bg-teal-700 text-white border-teal-700"
                          : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {subTab === "chart" && canReadClinical && (
                <div className="space-y-5">
                  <DentalOdontogram
                    dentalChart={activePatient.dentalChart || {}}
                    editable={canWriteClinical}
                    onToggleTooth={handleToggleTooth}
                  />
                  {canWriteClinical && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void persistPatientUpdates(activePatient.id, {
                            dentalChart: activePatient.dentalChart,
                          })
                        }
                        className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold flex items-center gap-1.5"
                      >
                        <Save className="w-4 h-4" />
                        <span>{saving ? "در حال ذخیره..." : "ذخیره وضعیت دندان‌ها"}</span>
                      </button>
                    </div>
                  )}

                  {/* Tooth Surface Chart M/O/D/B/L */}
                  <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                    <h5 className="font-extrabold text-slate-900 dark:text-white">ثبت جزئیات سطوح دندان (M / O / D / B / L)</h5>
                    {canWriteClinical && (
                      <form onSubmit={handleSaveSurfaceMark} className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                        <input
                          type="number"
                          min={1}
                          max={32}
                          value={surfaceTooth}
                          onChange={(e) => setSurfaceTooth(Math.max(1, Math.min(32, Number(e.target.value) || 14)))}
                          placeholder="شماره دندان"
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                        <select
                          value={surfaceCode}
                          onChange={(e) => setSurfaceCode(e.target.value as ToothSurface)}
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono"
                        >
                          {SURFACES.map((s) => (
                            <option key={s} value={s}>
                              سطح {s}
                            </option>
                          ))}
                        </select>
                        <select
                          value={surfaceCond}
                          onChange={(e) => setSurfaceCond(e.target.value as ToothCondition)}
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                        >
                          <option value="decayed">پوسیده</option>
                          <option value="filled">ترمیم‌شده</option>
                          <option value="crowned">روکش</option>
                          <option value="healthy">پاک‌سازی / سالم</option>
                        </select>
                        <select
                          value={surfaceStatus}
                          onChange={(e) => setSurfaceStatus(e.target.value as "planned" | "completed")}
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                        >
                          <option value="planned">برنامه‌ریزی شده</option>
                          <option value="completed">انجام‌شده</option>
                        </select>
                        <input
                          type="text"
                          value={surfaceProc}
                          onChange={(e) => setSurfaceProc(e.target.value)}
                          placeholder="اقدام درمانی"
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                        />
                        <button type="submit" disabled={saving} className="px-3 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                          ثبت سطح
                        </button>
                      </form>
                    )}

                    {Object.entries(activePatient.surfaceChart || {}).filter(([, marks]) => marks.length > 0).length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(activePatient.surfaceChart || {}).map(([tNum, marks]) =>
                          marks.map((m) => (
                            <span key={`${tNum}-${m.surface}`} className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700">
                              دندان <strong>{tNum}</strong> • سطح <strong className="font-mono">{m.surface}</strong> ({m.condition} — {m.status === "completed" ? "انجام‌شده" : "برنامه‌ریزی"})
                            </span>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {subTab === "notes" && canReadClinical && (
                <div className="space-y-4 text-xs">
                  {canWriteClinical && (
                    <form onSubmit={handleCreateNote} className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
                      <input
                        type="text"
                        value={noteChief}
                        onChange={(e) => setNoteChief(e.target.value)}
                        placeholder="شکایت اصلی بیمار (Chief Complaint)"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                      <textarea
                        rows={3}
                        required
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="شرح معاینه، تشخیص و اقدامات انجام‌شده (نسخه ۱ با مهر زمانی)..."
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 resize-none"
                      />
                      <div className="flex justify-end">
                        <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                          ثبت یادداشت بالینی
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-3">
                    {(activePatient.clinicalNotes || []).map((note) => (
                      <div key={note.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-teal-700 dark:text-teal-400">
                            {note.chiefComplaint || "یادداشت معاینه بالینی"} • {note.authorName}
                          </span>
                          <span className="font-mono text-slate-400">
                            {note.visitDate} ({note.revisions.length} نسخه)
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{note.currentText}</p>
                        <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                          {note.revisions.map((rev) => (
                            <div key={rev.version} className="text-[11px] text-slate-500 flex items-center gap-1.5">
                              <History className="w-3 h-3" />
                              <span>
                                نسخه {rev.version} ({rev.editedBy}): {rev.text} {rev.reason ? `— دلیل: ${rev.reason}` : ""}
                              </span>
                            </div>
                          ))}
                        </div>
                        {canWriteClinical && (
                          <div className="pt-1">
                            {amendingNoteId === note.id ? (
                              <form onSubmit={handleAmendNote} className="space-y-2 bg-slate-50 dark:bg-slate-900 p-3 rounded-xl">
                                <textarea
                                  rows={2}
                                  required
                                  value={amendText}
                                  onChange={(e) => setAmendText(e.target.value)}
                                  placeholder="متن اصلاحیه جدید..."
                                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                                />
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    required
                                    value={amendReason}
                                    onChange={(e) => setAmendReason(e.target.value)}
                                    placeholder="علت ثبت الحاقیه *"
                                    className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                                  />
                                  <button type="submit" disabled={saving} className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-bold">
                                    ثبت نسخه جدید
                                  </button>
                                  <button type="button" onClick={() => setAmendingNoteId(null)} className="px-3 py-1.5 rounded-lg border border-slate-200">
                                    انصراف
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setAmendingNoteId(note.id);
                                  setAmendText(note.currentText);
                                }}
                                className="text-teal-700 dark:text-teal-400 font-bold"
                              >
                                + ثبت الحاقیه / نسخه اصلاحی (Append-Only)
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {subTab === "perio" && canReadClinical && (
                <div className="space-y-4 text-xs">
                  {canWriteClinical && (
                    <form onSubmit={handleSavePerio} className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="number"
                          min={1}
                          max={32}
                          value={perioTooth}
                          onChange={(e) => setPerioTooth(Number(e.target.value) || 16)}
                          placeholder="شماره دندان"
                          className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={perioPlaque}
                          onChange={(e) => setPerioPlaque(e.target.value)}
                          placeholder="شاخص پلاک (%)"
                          className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={perioBleeding}
                          onChange={(e) => setPerioBleeding(e.target.value)}
                          placeholder="شاخص خونریزی BOP (%)"
                          className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                      </div>
                      <div className="grid grid-cols-6 gap-1.5" dir="ltr">
                        {perioDepths.map((val, i) => (
                          <input
                            key={i}
                            type="number"
                            min={0}
                            max={15}
                            value={val}
                            onChange={(e) => {
                              const next = [...perioDepths] as typeof perioDepths;
                              next[i] = Number(e.target.value) || 0;
                              setPerioDepths(next);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-center font-mono"
                          />
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={perioSummary}
                          onChange={(e) => setPerioSummary(e.target.value)}
                          placeholder="یادداشت معاینه لثه..."
                          className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                        />
                        <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                          ثبت چارت پریودنتال
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>چاپ گزارش پریودنتال</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {perioRecords.map((rec) => (
                      <div key={rec.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>تاریخ معاینه: {rec.visitDate} ({rec.authoredBy})</span>
                          <span className="text-teal-700 dark:text-teal-400">
                            پلاک: {rec.plaqueIndexPercent}% • خونریزی: {rec.bleedingIndexPercent}%
                          </span>
                        </div>
                        {rec.entries.map((e, i) => (
                          <p key={i} className="text-slate-600 dark:text-slate-300 font-mono text-[11px]" dir="ltr">
                            Tooth #{e.toothNumber} • Probing(mm): [{e.probingDepthMm.join(", ")}] • BOP: {e.bleedingOnProbing ? "Yes" : "No"}
                          </p>
                        ))}
                        {rec.summaryNotes && <p className="text-slate-500">{rec.summaryNotes}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {subTab === "plan" && canReadClinical && (
                <div className="space-y-4">
                  {canWriteClinical && (
                    <form onSubmit={handleAddTreatmentPlan} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        required
                        value={planTitle}
                        onChange={(e) => setPlanTitle(e.target.value)}
                        placeholder="شرح درمان (مثال: عصب‌کشی دندان ۱۴)"
                        className="sm:col-span-6 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="number"
                        required
                        value={planCost}
                        onChange={(e) => setPlanCost(e.target.value)}
                        placeholder="برآورد هزینه (تومان)"
                        className="sm:col-span-4 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular-nums"
                      />
                      <button
                        type="submit"
                        disabled={saving}
                        className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold flex items-center justify-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        <span>افزودن</span>
                      </button>
                    </form>
                  )}

                  <div className="space-y-2.5">
                    {(activePatient.treatmentPlan || []).map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                            {item.title}
                          </p>
                          <span className="text-xs font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                            {formatToman(item.cost)} تومان
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={!canWriteClinical}
                          onClick={() => void handleCyclePlanStatus(item.id)}
                          title="تغییر وضعیت مرحله درمان"
                        >
                          <StatusBadge status={item.status} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {structuredPlans.length > 0 && (
                    <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <h5 className="font-extrabold">طرح درمان‌های رسمی و صدور فاکتور ({structuredPlans.length})</h5>
                      {structuredPlans.map((tp) => (
                        <div key={tp.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-extrabold">{tp.title}</p>
                            <span className="text-teal-700 dark:text-teal-400 tabular-nums">
                              {formatToman(tp.totalCost)} تومان • وضعیت: {tp.status}
                              {tp.patientApprovedAt ? ` • تایید بیمار در ${tp.patientApprovedAt}` : ""}
                            </span>
                          </div>
                          {tp.invoiceId ? (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                              فاکتور متصل: {tp.invoiceId}
                            </span>
                          ) : (
                            canWriteClinical && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleCreateInvoiceFromPlan(tp.id)}
                                className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-bold"
                              >
                                صدور فاکتور از طرح درمان
                              </button>
                            )
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {subTab === "rx" && canReadClinical && (
                <div className="space-y-4">
                  {canWriteClinical && (
                    <form onSubmit={handleAddPrescription} className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                      <input
                        type="text"
                        required
                        value={rxDiagnosis}
                        onChange={(e) => setRxDiagnosis(e.target.value)}
                        placeholder="تشخیص کلینیکی"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={rxDrugName}
                        onChange={(e) => setRxDrugName(e.target.value)}
                        placeholder="نام دارو و دوز (مثال: آموکسی‌سیلین ۵۰۰)"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="text"
                        value={rxDrugDose}
                        onChange={(e) => setRxDrugDose(e.target.value)}
                        placeholder="نحوه مصرف"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={rxDrugDuration}
                          onChange={(e) => setRxDrugDuration(e.target.value)}
                          placeholder="مدت مصرف"
                          className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-extrabold"
                        >
                          ثبت نسخه
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-3">
                    {(activePatient.prescriptions || []).map((rx) => (
                      <div
                        key={rx.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-extrabold">
                          <span className="text-teal-700 dark:text-teal-400">{rx.diagnosis}</span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                rx.reviewStatus === "clinician_approved"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              {rx.reviewStatus === "clinician_approved"
                                ? `تایید پزشک: ${rx.reviewedBy || ""}`
                                : "پیش‌نویس (منتظر تایید پزشک)"}
                            </span>
                            <span className="font-mono text-slate-400">
                              {rx.id} • {rx.date}
                            </span>
                          </div>
                        </div>
                        <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                          {rx.drugs.map((d, i) => (
                            <li key={i}>
                              {d.name} — {d.dose} ({d.duration})
                            </li>
                          ))}
                        </ul>
                        {canApproveRx && rx.reviewStatus !== "clinician_approved" && (
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleApprovePrescription(rx.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تایید بالینی نسخه</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {subTab === "consents" && (
                <div className="space-y-4 text-xs">
                  {canWritePatient && consentTemplates.length > 0 && (
                    <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap gap-3 items-center">
                      <select
                        value={selectedTplKey}
                        onChange={(e) => setSelectedTplKey(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                      >
                        {consentTemplates.map((t) => (
                          <option key={t.id} value={t.key}>
                            {t.title} (نسخه {t.version})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleIssueConsent()}
                        className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold"
                      >
                        صدور فرم رضایت‌نامه برای بیمار
                      </button>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {consentDocs.map((doc) => (
                      <div key={doc.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                        <div className="flex justify-between font-extrabold">
                          <span>{doc.title} (نسخه {doc.version})</span>
                          <span className={doc.acknowledgedByPatient ? "text-emerald-600" : "text-amber-600"}>
                            {doc.acknowledgedByPatient
                              ? `تایید شده توسط بیمار (${doc.acknowledgedAt})`
                              : "در انتظار تایید بیمار در پورتال"}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{doc.bodySnapshot}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {subTab === "photos" && canReadClinical && (
                <div className="space-y-5">
                  {canAccessPrivateStorage && canWriteClinical && (
                    <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 font-extrabold text-teal-800 dark:text-teal-300">
                        <Lock className="w-4 h-4" />
                        <span>مخزن فایل محرمانه بالینی (لینک دسترسی امضاشده با زمان انقضا)</span>
                      </div>
                      <label className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold cursor-pointer flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>آپلود در مخزن محرمانه</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleUploadPrivatePhoto(e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}

                  {privateFiles.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {privateFiles.map((pf) => (
                        <div key={pf.id} className="p-3 rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/30 dark:bg-teal-950/20 flex items-center justify-between">
                          <div>
                            <p className="font-extrabold">{pf.fileName}</p>
                            <span className="text-[11px] text-slate-400">مخزن خصوصی ({pf.provider})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLightboxImage({ url: pf.signedUrl, title: pf.fileName })}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-bold flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>مشاهده امن</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {canWriteClinical && (
                    <form onSubmit={handleSaveMedicalPhoto} className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800 items-center">
                      <input
                        type="text"
                        value={photoTitle}
                        onChange={(e) => setPhotoTitle(e.target.value)}
                        placeholder="عنوان تصویر (مثال: OPG فک بالا)"
                        className="sm:col-span-5 px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <label className="sm:col-span-4 px-3 py-2.5 rounded-xl bg-white dark:bg-[#121c20] border border-dashed border-teal-500 text-teal-700 dark:text-teal-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>{uploadingPhoto ? "در حال آپلود..." : photoUrl ? "تصویر آماده ثبت است" : "انتخاب فایل رادیوگرافی"}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleUploadMedicalPhoto(e)}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={saving || uploadingPhoto || !photoUrl}
                        className="sm:col-span-3 px-4 py-2.5 rounded-xl bg-teal-700 disabled:opacity-50 text-white text-xs font-extrabold"
                      >
                        افزودن به پرونده
                      </button>
                    </form>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(activePatient.medicalPhotos || []).map((photo) => (
                      <div
                        key={photo.id}
                        className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-900/60"
                      >
                        <div className="aspect-video bg-slate-900">
                          <ImageWithFallback
                            src={photo.imageUrl}
                            alt={photo.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-3 flex items-center justify-between">
                          <div>
                            <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                              {photo.title}
                            </p>
                            <span className="text-[11px] text-slate-400">{photo.date}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({ url: photo.imageUrl, title: photo.title })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>نمایش بزرگ</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {subTab === "chat" && (
                <div className="space-y-4">
                  <div className="space-y-2.5 max-h-64 overflow-y-auto p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                    {(activePatient.chat || []).length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        هنوز پیامی در پرونده این بیمار ثبت نشده است.
                      </p>
                    ) : (
                      (activePatient.chat || []).map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-3 rounded-xl text-xs max-w-[85%] ${
                            msg.sender === "clinic"
                              ? "bg-teal-700 text-white mr-auto"
                              : "bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 ml-auto"
                          }`}
                        >
                          <p className="leading-relaxed">{msg.text}</p>
                          <span className="text-[10px] opacity-75 block mt-1">
                            {msg.date} • {msg.time}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendChatReply} className="flex gap-2">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="پاسخ یا پیگیری برای بیمار بنویسید..."
                      className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={saving || !chatText.trim()}
                      className="px-4 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-extrabold flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>ارسال</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">لطفاً یک بیمار را انتخاب کنید.</p>
          )}
        </div>
      </div>

      {/* Add Patient Modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="تشکیل پرونده جدید بیمار"
      >
        <form onSubmit={handleCreatePatient} className="space-y-4 text-right">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newPatient.fullName}
              onChange={(e) => setNewPatient((p) => ({ ...p, fullName: e.target.value }))}
              placeholder="نام و نام خانوادگی *"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              type="tel"
              required
              dir="ltr"
              value={newPatient.phone}
              onChange={(e) => setNewPatient((p) => ({ ...p, phone: e.target.value }))}
              placeholder="09123456789 *"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-left"
            />
            <input
              type="text"
              required
              dir="ltr"
              value={newPatient.nationalId}
              onChange={(e) => setNewPatient((p) => ({ ...p, nationalId: e.target.value }))}
              placeholder="کد ملی ۱۰ رقمی *"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-left"
            />
            <input
              type="email"
              dir="ltr"
              value={newPatient.email}
              onChange={(e) => setNewPatient((p) => ({ ...p, email: e.target.value }))}
              placeholder="ایمیل (برای ورود پورتال بیمار)"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-left"
            />
            <input
              type="number"
              value={newPatient.age}
              onChange={(e) => setNewPatient((p) => ({ ...p, age: Number(e.target.value) || 30 }))}
              placeholder="سن"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <select
              value={newPatient.gender}
              onChange={(e) =>
                setNewPatient((p) => ({ ...p, gender: e.target.value as "female" | "male" }))
              }
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <option value="female">زن</option>
              <option value="male">مرد</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={newPatient.history}
            onChange={(e) => setNewPatient((p) => ({ ...p, history: e.target.value }))}
            placeholder="سوابق پزشکی، بیماری‌های زمینه‌ای و حساسیت دارویی..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs resize-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-teal-700 text-white text-xs font-extrabold"
            >
              {saving ? "در حال ثبت..." : "ثبت پرونده"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeletePatient()}
        title="حذف پرونده بیمار"
        message={`آیا از حذف کامل پرونده «${deleteTarget?.fullName || ""}» مطمئن هستید؟`}
        confirmLabel="حذف پرونده"
        loading={saving}
      />

      <ImageLightbox
        open={Boolean(lightboxImage)}
        onClose={() => setLightboxImage(null)}
        imageUrl={lightboxImage?.url || ""}
        title={lightboxImage?.title}
      />
    </div>
  );
}
