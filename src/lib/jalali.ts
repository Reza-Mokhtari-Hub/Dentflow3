/**
 * Jalali Date Conversion Utilities
 * Highly optimized, zero-dependency Gregorian <-> Jalali calendar converter.
 */

export interface JalaliDate {
  jy: number; // Jalali Year
  jm: number; // Jalali Month (1-12)
  jd: number; // Jalali Day (1-31)
}

export interface GregorianDate {
  gy: number; // Gregorian Year
  gm: number; // Gregorian Month (1-12)
  gd: number; // Gregorian Day (1-31)
}

export const JALALI_MONTH_NAMES = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند"
];

export const JALALI_WEEKDAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه"
];

/**
 * Checks if a Jalali year is a leap year
 */
export function isJalaliLeapYear(jy: number): boolean {
  const r = jy % 33;
  return r === 1 || r === 5 || r === 9 || r === 13 || r === 17 || r === 22 || r === 26 || r === 30;
}

/**
 * Gets the number of days in a Jalali month
 */
export function getDaysInJalaliMonth(jy: number, jm: number): number {
  if (jm >= 1 && jm <= 6) return 31;
  if (jm >= 7 && jm <= 11) return 30;
  if (jm === 12) {
    return isJalaliLeapYear(jy) ? 30 : 29;
  }
  return 30;
}

/**
 * Convert Gregorian date to Jalali date
 */
export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  const g_days_in_month = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const gyCalculated = gy - 1600;
  const gmCalculated = gm - 1;
  const gdCalculated = gd - 1;

  let g_day_no = 365 * gyCalculated + Math.floor((gyCalculated + 3) / 4) - Math.floor((gyCalculated + 99) / 100) + Math.floor((gyCalculated + 399) / 400);

  for (let i = 0; i < gmCalculated; ++i) {
    g_day_no += g_days_in_month[i];
  }
  if (gmCalculated > 1 && ((gyCalculated % 4 === 0 && gyCalculated % 100 !== 0) || gyCalculated % 400 === 0)) {
    g_day_no++;
  }
  g_day_no += gdCalculated;

  let j_day_no = g_day_no - 79;

  const j_np = Math.floor(j_day_no / 12053);
  j_day_no %= 12053;

  let jy = 979 + 33 * j_np + 4 * Math.floor(j_day_no / 1461);
  j_day_no %= 1461;

  if (j_day_no >= 366) {
    jy += Math.floor((j_day_no - 1) / 365);
    j_day_no = (j_day_no - 1) % 365;
  }

  let jm = 1;
  for (let i = 0; i < 11 && j_day_no >= ((i < 6) ? 31 : 30); ++i) {
    j_day_no -= (i < 6) ? 31 : 30;
    jm++;
  }
  const jd = j_day_no + 1;

  return { jy, jm, jd };
}

/**
 * Convert Jalali date to Gregorian date
 */
export function jalaliToGregorian(jy: number, jm: number, jd: number): GregorianDate {
  const jy2 = jy - 979;
  const jm2 = jm - 1;
  const jd2 = jd - 1;

  let j_day_no = 365 * jy2 + Math.floor(jy2 / 33) * 8 + Math.floor(((jy2 % 33) + 3) / 4);
  for (let i = 0; i < jm2; ++i) {
    j_day_no += i < 6 ? 31 : 30;
  }
  j_day_no += jd2;

  let g_day_no = j_day_no + 79;

  let gy = 1600 + 400 * Math.floor(g_day_no / 146097);
  g_day_no %= 146097;

  let leap = true;
  if (g_day_no >= 36525) {
    g_day_no--;
    gy += 100 * Math.floor(g_day_no / 36524);
    g_day_no %= 36524;

    if (g_day_no >= 365) {
      g_day_no++;
    } else {
      leap = false;
    }
  }

  gy += 4 * Math.floor(g_day_no / 1461);
  g_day_no %= 1461;

  if (g_day_no >= 366) {
    leap = false;
    g_day_no--;
    gy += Math.floor(g_day_no / 365);
    g_day_no %= 365;
  }

  const g_days_in_month = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (let i = 0; g_day_no >= g_days_in_month[i]; i++) {
    g_day_no -= g_days_in_month[i];
    gm++;
  }
  const gd = g_day_no + 1;

  return { gy, gm: gm + 1, gd };
}

function digitsToAscii(input: string): string {
  const fa = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  const ar = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  let out = input;
  for (let i = 0; i < 10; i++) {
    out = out.replaceAll(fa[i], String(i)).replaceAll(ar[i], String(i));
  }
  return out;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function jalaliToIsoDate(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

/**
 * Parses ISO (YYYY-MM-DD), Jalali slash/dash dates (1405/07/19 or ۱۴۰۵/۵/۳۰),
 * or Persian month-name dates (۱۴ تیر ۱۴۰۵) into Gregorian YYYY-MM-DD.
 */
export function parseFlexibleDateToIso(raw: unknown, fallbackIso?: string): string {
  const fallback = fallbackIso ?? new Date().toISOString().slice(0, 10);
  if (raw === null || raw === undefined) return fallback;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? fallback : raw.toISOString().slice(0, 10);
  }

  const str = digitsToAscii(String(raw)).trim();
  if (!str) return fallback;

  // Match ISO-like or slash-separated YYYY-MM-DD / YYYY/M/D
  const ymd = /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/.exec(str);
  if (ymd) {
    const y = Number(ymd[1]);
    const m = Number(ymd[2]);
    const d = Number(ymd[3]);
    if (y >= 1300 && y <= 1500 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return jalaliToIsoDate(y, m, d);
    }
    if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // Match Persian month name format e.g. "14 تیر 1405"
  const monthNamed = /(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})/.exec(str);
  if (monthNamed) {
    const jd = Number(monthNamed[1]);
    const monthToken = monthNamed[2].replace("امرداد", "مرداد").trim();
    const jy = Number(monthNamed[3]);
    const monthIndex = JALALI_MONTH_NAMES.findIndex((m) => m === monthToken);
    if (monthIndex !== -1 && jy >= 1300 && jy <= 1500 && jd >= 1 && jd <= 31) {
      return jalaliToIsoDate(jy, monthIndex + 1, jd);
    }
  }

  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) {
    return dt.toISOString().slice(0, 10);
  }

  return fallback;
}

export function parseFlexibleDateToIsoTimestamp(raw: unknown, fallbackTimestamp?: string): string {
  const fallback = fallbackTimestamp ?? new Date().toISOString();
  if (raw === null || raw === undefined) return fallback;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? fallback : raw.toISOString();
  }
  const str = digitsToAscii(String(raw)).trim();
  if (!str) return fallback;

  // Full ISO timestamp already valid
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    const dt = new Date(str);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }

  const dateIso = parseFlexibleDateToIso(str, "");
  if (dateIso) {
    return `${dateIso}T09:00:00.000Z`;
  }
  return fallback;
}

/**
 * Helper to convert JS Date to Jalali string formatted as YYYY/MM/DD
 */
export function formatDateToJalaliString(date: Date): string {
  if (!date || Number.isNaN(date.getTime())) return "";
  const { jy, jm, jd } = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const mm = jm < 10 ? `0${jm}` : `${jm}`;
  const dd = jd < 10 ? `0${jd}` : `${jd}`;
  return `${jy}/${mm}/${dd}`;
}

/**
 * Helper to format JalaliDate object to string
 */
export function formatJalaliToString(jDate: JalaliDate): string {
  const mm = jDate.jm < 10 ? `0${jDate.jm}` : `${jDate.jm}`;
  const dd = jDate.jd < 10 ? `0${jDate.jd}` : `${jDate.jd}`;
  return `${jDate.jy}/${mm}/${dd}`;
}

/**
 * Helper to parse a Jalali YYYY/MM/DD string back to JalaliDate
 */
export function parseJalaliString(str: string): JalaliDate | null {
  const parts = digitsToAscii(str).split("/");
  if (parts.length !== 3) return null;
  const jy = parseInt(parts[0], 10);
  const jm = parseInt(parts[1], 10);
  const jd = parseInt(parts[2], 10);
  if (isNaN(jy) || isNaN(jm) || isNaN(jd)) return null;
  return { jy, jm, jd };
}

/**
 * Convert Jalali string to standard Gregorian Date object
 */
export function jalaliStringToGregorianDate(str: string): Date | null {
  const parsed = parseJalaliString(str);
  if (!parsed) return null;
  const { gy, gm, gd } = jalaliToGregorian(parsed.jy, parsed.jm, parsed.jd);
  return new Date(gy, gm - 1, gd);
}

/**
 * Get weekday index (0 = Saturday, 1 = Sunday, ..., 6 = Friday)
 * for the first day of a Jalali month
 */
export function getJalaliFirstDayOfWeekday(jy: number, jm: number): number {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, 1);
  const gDate = new Date(gy, gm - 1, gd);
  // Gregorian: 0: Sun, 1: Mon, 2: Tue, 3: Wed, 4: Thu, 5: Fri, 6: Sat
  // Persian: 0: Sat, 1: Sun, 2: Mon, 3: Tue, 4: Wed, 5: Thu, 6: Fri
  const gDay = gDate.getDay();
  return (gDay + 1) % 7;
}

/**
 * Formats standard digits in a string to Persian digits
 */
export function toPersianDigits(num: number | string): string {
  const id = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return num.toString().replace(/[0-9]/g, (w) => id[+w]);
}

export function formatIsoDateToJalali(isoDate: string): string {
  if (!isoDate || !isoDate.trim()) return "";
  const clean = digitsToAscii(isoDate.trim());
  const jalaliAlready = /^((?:13|14)\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})$/.exec(clean);
  if (jalaliAlready) {
    return toPersianDigits(`${jalaliAlready[1]}/${pad2(Number(jalaliAlready[2]))}/${pad2(Number(jalaliAlready[3]))}`);
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
  if (match) {
    const gy = Number(match[1]);
    const gm = Number(match[2]);
    const gd = Number(match[3]);
    const j = gregorianToJalali(gy, gm, gd);
    return toPersianDigits(formatJalaliToString(j));
  }
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return toPersianDigits(isoDate);
  return toPersianDigits(formatDateToJalaliString(dt));
}

export function formatIsoDateTimeToJalali(isoString: string): string {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return toPersianDigits(isoString);
  const datePart = formatDateToJalaliString(dt);
  const timePart = dt.toLocaleTimeString("fa-IR", {
    hour: "2-digit",
    minute: "2-digit"
  });
  return `${toPersianDigits(datePart)} — ${toPersianDigits(timePart)}`;
}
