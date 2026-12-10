import { Router } from "express";
import { gregorianToJalali, JALALI_MONTH_NAMES } from "../../../src/lib/jalali";
import { requireStaff, type AuthenticatedRequest } from "../../middleware/auth";
import { asyncHandler } from "../../middleware/errors";
import { getTodayIsoTehran } from "../../services/availability";
import {
  listBookings,
  listMessages,
  listPatients,
  listServices,
  listTestimonials,
  listTransactions
} from "../../store";

export const adminDashboardRouter = Router();

adminDashboardRouter.get(
  "/",
  requireStaff(["admin", "doctor", "receptionist"]),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const todayIso = getTodayIsoTehran();
    const role = req.staffUser?.role;
    const doctorFilterId = role === "doctor" ? req.staffUser?.doctorId : undefined;

    const [allBookings, patients, transactions, messages, testimonials, services] = await Promise.all([
      listBookings(),
      listPatients(),
      role === "admin" ? listTransactions() : Promise.resolve([]),
      role !== "doctor" ? listMessages() : Promise.resolve([]),
      role === "admin" ? listTestimonials(false) : Promise.resolve([]),
      listServices(false)
    ]);

    const scopedBookings = doctorFilterId
      ? allBookings.filter((b) => b.doctorId === doctorFilterId)
      : allBookings;

    const todayBookings = scopedBookings
      .filter((b) => b.dateIso === todayIso && b.status !== "cancelled")
      .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

    const pendingBookingsCount = scopedBookings.filter((b) => b.status === "pending").length;

    const currentMonthPrefix = todayIso.slice(0, 7);
    const newPatientsThisMonth = patients.filter((p) => {
      const createdStr = p.createdAt ? String(p.createdAt) : "";
      return createdStr.startsWith(currentMonthPrefix);
    }).length;

    const monthIncome = transactions
      .filter((t) => t.type === "income" && t.dateIso.startsWith(currentMonthPrefix))
      .reduce((sum, t) => sum + t.amount, 0);

    const monthExpense = transactions
      .filter((t) => t.type === "expense" && t.dateIso.startsWith(currentMonthPrefix))
      .reduce((sum, t) => sum + t.amount, 0);

    // Revenue chart for last 6 Jalali months
    const now = new Date();
    const currentJ = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const monthBuckets: Array<{ key: string; label: string; income: number; expense: number }> = [];
    for (let i = 5; i >= 0; i--) {
      let jy = currentJ.jy;
      let jm = currentJ.jm - i;
      while (jm <= 0) {
        jm += 12;
        jy -= 1;
      }
      monthBuckets.push({
        key: `${jy}-${jm}`,
        label: JALALI_MONTH_NAMES[jm - 1] || String(jm),
        income: 0,
        expense: 0
      });
    }

    for (const tx of transactions) {
      const [y, m, d] = tx.dateIso.split("-").map(Number);
      if (!y || !m || !d) continue;
      const j = gregorianToJalali(y, m, d);
      const bucket = monthBuckets.find((b) => b.key === `${j.jy}-${j.jm}`);
      if (bucket) {
        if (tx.type === "income") bucket.income += tx.amount;
        else bucket.expense += tx.amount;
      }
    }

    // Bookings by service
    const serviceMap = new Map(services.map((s) => [s.id, s.title]));
    const countByService = new Map<string, number>();
    for (const b of scopedBookings) {
      const name = serviceMap.get(b.serviceId) || "سایر";
      countByService.set(name, (countByService.get(name) || 0) + 1);
    }

    res.json({
      data: {
        todayBookingsCount: todayBookings.length,
        pendingBookingsCount,
        newPatientsThisMonth,
        monthIncome,
        monthExpense,
        unreadMessagesCount: messages.filter((m) => m.status === "unread").length,
        pendingReviewsCount: testimonials.filter((t) => t.status === "pending").length,
        todayBookings,
        revenueByMonth: monthBuckets.map(({ label, income, expense }) => ({ month: label, income, expense })),
        bookingsByService: Array.from(countByService.entries()).map(([name, count]) => ({ name, count }))
      }
    });
  })
);
