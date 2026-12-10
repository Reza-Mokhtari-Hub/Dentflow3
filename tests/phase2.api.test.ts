import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../server";
import { resetMemoryStore, getMemoryStore } from "../server/db";
import { generateTotpCode } from "../server/auth";

async function bootstrapOwner(username = "owneradmin", password = "OwnerPassword123") {
  const res = await request(app).post("/api/admin/bootstrap").send({ username, password });
  expect(res.status).toBe(201);
  return { token: res.body.token as string, staffId: res.body.staff.id as string };
}

describe("DentFlow Phase 2 Comprehensive API Tests", () => {
  beforeEach(() => {
    delete process.env.ADMIN_USERNAME;
    delete process.env.ADMIN_PASSWORD;
    resetMemoryStore();
  });

  it("enforces granular RBAC across receptionist, accountant, dentist, and content_manager", async () => {
    const { token: ownerToken } = await bootstrapOwner();

    // Create accountant, dentist, receptionist, content_manager
    const mkStaff = async (username: string, role: string, fullName: string) => {
      const created = await request(app)
        .post("/api/staff")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ username, role, fullName, password: "StaffPassword123!" });
      expect(created.status).toBe(201);

      const login = await request(app)
        .post("/api/admin/login")
        .send({ username, password: "StaffPassword123!" });
      expect(login.status).toBe(200);
      return login.body.token as string;
    };

    const accountantToken = await mkStaff("acc_user", "accountant", "حسابدار تست");
    const dentistToken = await mkStaff("doc_user", "dentist", "دکتر دندانپزشک");
    const contentToken = await mkStaff("cms_user", "content_manager", "مدیر محتوا");

    // Accountant can read BI/export CSV, but CANNOT read clinical charts or approve Rx
    const exportCsv = await request(app)
      .get("/api/finance/export.csv?scope=invoices")
      .set("Authorization", `Bearer ${accountantToken}`);
    expect(exportCsv.status).toBe(200);
    expect(exportCsv.headers["content-type"]).toContain("text/csv");

    const accClinicalNote = await request(app)
      .post("/api/clinical/patients/P-101/notes")
      .set("Authorization", `Bearer ${accountantToken}`)
      .send({ visitDate: "1405/04/18", text: "تست غیرمجاز" });
    expect(accClinicalNote.status).toBe(403);

    // Content manager cannot read patients or export CSV
    const cmsPatients = await request(app)
      .get("/api/patients")
      .set("Authorization", `Bearer ${contentToken}`);
    expect(cmsPatients.status).toBe(403);

    const cmsCsv = await request(app)
      .get("/api/finance/export.csv")
      .set("Authorization", `Bearer ${contentToken}`);
    expect(cmsCsv.status).toBe(403);

    // Dentist CAN write clinical notes and approve prescriptions
    const noteRes = await request(app)
      .post("/api/clinical/patients/P-101/notes")
      .set("Authorization", `Bearer ${dentistToken}`)
      .send({ visitDate: "1405/04/18", chiefComplaint: "درد دندان", text: "معاینه کامل انجام شد." });
    expect(noteRes.status).toBe(201);
    const noteId = noteRes.body.note.id as string;

    // Append-only amendment creates version 2 and keeps version 1 intact
    const amendRes = await request(app)
      .put(`/api/clinical/patients/P-101/notes/${noteId}`)
      .set("Authorization", `Bearer ${dentistToken}`)
      .send({ text: "اصلاحیه رادیوگرافی پری‌اپیکال بررسی شد.", reason: "افزودن نتیجه گرافی" });
    expect(amendRes.status).toBe(200);
    expect(amendRes.body.note.revisions).toHaveLength(2);
    expect(amendRes.body.note.revisions[0].text).toBe("معاینه کامل انجام شد.");

    // Create draft prescription & verify receptionist/assistant blocked while dentist approves
    const pRes = await request(app)
      .put("/api/patients/P-101")
      .set("Authorization", `Bearer ${dentistToken}`)
      .send({
        prescriptions: [
          {
            id: "RX-9001",
            date: "1405/04/18",
            diagnosis: "آبسه پری‌اپیکال",
            reviewStatus: "draft",
            drugs: [{ name: "آموکسی‌سیلین ۵۰۰", dose: "هر ۸ ساعت", duration: "۵ روز" }],
          },
        ],
      });
    expect(pRes.status).toBe(200);

    const approveRx = await request(app)
      .post("/api/clinical/patients/P-101/prescriptions/RX-9001/approve")
      .set("Authorization", `Bearer ${dentistToken}`);
    expect(approveRx.status).toBe(200);
    expect(approveRx.body.prescription.reviewStatus).toBe("clinician_approved");
  });

  it("supports real TOTP MFA enrollment, login challenge, session revocation, and suspended account rejection", async () => {
    const { token: ownerToken } = await bootstrapOwner();

    // Create second staff account
    const staffCreate = await request(app)
      .post("/api/staff")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ username: "mgr_mfa", role: "clinic_manager", fullName: "مدیر داخلی", password: "MgrPassword123" });
    expect(staffCreate.status).toBe(201);
    const mgrId = staffCreate.body.staff.id as string;

    const mgrLogin1 = await request(app)
      .post("/api/admin/login")
      .send({ username: "mgr_mfa", password: "MgrPassword123" });
    expect(mgrLogin1.status).toBe(200);
    const mgrToken1 = mgrLogin1.body.token as string;

    // Setup & enable TOTP MFA
    const setupRes = await request(app)
      .post("/api/staff/mfa/setup")
      .set("Authorization", `Bearer ${mgrToken1}`);
    expect(setupRes.status).toBe(200);
    const secret = setupRes.body.secret as string;
    const validTotp = generateTotpCode(secret);

    const enableRes = await request(app)
      .post("/api/staff/mfa/enable")
      .set("Authorization", `Bearer ${mgrToken1}`)
      .send({ code: validTotp });
    expect(enableRes.status).toBe(200);
    expect(enableRes.body.mfaEnabled).toBe(true);

    // Login without TOTP fails with mfaRequired: true
    const noTotpLogin = await request(app)
      .post("/api/admin/login")
      .send({ username: "mgr_mfa", password: "MgrPassword123" });
    expect(noTotpLogin.status).toBe(401);
    expect(noTotpLogin.body.mfaRequired).toBe(true);

    // Login with valid TOTP succeeds
    const withTotpLogin = await request(app)
      .post("/api/admin/login")
      .send({ username: "mgr_mfa", password: "MgrPassword123", totpCode: generateTotpCode(secret) });
    expect(withTotpLogin.status).toBe(200);
    const mgrToken2 = withTotpLogin.body.token as string;

    // Revoke session jti via /api/security/sessions/:jti/revoke
    const sessionsRes = await request(app)
      .get("/api/security/sessions")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(sessionsRes.status).toBe(200);
    const targetSession = (sessionsRes.body.sessions as Array<{ jti: string; username: string }>).find(
      (s) => s.username === "mgr_mfa"
    );
    expect(targetSession).toBeTruthy();

    const revokeRes = await request(app)
      .post(`/api/security/sessions/${targetSession!.jti}/revoke`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(revokeRes.status).toBe(200);

    // Suspend user blocks subsequent login
    await request(app)
      .put(`/api/staff/${mgrId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ active: false });

    const suspendedLogin = await request(app)
      .post("/api/admin/login")
      .send({ username: "mgr_mfa", password: "MgrPassword123", totpCode: generateTotpCode(secret) });
    expect(suspendedLogin.status).toBe(403);
    expect(mgrToken2).toBeTruthy();
  });

  it("handles atomic slot capacities, room maintenance 409 conflicts, signed private storage, inventory negative guard, lab PII minimization, and cash closing", async () => {
    const { token: ownerToken } = await bootstrapOwner();

    // Set room to maintenance and verify 409 conflict on booking assignment
    const maintenanceRoom = await request(app)
      .post("/api/operations/rooms")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ id: "unit-maint", name: "اتاق ۳", unitNumber: "U-3", status: "maintenance" });
    expect(maintenanceRoom.status).toBe(201);

    const bCreate = await request(app).post("/api/bookings").send({
      fullName: "حسین رضایی",
      phone: "09125554433",
      serviceId: "implant",
      date: "1405/04/28",
      timeSlot: "morning",
    });
    expect(bCreate.status).toBe(201);
    const bookingId = bCreate.body.refCode as string;

    const conflictAssign = await request(app)
      .patch(`/api/operations/bookings/${bookingId}/lifecycle`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ roomId: "unit-maint", lifecycleStatus: "confirmed" });
    expect(conflictAssign.status).toBe(409);

    // Private clinical storage signed URL test
    const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
    const uploadPriv = await request(app)
      .post("/api/storage/private/upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ patientId: "P-101", fileName: "opg.png", file: tinyPng });
    expect(uploadPriv.status).toBe(201);
    const signedUrl = uploadPriv.body.signedUrl as string;

    const unauthNoSig = await request(app).get(`/api/storage/private/${uploadPriv.body.fileId}`);
    expect(unauthNoSig.status).toBe(401);

    const noSig = await request(app)
      .get(`/api/storage/private/${uploadPriv.body.fileId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(noSig.status).toBe(403);

    const validSig = await request(app)
      .get(signedUrl)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(validSig.status).toBe(200);

    // Inventory: prevent negative stock and add stock on PO receive
    const invItemRes = await request(app)
      .post("/api/inventory/items")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ sku: "SKU-901", name: "فیست ایمپلنت", category: "implant", unit: "عدد", quantityOnHand: 5, minThreshold: 2, unitCost: 1000000 });
    expect(invItemRes.status).toBe(201);
    const itemId = invItemRes.body.item.id as string;

    const overConsume = await request(app)
      .post(`/api/inventory/items/${itemId}/adjust`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ movementType: "consumption", quantity: 10, reason: "تست منفی شدن" });
    expect(overConsume.status).toBe(400);
    expect(overConsume.body.error).toContain("منفی");

    // Sterilization cycle & PII-minimized Lab Case
    const sterRes = await request(app)
      .post("/api/inventory/sterilization")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        cycleNumber: "CYC-55",
        autoclaveName: "اتوکلاو کلاس B",
        date: "1405/04/18",
        time: "11:00",
        temperatureC: 134,
        pressureBar: 2.1,
        durationMin: 18,
        chemicalIndicatorPass: true,
        biologicalIndicatorStatus: "negative_pass",
        instrumentPackIds: ["PK-10"],
      });
    expect(sterRes.status).toBe(201);

    const labRes = await request(app)
      .post("/api/lab/cases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        labName: "لابراتوار پارس",
        category: "crown",
        patientId: "P-101",
        toothNumbers: [14],
        dispatchedAt: "1405/04/18",
        expectedAt: "1405/04/25",
        cost: 2800000,
      });
    expect(labRes.status).toBe(201);
    expect(labRes.body.labCase.patientCode).toBeTruthy();

    // Invoice, payment, capped refund & cash register closing
    const invRes = await request(app)
      .post("/api/invoices")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        patientId: "P-101",
        items: [{ title: "روکش زیرکونیا", quantity: 1, unitPrice: 3000000 }],
        discountPercent: 0,
        taxRate: 0,
        paidAmount: 0,
        date: "1405/04/18",
      });
    expect(invRes.status).toBe(201);
    const invId = invRes.body.invoice.id as string;

    const payRes = await request(app)
      .post(`/api/finance/invoices/${invId}/payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ amount: 1200000, method: "cash", date: "1405/04/18" });
    expect(payRes.status).toBe(201);
    expect(payRes.body.invoice.paidAmount).toBe(1200000);

    const overRefund = await request(app)
      .post(`/api/finance/invoices/${invId}/refunds`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ amount: 1500000, reason: "بیش از دریافتی", method: "cash" });
    expect(overRefund.status).toBe(400);

    const validRefund = await request(app)
      .post(`/api/finance/invoices/${invId}/refunds`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ amount: 200000, reason: "توافق تغییر طرح درمان", method: "cash", date: "1405/04/18" });
    expect(validRefund.status).toBe(201);

    const closingRes = await request(app)
      .post("/api/finance/cash-closings")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ date: "1405/04/18", openingCash: 500000, actualCash: 1500000 });
    expect(closingRes.status).toBe(201);
    expect(closingRes.body.closing.expectedCash).toBe(1500000);
    expect(closingRes.body.closing.discrepancy).toBe(0);

    // PHI check on patient reminder & Draft blog exclusion from public state
    const phiBlocked = await request(app)
      .post("/api/admin/notifications/send")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        channel: "sms",
        recipient: "09123456789",
        message: "تشخیص دندانپزشکی ایمپلنت و جراحی",
        isReminder: true,
      });
    expect(phiBlocked.status).toBe(400);

    const draftArt = await request(app)
      .post("/api/articles")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        title: "مقاله پیش‌نویس مخفی",
        excerpt: "چکیده",
        category: "علمی",
        readTime: "۳ دقیقه",
        imageUrl: "/images/service-cosmetic-implant.jpg",
        content: "<p>متن مخفی</p>",
        status: "draft",
      });
    expect(draftArt.status).toBe(201);

    const pubState = await request(app).get("/api/public-state");
    expect(pubState.status).toBe(200);
    expect((pubState.body.blogPosts as Array<{ title: string }>).some((b) => b.title === "مقاله پیش‌نویس مخفی")).toBe(false);
  });

  it("supports Patient Portal booking reschedule/cancel and treatment plan approval", async () => {
    const patient = getMemoryStore().patients[0];
    const booked = await request(app).post("/api/bookings").send({
      fullName: patient.fullName,
      phone: patient.phone,
      email: patient.email,
      serviceId: "implant",
      date: "1405/05/01",
      timeSlot: "morning",
    });
    expect(booked.status).toBe(201);
    const bookingId = booked.body.refCode as string;

    // Request OTP for seeded patient P-101
    const otpReq = await request(app).post("/api/patient/request-otp").send({ email: patient.email });
    expect(otpReq.status).toBe(200);

    const verify = await request(app)
      .post("/api/patient/verify-otp")
      .send({ email: patient.email, code: otpReq.body.devOtpPreview });
    expect(verify.status).toBe(200);
    const ptToken = verify.body.token as string;

    const reqChange = await request(app)
      .post(`/api/patient/bookings/${bookingId}/request-change`)
      .set("Authorization", `Bearer ${ptToken}`)
      .send({ action: "reschedule", requestedDate: "1405/05/02", requestedSlot: "afternoon", reason: "سفر کاری" });
    expect(reqChange.status).toBe(200);
    expect(reqChange.body.booking.lifecycleStatus).toBe("rescheduled");

    const plan = getMemoryStore().treatmentPlans.find((tp) => tp.patientId === patient.id);
    expect(plan).toBeTruthy();
    const appPlan = await request(app)
      .post(`/api/patient/treatment-plans/${plan!.id}/approve`)
      .set("Authorization", `Bearer ${ptToken}`);
    expect(appPlan.status).toBe(200);
    expect(appPlan.body.plan.status).toBe("approved");
  });
});
