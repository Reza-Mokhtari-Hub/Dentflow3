// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import BookingSection from "../src/components/BookingSection";
import DentalOdontogram from "../src/components/DentalOdontogram";
import PatientPortal from "../src/components/PatientPortal";
import SecurityTab from "../src/components/SecurityTab";
import { defaultClinicConfig, defaultServices } from "../server/seed";

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("DentFlow React Component Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("DentalOdontogram renders all 32 teeth and cycles condition when editable", () => {
    const onToggle = vi.fn();
    const chart: Record<string, "healthy" | "filled" | "decayed" | "missing" | "crowned"> = {};
    for (let i = 1; i <= 32; i++) chart[String(i)] = "healthy";
    chart["14"] = "crowned";

    render(<DentalOdontogram dentalChart={chart} editable={true} onToggleTooth={onToggle} />);

    expect(screen.getByLabelText(/دندان 14 \(کد FDI 26\) - وضعیت: روکش/)).toBeInTheDocument();
    const tooth1 = screen.getByLabelText(/دندان 1 \(کد FDI 18\)/);
    fireEvent.click(tooth1);
    expect(onToggle).toHaveBeenCalledWith(1);
  });

  it("BookingSection submits to /api/bookings, renders refCode, and never fakes success on API failure", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/bookings/availability")) {
        return jsonResponse({
          ok: true,
          morningUsed: 1,
          morningCapacity: 5,
          morningRemaining: 4,
          afternoonUsed: 0,
          afternoonCapacity: 5,
          afternoonRemaining: 5,
        });
      }
      if (url.endsWith("/api/bookings")) {
        return jsonResponse({ ok: true, refCode: "DF-884422", booking: { id: "DF-884422" } }, 201);
      }
      return jsonResponse({});
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <BookingSection
        services={defaultServices}
        selectedService="implant"
        setSelectedService={vi.fn()}
        clinicConfig={defaultClinicConfig}
      />
    );

    fireEvent.change(screen.getByLabelText(/نام و نام خانوادگی/), { target: { value: "امیر حسینی" } });
    fireEvent.change(screen.getByLabelText(/شماره موبایل/), { target: { value: "09123456789" } });
    fireEvent.click(screen.getByRole("button", { name: /ثبت نهایی درخواست نوبت/ }));

    await waitFor(() => {
      expect(screen.getByText("DF-884422")).toBeInTheDocument();
    });

    // Now simulate server 409 error and ensure real error alert is rendered
    mockFetch.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/bookings/availability")) {
        return jsonResponse({
          ok: true,
          morningUsed: 4,
          morningCapacity: 5,
          morningRemaining: 1,
          afternoonUsed: 0,
          afternoonCapacity: 5,
          afternoonRemaining: 5,
        });
      }
      return jsonResponse({ ok: false, error: "ظرفیت این شیفت تکمیل است." }, 409);
    });

    fireEvent.click(screen.getByRole("button", { name: /ثبت نوبت جدید/ }));
    fireEvent.change(screen.getByLabelText(/نام و نام خانوادگی/), { target: { value: "زهرا رضایی" } });
    fireEvent.change(screen.getByLabelText(/شماره موبایل/), { target: { value: "09120001122" } });
    fireEvent.click(screen.getByRole("button", { name: /ثبت نهایی درخواست نوبت/ }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("ظرفیت این شیفت تکمیل است.");
    });
  });

  it("PatientPortal executes two-step OTP flow and renders patient profile", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/patient/me")) {
        return jsonResponse({ ok: false }, 401);
      }
      if (url.endsWith("/api/patient/request-otp")) {
        return jsonResponse({ ok: true, delivery: "preview", devOtpPreview: "918273" });
      }
      if (url.endsWith("/api/patient/verify-otp")) {
        return jsonResponse({
          ok: true,
          token: "pt-token",
          patient: {
            id: "P-101",
            fullName: "سارا احمدی",
            phone: "09123456789",
            email: "sara.ahmadi@example.com",
            nationalId: "0012345678",
            age: 29,
            gender: "female",
            history: "بدون حساسیت",
            bloodType: "A+",
            dentalChart: {},
            treatmentPlan: [],
            prescriptions: [],
            medicalPhotos: [],
            chat: [],
            bookings: [],
            transactions: [],
            invoices: [],
          },
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <PatientPortal
        services={defaultServices}
        clinicConfig={defaultClinicConfig}
        onExitToPublic={vi.fn()}
      />
    );

    const input = await screen.findByPlaceholderText(/sara.ahmadi@example.com/);
    fireEvent.change(input, { target: { value: "sara.ahmadi@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /دریافت کد تایید/ }));

    await waitFor(() => {
      expect(screen.getByText("918273")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/------/), { target: { value: "918273" } });
    fireEvent.click(screen.getByRole("button", { name: /ورود به پرونده من/ }));

    await waitFor(() => {
      expect(screen.getByText("سارا احمدی")).toBeInTheDocument();
    });
  });

  it("SecurityTab calls credential rotation API and updates session token", async () => {
    const onRotated = vi.fn();
    const mockFetch = vi.fn(async () =>
      jsonResponse({ ok: true, username: "newadmin", token: "rotated-jwt-like-token" })
    );
    vi.stubGlobal("fetch", mockFetch);

    const { container } = render(
      <SecurityTab
        currentUsername="clinicadmin"
        adminToken="old-token"
        onCredentialsRotated={onRotated}
        onDataRestored={vi.fn(async () => {})}
      />
    );

    const passwordInputs = container.querySelectorAll('input[type="password"]');
    fireEvent.change(passwordInputs[0], { target: { value: "OldPassword123" } });
    fireEvent.change(passwordInputs[1], { target: { value: "NewStrongPass789" } });
    fireEvent.change(passwordInputs[2], { target: { value: "NewStrongPass789" } });

    fireEvent.click(screen.getByRole("button", { name: /بروزرسانی امنیتی رمز/ }));

    await waitFor(() => {
      expect(onRotated).toHaveBeenCalledWith("newadmin", "rotated-jwt-like-token");
    });
  });
});
