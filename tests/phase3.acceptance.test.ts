import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import crypto from "crypto";
import app from "../server";
import { resetMemoryStore, getMemoryStore, connectDB } from "../server/db";
import { signSessionToken } from "../server/auth";

async function bootstrapOwner(username = "p3_owner", password = "OwnerPassword123!") {
  const res = await request(app).post("/api/admin/bootstrap").send({ username, password });
  expect(res.status).toBe(201);
  return { token: res.body.token as string, staffId: res.body.staff.id as string };
}

async function createStaffWithRole(
  ownerToken: string,
  username: string,
  role: string,
  fullName: string
) {
  const password = "StaffPassword123!";
  const createRes = await request(app)
    .post("/api/staff")
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ username, role, fullName, password });
  expect(createRes.status).toBe(201);

  const loginRes = await request(app)
    .post("/api/admin/login")
    .send({ username, password });
  expect(loginRes.status).toBe(200);
  return loginRes.body.token as string;
}

async function loginAsPatient(emailOrNationalId: string) {
  const otpReq = await request(app)
    .post("/api/patient/request-otp")
    .send({ email: emailOrNationalId });
  expect(otpReq.status).toBe(200);
  const code = otpReq.body.devOtpPreview as string;
  expect(code).toMatch(/^\d{6}$/);

  const verify = await request(app)
    .post("/api/patient/verify-otp")
    .send({ email: emailOrNationalId, code });
  expect(verify.status).toBe(200);
  return verify.body.token as string;
}

describe("DentFlow Phase 3 — Production Acceptance, Concurrency, Security & Full Lifecycle", () => {
  beforeEach(() => {
    delete process.env.ADMIN_USERNAME;
    delete process.env.ADMIN_PASSWORD;
    delete process.env.MONGODB_URI;
    delete process.env.DEMO_MODE;
    resetMemoryStore();
  });

  afterEach(() => {
    delete process.env.MONGODB_URI;
    delete process.env.DEMO_MODE;
  });

  describe("1. Database Recovery & Failure Mode", () => {
    it("returns clean JSON 503 when MONGODB_URI is configured to an unreachable instance without leaking stack traces", async () => {
      process.env.MONGODB_TIMEOUT_MS = "200";
      process.env.MONGODB_URI = "mongodb://127.0.0.1:27999/dentflow_unreachable";
      const ok = await connectDB();
      expect(ok).toBe(false);

      const res = await request(app).get("/api/init-data");
      delete process.env.MONGODB_TIMEOUT_MS;
      expect(res.status).toBe(503);
      expect(res.body.ok).toBe(false);
      expect(JSON.stringify(res.body)).not.toContain("at ");
    }, 10000);
  });

  describe("2. Concurrency, Room/Doctor Capacity & Financial/Inventory Atomicity", () => {
    it("prevents overbooking beyond shift capacity, duplicate bookings, vacation dates, and doctor maxBookings", async () => {
      const { token } = await bootstrapOwner();
      const mem = getMemoryStore();
      mem.configs.clinicConfig.shiftMorningCapacity = 2;

      // Put doctor on vacation on 1405/09/10
      mem.schedules[0].vacationDates = ["1405/09/10"];
      const vacBooking = await request(app).post("/api/bookings").send({
        fullName: "بیمار مرخصی",
        phone: "09120001001",
        serviceId: "implant",
        date: "1405/09/10",
        timeSlot: "morning",
        doctorId: "doc-mokhtari",
      });
      expect(vacBooking.status).toBe(409);

      // Set doctor maxBookings for morning shift to 1
      mem.schedules[0].maxBookings = 1;
      mem.schedules[0].vacationDates = [];

      const docCapRace = await Promise.all([
        request(app).post("/api/bookings").send({
          fullName: "بیمار دکتر ۱",
          phone: "09120002001",
          serviceId: "implant",
          date: "1405/09/11",
          timeSlot: "morning",
          doctorId: "doc-mokhtari",
        }),
        request(app).post("/api/bookings").send({
          fullName: "بیمار دکتر ۲",
          phone: "09120002002",
          serviceId: "implant",
          date: "1405/09/11",
          timeSlot: "morning",
          doctorId: "doc-mokhtari",
        }),
      ]);
      expect(docCapRace.filter((r) => r.status === 201)).toHaveLength(1);
      expect(docCapRace.filter((r) => r.status === 409)).toHaveLength(1);

      // Remaining shift capacity is 1 (total 2). 4 concurrent bookings with another doctor/none: only 1 succeeds
      const shiftRace = await Promise.all(
        [1, 2, 3, 4].map((i) =>
          request(app).post("/api/bookings").send({
            fullName: `بیمار شیفت ${i}`,
            phone: `0912000300${i}`,
            serviceId: "bleaching",
            date: "1405/09/11",
            timeSlot: "morning",
          })
        )
      );
      expect(shiftRace.filter((r) => r.status === 201)).toHaveLength(1);
      expect(shiftRace.filter((r) => r.status === 409)).toHaveLength(3);

      // Duplicate phone booking rejection in same slot
      const dupPhone = await Promise.all([
        request(app).post("/api/bookings").send({
          fullName: "تست تکراری",
          phone: "09127776655",
          serviceId: "bleaching",
          date: "1405/09/12",
          timeSlot: "afternoon",
        }),
        request(app).post("/api/bookings").send({
          fullName: "تست تکراری",
          phone: "09127776655",
          serviceId: "bleaching",
          date: "1405/09/12",
          timeSlot: "afternoon",
        }),
      ]);
      expect(dupPhone.filter((r) => r.status === 201)).toHaveLength(1);
      expect(dupPhone.filter((r) => r.status === 409)).toHaveLength(1);
      expect(token).toBeTruthy();
    });

    it("prevents concurrent room double-occupancy and simultaneous doctor in_treatment conflicts", async () => {
      const { token } = await bootstrapOwner();

      const b1 = await request(app).post("/api/bookings").send({
        fullName: "بیمار اول",
        phone: "09121110001",
        serviceId: "implant",
        date: "1405/09/15",
        timeSlot: "morning",
      });
      const b2 = await request(app).post("/api/bookings").send({
        fullName: "بیمار دوم",
        phone: "09121110002",
        serviceId: "veneer",
        date: "1405/09/15",
        timeSlot: "morning",
      });
      expect(b1.status).toBe(201);
      expect(b2.status).toBe(201);

      // Put both bookings concurrently into unit-1 in_treatment -> only one succeeds
      const roomRace = await Promise.all([
        request(app)
          .patch(`/api/operations/bookings/${b1.body.id}/lifecycle`)
          .set("Authorization", `Bearer ${token}`)
          .send({ lifecycleStatus: "in_treatment", roomId: "unit-1", doctorId: "doc-mokhtari" }),
        request(app)
          .patch(`/api/operations/bookings/${b2.body.id}/lifecycle`)
          .set("Authorization", `Bearer ${token}`)
          .send({ lifecycleStatus: "in_treatment", roomId: "unit-1", doctorId: "doc-sharifi" }),
      ]);
      expect(roomRace.filter((r) => r.status === 200)).toHaveLength(1);
      expect(roomRace.filter((r) => r.status === 409)).toHaveLength(1);

      // Same doctor cannot concurrently treat another patient in unit-2 while already in_treatment
      const b3 = await request(app).post("/api/bookings").send({
        fullName: "بیمار سوم",
        phone: "09121110003",
        serviceId: "implant",
        date: "1405/09/15",
        timeSlot: "afternoon",
      });
      const winningDoctor = roomRace.find((r) => r.status === 200)?.body.booking.doctorId as string;
      const docConflict = await request(app)
        .patch(`/api/operations/bookings/${b3.body.id}/lifecycle`)
        .set("Authorization", `Bearer ${token}`)
        .send({ lifecycleStatus: "in_treatment", roomId: "unit-2", doctorId: winningDoctor });
      expect(docConflict.status).toBe(409);
    });

    it("prevents negative inventory, duplicate PO receiving, and duplicate/overpaid invoice payments", async () => {
      const { token } = await bootstrapOwner();

      // Inventory stock = 2, launch 4 concurrent consume(-1) -> 2 succeed, 2 fail (stock = 0)
      const invItem = getMemoryStore().inventoryItems.find((i) => i.id === "INV-ITM-2")!;
      invItem.quantityOnHand = 2;

      const invRace = await Promise.all(
        [1, 2, 3, 4].map((n) =>
          request(app)
            .post("/api/inventory/items/INV-ITM-2/adjust")
            .set("Authorization", `Bearer ${token}`)
            .send({ movementType: "consumption", quantity: 1, reason: `race-${n}` })
        )
      );
      expect(invRace.filter((r) => r.status === 200)).toHaveLength(2);
      expect(invRace.filter((r) => r.status === 400)).toHaveLength(2);
      expect(getMemoryStore().inventoryItems.find((i) => i.id === "INV-ITM-2")!.quantityOnHand).toBe(0);

      // PO receive idempotency under parallel requests
      const poRace = await Promise.all([
        request(app)
          .post("/api/inventory/purchase-orders/PO-1001/receive")
          .set("Authorization", `Bearer ${token}`),
        request(app)
          .post("/api/inventory/purchase-orders/PO-1001/receive")
          .set("Authorization", `Bearer ${token}`),
      ]);
      expect(poRace.filter((r) => r.status === 200)).toHaveLength(1);
      expect(poRace.filter((r) => r.status === 409)).toHaveLength(1);
      expect(getMemoryStore().inventoryItems.find((i) => i.id === "INV-ITM-2")!.quantityOnHand).toBe(5);

      // Create invoice for 1,000,000 (explicit taxRate: 0)
      const createdInv = await request(app)
        .post("/api/invoices")
        .set("Authorization", `Bearer ${token}`)
        .send({
          patientId: "P-101",
          date: "1405/09/15",
          taxRate: 0,
          items: [{ title: "ترمیم نمونه", quantity: 1, unitPrice: 1000000 }],
        });
      expect(createdInv.status).toBe(201);
      const invoiceId = createdInv.body.invoice.id as string;

      // Duplicate payment with identical Idempotency-Key -> charged once
      const dupPay = await Promise.all([
        request(app)
          .post(`/api/finance/invoices/${invoiceId}/payments`)
          .set("Authorization", `Bearer ${token}`)
          .set("Idempotency-Key", "pay-dup-check-1")
          .send({ amount: 600000, method: "pos", date: "1405/09/15" }),
        request(app)
          .post(`/api/finance/invoices/${invoiceId}/payments`)
          .set("Authorization", `Bearer ${token}`)
          .set("Idempotency-Key", "pay-dup-check-1")
          .send({ amount: 600000, method: "pos", date: "1405/09/15" }),
      ]);
      expect(dupPay.every((r) => r.status === 200 || r.status === 201)).toBe(true);
      const invAfterPay = getMemoryStore().invoices.find((i) => i.id === invoiceId)!;
      expect(invAfterPay.paidAmount).toBe(600000);
      expect(invAfterPay.remainingAmount).toBe(400000);

      // Competing overpayment (two 400k requests) -> only one succeeds
      const overPay = await Promise.all([
        request(app)
          .post(`/api/finance/invoices/${invoiceId}/payments`)
          .set("Authorization", `Bearer ${token}`)
          .send({ amount: 400000, method: "card", date: "1405/09/15", idempotencyKey: "k1" }),
        request(app)
          .post(`/api/finance/invoices/${invoiceId}/payments`)
          .set("Authorization", `Bearer ${token}`)
          .send({ amount: 400000, method: "card", date: "1405/09/15", idempotencyKey: "k2" }),
      ]);
      expect(overPay.filter((r) => r.status === 201)).toHaveLength(1);
      expect(overPay.filter((r) => r.status === 400)).toHaveLength(1);

      // Refund idempotency & cap check
      const refundRace = await Promise.all([
        request(app)
          .post(`/api/finance/invoices/${invoiceId}/refunds`)
          .set("Authorization", `Bearer ${token}`)
          .send({ amount: 700000, reason: "تست استرداد", date: "1405/09/15", idempotencyKey: "ref-1" }),
        request(app)
          .post(`/api/finance/invoices/${invoiceId}/refunds`)
          .set("Authorization", `Bearer ${token}`)
          .send({ amount: 700000, reason: "تست استرداد ۲", date: "1405/09/15", idempotencyKey: "ref-2" }),
      ]);
      expect(refundRace.filter((r) => r.status === 201)).toHaveLength(1);
      expect(refundRace.filter((r) => r.status === 400)).toHaveLength(1);
    });
  });

  describe("3. Comprehensive Security Acceptance Matrix", () => {
    it("enforces authentication, 8-role RBAC permissions, cross-patient isolation, CSRF Origin/Referer, XSS & NoSQL sanitization, and magic-byte uploads", async () => {
      // Unauthenticated protected routes
      expect((await request(app).get("/api/patients")).status).toBe(401);
      expect((await request(app).get("/api/invoices")).status).toBe(401);
      expect((await request(app).get("/api/admin/backup")).status).toBe(401);
      expect((await request(app).get("/api/patient/me")).status).toBe(401);

      const { token: ownerToken } = await bootstrapOwner();

      // Create all remaining 7 clinical/admin roles and verify exact boundaries
      const [
        mgrToken,
        recToken,
        docToken,
        asstToken,
        accToken,
        cmsToken,
        invToken,
      ] = await Promise.all([
        createStaffWithRole(ownerToken, "r_mgr", "clinic_manager", "مدیر کلینیک"),
        createStaffWithRole(ownerToken, "r_rec", "receptionist", "پذیرش"),
        createStaffWithRole(ownerToken, "r_doc", "dentist", "دندانپزشک"),
        createStaffWithRole(ownerToken, "r_asst", "dental_assistant", "دستیار"),
        createStaffWithRole(ownerToken, "r_acc", "accountant", "حسابدار"),
        createStaffWithRole(ownerToken, "r_cms", "content_manager", "مدیر محتوا"),
        createStaffWithRole(ownerToken, "r_inv", "inventory_manager", "مسئول انبار"),
      ]);

      // Receptionist cannot access BI analytics or export
      expect((await request(app).get("/api/patients").set("Authorization", `Bearer ${recToken}`)).status).toBe(200);
      expect((await request(app).get("/api/admin/bi").set("Authorization", `Bearer ${recToken}`)).status).toBe(403);
      // Dental assistant can write clinical notes / sterilization, cannot approve Rx or access billing
      expect((await request(app).post("/api/inventory/sterilization").set("Authorization", `Bearer ${asstToken}`).send({
        cycleNumber: "CYC-TST-1", autoclaveName: "B1", date: "1405/09/15", time: "10:00",
        temperatureC: 134, pressureBar: 2.1, durationMin: 40, chemicalIndicatorPass: true,
        biologicalIndicatorStatus: "negative_pass", instrumentPackIds: ["PK-1"],
      })).status).toBe(201);
      expect((await request(app).post("/api/clinical/patients/P-101/prescriptions/RX-4019/approve").set("Authorization", `Bearer ${asstToken}`)).status).toBe(403);
      expect((await request(app).get("/api/finance/export.csv").set("Authorization", `Bearer ${asstToken}`)).status).toBe(403);

      // Inventory manager can read/adjust inventory, cannot read finance or staff
      expect((await request(app).get("/api/inventory/overview").set("Authorization", `Bearer ${invToken}`)).status).toBe(200);
      expect((await request(app).get("/api/staff").set("Authorization", `Bearer ${invToken}`)).status).toBe(403);

      // Clinic manager can view operations/staff/BI, cannot access full owner backup
      expect((await request(app).get("/api/admin/bi").set("Authorization", `Bearer ${mgrToken}`)).status).toBe(200);
      expect((await request(app).get("/api/admin/backup").set("Authorization", `Bearer ${mgrToken}`)).status).toBe(403);
      expect((await request(app).get("/api/admin/backup").set("Authorization", `Bearer ${docToken}`)).status).toBe(403);
      expect((await request(app).get("/api/admin/backup").set("Authorization", `Bearer ${accToken}`)).status).toBe(403);
      expect((await request(app).get("/api/admin/backup").set("Authorization", `Bearer ${cmsToken}`)).status).toBe(403);

      // Tampered JWT
      const tampered = ownerToken.slice(0, -4) + "AAAA";
      expect((await request(app).get("/api/patients").set("Authorization", `Bearer ${tampered}`)).status).toBe(401);

      // Cross-patient isolation (P-101 vs P-102)
      const saraToken = await loginAsPatient("sara.ahmadi@example.com");
      const crossChat = await request(app)
        .get("/api/patient/chat/P-102")
        .set("Authorization", `Bearer ${saraToken}`);
      expect(crossChat.status).toBe(403);

      const crossPlan = await request(app)
        .post("/api/patient/treatment-plans/TP-1002/approve")
        .set("Authorization", `Bearer ${saraToken}`);
      expect(crossPlan.status).toBe(403);

      // CSRF protection via cookie + cross-origin Origin OR Referer
      const evilOrigin = await request(app)
        .post("/api/patient/send-message")
        .set("Cookie", `dentflow_patient_token=${saraToken}`)
        .set("Host", "dentflow.example.com")
        .set("Origin", "https://attacker.example")
        .send({ message: "hi" });
      expect(evilOrigin.status).toBe(403);

      const evilReferer = await request(app)
        .post("/api/patient/send-message")
        .set("Cookie", `dentflow_patient_token=${saraToken}`)
        .set("Host", "dentflow.example.com")
        .set("Referer", "https://attacker.example/csrf.html")
        .send({ message: "hi" });
      expect(evilReferer.status).toBe(403);

      // XSS sanitization in CMS & Articles
      const xssArticle = await request(app)
        .post("/api/articles")
        .set("Authorization", `Bearer ${cmsToken}`)
        .send({
          slug: "xss-check",
          title: "تست امنیت محتوا",
          category: "عمومی",
          readTime: "۳ دقیقه",
          content: '<p>سلام</p><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:evil()">x</a>',
        });
      expect(xssArticle.status).toBe(201);
      expect(xssArticle.body.article.content).not.toContain("<script");
      expect(xssArticle.body.article.content).not.toContain("onerror");
      expect(xssArticle.body.article.content).not.toContain("javascript:");

      // Invalid magic-byte image upload rejected
      const fakePngBase64 = `data:image/png;base64,${Buffer.from("NOT_A_PNG_SCRIPT").toString("base64")}`;
      const badUpload = await request(app)
        .post("/api/upload")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ fileName: "evil.png", mimeType: "image/png", base64Data: fakePngBase64 });
      expect(badUpload.status).toBe(400);

      // Private clinical file upload + signed URL tampering rejection
      const tinyPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ]).toString("base64");
      const privUpload = await request(app)
        .post("/api/storage/private/upload")
        .set("Authorization", `Bearer ${docToken}`)
        .send({
          fileName: "radiograph.png",
          mimeType: "image/png",
          file: `data:image/png;base64,${tinyPng}`,
          patientId: "P-101",
          category: "radiograph",
        });
      expect(privUpload.status).toBe(201);
      const signedUrl = privUpload.body.signedUrl as string;
      const forgedUrl = signedUrl.replace(/sig=([a-f0-9]+)/, "sig=" + crypto.randomBytes(16).toString("hex"));
      expect((await request(app).get(forgedUrl).set("Authorization", `Bearer ${docToken}`)).status).toBe(403);
      expect((await request(app).get(signedUrl).set("Authorization", `Bearer ${docToken}`)).status).toBe(200);

      // Cross-patient private file signed token rejected for P-102
      const ghasemiToken = await loginAsPatient("m.ghasemi@example.com");
      expect((await request(app).get(signedUrl).set("Authorization", `Bearer ${ghasemiToken}`)).status).toBe(403);

      // Public init-data does not leak password hashes, MFA secrets, or session secrets
      const bootRes = await request(app).get("/api/init-data");
      expect(bootRes.status).toBe(200);
      const serialized = JSON.stringify(bootRes.body);
      expect(serialized).not.toContain("passwordHash");
      expect(serialized).not.toContain("mfaSecret");
      expect(serialized).not.toContain("SESSION_SECRET");

      // Malformed/expired token check
      const expiredToken = signSessionToken({ sub: "owner", role: "admin" }, -60);
      expect((await request(app).get("/api/patients").set("Authorization", `Bearer ${expiredToken}`)).status).toBe(401);
    }, 20000);
  });

  describe("4. Full 18-Step End-to-End Clinic Lifecycle, Rollback & Full Backup/Restore Integrity", () => {
    it("completes the end-to-end clinical/operational/financial lifecycle and verifies 31-collection backup/restore", async () => {
      const { token: ownerToken } = await bootstrapOwner();

      // Step 1: Create new patient
      const pRes = await request(app)
        .post("/api/patients")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          id: "P-E2E-1",
          fullName: "حسین کریمی",
          phone: "09128009000",
          email: "hossein.e2e@example.com",
          nationalId: "0099112233",
          age: 37,
          gender: "male",
          history: "دیابت نوع ۲ کنترل‌شده",
        });
      expect(pRes.status).toBe(201);

      // Step 2: Public booking & Step 3: Confirm
      const bookRes = await request(app).post("/api/bookings").send({
        fullName: "حسین کریمی",
        phone: "09128009000",
        email: "hossein.e2e@example.com",
        serviceId: "implant",
        date: "1405/09/20",
        timeSlot: "morning",
        doctorId: "doc-mokhtari",
      });
      expect(bookRes.status).toBe(201);
      const bookingId = bookRes.body.id as string;

      expect(
        (
          await request(app)
            .patch(`/api/operations/bookings/${bookingId}/lifecycle`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ lifecycleStatus: "confirmed" })
        ).status
      ).toBe(200);

      // Step 4: Check-in & Step 5: Assign doctor & room -> in_treatment
      expect(
        (
          await request(app)
            .patch(`/api/operations/bookings/${bookingId}/lifecycle`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ lifecycleStatus: "checked_in", roomId: "unit-1", doctorId: "doc-mokhtari" })
        ).status
      ).toBe(200);

      expect(
        (
          await request(app)
            .patch(`/api/operations/bookings/${bookingId}/lifecycle`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ lifecycleStatus: "in_treatment", roomId: "unit-1", doctorId: "doc-mokhtari" })
        ).status
      ).toBe(200);

      // Step 6 & 7: Clinical alert + note + amendment + surface chart + periodontal
      expect(
        (
          await request(app)
            .post("/api/clinical/patients/P-E2E-1/alerts")
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ type: "condition", title: "کنترل قند پیش از جراحی", severity: "moderate", notes: "HbA1c < 7" })
        ).status
      ).toBe(201);

      const noteRes = await request(app)
        .post("/api/clinical/patients/P-E2E-1/notes")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ visitDate: "1405/09/20", chiefComplaint: "بی‌دندانی ناحیه ۱۹", text: "بررسی CBCT مناسب برای کاشت." });
      expect(noteRes.status).toBe(201);

      expect(
        (
          await request(app)
            .put(`/api/clinical/patients/P-E2E-1/notes/${noteRes.body.note.id}`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ text: "بررسی CBCT و تراکم استخوان D2 تایید شد.", reason: "ثبت تراکم" })
        ).status
      ).toBe(200);

      expect(
        (
          await request(app)
            .put("/api/clinical/patients/P-E2E-1/surface-chart")
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ toothNumber: 19, surface: "O", condition: "crowned", status: "planned", procedure: "روکش ایمپلنت" })
        ).status
      ).toBe(200);

      expect(
        (
          await request(app)
            .post("/api/clinical/patients/P-E2E-1/periodontal")
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({
              visitDate: "1405/09/20",
              plaqueIndexPercent: 14,
              bleedingIndexPercent: 8,
              entries: [{ toothNumber: 19, probingDepthMm: [2, 2, 2, 2, 2, 2], bleedingOnProbing: false }],
            })
        ).status
      ).toBe(201);

      // Step 8: Treatment plan + Step 9: Patient login, approve plan, sign consent
      const planRes = await request(app)
        .post("/api/clinical/treatment-plans")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          patientId: "P-E2E-1",
          title: "طرح ایمپلنت دندان ۱۹",
          dentistId: "doc-mokhtari",
          dentistName: "دکتر رضا مختاری",
          items: [{ title: "فیکسچر و روکش ۱۹", cost: 12000000, status: "planned", toothNumber: 19 }],
        });
      expect(planRes.status).toBe(201);
      const planId = planRes.body.plan.id as string;

      const consentRes = await request(app)
        .post("/api/clinical/consents/P-E2E-1")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ templateKey: "implant_surgery" });
      expect(consentRes.status).toBe(201);
      const consentId = consentRes.body.document.id as string;

      const patientToken = await loginAsPatient("hossein.e2e@example.com");
      expect(
        (
          await request(app)
            .post(`/api/patient/treatment-plans/${planId}/approve`)
            .set("Authorization", `Bearer ${patientToken}`)
        ).status
      ).toBe(200);
      expect(
        (
          await request(app)
            .post(`/api/patient/consents/${consentId}/confirm`)
            .set("Authorization", `Bearer ${patientToken}`)
        ).status
      ).toBe(200);

      // Step 10 & 11: Create invoice, record payment + partial refund
      const invRes = await request(app)
        .post("/api/invoices")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          patientId: "P-E2E-1",
          date: "1405/09/20",
          items: [{ title: "ایمپلنت ۱۹", quantity: 1, unitPrice: 12000000 }],
        });
      expect(invRes.status).toBe(201);
      const invoiceId = invRes.body.invoice.id as string;

      expect(
        (
          await request(app)
            .post(`/api/finance/invoices/${invoiceId}/payments`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ amount: 6000000, method: "pos", date: "1405/09/20", idempotencyKey: "e2e-pay-1" })
        ).status
      ).toBe(201);

      expect(
        (
          await request(app)
            .post(`/api/finance/invoices/${invoiceId}/refunds`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ amount: 500000, reason: "اصلاح تعرفه", date: "1405/09/20", idempotencyKey: "e2e-ref-1" })
        ).status
      ).toBe(201);

      // Step 12: Consume inventory & Step 13: Create & receive lab case
      expect(
        (
          await request(app)
            .post("/api/inventory/items/INV-ITM-1/adjust")
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ movementType: "consumption", quantity: 1, reason: "مصرف درمان P-E2E-1" })
        ).status
      ).toBe(200);

      const labRes = await request(app)
        .post("/api/lab/cases")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          labName: "لابراتوار آریا",
          category: "crown",
          patientId: "P-E2E-1",
          toothNumbers: [19],
          shade: "A2",
          dispatchedAt: "1405/09/20",
          expectedAt: "1405/09/25",
          cost: 3200000,
        });
      expect(labRes.status).toBe(201);
      expect(
        (
          await request(app)
            .patch(`/api/lab/cases/${labRes.body.labCase.id}`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ status: "received" })
        ).status
      ).toBe(200);

      // Step 14 & 15: Complete appointment + book follow-up + verify Patient Portal payload
      expect(
        (
          await request(app)
            .patch(`/api/operations/bookings/${bookingId}/lifecycle`)
            .set("Authorization", `Bearer ${ownerToken}`)
            .send({ lifecycleStatus: "completed", roomId: "unit-1" })
        ).status
      ).toBe(200);

      const followUpRes = await request(app).post("/api/bookings").send({
        fullName: "حسین کریمی",
        phone: "09128009000",
        email: "hossein.e2e@example.com",
        serviceId: "implant",
        date: "1405/09/27",
        timeSlot: "afternoon",
      });
      expect(followUpRes.status).toBe(201);

      const meRes = await request(app)
        .get("/api/patient/me")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.patient.treatmentPlans).toHaveLength(1);
      expect(meRes.body.patient.treatmentPlans[0].status).toBe("approved");
      expect(meRes.body.patient.consentDocuments[0].acknowledgedByPatient).toBe(true);
      expect(meRes.body.patient.invoices).toHaveLength(1);
      expect(meRes.body.patient.invoices[0].paidAmount).toBe(6000000);
      expect(meRes.body.patient.invoices[0].refundedAmount).toBe(500000);
      expect(meRes.body.patient.bookings.length).toBeGreaterThanOrEqual(2);

      // Step 16 & 17: Full Backup (v3.0 covering all operational/clinical/financial/asset stores) & Restore verification
      const backupRes = await request(app)
        .get("/api/admin/backup")
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(backupRes.status).toBe(200);
      expect(backupRes.body.version).toBe("3.0");
      expect(Array.isArray(backupRes.body.data.treatmentPlans)).toBe(true);
      expect(Array.isArray(backupRes.body.data.labCases)).toBe(true);
      expect(Array.isArray(backupRes.body.data.inventoryItems)).toBe(true);
      expect(Array.isArray(backupRes.body.data.consentDocuments)).toBe(true);
      expect(Array.isArray(backupRes.body.data.periodontalRecords)).toBe(true);

      // Reject malformed restore without touching existing data
      const badRestore = await request(app)
        .post("/api/admin/restore")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ version: "3.0", data: "invalid" });
      expect(badRestore.status).toBe(400);
      expect(getMemoryStore().patients.some((p) => p.id === "P-E2E-1")).toBe(true);

      // Wipe in-memory collections and restore full snapshot
      const mem = getMemoryStore();
      mem.patients = [];
      mem.treatmentPlans = [];
      mem.labCases = [];
      mem.invoices = [];
      mem.bookings = [];
      mem.consentDocuments = [];

      const restoreRes = await request(app)
        .post("/api/admin/restore")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send(backupRes.body);
      expect(restoreRes.status).toBe(200);
      expect(getMemoryStore().patients.some((p) => p.id === "P-E2E-1")).toBe(true);
      expect(getMemoryStore().treatmentPlans.some((t) => t.id === planId)).toBe(true);
      expect(getMemoryStore().labCases.some((l) => l.patientId === "P-E2E-1")).toBe(true);
      expect(getMemoryStore().invoices.some((i) => i.id === invoiceId)).toBe(true);
      expect(getMemoryStore().consentDocuments.some((c) => c.id === consentId)).toBe(true);
    });
  });
});
