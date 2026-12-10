import { Router } from "express";
import {
  clinicalVisitNoteSchema,
  odontogramUpdateSchema,
  patientChatMessageSchema,
  patientCreateSchema,
  patientDocumentCreateSchema,
  patientUpdateSchema,
  prescriptionCreateSchema,
  treatmentItemSchema
} from "../../../src/schemas";
import { requireStaff, type AuthenticatedRequest } from "../../middleware/auth";
import { AppError, asyncHandler } from "../../middleware/errors";
import { validateBody } from "../../middleware/validate";
import {
  createPatient,
  deletePatient,
  findPatientById,
  generateId,
  listBookings,
  listInvoices,
  listPatients,
  listTransactions,
  logActivity,
  updatePatient
} from "../../store";

export const adminPatientsRouter = Router();

adminPatientsRouter.get(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const gender = typeof req.query.gender === "string" ? req.query.gender : "";
    const sort = typeof req.query.sort === "string" ? req.query.sort : "newest";
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

    const all = await listPatients();
    const filtered = all.filter((p) => {
      if (gender && gender !== "all" && p.gender !== gender) return false;
      if (
        search &&
        !p.fullName.toLowerCase().includes(search) &&
        !p.phone.includes(search) &&
        !(p.nationalId || "").includes(search)
      ) {
        return false;
      }
      return true;
    });

    if (sort === "name") {
      filtered.sort((a, b) => a.fullName.localeCompare(b.fullName, "fa"));
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = filtered.slice((page - 1) * limit, page * limit);

    res.json({ data: { items, total, page, limit, totalPages } });
  })
);

adminPatientsRouter.get(
  "/:id",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const [bookings, transactions, invoices] = await Promise.all([
      listBookings(),
      listTransactions(),
      listInvoices(patient.id)
    ]);

    res.json({
      data: {
        patient,
        bookings: bookings.filter((b) => b.patientId === patient.id || b.phone === patient.phone),
        transactions: transactions.filter((t) => t.patientId === patient.id),
        invoices
      }
    });
  })
);

adminPatientsRouter.post(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientCreateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const input = req.body as ReturnType<typeof patientCreateSchema.parse>;
    const created = await createPatient(input);

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "CREATE_PATIENT",
      entity: "patient",
      entityId: created.id,
      details: created.fullName
    });

    res.status(201).json({ data: created });
  })
);

adminPatientsRouter.put(
  "/:id",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientUpdateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patch = req.body as ReturnType<typeof patientUpdateSchema.parse>;
    const updated = await updatePatient(String(req.params.id), patch);
    if (!updated) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "UPDATE_PATIENT",
      entity: "patient",
      entityId: updated.id
    });

    res.json({ data: updated });
  })
);

adminPatientsRouter.delete(
  "/:id",
  requireStaff(["admin"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const ok = await deletePatient(id);
    if (!ok) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "DELETE_PATIENT",
      entity: "patient",
      entityId: id
    });

    res.json({ data: { deleted: true } });
  })
);

adminPatientsRouter.put(
  "/:id/odontogram",
  requireStaff(["admin", "doctor"]),
  validateBody(odontogramUpdateSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { dentalChart } = req.body as ReturnType<typeof odontogramUpdateSchema.parse>;
    const updated = await updatePatient(String(req.params.id), { dentalChart });
    if (!updated) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    await logActivity({
      actorId: req.staffUser!.sub,
      actorUsername: req.staffUser!.username,
      actorRole: req.staffUser!.role,
      action: "UPDATE_ODONTOGRAM",
      entity: "patient",
      entityId: updated.id
    });

    res.json({ data: updated });
  })
);

adminPatientsRouter.post(
  "/:id/treatments",
  requireStaff(["admin", "doctor"]),
  validateBody(treatmentItemSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const input = req.body as ReturnType<typeof treatmentItemSchema.parse>;
    const item = { id: generateId("tp"), ...input, createdAt: new Date().toISOString() };
    const updated = await updatePatient(patient.id, {
      treatmentPlan: [...patient.treatmentPlan, item]
    });
    res.status(201).json({ data: updated });
  })
);

adminPatientsRouter.put(
  "/:id/treatments/:treatmentId",
  requireStaff(["admin", "doctor"]),
  validateBody(treatmentItemSchema.partial()),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const treatmentId = String(req.params.treatmentId);
    const patch = req.body as Partial<ReturnType<typeof treatmentItemSchema.parse>>;
    const nextPlan = patient.treatmentPlan.map((t) => (t.id === treatmentId ? { ...t, ...patch } : t));
    const updated = await updatePatient(patient.id, { treatmentPlan: nextPlan });
    res.json({ data: updated });
  })
);

adminPatientsRouter.delete(
  "/:id/treatments/:treatmentId",
  requireStaff(["admin", "doctor"]),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");
    const treatmentId = String(req.params.treatmentId);
    const updated = await updatePatient(patient.id, {
      treatmentPlan: patient.treatmentPlan.filter((t) => t.id !== treatmentId)
    });
    res.json({ data: updated });
  })
);

adminPatientsRouter.post(
  "/:id/visit-notes",
  requireStaff(["admin", "doctor"]),
  validateBody(clinicalVisitNoteSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const input = req.body as ReturnType<typeof clinicalVisitNoteSchema.parse>;
    const note = { id: generateId("vn"), ...input };
    const updated = await updatePatient(patient.id, {
      visitNotes: [note, ...patient.visitNotes]
    });
    res.status(201).json({ data: updated });
  })
);

adminPatientsRouter.post(
  "/:id/prescriptions",
  requireStaff(["admin", "doctor"]),
  validateBody(prescriptionCreateSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const input = req.body as ReturnType<typeof prescriptionCreateSchema.parse>;
    const rx = { id: generateId("rx"), ...input };
    const updated = await updatePatient(patient.id, {
      prescriptions: [rx, ...patient.prescriptions]
    });
    res.status(201).json({ data: updated });
  })
);

adminPatientsRouter.post(
  "/:id/documents",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientDocumentCreateSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const input = req.body as ReturnType<typeof patientDocumentCreateSchema.parse>;
    const doc = { id: generateId("doc"), ...input, uploadedAt: new Date().toISOString() };
    const updated = await updatePatient(patient.id, {
      documents: [doc, ...patient.documents]
    });
    res.status(201).json({ data: updated });
  })
);

adminPatientsRouter.post(
  "/:id/chat",
  requireStaff(["admin", "doctor", "receptionist"]),
  validateBody(patientChatMessageSchema),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const { text } = req.body as { text: string };
    const msg = {
      id: generateId("ch"),
      sender: "clinic" as const,
      text,
      createdAt: new Date().toISOString(),
      read: true
    };
    const nextChat = patient.chat.map((m) => (m.sender === "patient" ? { ...m, read: true } : m));
    nextChat.push(msg);

    await updatePatient(patient.id, { chat: nextChat });
    res.status(201).json({ data: msg });
  })
);

adminPatientsRouter.post(
  "/:id/chat/read",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req, res) => {
    const patient = await findPatientById(String(req.params.id));
    if (!patient) throw new AppError(404, "PATIENT_NOT_FOUND", "پرونده بیمار یافت نشد.");

    const nextChat = patient.chat.map((m) => ({ ...m, read: true }));
    await updatePatient(patient.id, { chat: nextChat });
    res.json({ data: { ok: true } });
  })
);
