// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import TeamSection from "../src/components/TeamSection";
import LegalModal from "../src/components/LegalModal";
import StaffRbacTab from "../src/components/StaffRbacTab";
import InventorySterilizationTab from "../src/components/InventorySterilizationTab";
import { defaultBranches, defaultClinicConfig, defaultDoctors, defaultServices } from "../server/seed";

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("DentFlow Phase 2 React Component Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("TeamSection renders verified clinician profiles and triggers booking CTA", () => {
    const onBookDoctor = vi.fn();
    render(
      <TeamSection
        doctors={defaultDoctors}
        branches={defaultBranches}
        services={defaultServices}
        onBookDoctor={onBookDoctor}
      />
    );

    expect(screen.getByText(defaultDoctors[0].fullName)).toBeInTheDocument();
    const bookBtns = screen.getAllByRole("button", { name: /رزرو نوبت/ });
    fireEvent.click(bookBtns[0]);
    expect(onBookDoctor).toHaveBeenCalled();
  });

  it("LegalModal displays clinic policy content when open", () => {
    const onClose = vi.fn();
    render(<LegalModal docType="privacy" onClose={onClose} clinicConfig={defaultClinicConfig} />);
    expect(screen.getByText(/سیاست حفظ حریم خصوصی و محرمانگی اطلاعات بیمار/)).toBeInTheDocument();
    expect(screen.getByText(defaultClinicConfig.privacyPolicyText!)).toBeInTheDocument();
  });

  it("StaffRbacTab loads staff members and renders role assignment matrix", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/staff/meta")) {
        return jsonResponse({
          ok: true,
          roles: [
            { role: "owner", label: "مالک / مدیرکل", defaultPermissions: ["staff:write"] },
            { role: "receptionist", label: "پذیرش", defaultPermissions: ["bookings:read"] },
          ],
          allPermissions: ["bookings:read", "staff:write"],
        });
      }
      return jsonResponse({
        ok: true,
        data: [
          {
            id: "st-1",
            username: "dr.mokhtari",
            fullName: "دکتر رضامختاری",
            role: "owner",
            permissions: ["staff:write"],
            active: true,
            mfaEnabled: false,
            createdAt: "2026-01-01",
          },
        ],
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    render(<StaffRbacTab currentStaffId="st-1" canWrite={true} />);

    await waitFor(() => {
      expect(screen.getByText("دکتر رضامختاری")).toBeInTheDocument();
    });
  });

  it("InventorySterilizationTab loads stock alerts and switches to sterilization log view", async () => {
    const mockFetch = vi.fn(async () =>
      jsonResponse({
        ok: true,
        items: [
          {
            id: "inv-1",
            sku: "SKU-1",
            name: "کامپوزیت نانو",
            category: "restorative",
            unit: "سرنگ",
            quantityOnHand: 2,
            minThreshold: 5,
            unitCost: 450000,
            updatedAt: "2026-01-01",
          },
        ],
        ledger: [],
        suppliers: [],
        purchaseOrders: [],
        equipment: [],
        sterilizationCycles: [
          {
            id: "cyc-1",
            cycleNumber: "CYC-01",
            autoclaveName: "اتوکلاو کلاس B",
            date: "1405/04/18",
            time: "10:00",
            temperatureC: 134,
            pressureBar: 2.1,
            durationMin: 18,
            chemicalIndicatorPass: true,
            biologicalIndicatorStatus: "negative_pass",
            instrumentPackIds: ["P-1"],
            operatorName: "سارا",
            createdAt: "2026-01-01",
          },
        ],
      })
    );
    vi.stubGlobal("fetch", mockFetch);

    render(<InventorySterilizationTab canWriteInventory={true} canWriteSterilization={true} />);

    await waitFor(() => {
      expect(screen.getByRole("cell", { name: "کامپوزیت نانو" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /استریلیزاسیون/ }));
    await waitFor(() => {
      expect(screen.getByText(/CYC-01/)).toBeInTheDocument();
    });
  });
});
