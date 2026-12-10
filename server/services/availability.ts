import type { BookingItem, DayAvailability, DoctorItem, ScheduleSettings, TimeSlotInfo } from "../../src/types";

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  return Number(hStr) * 60 + Number(mStr);
}

function minutesToHhMm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h < 10 ? `0${h}` : h}:${m < 10 ? `0${m}` : m}`;
}

/**
 * Returns Jalali weekday index: 0 = Saturday .. 6 = Friday
 */
export function getIranWeekdayFromIso(dateIso: string): number {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (dt.getUTCDay() + 1) % 7;
}

export function getTodayIsoTehran(): string {
  // Asia/Tehran UTC+3:30
  const nowTehran = new Date(Date.now() + 3.5 * 60 * 60 * 1000);
  return nowTehran.toISOString().slice(0, 10);
}

export function getNowMinutesTehran(): number {
  const nowTehran = new Date(Date.now() + 3.5 * 60 * 60 * 1000);
  return nowTehran.getUTCHours() * 60 + nowTehran.getUTCMinutes();
}

export function computeDayAvailability(params: {
  dateIso: string;
  doctor: DoctorItem;
  scheduleSettings: ScheduleSettings;
  existingBookings: BookingItem[];
}): DayAvailability {
  const { dateIso, doctor, scheduleSettings, existingBookings } = params;
  const todayIso = getTodayIsoTehran();

  if (dateIso < todayIso) {
    return { dateIso, isClosed: true, closedReason: "تاریخ گذشته قابل رزرو نیست.", slots: [] };
  }

  // Booking window check
  const startDt = new Date(`${todayIso}T00:00:00Z`);
  const targetDt = new Date(`${dateIso}T00:00:00Z`);
  const diffDays = Math.round((targetDt.getTime() - startDt.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays > scheduleSettings.bookingWindowDays) {
    return {
      dateIso,
      isClosed: true,
      closedReason: `رزرو نوبت حداکثر تا ${scheduleSettings.bookingWindowDays} روز آینده امکان‌پذیر است.`,
      slots: []
    };
  }

  if (scheduleSettings.closedDatesIso.includes(dateIso)) {
    return { dateIso, isClosed: true, closedReason: "کلینیک در این تاریخ تعطیل است.", slots: [] };
  }

  if (doctor.daysOff.includes(dateIso)) {
    return { dateIso, isClosed: true, closedReason: "پزشک در این تاریخ مرخصی هستند.", slots: [] };
  }

  const weekday = getIranWeekdayFromIso(dateIso);
  if (weekday === 6) {
    return { dateIso, isClosed: true, closedReason: "کلینیک روزهای جمعه تعطیل است.", slots: [] };
  }

  const daySchedule = doctor.weeklySchedule.find((d) => d.dayOfWeek === weekday);
  if (!daySchedule || !daySchedule.enabled) {
    return { dateIso, isClosed: true, closedReason: "پزشک در این روز نوبت‌دهی ندارند.", slots: [] };
  }

  const startMin = parseTimeToMinutes(daySchedule.startTime);
  const endMin = parseTimeToMinutes(daySchedule.endTime);
  const step = daySchedule.slotDurationMinutes || scheduleSettings.defaultSlotDurationMinutes || 30;
  const breakStartMin = daySchedule.breakStart ? parseTimeToMinutes(daySchedule.breakStart) : null;
  const breakEndMin = daySchedule.breakEnd ? parseTimeToMinutes(daySchedule.breakEnd) : null;

  const takenSlots = new Set(
    existingBookings
      .filter(
        (b) =>
          b.doctorId === doctor.id &&
          b.dateIso === dateIso &&
          b.status !== "cancelled"
      )
      .map((b) => b.timeSlot)
  );

  const nowMinutes = getNowMinutesTehran();
  const minAllowedMinutesToday = nowMinutes + scheduleSettings.minNoticeHours * 60;

  const slots: TimeSlotInfo[] = [];

  for (let t = startMin; t + step <= endMin; t += step) {
    if (breakStartMin !== null && breakEndMin !== null && t >= breakStartMin && t < breakEndMin) {
      continue;
    }

    const timeStr = minutesToHhMm(t);
    if (takenSlots.has(timeStr)) {
      slots.push({ time: timeStr, available: false, reason: "رزرو شده" });
      continue;
    }

    if (dateIso === todayIso && t < minAllowedMinutesToday) {
      slots.push({ time: timeStr, available: false, reason: "زمان مجاز گذشته است" });
      continue;
    }

    if (diffDays === 1) {
      const hoursUntil = (24 * 60 - nowMinutes + t) / 60;
      if (hoursUntil < scheduleSettings.minNoticeHours) {
        slots.push({ time: timeStr, available: false, reason: "کمتر از حداقل زمان هماهنگی" });
        continue;
      }
    }

    slots.push({ time: timeStr, available: true });
  }

  return {
    dateIso,
    isClosed: slots.length === 0,
    closedReason: slots.length === 0 ? "نوبت خالی در این روز موجود نیست." : undefined,
    slots
  };
}
