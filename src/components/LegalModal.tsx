import React from "react";
import type { ClinicConfig } from "../types/clinic";
import Modal from "./ui/Modal";

export type LegalDocType = "privacy" | "terms" | "cancellation" | "accessibility" | null;

interface LegalModalProps {
  docType: LegalDocType;
  onClose: () => void;
  clinicConfig: ClinicConfig;
}

export default function LegalModal({ docType, onClose, clinicConfig }: LegalModalProps) {
  const map: Record<Exclude<LegalDocType, null>, { title: string; subtitle: string; body: string }> = {
    privacy: {
      title: "سیاست حفظ حریم خصوصی و محرمانگی اطلاعات بیمار",
      subtitle: "کلینیک دندانپزشکی دنت فلو",
      body:
        clinicConfig.privacyPolicyText ||
        "تمامی داده‌های هویتی، پرونده‌های بالینی، تصاویر رادیوگرافی و سوابق مالی مراجعین در کلینیک دنت فلو محرمانه تلقی شده و صرفاً جهت ارائه خدمات درمانی و اطلاع‌رسانی‌های مورد تایید بیمار نگهداری می‌شوند. لینک‌های فایل‌های بالینی دارای امضای زمان‌دار بوده و بدون احراز هویت معتبر در دسترس نیستند.",
    },
    terms: {
      title: "شرایط استفاده و مقررات پذیرش",
      subtitle: "راهنمای مراجعین و کاربران سایت",
      body:
        clinicConfig.termsOfUseText ||
        "اطلاعات علمی منتشرشده در وب‌سایت و پاسخ‌های دستیار هوشمند صرفاً جنبه آگاهی‌بخشی داشته و جایگزین معاینه حضوری دندانپزشک نیست. تعرفه‌های درج‌شده در سایت پایه بوده و برآورد نهایی پس از معاینه بالینی و تهیه طرح درمان مکتوب مشخص می‌گردد.",
    },
    cancellation: {
      title: "قوانین لغو و جابه‌جایی نوبت",
      subtitle: `حداقل مهلت اطلاع‌رسانی: ${clinicConfig.cancellationHoursLimit ?? 24} ساعت پیش از نوبت`,
      body:
        clinicConfig.cancellationPolicyText ||
        "مراجعین گرامی می‌توانند از طریق پورتال بیمار یا تماس با پذیرش، حداقل ۲۴ ساعت پیش از زمان نوبت نسبت به لغو یا تغییر زمان اقدام نمایند تا فرصت مراجعه به سایر بیماران در لیست انتظار اختصاص یابد.",
    },
    accessibility: {
      title: "بیانیه دسترسی‌پذیری و خدمات مراجعین",
      subtitle: "تعهد به تجربه کاربری استاندارد و راست‌به‌چپ",
      body:
        clinicConfig.accessibilityText ||
        "پلتفرم دنت فلو با پشتیبانی از ناوبری صفحه‌کلید، کنتراست استاندارد، حالت روز و شب و چیدمان بومی راست‌به‌چپ فارسی طراحی شده است. در صورت نیاز به پشتیبانی ویژه در مراجعه حضوری، پیش از ورود با پذیرش کلینیک هماهنگ فرمایید.",
    },
  };

  const active = docType ? map[docType] : null;

  return (
    <Modal open={Boolean(active)} onClose={onClose} title={active?.title} subtitle={active?.subtitle}>
      {active && (
        <div className="space-y-4 text-right text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>{active.body}</p>
        </div>
      )}
    </Modal>
  );
}
