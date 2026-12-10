import { describe, it, expect } from "vitest";
import {
  gregorianToJalali,
  jalaliToGregorian,
  formatJalaliToString,
  toPersianDigits,
  isJalaliLeapYear,
  getDaysInJalaliMonth,
} from "../src/lib/jalali";
import { calculateInvoiceSummary } from "../src/lib/finance";
import {
  normalizeDigits,
  isValidIranianPhone,
  isValidNationalId,
  isValidJalaliDate,
  stripNoSqlOperators,
  sanitizeRichHtml,
  validateImageUpload,
} from "../server/validation";

describe("Jalali calendar utilities", () => {
  it("converts Gregorian to Jalali and back accurately", () => {
    const j = gregorianToJalali(2025, 3, 21); // 1404/01/01 (Nowruz 1404)
    expect(j).toEqual({ jy: 1404, jm: 1, jd: 1 });
    expect(formatJalaliToString(j)).toBe("1404/01/01");

    const g = jalaliToGregorian(1404, 1, 1);
    expect(g).toEqual({ gy: 2025, gm: 3, gd: 21 });
  });

  it("handles Esfand leap year day counts accurately", () => {
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(getDaysInJalaliMonth(1403, 12)).toBe(30);
    expect(isJalaliLeapYear(1404)).toBe(false);
    expect(getDaysInJalaliMonth(1404, 12)).toBe(29);
  });

  it("converts digits to Persian numerals", () => {
    expect(toPersianDigits("1404/02/15")).toBe("۱۴۰۴/۰۲/۱۵");
  });
});

describe("Invoice financial calculations", () => {
  it("computes integer subtotal, discount, VAT, remaining balance, and status", () => {
    const summary = calculateInvoiceSummary(
      [
        { title: "عصب‌کشی", quantity: 2, unitPrice: 4500000 },
        { title: "ترمیم کامپوزیت", quantity: 1, unitPrice: 3000000 },
      ],
      10, // 10% discount
      9,  // 9% VAT
      5000000
    );

    expect(summary.subtotal).toBe(12000000);
    expect(summary.discountAmount).toBe(1200000);
    // taxable = 10,800,000 -> VAT = 972,000 -> total = 11,772,000
    expect(summary.taxAmount).toBe(972000);
    expect(summary.totalAmount).toBe(11772000);
    expect(summary.paidAmount).toBe(5000000);
    expect(summary.remainingAmount).toBe(6772000);
    expect(summary.status).toBe("partial");
  });

  it("caps paid amount at totalAmount and sets status to paid", () => {
    const summary = calculateInvoiceSummary(
      [{ title: "جرم‌گیری", quantity: 1, unitPrice: 1000000 }],
      0,
      0,
      2000000
    );
    expect(summary.paidAmount).toBe(1000000);
    expect(summary.remainingAmount).toBe(0);
    expect(summary.status).toBe("paid");
  });
});

describe("Server validation & security sanitizers", () => {
  it("normalizes Persian/Arabic numerals and validates phones, national IDs, and Jalali dates", () => {
    expect(normalizeDigits("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(isValidIranianPhone("۰۹۱۲۳۴۵۶۷۸۹")).toBe(true);
    expect(isValidIranianPhone("09123456")).toBe(false);

    expect(isValidNationalId("0012345678")).toBe(true);
    expect(isValidNationalId("1111111111")).toBe(false);

    expect(isValidJalaliDate("۱۴۰۴/۰۵/۲۰")).toBe(true);
    expect(isValidJalaliDate("1404/13/01")).toBe(false);
  });

  it("strips MongoDB NoSQL operators and prototype pollution keys", () => {
    const cleaned = stripNoSqlOperators({
      username: "admin",
      $ne: "",
      nested: { "a.b": 1, $gt: 0, safe: "ok" },
    }) as Record<string, unknown>;

    expect(cleaned).toEqual({ username: "admin", nested: { safe: "ok" } });
  });

  it("sanitizes malicious HTML/XSS payloads", () => {
    const clean = sanitizeRichHtml(`<p>سلام</p><script>alert(1)</script><img src="x" onerror="alert(2)">`);
    expect(clean).toContain("<p>سلام</p>");
    expect(clean.toLowerCase()).not.toContain("<script");
    expect(clean.toLowerCase()).not.toContain("onerror");
  });

  it("validates image magic bytes and rejects spoofed or SVG data URLs", () => {
    const fakeSvg = "data:image/svg+xml;base64," + Buffer.from("<svg><script>1</script></svg>").toString("base64");
    const svgRes = validateImageUpload(fakeSvg, "bad.svg");
    expect(svgRes.ok).toBe(false);

    const spoofedPng = "data:image/png;base64," + Buffer.from("not-really-a-png").toString("base64");
    const spoofRes = validateImageUpload(spoofedPng, "fake.png");
    expect(spoofRes.ok).toBe(false);

    const validPngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const realPng = "data:image/png;base64," + validPngBytes.toString("base64");
    const okRes = validateImageUpload(realPng, "../evil name!.png");
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.mimeType).toBe("image/png");
      expect(okRes.safeFileName).toMatch(/^\d+-[a-z0-9]+-evilname\.png$/);
    }
  });
});
