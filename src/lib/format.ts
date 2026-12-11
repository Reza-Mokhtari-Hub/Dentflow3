const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;
const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function toEnglishDigits(value: string): string {
  let result = value;
  for (let i = 0; i < 10; i++) {
    result = result.replaceAll(PERSIAN_DIGITS[i], String(i)).replaceAll(ARABIC_DIGITS[i], String(i));
  }
  return result;
}

export function formatNumberFa(value: number): string {
  return new Intl.NumberFormat("fa-IR").format(Math.round(value));
}

export function formatToman(amount: number): string {
  return `${formatNumberFa(amount)} تومان`;
}

export const IRAN_PHONE_REGEX = /^09\d{9}$/;

export function normalizeIranianPhone(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/[\s\-()+]/g, "");
  if (digits.startsWith("0098") && digits.length === 14) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith("98") && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith("9") && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}

export function isValidIranianPhone(raw: string): boolean {
  return IRAN_PHONE_REGEX.test(normalizeIranianPhone(raw));
}

export function isValidIranianNationalId(raw: string): boolean {
  const code = toEnglishDigits(raw).trim();
  if (!/^\d{10}$/.test(code)) return false;
  if (/^(\d)\1{9}$/.test(code)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(code[i]) * (10 - i);
  }
  const remainder = sum % 11;
  const checkDigit = Number(code[9]);
  return remainder < 2 ? checkDigit === remainder : checkDigit === 11 - remainder;
}

export function formatTimeSlotLabel(slot: string | undefined | null): string {
  const raw = (slot || "").trim();
  if (!raw) return "—";
  const lower = raw.toLowerCase();
  if (lower === "morning") return "شیفت صبح";
  if (lower === "afternoon") return "شیفت عصر";
  if (lower === "evening") return "شیفت شب";
  if (/^\d{2}:\d{2}$/.test(raw)) return `ساعت ${toPersianDigits(raw)}`;
  return toPersianDigits(raw);
}

