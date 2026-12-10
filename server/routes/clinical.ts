import crypto from "crypto";
import express from "express";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  PATIENT_COOKIE_NAME,
  type AuthenticatedRequest,
  extractToken,
  isTokenRevoked,
  recordAuditLog,
  requirePermission,
  staffHasPermission,
  verifySessionSignature,
} from "../auth";
import { ensurePersistenceMode, getMemoryStore } from "../db";
import {
  ConsentDocument,
  EquipmentAsset,
  InventoryItem,
  InventoryLedger,
  Invoice,
  LabCase,
  Patient,
  PeriodontalRecordModel,
  PurchaseOrder,
  SterilizationCycle,
  Supplier,
  TreatmentPlan,
} from "../models";
import {
  createSignedPrivateFileUrl,
  getPrivateClinicalFile,
  listPatientPrivateFiles,
  storePrivateClinicalFile,
  verifySignedPrivateFileToken,
} from "../storage";
import {
  loadAllConsentDocuments,
  loadAllConsentTemplates,
  loadAllEquipment,
  loadAllInventory,
  loadAllInventoryLedger,
  loadAllLabCases,
  loadAllPatients,
  loadAllPeriodontal,
  loadAllPurchaseOrders,
  loadAllSterilization,
  loadAllSuppliers,
  loadAllTreatmentPlans,
} from "../storeHelpers";
import type {
  ClinicalNoteRecord,
  ConsentDocumentRecord,
  EquipmentAssetRecord,
  InventoryItemRecord,
  InventoryLedgerRecord,
  InvoiceRecord,
  LabCaseRecord,
  MedicalAlertRecord,
  PatientRecord,
  PeriodontalRecord,
  PrescriptionRecord,
  PurchaseOrderRecord,
  SterilizationCycleRecord,
  SupplierRecord,
  ToothSurfaceMark,
  TreatmentPlanRecord,
} from "../types";
import { calculateInvoiceTotals, validateImageUpload } from "../validation";

const router = express.Router();

// --- Expanded Patient EHR (Alerts, Versioned Notes, Surface Chart, Periodontal, Consents) ---
router.post(
  "/clinical/patients/:patientId/alerts",
  requirePermission("clinical:write"),
  async (req: AuthenticatedRequest, res) => {
    const { patientId } = req.params;
    const schema = z.object({
      type: z.enum(["allergy", "medication", "condition", "warning"]),
      title: z.string().trim().min(2).max(200),
      severity: z.enum(["low", "moderate", "critical"]).default("moderate"),
      notes: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات هشدار پزشکی نامعتبر است." });

    const patients = await loadAllPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

    const alert: MedicalAlertRecord = {
      id: `ALT-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      ...parsed.data,
      authoredBy: req.staff?.fullName || req.staff?.username || "پزشک",
      authoredAt: new Date().toISOString(),
      active: true,
    };

    const nextAlerts = [alert, ...(patient.medicalAlerts || [])];
    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await Patient.findOneAndUpdate({ id: patientId }, { $set: { medicalAlerts: nextAlerts } });
    } else {
      const idx = getMemoryStore().patients.findIndex((p) => p.id === patientId);
      if (idx !== -1) getMemoryStore().patients[idx].medicalAlerts = nextAlerts;
    }

    await recordAuditLog({
      actor: req.staff,
      action: "ehr.alert_add",
      resourceType: "patient",
      resourceId: patientId,
      summary: `ثبت هشدار پزشکی (${alert.severity}) برای بیمار ${patientId}`,
    });

    return res.status(201).json({ ok: true, alert, medicalAlerts: nextAlerts });
  }
);

router.post(
  "/clinical/patients/:patientId/notes",
  requirePermission("clinical:write"),
  async (req: AuthenticatedRequest, res) => {
    const { patientId } = req.params;
    const schema = z.object({
      visitDate: z.string().trim().min(4).max(30),
      chiefComplaint: z.string().trim().max(300).optional(),
      text: z.string().trim().min(3).max(4000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: "متن یادداشت بالینی نامعتبر است." });

    const patients = await loadAllPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

    const now = new Date().toISOString();
    const author = req.staff?.fullName || req.staff?.username || "پزشک";
    const note: ClinicalNoteRecord = {
      id: `CN-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      visitDate: parsed.data.visitDate,
      authorName: author,
      authorRole: req.staff?.role,
      chiefComplaint: parsed.data.chiefComplaint,
      currentText: parsed.data.text,
      createdAt: now,
      revisions: [
        {
          version: 1,
          text: parsed.data.text,
          editedBy: author,
          editedAt: now,
          reason: "ثبت اولیه یادداشت بالینی",
        },
      ],
    };

    const nextNotes = [note, ...(patient.clinicalNotes || [])];
    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await Patient.findOneAndUpdate({ id: patientId }, { $set: { clinicalNotes: nextNotes } });
    } else {
      const idx = getMemoryStore().patients.findIndex((p) => p.id === patientId);
      if (idx !== -1) getMemoryStore().patients[idx].clinicalNotes = nextNotes;
    }

    await recordAuditLog({
      actor: req.staff,
      action: "ehr.note_create",
      resourceType: "clinical_note",
      resourceId: note.id,
      summary: `ثبت یادداشت بالینی نسخه ۱ برای بیمار ${patientId}`,
    });

    return res.status(201).json({ ok: true, note, clinicalNotes: nextNotes });
  }
);

// Append-only versioned amendment (never overwrites prior note revisions)
router.put(
  "/clinical/patients/:patientId/notes/:noteId",
  requirePermission("clinical:write"),
  async (req: AuthenticatedRequest, res) => {
    const { patientId, noteId } = req.params;
    const schema = z.object({
      text: z.string().trim().min(3).max(4000),
      reason: z.string().trim().min(2).max(200),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: "متن و دلیل اصلاح یادداشت الزامی است." });

    const patients = await loadAllPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

    const notes = [...(patient.clinicalNotes || [])];
    const targetIdx = notes.findIndex((n) => n.id === noteId);
    if (targetIdx === -1) return res.status(404).json({ ok: false, error: "یادداشت بالینی یافت نشد." });

    const existing = notes[targetIdx];
    const nextVersion = (existing.revisions?.length || 1) + 1;
    const updatedNote: ClinicalNoteRecord = {
      ...existing,
      currentText: parsed.data.text,
      revisions: [
        ...(existing.revisions || []),
        {
          version: nextVersion,
          text: parsed.data.text,
          editedBy: req.staff?.fullName || req.staff?.username || "پزشک",
          editedAt: new Date().toISOString(),
          reason: parsed.data.reason,
        },
      ],
    };
    notes[targetIdx] = updatedNote;

    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await Patient.findOneAndUpdate({ id: patientId }, { $set: { clinicalNotes: notes } });
    } else {
      const idx = getMemoryStore().patients.findIndex((p) => p.id === patientId);
      if (idx !== -1) getMemoryStore().patients[idx].clinicalNotes = notes;
    }

    await recordAuditLog({
      actor: req.staff,
      action: "ehr.note_amend",
      resourceType: "clinical_note",
      resourceId: noteId,
      summary: `ثبت اصلاحیه نسخه ${nextVersion} برای یادداشت بیمار ${patientId}`,
    });

    return res.json({ ok: true, note: updatedNote, clinicalNotes: notes });
  }
);

// Tooth surface odontogram update
router.put(
  "/clinical/patients/:patientId/surface-chart",
  requirePermission("clinical:write"),
  async (req: AuthenticatedRequest, res) => {
    const { patientId } = req.params;
    const schema = z.object({
      toothNumber: z.coerce.number().int().min(1).max(32),
      surface: z.enum(["M", "O", "D", "B", "L"]),
      condition: z.enum(["healthy", "filled", "decayed", "missing", "crowned"]),
      status: z.enum(["planned", "completed"]).default("planned"),
      procedure: z.string().trim().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات سطح دندان نامعتبر است." });

    const patients = await loadAllPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

    const key = String(parsed.data.toothNumber);
    const nextSurfaceChart: Record<string, ToothSurfaceMark[]> = { ...(patient.surfaceChart || {}) };
    const existingToothMarks = (nextSurfaceChart[key] || []).filter((m) => m.surface !== parsed.data.surface);

    if (parsed.data.condition !== "healthy") {
      existingToothMarks.push({
        surface: parsed.data.surface,
        condition: parsed.data.condition,
        status: parsed.data.status,
        procedure: parsed.data.procedure,
        updatedAt: new Date().toISOString().slice(0, 10),
        updatedBy: req.staff?.username || "staff",
      });
    }
    nextSurfaceChart[key] = existingToothMarks;

    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await Patient.findOneAndUpdate({ id: patientId }, { $set: { surfaceChart: nextSurfaceChart } });
    } else {
      const idx = getMemoryStore().patients.findIndex((p) => p.id === patientId);
      if (idx !== -1) getMemoryStore().patients[idx].surfaceChart = nextSurfaceChart;
    }

    return res.json({ ok: true, surfaceChart: nextSurfaceChart });
  }
);

// Periodontal Chart Endpoints
router.get(
  "/clinical/patients/:patientId/periodontal",
  requirePermission("clinical:read"),
  async (req, res) => {
    const all = await loadAllPeriodontal();
    const list = all.filter((r) => r.patientId === req.params.patientId);
    return res.json({ ok: true, records: list });
  }
);

router.post(
  "/clinical/patients/:patientId/periodontal",
  requirePermission("clinical:write"),
  async (req: AuthenticatedRequest, res) => {
    const { patientId } = req.params;
    const schema = z.object({
      visitDate: z.string().trim().min(4).max(30),
      plaqueIndexPercent: z.coerce.number().min(0).max(100),
      bleedingIndexPercent: z.coerce.number().min(0).max(100),
      summaryNotes: z.string().trim().max(1000).optional(),
      entries: z
        .array(
          z.object({
            toothNumber: z.coerce.number().int().min(1).max(32),
            probingDepthMm: z.tuple([
              z.coerce.number().min(0).max(15),
              z.coerce.number().min(0).max(15),
              z.coerce.number().min(0).max(15),
              z.coerce.number().min(0).max(15),
              z.coerce.number().min(0).max(15),
              z.coerce.number().min(0).max(15),
            ]),
            bleedingOnProbing: z.boolean().default(false),
            recessionMm: z.coerce.number().min(0).max(15).default(0),
            mobilityGrade: z.coerce.number().int().min(0).max(3).default(0),
            furcationGrade: z.coerce.number().int().min(0).max(3).default(0),
          })
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: "داده‌های چارت پریودنتال نامعتبر است." });

    const record: PeriodontalRecord = {
      id: `PERIO-${Date.now()}`,
      patientId,
      visitDate: parsed.data.visitDate,
      authoredBy: req.staff?.fullName || req.staff?.username || "پزشک",
      plaqueIndexPercent: parsed.data.plaqueIndexPercent,
      bleedingIndexPercent: parsed.data.bleedingIndexPercent,
      summaryNotes: parsed.data.summaryNotes,
      entries: parsed.data.entries.map((e) => ({
        toothNumber: e.toothNumber,
        probingDepthMm: [
          Number(e.probingDepthMm[0] ?? 0),
          Number(e.probingDepthMm[1] ?? 0),
          Number(e.probingDepthMm[2] ?? 0),
          Number(e.probingDepthMm[3] ?? 0),
          Number(e.probingDepthMm[4] ?? 0),
          Number(e.probingDepthMm[5] ?? 0),
        ] as [number, number, number, number, number, number],
        bleedingOnProbing: e.bleedingOnProbing,
        recessionMm: e.recessionMm,
        mobilityGrade: e.mobilityGrade as 0 | 1 | 2 | 3,
        furcationGrade: e.furcationGrade as 0 | 1 | 2 | 3,
      })),
      createdAt: new Date().toISOString(),
    };

    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") await new PeriodontalRecordModel(record).save();
    else getMemoryStore().periodontalRecords.unshift(record);

    return res.status(201).json({ ok: true, record });
  }
);

// Consent Templates & Versioned Consent Documents
router.get("/clinical/consents/:patientId", requirePermission("clinical:read", "patients:read"), async (req, res) => {
  const [templates, docs] = await Promise.all([loadAllConsentTemplates(), loadAllConsentDocuments()]);
  return res.json({
    ok: true,
    templates,
    documents: docs.filter((d) => d.patientId === req.params.patientId),
  });
});

router.post(
  "/clinical/consents/:patientId",
  requirePermission("clinical:write", "patients:write"),
  async (req: AuthenticatedRequest, res) => {
    const { patientId } = req.params;
    const schema = z.object({
      templateKey: z.string().trim().min(1),
      acknowledgedByPatient: z.boolean().default(false),
      confirmationMethod: z.enum(["clinic_portal_confirmation", "in_clinic_paper", "pending"]).default("pending"),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات فرم رضایت‌نامه نامعتبر است." });

    const templates = await loadAllConsentTemplates();
    const tpl = templates.find((t) => t.key === parsed.data.templateKey);
    if (!tpl) return res.status(404).json({ ok: false, error: "قالب رضایت‌نامه یافت نشد." });

    const doc: ConsentDocumentRecord = {
      id: `CD-${Date.now()}`,
      patientId,
      templateKey: tpl.key,
      title: tpl.title,
      version: tpl.version,
      bodySnapshot: tpl.body,
      acknowledgedByPatient: parsed.data.acknowledgedByPatient,
      acknowledgedAt: parsed.data.acknowledgedByPatient ? new Date().toISOString().slice(0, 10) : undefined,
      confirmationMethod: parsed.data.confirmationMethod,
      witnessStaff: req.staff?.fullName || req.staff?.username,
      createdAt: new Date().toISOString(),
    };

    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") await new ConsentDocument(doc).save();
    else getMemoryStore().consentDocuments.unshift(doc);
    return res.status(201).json({ ok: true, document: doc });
  }
);

// --- Expanded Treatment Plans (7 Statuses, Sessions, Invoice Generation) ---
router.get("/clinical/treatment-plans", requirePermission("clinical:read", "billing:read"), async (req, res) => {
  const patientId = typeof req.query.patientId === "string" ? req.query.patientId : undefined;
  const all = await loadAllTreatmentPlans();
  return res.json({
    ok: true,
    plans: patientId ? all.filter((p) => p.patientId === patientId) : all,
  });
});

router.post("/clinical/treatment-plans", requirePermission("clinical:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    patientId: z.string().trim().min(1),
    title: z.string().trim().min(2).max(200),
    dentistId: z.string().trim().optional(),
    dentistName: z.string().trim().optional(),
    status: z
      .enum(["draft", "proposed", "awaiting_approval", "approved", "in_progress", "completed", "cancelled"])
      .default("proposed"),
    priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
    toothNumbers: z.array(z.coerce.number().int().min(1).max(32)).default([]),
    estimatedSessions: z.coerce.number().int().min(1).max(50).default(1),
    items: z
      .array(
        z.object({
          id: z.union([z.number(), z.string()]).optional(),
          title: z.string().trim().min(1),
          cost: z.coerce.number().min(0),
          status: z.enum(["planned", "in_progress", "completed"]).default("planned"),
          toothNumber: z.coerce.number().int().min(1).max(32).optional(),
          sessions: z.coerce.number().int().min(1).optional(),
        })
      )
      .min(1),
    notes: z.string().trim().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "اطلاعات طرح درمان نامعتبر است." });

  const items = parsed.data.items.map((it, idx) => ({
    ...it,
    id: it.id ?? `tpi-${Date.now()}-${idx}`,
  }));
  const totalCost = items.reduce((s, i) => s + Math.round(i.cost), 0);
  const now = new Date().toISOString();

  const plan: TreatmentPlanRecord = {
    id: `TP-${Date.now()}`,
    patientId: parsed.data.patientId,
    title: parsed.data.title,
    dentistId: parsed.data.dentistId,
    dentistName: parsed.data.dentistName || req.staff?.fullName,
    status: parsed.data.status,
    priority: parsed.data.priority,
    toothNumbers: parsed.data.toothNumbers,
    estimatedSessions: parsed.data.estimatedSessions,
    completedSessions: 0,
    items,
    totalCost,
    notes: parsed.data.notes,
    createdAt: now,
    updatedAt: now,
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new TreatmentPlan(plan).save();
  else getMemoryStore().treatmentPlans.unshift(plan);

  await recordAuditLog({
    actor: req.staff,
    action: "treatment_plan.create",
    resourceType: "treatment_plan",
    resourceId: plan.id,
    summary: `ایجاد طرح درمان ${plan.title} برای بیمار ${plan.patientId}`,
  });

  return res.status(201).json({ ok: true, plan });
});

router.patch("/clinical/treatment-plans/:id", requirePermission("clinical:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const schema = z.object({
    status: z
      .enum(["draft", "proposed", "awaiting_approval", "approved", "in_progress", "completed", "cancelled"])
      .optional(),
    completedSessions: z.coerce.number().int().min(0).max(50).optional(),
    notes: z.string().trim().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "مقادیر بروزرسانی نامعتبر است." });

  const updates = { ...parsed.data, updatedAt: new Date().toISOString() };
  const mode = await ensurePersistenceMode();
  let updated: TreatmentPlanRecord | null = null;
  if (mode === "mongodb") {
    updated = (await TreatmentPlan.findOneAndUpdate({ id }, { $set: updates }, { new: true, projection: { _id: 0, __v: 0 } }).lean()) as unknown as TreatmentPlanRecord | null;
  } else {
    const idx = getMemoryStore().treatmentPlans.findIndex((p) => p.id === id);
    if (idx !== -1) {
      getMemoryStore().treatmentPlans[idx] = { ...getMemoryStore().treatmentPlans[idx], ...updates };
      updated = getMemoryStore().treatmentPlans[idx];
    }
  }
  if (!updated) return res.status(404).json({ ok: false, error: "طرح درمان یافت نشد." });
  return res.json({ ok: true, plan: updated });
});

router.post(
  "/clinical/treatment-plans/:id/create-invoice",
  requirePermission("billing:write", "clinical:write"),
  async (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const plans = await loadAllTreatmentPlans();
    const plan = plans.find((p) => p.id === id);
    if (!plan) return res.status(404).json({ ok: false, error: "طرح درمان یافت نشد." });

    const patients = await loadAllPatients();
    const patient = patients.find((p) => p.id === plan.patientId);
    if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

    const calc = calculateInvoiceTotals(
      plan.items.map((item) => ({ title: item.title, quantity: 1, unitPrice: item.cost })),
      Number(req.body?.discountPercent || 0),
      Number(req.body?.taxRate || 0),
      0
    );

    const invId = `INV-${Date.now()}`;
    const created: InvoiceRecord = {
      id: invId,
      invoiceNumber: `DF-${invId.slice(-6)}`,
      patientId: patient.id,
      patientName: patient.fullName,
      patientPhone: patient.phone,
      treatmentPlanId: plan.id,
      dentistId: plan.dentistId,
      branchId: "branch-main",
      items: calc.items,
      subtotal: calc.subtotal,
      discountPercent: calc.discountPercent,
      discountAmount: calc.discountAmount,
      taxRate: calc.taxRate,
      taxAmount: calc.taxAmount,
      totalAmount: calc.totalAmount,
      paidAmount: 0,
      refundedAmount: 0,
      remainingAmount: calc.remainingAmount,
      status: "unpaid",
      installments: [],
      payments: [],
      refunds: [],
      date: new Date().toISOString().slice(0, 10),
      notes: `ایجاد شده از طرح درمان ${plan.title}`,
      createdAt: new Date().toISOString(),
    };

    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await new Invoice(created).save();
      await TreatmentPlan.findOneAndUpdate({ id: plan.id }, { $set: { invoiceId: invId } });
    } else {
      getMemoryStore().invoices.unshift(created);
      const pIdx = getMemoryStore().treatmentPlans.findIndex((tp) => tp.id === plan.id);
      if (pIdx !== -1) getMemoryStore().treatmentPlans[pIdx].invoiceId = invId;
    }

    return res.status(201).json({ ok: true, invoice: created });
  }
);

// Clinician Prescription Review Gate (requires prescriptions:approve)
router.post(
  "/clinical/patients/:patientId/prescriptions/:rxId/approve",
  requirePermission("prescriptions:approve"),
  async (req: AuthenticatedRequest, res) => {
    const { patientId, rxId } = req.params;
    const patients = await loadAllPatients();
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) return res.status(404).json({ ok: false, error: "بیمار یافت نشد." });

    const list = [...(patient.prescriptions || [])];
    const rxIdx = list.findIndex((r) => r.id === rxId);
    if (rxIdx === -1) return res.status(404).json({ ok: false, error: "نسخه یافت نشد." });

    const updatedRx: PrescriptionRecord = {
      ...list[rxIdx],
      reviewStatus: "clinician_approved",
      reviewedBy: req.staff?.fullName || req.staff?.username || "دندانپزشک",
      reviewedAt: new Date().toISOString().slice(0, 10),
    };
    list[rxIdx] = updatedRx;

    const mode = await ensurePersistenceMode();
    if (mode === "mongodb") {
      await Patient.findOneAndUpdate({ id: patientId }, { $set: { prescriptions: list } });
    } else {
      const idx = getMemoryStore().patients.findIndex((p) => p.id === patientId);
      if (idx !== -1) getMemoryStore().patients[idx].prescriptions = list;
    }

    await recordAuditLog({
      actor: req.staff,
      action: "prescription.approve",
      resourceType: "prescription",
      resourceId: rxId,
      summary: `تایید بالینی نسخه ${rxId} برای بیمار ${patientId}`,
    });

    return res.json({ ok: true, prescription: updatedRx });
  }
);

// --- Private Clinical File Vault & Signed Download Endpoints ---
router.get(
  "/storage/private/patient/:patientId",
  requirePermission("storage:private", "clinical:read"),
  async (req, res) => {
    const files = await listPatientPrivateFiles(req.params.patientId);
    const withSignedUrls = files.map((f) => ({
      ...f,
      signedUrl: createSignedPrivateFileUrl(f.id, f.patientId, 300),
    }));
    return res.json({ ok: true, files: withSignedUrls });
  }
);

router.post(
  "/storage/private/upload",
  requirePermission("storage:private", "clinical:write"),
  async (req: AuthenticatedRequest, res) => {
    const patientId = String(req.body?.patientId || "").trim();
    const category = (req.body?.category || "radiograph") as "radiograph" | "intraoral" | "document" | "other";
    const dataUrl = typeof req.body?.file === "string" ? req.body.file : req.body?.image;
    const originalName = typeof req.body?.fileName === "string" ? req.body.fileName : "clinical.jpg";

    if (!patientId) return res.status(400).json({ ok: false, error: "شناسه بیمار الزامی است." });
    if (!dataUrl || typeof dataUrl !== "string") return res.status(400).json({ ok: false, error: "فایل ارسال نشده است." });

    const validated = validateImageUpload(dataUrl, originalName);
    if ("error" in validated) return res.status(400).json({ ok: false, error: validated.error });

    const stored = await storePrivateClinicalFile({
      fileName: validated.safeFileName,
      mimeType: validated.mimeType,
      base64Data: validated.base64Data,
      patientId,
      category,
      uploadedBy: req.staff?.username || "staff",
    });

    const signedUrl = createSignedPrivateFileUrl(stored.id, patientId, 600);
    await recordAuditLog({
      actor: req.staff,
      action: "storage.private_upload",
      resourceType: "private_file",
      resourceId: stored.id,
      summary: `آپلود فایل محرمانه بالینی برای بیمار ${patientId}`,
    });

    return res.status(201).json({
      ok: true,
      fileId: stored.id,
      fileName: stored.fileName,
      signedUrl,
    });
  }
);

router.get("/storage/private/:fileId", async (req, res) => {
  const { fileId } = req.params;
  const exp = String(req.query.exp || "");
  const sig = String(req.query.sig || "");

  // Require valid authenticated staff OR owning patient session
  const staffTokenInfo = extractToken(req, ADMIN_COOKIE_NAME);
  const patientTokenInfo = extractToken(req, PATIENT_COOKIE_NAME);
  const staffPayload = staffTokenInfo.token ? verifySessionSignature(staffTokenInfo.token) : null;
  const patientPayload = patientTokenInfo.token ? verifySessionSignature(patientTokenInfo.token) : null;

  let authorizedStaff = false;
  let authorizedPatientId: string | null = null;

  if (staffPayload && staffPayload.role === "admin" && !(await isTokenRevoked(staffPayload.jti))) {
    if (staffPayload.staffRole === "owner" || (staffPayload.permissions || []).includes("storage:private") || (staffPayload.permissions || []).includes("clinical:read")) {
      authorizedStaff = true;
    } else if (staffPayload.permissions === undefined) {
      authorizedStaff = true;
    }
  }
  if (patientPayload && patientPayload.role === "patient" && patientPayload.patientId && !(await isTokenRevoked(patientPayload.jti))) {
    authorizedPatientId = patientPayload.patientId;
  }

  if (!authorizedStaff && !authorizedPatientId) {
    return res.status(401).json({ ok: false, error: "دسترسی به فایل محرمانه نیازمند احراز هویت معتبر است." });
  }

  const file = await getPrivateClinicalFile(fileId);
  if (!file) return res.status(404).json({ ok: false, error: "فایل یافت نشد." });

  if (!authorizedStaff && authorizedPatientId !== file.patientId) {
    return res.status(403).json({ ok: false, error: "شما مجاز به دریافت فایل بیمار دیگر نیستید." });
  }

  if (!verifySignedPrivateFileToken(file.id, file.patientId, exp, sig)) {
    return res.status(403).json({ ok: false, error: "لینک امن دانلود منقضی یا نامعتبر است." });
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", file.mimeType || "image/jpeg");
  return res.send(Buffer.from(file.base64Data, "base64"));
});

// --- Inventory, Suppliers, Purchase Orders, Equipment & Sterilization ---
router.get("/inventory/overview", requirePermission("inventory:read"), async (_req, res) => {
  const [items, ledger, suppliers, purchaseOrders, equipment, sterilizationCycles] = await Promise.all([
    loadAllInventory(),
    loadAllInventoryLedger(),
    loadAllSuppliers(),
    loadAllPurchaseOrders(),
    loadAllEquipment(),
    loadAllSterilization(),
  ]);

  const lowStockItems = items.filter((i) => i.quantityOnHand <= i.minThreshold);
  return res.json({
    ok: true,
    items,
    lowStockCount: lowStockItems.length,
    ledger,
    suppliers,
    purchaseOrders,
    equipment,
    sterilizationCycles,
  });
});

router.post("/inventory/items", requirePermission("inventory:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    sku: z.string().trim().min(2).max(60),
    name: z.string().trim().min(2).max(160),
    category: z.enum(["consumable", "implant", "restorative", "endodontic", "anesthetic", "sterilization"]),
    unit: z.string().trim().min(1).max(30),
    quantityOnHand: z.coerce.number().int().min(0),
    minThreshold: z.coerce.number().int().min(0).default(3),
    lotNumber: z.string().trim().max(60).optional(),
    expiryDate: z.string().trim().max(30).optional(),
    unitCost: z.coerce.number().min(0).default(0),
    supplierId: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات کالای انبار نامعتبر است." });

  const now = new Date().toISOString();
  const item: InventoryItemRecord = {
    id: `INV-ITM-${Date.now()}`,
    ...parsed.data,
    branchId: "branch-main",
    updatedAt: now,
  };
  const ledgerEntry: InventoryLedgerRecord = {
    id: `LED-${Date.now()}`,
    itemId: item.id,
    itemName: item.name,
    movementType: "receipt",
    delta: item.quantityOnHand,
    balanceAfter: item.quantityOnHand,
    reason: "تعریف اولیه کالا در انبار",
    lotNumber: item.lotNumber,
    actorUsername: req.staff?.username || "staff",
    createdAt: now,
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await new InventoryItem(item).save();
    await new InventoryLedger(ledgerEntry).save();
  } else {
    getMemoryStore().inventoryItems.unshift(item);
    getMemoryStore().inventoryLedger.unshift(ledgerEntry);
  }
  return res.status(201).json({ ok: true, item, ledgerEntry });
});

router.post("/inventory/items/:id/adjust", requirePermission("inventory:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const schema = z.object({
    movementType: z.enum(["receipt", "consumption", "adjustment", "transfer"]),
    quantity: z.coerce.number().int().positive("تعداد تغییر باید مثبت باشد."),
    reason: z.string().trim().min(2).max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || "مقادیر نامعتبر است." });

  const delta =
    parsed.data.movementType === "receipt" ? parsed.data.quantity : -parsed.data.quantity;
  const now = new Date().toISOString();
  const mode = await ensurePersistenceMode();

  let updated: InventoryItemRecord | null = null;
  if (mode === "mongodb") {
    const filter = delta < 0 ? { id, quantityOnHand: { $gte: Math.abs(delta) } } : { id };
    updated = (await InventoryItem.findOneAndUpdate(
      filter,
      { $inc: { quantityOnHand: delta }, $set: { updatedAt: now } },
      { new: true, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as InventoryItemRecord | null;

    if (!updated) {
      const exists = await InventoryItem.findOne({ id }, { id: 1 }).lean();
      if (!exists) return res.status(404).json({ ok: false, error: "کالا یافت نشد." });
      return res.status(400).json({ ok: false, error: "موجودی انبار کافی نیست (موجودی منفی مجاز نیست)." });
    }
  } else {
    const mem = getMemoryStore();
    const idx = mem.inventoryItems.findIndex((i) => i.id === id);
    if (idx === -1) return res.status(404).json({ ok: false, error: "کالا یافت نشد." });
    const item = mem.inventoryItems[idx];
    const nextQty = item.quantityOnHand + delta;
    if (nextQty < 0) {
      return res.status(400).json({ ok: false, error: "موجودی انبار کافی نیست (موجودی منفی مجاز نیست)." });
    }
    updated = { ...item, quantityOnHand: nextQty, updatedAt: now };
    mem.inventoryItems[idx] = updated;
  }

  const ledgerEntry: InventoryLedgerRecord = {
    id: `LED-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    itemId: updated.id,
    itemName: updated.name,
    movementType: parsed.data.movementType,
    delta,
    balanceAfter: updated.quantityOnHand,
    reason: parsed.data.reason,
    lotNumber: updated.lotNumber,
    actorUsername: req.staff?.username || "staff",
    createdAt: now,
  };

  if (mode === "mongodb") {
    await new InventoryLedger(ledgerEntry).save();
  } else {
    getMemoryStore().inventoryLedger.unshift(ledgerEntry);
  }

  return res.json({ ok: true, item: updated, ledgerEntry });
});

router.post("/inventory/suppliers", requirePermission("inventory:write"), async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(150),
    contactName: z.string().trim().max(120).optional(),
    phone: z.string().trim().min(5).max(30),
    email: z.string().trim().email().optional().or(z.literal("")),
    category: z.string().trim().min(2).max(120),
    notes: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات تامین‌کننده نامعتبر است." });

  const supplier: SupplierRecord = { id: `SUP-${Date.now()}`, ...parsed.data };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new Supplier(supplier).save();
  else getMemoryStore().suppliers.unshift(supplier);
  return res.status(201).json({ ok: true, supplier });
});

router.post("/inventory/purchase-orders", requirePermission("inventory:write"), async (req, res) => {
  const schema = z.object({
    supplierId: z.string().trim().min(1),
    items: z
      .array(
        z.object({
          itemId: z.string().trim().min(1),
          quantity: z.coerce.number().int().positive(),
          unitCost: z.coerce.number().min(0),
        })
      )
      .min(1),
    notes: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات سفارش خرید نامعتبر است." });

  const [suppliers, invItems] = await Promise.all([loadAllSuppliers(), loadAllInventory()]);
  const supplier = suppliers.find((s) => s.id === parsed.data.supplierId);
  if (!supplier) return res.status(404).json({ ok: false, error: "تامین‌کننده یافت نشد." });

  const resolvedItems = parsed.data.items.map((it) => ({
    itemId: it.itemId,
    itemName: invItems.find((inv) => inv.id === it.itemId)?.name || it.itemId,
    quantity: it.quantity,
    unitCost: it.unitCost,
  }));
  const totalCost = resolvedItems.reduce((s, i) => s + i.quantity * Math.round(i.unitCost), 0);

  const po: PurchaseOrderRecord = {
    id: `PO-${Date.now()}`,
    supplierId: supplier.id,
    supplierName: supplier.name,
    status: "ordered",
    items: resolvedItems,
    totalCost,
    orderedAt: new Date().toISOString().slice(0, 10),
    notes: parsed.data.notes,
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new PurchaseOrder(po).save();
  else getMemoryStore().purchaseOrders.unshift(po);
  return res.status(201).json({ ok: true, purchaseOrder: po });
});

router.post("/inventory/purchase-orders/:id/receive", requirePermission("inventory:write"), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const now = new Date().toISOString();
  const mode = await ensurePersistenceMode();

  let po: PurchaseOrderRecord | null = null;
  if (mode === "mongodb") {
    po = (await PurchaseOrder.findOneAndUpdate(
      { id, status: { $ne: "received" } },
      { $set: { status: "received", receivedAt: now.slice(0, 10) } },
      { new: false, projection: { _id: 0, __v: 0 } }
    ).lean()) as unknown as PurchaseOrderRecord | null;

    if (!po) {
      const exists = await PurchaseOrder.findOne({ id }, { id: 1 }).lean();
      if (!exists) return res.status(404).json({ ok: false, error: "سفارش خرید یافت نشد." });
      return res.status(409).json({ ok: false, error: "این سفارش قبلاً دریافت شده است." });
    }

    for (const line of po.items) {
      const updatedInv = (await InventoryItem.findOneAndUpdate(
        { id: line.itemId },
        { $inc: { quantityOnHand: line.quantity }, $set: { updatedAt: now } },
        { new: true, projection: { _id: 0, __v: 0 } }
      ).lean()) as unknown as InventoryItemRecord | null;
      if (!updatedInv) continue;

      const ledgerEntry: InventoryLedgerRecord = {
        id: `LED-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        itemId: updatedInv.id,
        itemName: updatedInv.name,
        movementType: "receipt",
        delta: line.quantity,
        balanceAfter: updatedInv.quantityOnHand,
        reason: `دریافت سفارش خرید ${po.id}`,
        lotNumber: updatedInv.lotNumber,
        actorUsername: req.staff?.username || "staff",
        createdAt: now,
      };
      await new InventoryLedger(ledgerEntry).save();
    }
  } else {
    const mem = getMemoryStore();
    const pIdx = mem.purchaseOrders.findIndex((p) => p.id === id);
    if (pIdx === -1) return res.status(404).json({ ok: false, error: "سفارش خرید یافت نشد." });
    po = mem.purchaseOrders[pIdx];
    if (po.status === "received") return res.status(409).json({ ok: false, error: "این سفارش قبلاً دریافت شده است." });
    mem.purchaseOrders[pIdx] = { ...po, status: "received", receivedAt: now.slice(0, 10) };

    for (const line of po.items) {
      const idx = mem.inventoryItems.findIndex((i) => i.id === line.itemId);
      if (idx === -1) continue;
      const inv = mem.inventoryItems[idx];
      const nextQty = inv.quantityOnHand + line.quantity;
      mem.inventoryItems[idx] = { ...inv, quantityOnHand: nextQty, updatedAt: now };
      mem.inventoryLedger.unshift({
        id: `LED-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        itemId: inv.id,
        itemName: inv.name,
        movementType: "receipt",
        delta: line.quantity,
        balanceAfter: nextQty,
        reason: `دریافت سفارش خرید ${po.id}`,
        lotNumber: inv.lotNumber,
        actorUsername: req.staff?.username || "staff",
        createdAt: now,
      });
    }
  }

  return res.json({ ok: true, id, status: "received" });
});

router.post("/inventory/equipment", requirePermission("inventory:write"), async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(160),
    serialNumber: z.string().trim().min(2).max(80),
    category: z.string().trim().min(2).max(80),
    roomId: z.string().trim().optional(),
    purchaseDate: z.string().trim().min(4).max(30),
    warrantyUntil: z.string().trim().max(30).optional(),
    lastServiceDate: z.string().trim().max(30).optional(),
    nextServiceDate: z.string().trim().max(30).optional(),
    status: z.enum(["operational", "maintenance_due", "out_of_service"]).default("operational"),
    notes: z.string().trim().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات تجهیز نامعتبر است." });

  const eq: EquipmentAssetRecord = { id: `EQ-${Date.now()}`, ...parsed.data };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new EquipmentAsset(eq).save();
  else getMemoryStore().equipmentAssets.unshift(eq);
  return res.status(201).json({ ok: true, equipment: eq });
});

router.post("/inventory/sterilization", requirePermission("sterilization:write"), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    cycleNumber: z.string().trim().min(2).max(60),
    autoclaveName: z.string().trim().min(2).max(120),
    date: z.string().trim().min(4).max(30),
    time: z.string().trim().min(3).max(20),
    temperatureC: z.coerce.number().min(100).max(160),
    pressureBar: z.coerce.number().min(0.5).max(5),
    durationMin: z.coerce.number().int().min(5).max(180),
    chemicalIndicatorPass: z.boolean(),
    biologicalIndicatorStatus: z.enum(["negative_pass", "pending", "positive_fail"]).default("negative_pass"),
    instrumentPackIds: z.array(z.string().trim().min(1)).min(1),
    notes: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات چرخه استریلیزاسیون نامعتبر است." });

  const cycle: SterilizationCycleRecord = {
    id: `ST-${Date.now()}`,
    ...parsed.data,
    operatorName: req.staff?.fullName || req.staff?.username || "اپراتور استریل",
    createdAt: new Date().toISOString(),
  };

  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new SterilizationCycle(cycle).save();
  else getMemoryStore().sterilizationCycles.unshift(cycle);
  return res.status(201).json({ ok: true, cycle });
});

// --- Dental Laboratory Cases ---
router.get("/lab/cases", requirePermission("lab:read"), async (_req, res) => {
  const cases = await loadAllLabCases();
  // Minimize PII returned: omit patient phone/email/nationalId; expose patientCode & non-sensitive case specs
  return res.json({ ok: true, cases });
});

router.post("/lab/cases", requirePermission("lab:write"), async (req, res) => {
  const schema = z.object({
    labName: z.string().trim().min(2).max(150),
    technicianName: z.string().trim().max(120).optional(),
    category: z.enum(["crown", "bridge", "veneer", "implant_abutment", "aligner", "denture"]),
    patientId: z.string().trim().min(1),
    toothNumbers: z.array(z.coerce.number().int().min(1).max(32)).default([]),
    shade: z.string().trim().max(40).optional(),
    dispatchedAt: z.string().trim().min(4).max(30),
    expectedAt: z.string().trim().min(4).max(30),
    cost: z.coerce.number().min(0).default(0),
    notes: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "اطلاعات پرونده لابراتوار نامعتبر است." });

  const labCase: LabCaseRecord = {
    id: `LAB-${Date.now()}`,
    ...parsed.data,
    patientCode: `DF-${parsed.data.patientId}`,
    status: "sent_to_lab",
  };
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") await new LabCase(labCase).save();
  else getMemoryStore().labCases.unshift(labCase);
  return res.status(201).json({ ok: true, labCase });
});

router.patch("/lab/cases/:id", requirePermission("lab:write"), async (req, res) => {
  const { id } = req.params;
  const schema = z.object({
    status: z.enum(["ordered", "sent_to_lab", "in_lab", "received", "fitted", "rework"]),
    receivedAt: z.string().trim().max(30).optional(),
    notes: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "وضعیت لابراتوار نامعتبر است." });

  const updates: Partial<LabCaseRecord> = {
    status: parsed.data.status,
    ...(parsed.data.receivedAt ? { receivedAt: parsed.data.receivedAt } : {}),
    ...(parsed.data.status === "received" && !parsed.data.receivedAt ? { receivedAt: new Date().toISOString().slice(0, 10) } : {}),
    ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
  };

  const mode = await ensurePersistenceMode();
  let updated: LabCaseRecord | null = null;
  if (mode === "mongodb") {
    updated = (await LabCase.findOneAndUpdate({ id }, { $set: updates }, { new: true, projection: { _id: 0, __v: 0 } }).lean()) as unknown as LabCaseRecord | null;
  } else {
    const idx = getMemoryStore().labCases.findIndex((c) => c.id === id);
    if (idx !== -1) {
      getMemoryStore().labCases[idx] = { ...getMemoryStore().labCases[idx], ...updates };
      updated = getMemoryStore().labCases[idx];
    }
  }
  if (!updated) return res.status(404).json({ ok: false, error: "سفارش لابراتوار یافت نشد." });
  return res.json({ ok: true, labCase: updated });
});

export default router;
