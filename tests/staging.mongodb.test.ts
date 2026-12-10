import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../server";
import { connectDB } from "../server/db";
import {
  Booking,
  ClinicBranch,
  ClinicTask,
  Config,
  ConsentDocument,
  ConsentTemplate,
  DoctorProfile,
  InventoryItem,
  Invoice,
  LabCase,
  Patient,
  PeriodontalRecordModel,
  PurchaseOrder,
  RoomUnit,
  StaffMember,
  StaffSchedule,
  Transaction,
  TreatmentPlan,
} from "../server/models";
import {
  defaultBranches,
  defaultClinicConfig,
  defaultConsentTemplates,
  defaultDoctors,
  defaultRooms,
  defaultSchedules,
  defaultServices,
} from "../server/seed";

const STAGING_URI = (process.env.STAGING_MONGODB_URI || "").trim();
const PROD_URI = (process.env.MONGODB_URI || "").trim();

if (STAGING_URI && PROD_URI && STAGING_URI === PROD_URI) {
  throw new Error(
    "SAFETY ABORT: STAGING_MONGODB_URI must never equal MONGODB_URI. Configure a separate isolated staging database."
  );
}

describe.skipIf(!STAGING_URI)("DentFlow Staging MongoDB Real-DB & Concurrency Verification", () => {
  let prevMongoUri: string | undefined;
  let ownerToken = "";

  beforeAll(async () => {
    prevMongoUri = process.env.MONGODB_URI;
    process.env.MONGODB_URI = STAGING_URI;
    process.env.DISABLE_AUTO_SEED = "true";
    const connected = await connectDB();
    expect(connected).toBe(true);
    await mongoose.connection.syncIndexes();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (prevMongoUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = prevMongoUri;
    }
    delete process.env.DISABLE_AUTO_SEED;
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    if (!db) throw new Error("Staging DB connection missing");
    await db.dropDatabase();
    await mongoose.connection.syncIndexes();

    await Config.insertMany([
      { key: "clinicConfig", value: defaultClinicConfig },
    ]);
    await ClinicBranch.insertMany(defaultBranches);
    await DoctorProfile.insertMany(defaultDoctors);
    await RoomUnit.insertMany(defaultRooms);
    await StaffSchedule.insertMany(defaultSchedules);
    await ConsentTemplate.insertMany(defaultConsentTemplates);

    // Seed services directly via Config/Service model
    const { Service } = await import("../server/models");
    await Service.insertMany(defaultServices);

    const boot = await request(app)
      .post("/api/admin/bootstrap")
      .send({ username: "staging_owner", password: "StagingOwnerPassword123!" });
    expect(boot.status).toBe(201);
    ownerToken = boot.body.token as string;
  });

  it("verifies schema indexes across core collections", async () => {
    const [bookingIndexes, patientIndexes, invoiceIndexes, invIndexes, staffIndexes] =
      await Promise.all([
        Booking.collection.indexes(),
        Patient.collection.indexes(),
        Invoice.collection.indexes(),
        InventoryItem.collection.indexes(),
        StaffMember.collection.indexes(),
      ]);

    expect(bookingIndexes.some((idx) => idx.key && "phone" in idx.key && "date" in idx.key)).toBe(true);
    expect(patientIndexes.some((idx) => idx.unique && idx.key && "nationalId" in idx.key)).toBe(true);
    expect(invoiceIndexes.some((idx) => idx.unique && idx.key && "invoiceNumber" in idx.key)).toBe(true);
    expect(invIndexes.some((idx) => idx.unique && idx.key && "sku" in idx.key)).toBe(true);
    expect(staffIndexes.some((idx) => idx.unique && idx.key && "username" in idx.key)).toBe(true);
  });

  it("persists clinical, operational, inventory, lab, financial, and staff records across DB disconnect/reconnect", async () => {
    const pCreate = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        id: "P-STG-1",
        fullName: "زهرا مرادی",
        phone: "09120009988",
        email: "zahra.staging@example.com",
        nationalId: "0099887766",
        age: 31,
        gender: "female",
        history: "سالم",
      });
    expect(pCreate.status).toBe(201);

    const pUpdate = await request(app)
      .put("/api/patients/P-STG-1")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ history: "آلرژی خفیف فصلی" });
    expect(pUpdate.status).toBe(200);

    const booking = await request(app).post("/api/bookings").send({
      fullName: "زهرا مرادی",
      phone: "09120009988",
      serviceId: "implant",
      date: "1405/08/10",
      timeSlot: "morning",
      doctorId: "doc-mokhtari",
    });
    expect(booking.status).toBe(201);

    const plan = await request(app)
      .post("/api/clinical/treatment-plans")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        patientId: "P-STG-1",
        title: "طرح ایمپلنت استیجینگ",
        items: [{ title: "ایمپلنت فیکسچر", cost: 10000000, status: "planned", toothNumber: 19 }],
      });
    expect(plan.status).toBe(201);

    const perio = await request(app)
      .post("/api/clinical/patients/P-STG-1/periodontal")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        visitDate: "1405/08/10",
        plaqueIndexPercent: 15,
        bleedingIndexPercent: 10,
        entries: [{ toothNumber: 19, probingDepthMm: [2, 2, 3, 2, 2, 2], bleedingOnProbing: false }],
      });
    expect(perio.status).toBe(201);

    const invItem = await request(app)
      .post("/api/inventory/items")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        sku: "STG-IMP-01",
        name: "فیکسچر تیتانیوم تست",
        category: "implant",
        unit: "عدد",
        quantityOnHand: 5,
        minThreshold: 2,
        unitCost: 3000000,
      });
    expect(invItem.status).toBe(201);

    const lab = await request(app)
      .post("/api/lab/cases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        labName: "لابراتوار تست",
        category: "crown",
        patientId: "P-STG-1",
        toothNumbers: [19],
        shade: "A2",
        dispatchedAt: "1405/08/10",
        expectedAt: "1405/08/15",
        cost: 2500000,
      });
    expect(lab.status).toBe(201);

    const inv = await request(app)
      .post("/api/invoices")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        patientId: "P-STG-1",
        date: "1405/08/10",
        items: [{ title: "ایمپلنت", quantity: 1, unitPrice: 10000000 }],
      });
    expect(inv.status).toBe(201);

    const consent = await request(app)
      .post("/api/clinical/consents/P-STG-1")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ templateKey: "general_registration" });
    expect(consent.status).toBe(201);

    const task = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "پیگیری استیجینگ", category: "follow_up", priority: "high" });
    expect(task.status).toBe(201);

    // Simulate server restart / connection drop + recovery
    await mongoose.disconnect();
    const reconnected = await connectDB();
    expect(reconnected).toBe(true);

    const patientsAfter = await request(app)
      .get("/api/patients")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(patientsAfter.status).toBe(200);
    const persisted = (patientsAfter.body.data as Array<{ id: string; history: string }>).find(
      (p) => p.id === "P-STG-1"
    );
    expect(persisted?.history).toBe("آلرژی خفیف فصلی");

    expect(await Booking.countDocuments({ id: booking.body.id })).toBe(1);
    expect(await TreatmentPlan.countDocuments({ patientId: "P-STG-1" })).toBe(1);
    expect(await PeriodontalRecordModel.countDocuments({ patientId: "P-STG-1" })).toBe(1);
    expect(await InventoryItem.countDocuments({ sku: "STG-IMP-01" })).toBe(1);
    expect(await LabCase.countDocuments({ patientId: "P-STG-1" })).toBe(1);
    expect(await Invoice.countDocuments({ patientId: "P-STG-1" })).toBe(1);
    expect(await ConsentDocument.countDocuments({ patientId: "P-STG-1" })).toBe(1);
    expect(await ClinicTask.countDocuments({ title: "پیگیری استیجینگ" })).toBe(1);
    expect(await Transaction.countDocuments()).toBeGreaterThanOrEqual(0);
  });

  it("enforces atomic MongoDB capacity, inventory consume, and idempotent payment limits under concurrency", async () => {
    await Config.findOneAndUpdate(
      { key: "clinicConfig" },
      { $set: { "value.shiftMorningCapacity": 2 } }
    );

    // 1. Concurrent bookings exceeding shift cap (2)
    const bookingResponses = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        request(app).post("/api/bookings").send({
          fullName: `بیمار همزمان ${i}`,
          phone: `0912333440${i}`,
          serviceId: "implant",
          date: "1405/08/15",
          timeSlot: "morning",
        })
      )
    );
    expect(bookingResponses.filter((r) => r.status === 201)).toHaveLength(2);
    expect(bookingResponses.filter((r) => r.status === 409)).toHaveLength(3);

    // 2. Duplicate patient phone race in same slot
    const dupResponses = await Promise.all([
      request(app).post("/api/bookings").send({
        fullName: "تست تکراری",
        phone: "09129998877",
        serviceId: "bleaching",
        date: "1405/08/16",
        timeSlot: "afternoon",
      }),
      request(app).post("/api/bookings").send({
        fullName: "تست تکراری",
        phone: "09129998877",
        serviceId: "bleaching",
        date: "1405/08/16",
        timeSlot: "afternoon",
      }),
    ]);
    expect(dupResponses.filter((r) => r.status === 201)).toHaveLength(1);
    expect(dupResponses.filter((r) => r.status === 409)).toHaveLength(1);

    // 3. Atomic inventory consume race (stock = 3, 5 concurrent consumes of 1)
    const itemRes = await request(app)
      .post("/api/inventory/items")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        sku: "CONC-STK-1",
        name: "ماده تست همزمانی",
        category: "consumable",
        unit: "عدد",
        quantityOnHand: 3,
        minThreshold: 1,
        unitCost: 100000,
      });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.item.id as string;

    const consumeResponses = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        request(app)
          .post(`/api/inventory/items/${itemId}/adjust`)
          .set("Authorization", `Bearer ${ownerToken}`)
          .send({ movementType: "consumption", quantity: 1, reason: `مصرف ${i}` })
      )
    );
    expect(consumeResponses.filter((r) => r.status === 200)).toHaveLength(3);
    expect(consumeResponses.filter((r) => r.status === 400)).toHaveLength(2);
    const itemAfter = await InventoryItem.findOne({ id: itemId }).lean();
    expect(itemAfter?.quantityOnHand).toBe(0);

    // 4. Concurrent PO receive must not double-increment stock
    const { Supplier } = await import("../server/models");
    await Supplier.create({
      id: "SUP-STG-1",
      name: "تامین‌کننده استیجینگ",
      contactName: "تست",
      phone: "02111112222",
      category: "عمومی",
    });
    const poRes = await request(app)
      .post("/api/inventory/purchase-orders")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        supplierId: "SUP-STG-1",
        items: [{ itemId, quantity: 4, unitCost: 100000 }],
      });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.order.id as string;
    const poRaces = await Promise.all([
      request(app)
        .post(`/api/inventory/purchase-orders/${poId}/receive`)
        .set("Authorization", `Bearer ${ownerToken}`),
      request(app)
        .post(`/api/inventory/purchase-orders/${poId}/receive`)
        .set("Authorization", `Bearer ${ownerToken}`),
    ]);
    expect(poRaces.filter((r) => r.status === 200)).toHaveLength(1);
    expect(poRaces.filter((r) => r.status === 409)).toHaveLength(1);
    expect((await InventoryItem.findOne({ id: itemId }).lean())?.quantityOnHand).toBe(4);
    expect((await PurchaseOrder.findOne({ id: poId }).lean())?.status).toBe("received");

    // 5. Concurrent duplicate payment & overpayment cap
    await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        id: "P-STG-FIN",
        fullName: "بیمار مالی",
        phone: "09128887766",
        nationalId: "1122334455",
      });
    const invRes = await request(app)
      .post("/api/invoices")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        patientId: "P-STG-FIN",
        date: "1405/08/16",
        items: [{ title: "درمان نمونه", quantity: 1, unitPrice: 1000000 }],
      });
    const invId = invRes.body.invoice.id as string;

    const dupPay = await Promise.all([
      request(app)
        .post(`/api/finance/invoices/${invId}/payments`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .set("Idempotency-Key", "idem-pay-stg-1")
        .send({ amount: 600000, method: "pos", date: "1405/08/16" }),
      request(app)
        .post(`/api/finance/invoices/${invId}/payments`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .set("Idempotency-Key", "idem-pay-stg-1")
        .send({ amount: 600000, method: "pos", date: "1405/08/16" }),
    ]);
    expect(dupPay.every((r) => r.status === 200 || r.status === 201)).toBe(true);
    const invMid = await Invoice.findOne({ id: invId }).lean();
    expect(invMid?.paidAmount).toBe(600000);
    expect(invMid?.remainingAmount).toBe(400000);

    // Competing 400k payments: only one can succeed
    const competePay = await Promise.all([
      request(app)
        .post(`/api/finance/invoices/${invId}/payments`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ amount: 400000, method: "card", date: "1405/08/16", idempotencyKey: "k-a" }),
      request(app)
        .post(`/api/finance/invoices/${invId}/payments`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ amount: 400000, method: "card", date: "1405/08/16", idempotencyKey: "k-b" }),
    ]);
    expect(competePay.filter((r) => r.status === 201)).toHaveLength(1);
    expect(competePay.filter((r) => r.status === 400)).toHaveLength(1);
    expect((await Invoice.findOne({ id: invId }).lean())?.remainingAmount).toBe(0);
  });
});
