import { apiPost } from "./api";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("خطا در خواندن فایل تصویر."));
    };
    reader.onerror = () => reject(new Error("خطا در خواندن فایل تصویر."));
    reader.readAsDataURL(file);
  });
}

export async function uploadAdminImage(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("فقط فرمت‌های JPEG، PNG و WebP پشتیبانی می‌شوند.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("حجم فایل تصویر نباید بیشتر از ۵ مگابایت باشد.");
  }
  const dataUrl = await fileToDataUrl(file);
  const res = await apiPost<{ url: string; fileName: string; size: number }>(
    "/api/admin/settings/upload",
    { dataUrl }
  );
  return res.url;
}
