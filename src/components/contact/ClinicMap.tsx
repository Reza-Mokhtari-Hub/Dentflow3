import { useState } from "react";
import { Copy, ExternalLink, MapPin } from "lucide-react";
import { toPersianDigits } from "../../lib/format";
import { toast } from "../../lib/toast";

interface ClinicMapProps {
  clinicName: string;
  address: string;
  latitude: number;
  longitude: number;
}

export default function ClinicMap({
  clinicName,
  address,
  latitude,
  longitude
}: ClinicMapProps) {
  const [mapLoaded, setMapLoaded] = useState<boolean>(false);

  const delta = 0.008;
  const bbox = `${(longitude - delta).toFixed(5)},${(latitude - delta).toFixed(5)},${(longitude + delta).toFixed(5)},${(latitude + delta).toFixed(5)}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${latitude},${longitude}`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  const neshanUrl = `https://neshan.org/maps/@${latitude},${longitude},16z`;
  const baladUrl = `https://balad.ir/location?latitude=${latitude}&longitude=${longitude}&zoom=16`;

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(`${latitude}, ${longitude}`);
      toast.success("مختصات جغرافیایی کلینیک کپی شد.");
    } catch {
      toast.error("کپی خودکار انجام نشد.");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="h-5 w-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <span>موقعیت کلینیک روی نقشه و مسیریابی</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">{address}</p>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyCoords()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-teal-600 self-start sm:self-auto whitespace-nowrap tabular-nums"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          <span>کپی مختصات ({toPersianDigits(latitude.toFixed(4))}, {toPersianDigits(longitude.toFixed(4))})</span>
        </button>
      </div>

      <div className="relative h-72 sm:h-80 bg-slate-100 dark:bg-slate-900">
        {!mapLoaded ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-500 dark:text-slate-400 text-sm">
            <MapPin className="h-7 w-7 text-teal-600 dark:text-teal-400 mb-2" aria-hidden="true" />
            <span>در حال بارگذاری نقشه تعاملی...</span>
          </div>
        ) : null}
        <iframe
          title={`نقشه ${clinicName}`}
          src={osmEmbedUrl}
          onLoad={() => setMapLoaded(true)}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="relative z-10 w-full h-full border-0"
        />
      </div>

      <div className="p-4 sm:px-6 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          باز کردن مسیر مستقیم در اپلیکیشن‌های مسیریاب:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={neshanUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-teal-600 transition-colors"
          >
            <span>مسیریاب نشان</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href={baladUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-teal-600 transition-colors"
          >
            <span>مسیریاب بلد</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
          >
            <span>Google Maps</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
