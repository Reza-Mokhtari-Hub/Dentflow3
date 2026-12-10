import crypto from "crypto";
import nodemailer from "nodemailer";
import { ensurePersistenceMode, getMemoryStore, isDemoMode } from "./db";
import { NotificationLog } from "./models";
import { loadIntegrationsConfig } from "./storage";
import type { NotificationLogRecord, PatientRecord } from "./types";
import { sanitizeRichHtml } from "./validation";

export function containsSensitiveClinicalPhi(text: string): boolean {
  const lower = String(text || "").toLowerCase();
  const forbiddenPatterns = [
    "تشخیص:",
    "نسخه:",
    "diagnosis:",
    "hiv",
    "hepatitis",
    "کد ملی",
    "nationalid",
    "آزمایش",
  ];
  return forbiddenPatterns.some((pat) => lower.includes(pat));
}

export async function loadAllNotificationLogs(): Promise<NotificationLogRecord[]> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    return (await NotificationLog.find({}, { _id: 0, __v: 0 }).sort({ createdAt: -1 }).lean()) as unknown as NotificationLogRecord[];
  }
  return getMemoryStore().notificationLogs;
}

async function saveNotificationLog(entry: NotificationLogRecord): Promise<void> {
  const mode = await ensurePersistenceMode();
  if (mode === "mongodb") {
    await NotificationLog.findOneAndUpdate({ id: entry.id }, entry, { upsert: true });
  } else {
    const list = getMemoryStore().notificationLogs;
    const idx = list.findIndex((n) => n.id === entry.id);
    if (idx !== -1) list[idx] = entry;
    else list.unshift(entry);
  }
}

export async function dispatchNotification(params: {
  channel: "email" | "sms" | "whatsapp";
  recipient: string;
  patient?: PatientRecord;
  patientId?: string;
  bookingId?: string;
  templateKey: string;
  subject?: string;
  messageText: string;
  htmlContent?: string;
  isReminder?: boolean;
}): Promise<NotificationLogRecord> {
  const now = new Date().toISOString();
  const id = `NTF-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;

  // Respect patient privacy preferences
  const prefs = params.patient?.privacyPreferences;
  if (prefs) {
    if (params.channel === "sms" && prefs.allowSmsReminders === false) {
      const blocked: NotificationLogRecord = {
        id,
        channel: params.channel,
        recipient: params.recipient,
        patientId: params.patientId,
        bookingId: params.bookingId,
        templateKey: params.templateKey,
        subject: params.subject,
        messagePreview: params.messageText.slice(0, 140),
        status: "cancelled",
        attempts: 0,
        errorMessage: "بیمار دریافت پیامک یادآوری را در تنظیمات حریم خصوصی غیرفعال کرده است.",
        createdAt: now,
        updatedAt: now,
      };
      await saveNotificationLog(blocked);
      return blocked;
    }
    if (params.channel === "email" && prefs.allowEmailReminders === false) {
      const blocked: NotificationLogRecord = {
        id,
        channel: params.channel,
        recipient: params.recipient,
        patientId: params.patientId,
        bookingId: params.bookingId,
        templateKey: params.templateKey,
        subject: params.subject,
        messagePreview: params.messageText.slice(0, 140),
        status: "cancelled",
        attempts: 0,
        errorMessage: "بیمار دریافت ایمیل یادآوری را در تنظیمات حریم خصوصی غیرفعال کرده است.",
        createdAt: now,
        updatedAt: now,
      };
      await saveNotificationLog(blocked);
      return blocked;
    }
    if (params.channel === "whatsapp" && prefs.allowWhatsappReminders === false) {
      const blocked: NotificationLogRecord = {
        id,
        channel: params.channel,
        recipient: params.recipient,
        patientId: params.patientId,
        bookingId: params.bookingId,
        templateKey: params.templateKey,
        subject: params.subject,
        messagePreview: params.messageText.slice(0, 140),
        status: "cancelled",
        attempts: 0,
        errorMessage: "بیمار دریافت پیام واتساپ را غیرفعال کرده است.",
        createdAt: now,
        updatedAt: now,
      };
      await saveNotificationLog(blocked);
      return blocked;
    }
  }

  // Enforce minimal PHI in external reminders
  if (params.isReminder && containsSensitiveClinicalPhi(params.messageText)) {
    const blocked: NotificationLogRecord = {
      id,
      channel: params.channel,
      recipient: params.recipient,
      patientId: params.patientId,
      bookingId: params.bookingId,
      templateKey: params.templateKey,
      subject: params.subject,
      messagePreview: "[مسدود شده به دلیل وجود اطلاعات حساس پزشکی]",
      status: "failed",
      attempts: 0,
      errorMessage: "متن یادآوری حاوی اطلاعات بالینی حساس است و برای حفظ حریم خصوصی ارسال نشد.",
      createdAt: now,
      updatedAt: now,
    };
    await saveNotificationLog(blocked);
    return blocked;
  }

  const cfg = await loadIntegrationsConfig();
  const baseLog: NotificationLogRecord = {
    id,
    channel: params.channel,
    recipient: params.recipient,
    patientId: params.patientId,
    bookingId: params.bookingId,
    templateKey: params.templateKey,
    subject: params.subject,
    messagePreview: params.messageText.slice(0, 180),
    status: "pending",
    attempts: 1,
    createdAt: now,
    updatedAt: now,
  };

  if (params.channel === "email") {
    const user = (process.env.GMAIL_USER || "").trim();
    const pass = (process.env.GMAIL_PASS || "").trim();
    if (!cfg.emailEnabled || !user || !pass) {
      const entry: NotificationLogRecord = {
        ...baseLog,
        status: isDemoMode() && cfg.emailEnabled ? "sent" : "failed",
        providerResponse: isDemoMode() && cfg.emailEnabled ? "demo-preview-only" : undefined,
        errorMessage:
          !cfg.emailEnabled
            ? "ارسال ایمیل در تنظیمات یکپارچه‌سازی غیرفعال است."
            : !user || !pass
            ? "پیکربندی SMTP (GMAIL_USER / GMAIL_PASS) تنظیم نشده است."
            : undefined,
      };
      await saveNotificationLog(entry);
      return entry;
    }

    try {
      const transporter = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
      const info = await transporter.sendMail({
        from: `"کلینیک دندانپزشکی دنت فلو" <${user}>`,
        to: params.recipient,
        subject: params.subject || "اطلاع‌رسانی کلینیک دنت فلو",
        text: params.messageText,
        html: sanitizeRichHtml(params.htmlContent || `<p>${params.messageText}</p>`),
      });
      const entry: NotificationLogRecord = {
        ...baseLog,
        status: "sent",
        providerResponse: info.messageId || "smtp-accepted",
        updatedAt: new Date().toISOString(),
      };
      await saveNotificationLog(entry);
      return entry;
    } catch (err) {
      const entry: NotificationLogRecord = {
        ...baseLog,
        status: "failed",
        errorMessage: (err as Error).message || "ارسال ایمیل با خطا مواجه شد.",
        updatedAt: new Date().toISOString(),
      };
      await saveNotificationLog(entry);
      return entry;
    }
  }

  // SMS or WhatsApp external webhook adapter (never simulate fake 'delivered' state!)
  const isSms = params.channel === "sms";
  const provider = isSms ? cfg.smsProvider : cfg.whatsappProvider;
  const webhookUrl = isSms ? cfg.smsWebhookUrl : cfg.whatsappWebhookUrl;
  const token = isSms ? cfg.smsApiKey || process.env.SMS_API_KEY : cfg.whatsappToken || process.env.WHATSAPP_API_TOKEN;

  if (provider === "disabled" || !webhookUrl) {
    const entry: NotificationLogRecord = {
      ...baseLog,
      status: "failed",
      errorMessage: `ارائه‌دهنده ${isSms ? "پیامک" : "واتساپ"} پیکربندی یا فعال نشده است.`,
    };
    await saveNotificationLog(entry);
    return entry;
  }

  try {
    const resp = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        recipient: params.recipient,
        message: params.messageText,
        templateKey: params.templateKey,
      }),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const entry: NotificationLogRecord = {
      ...baseLog,
      status: "sent",
      providerResponse: `webhook-${resp.status}`,
      updatedAt: new Date().toISOString(),
    };
    await saveNotificationLog(entry);
    return entry;
  } catch (err) {
    const entry: NotificationLogRecord = {
      ...baseLog,
      status: "failed",
      errorMessage: `خطا در ارتباط با وب‌هوک: ${(err as Error).message}`,
      updatedAt: new Date().toISOString(),
    };
    await saveNotificationLog(entry);
    return entry;
  }
}

export async function retryNotificationById(id: string): Promise<NotificationLogRecord | null> {
  const logs = await loadAllNotificationLogs();
  const target = logs.find((n) => n.id === id);
  if (!target) return null;

  const retried = await dispatchNotification({
    channel: target.channel,
    recipient: target.recipient,
    patientId: target.patientId,
    bookingId: target.bookingId,
    templateKey: target.templateKey,
    subject: target.subject,
    messageText: target.messagePreview,
  });

  // Update attempt count on original log cleanly
  const updated: NotificationLogRecord = {
    ...target,
    status: retried.status,
    attempts: (target.attempts || 1) + 1,
    providerResponse: retried.providerResponse,
    errorMessage: retried.errorMessage,
    updatedAt: new Date().toISOString(),
  };
  await saveNotificationLog(updated);
  return updated;
}
