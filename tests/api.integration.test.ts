import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../server";
import { resetMemoryStore } from "../server/db";

async function bootstrapAdmin(username = "clinicadmin", password = "StrongPassword123") {
  const res = await request(app).post("/api/admin/bootstrap").send({ username, password });
  expect(res.status).toBe(201);
  return res.body.token as string;
}

describe("DentFlow Express API Integration Tests", () => {
  beforeEach(() => {
    delete process.env.ADMIN_USERNAME;
    delete process.env.ADMIN_PASSWORD;
    resetMemoryStore();
  });

  describe("Public endpoints & data minimization", () => {
    it("GET /api/health returns operational metadata without secrets", async () => {
      const res = await request(app).get("/api/health");
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.mode).toBe("demo-in-memory");
    });

    it("GET /api/public-state returns public catalog and never leaks patients, bookings, or credentials", async () => {
      const res = await request(app).get("/api/public-state");
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.services)).toBe(true);
      expect(Array.isArray(res.body.blogPosts)).toBe(true);
      expect(Array.isArray(res.body.testimonials)).toBe(true);
      expect(res.body.testimonials.every((t: { status: string }) => t.status === "approved")).toBe(true);

      expect(res.body.patients).toBeUndefined();
      expect(res.body.bookings).toBeUndefined();
      expect(res.body.transactions).toBeUndefined();
      expect(res.body.invoices).toBeUndefined();
      expect(res.body.messages).toBeUndefined();
      expect(res.body.adminCredentials).toBeUndefined();
      expect(res.body.aiConfig?.systemPrompt).toBeUndefined();
    });

    it("serves robots.txt and sitemap.xml for SEO", async () => {
      const robots = await request(app).get("/robots.txt");
      expect(robots.status).toBe(200);
      expect(robots.text).toContain("Sitemap:");

      const sitemap = await request(app).get("/sitemap.xml");
      expect(sitemap.status).toBe(200);
      expect(sitemap.text).toContain("<urlset");
    });
  });

  describe("Admin bootstrap, RBAC & credential rotation", () => {
    it("blocks all privileged admin routes when unauthenticated", async () => {
      const endpoints = [
        { method: "get" as const, path: "/api/admin/state" },
        { method: "get" as const, path: "/api/patients" },
        { method: "get" as const, path: "/api/bookings" },
        { method: "put" as const, path: "/api/services" },
        { method: "put" as const, path: "/api/admin/config" },
        { method: "post" as const, path: "/api/upload" },
        { method: "post" as const, path: "/api/articles" },
      ];

      for (const ep of endpoints) {
        const res = await request(app)[ep.method](ep.path).send({});
        expect(res.status).toBe(401);
      }
    });

    it("supports one-time bootstrap, rejects second bootstrap, and rejects NoSQL injection login", async () => {
      const token = await bootstrapAdmin();
      expect(token).toBeTruthy();

      const second = await request(app)
        .post("/api/admin/bootstrap")
        .send({ username: "hacker", password: "AnotherPassword123" });
      expect(second.status).toBe(409);

      const nosqlLogin = await request(app)
        .post("/api/admin/login")
        .send({ username: { $ne: "" }, password: { $ne: "" } });
      expect(nosqlLogin.status).toBe(400);

      const badLogin = await request(app)
        .post("/api/admin/login")
        .send({ username: "clinicadmin", password: "WrongPassword" });
      expect(badLogin.status).toBe(401);

      const adminState = await request(app)
        .get("/api/admin/state")
        .set("Authorization", `Bearer ${token}`);
      expect(adminState.status).toBe(200);
      expect(Array.isArray(adminState.body.patients)).toBe(true);
    });

    it("rotates password and revokes old admin token immediately", async () => {
      const oldToken = await bootstrapAdmin("clinicadmin", "OldPassword123");

      const rotate = await request(app)
        .post("/api/admin/update-password")
        .set("Authorization", `Bearer ${oldToken}`)
        .send({
          currentUsername: "clinicadmin",
          currentPassword: "OldPassword123",
          newUsername: "director",
          newPassword: "NewStrongPassword456",
        });

      expect(rotate.status).toBe(200);
      const newToken = rotate.body.token as string;
      expect(newToken).toBeTruthy();
      expect(newToken).not.toBe(oldToken);

      const oldAttempt = await request(app)
        .get("/api/admin/state")
        .set("Authorization", `Bearer ${oldToken}`);
      expect(oldAttempt.status).toBe(401);

      const newAttempt = await request(app)
        .get("/api/admin/state")
        .set("Authorization", `Bearer ${newToken}`);
      expect(newAttempt.status).toBe(200);
    });
  });

  describe("Booking workflow, duplicate prevention, slot capacity & PII masking", () => {
    it("creates booking, blocks duplicate phone+date+slot, enforces capacity limit, and masks PII in tracking", async () => {
      const adminToken = await bootstrapAdmin();

      // Reduce morning shift capacity to 2
      const cfgRes = await request(app)
        .put("/api/admin/config")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ shiftMorningCapacity: 2 });
      expect(cfgRes.status).toBe(200);

      const targetDate = "1405/04/10";
      const first = await request(app).post("/api/bookings").send({
        fullName: "علی رضایی",
        phone: "09121112233",
        email: "ali@example.com",
        serviceId: "implant",
        date: targetDate,
        timeSlot: "morning",
      });
      expect(first.status).toBe(201);
      expect(first.body.refCode).toMatch(/^DF-/);

      // Duplicate submission same phone/date/slot -> 409
      const dup = await request(app).post("/api/bookings").send({
        fullName: "علی رضایی",
        phone: "09121112233",
        serviceId: "implant",
        date: targetDate,
        timeSlot: "morning",
      });
      expect(dup.status).toBe(409);

      // Second valid patient takes capacity slot #2
      const second = await request(app).post("/api/bookings").send({
        fullName: "مریم کریمی",
        phone: "09129998877",
        serviceId: "veneer",
        date: targetDate,
        timeSlot: "morning",
      });
      expect(second.status).toBe(201);

      // Third patient exceeds morning capacity (2) -> 409
      const over = await request(app).post("/api/bookings").send({
        fullName: "حسین موسوی",
        phone: "09127776655",
        serviceId: "implant",
        date: targetDate,
        timeSlot: "morning",
      });
      expect(over.status).toBe(409);

      // Tracking endpoint masks PII (no phone/email returned)
      const track = await request(app).get(`/api/bookings/track/${first.body.refCode}`);
      expect(track.status).toBe(200);
      expect(track.body.status).toBe("pending");
      expect(track.body.phone).toBeUndefined();
      expect(track.body.email).toBeUndefined();
    });
  });

  describe("Patient Portal OTP, anti-bypass & cross-patient isolation", () => {
    it("enforces real OTP verification, blocks 123456 bypass, locks after 5 bad tries, and isolates patient chat", async () => {
      const otpReq = await request(app)
        .post("/api/patient/request-otp")
        .send({ email: "sara.ahmadi@example.com" });

      expect(otpReq.status).toBe(200);
      expect(otpReq.body.devOtpPreview).toMatch(/^\d{6}$/);
      const realOtp = otpReq.body.devOtpPreview as string;

      // Hardcoded 123456 bypass must fail (unless by 1-in-900k chance realOtp happens to equal 123456)
      const fakeOtp = realOtp === "123456" ? "654321" : "123456";
      for (let i = 0; i < 5; i++) {
        const failVerify = await request(app)
          .post("/api/patient/verify-otp")
          .send({ email: "sara.ahmadi@example.com", code: fakeOtp });
        expect(failVerify.status).toBe(401);
      }

      // 6th attempt -> locked with 429
      const locked = await request(app)
        .post("/api/patient/verify-otp")
        .send({ email: "sara.ahmadi@example.com", code: realOtp });
      expect(locked.status).toBe(429);

      // Reset store and do a clean OTP login
      resetMemoryStore();
      const freshReq = await request(app)
        .post("/api/patient/request-otp")
        .send({ nationalId: "0012345678" });
      expect(freshReq.status).toBe(200);

      const verifyRes = await request(app)
        .post("/api/patient/verify-otp")
        .send({ nationalId: "0012345678", code: freshReq.body.devOtpPreview });
      expect(verifyRes.status).toBe(200);
      const patientToken = verifyRes.body.token as string;
      expect(verifyRes.body.patient.id).toBe("P-101");

      // Accessing another patient's chat (P-102) must return 403 Forbidden
      const crossAccess = await request(app)
        .get("/api/patient/chat/P-102")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(crossAccess.status).toBe(403);

      // Sending own message persists properly
      const sendMsg = await request(app)
        .post("/api/patient/send-message")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({ subject: "سوال پس از جراحی", message: "آیا تورم طبیعی است؟" });
      expect(sendMsg.status).toBe(201);

      const ownChat = await request(app)
        .get("/api/patient/chat/P-101")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(ownChat.status).toBe(200);
      expect(ownChat.body.chat.some((m: { text: string }) => m.text.includes("تورم طبیعی"))).toBe(true);
    });
  });

  describe("Upload security", () => {
    it("rejects non-image uploads and accepts valid PNG magic bytes", async () => {
      const adminToken = await bootstrapAdmin();

      const badUpload = await request(app)
        .post("/api/upload")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          file: "data:image/png;base64," + Buffer.from("not-a-png").toString("base64"),
          fileName: "hack.png",
        });
      expect(badUpload.status).toBe(400);

      const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      const okUpload = await request(app)
        .post("/api/upload")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          file: "data:image/png;base64," + pngBytes.toString("base64"),
          fileName: "tooth-xray.png",
        });
      expect(okUpload.status).toBe(200);
      expect(okUpload.body.url).toMatch(/^\/uploads\/.+\.png$/);

      const fetchUploaded = await request(app).get(okUpload.body.url);
      expect(fetchUploaded.status).toBe(200);
      expect(fetchUploaded.headers["x-content-type-options"]).toBe("nosniff");
    });
  });
});
