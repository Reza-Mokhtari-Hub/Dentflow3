import { useEffect, useState } from "react";
import { Stethoscope } from "lucide-react";

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: "eager" | "lazy";
}

export default function SmartImage({
  src,
  alt,
  className = "w-full h-full object-cover",
  fallbackTitle,
  loading = "lazy"
}: SmartImageProps) {
  const [failed, setFailed] = useState<boolean>(false);
  const [loaded, setLoaded] = useState<boolean>(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-teal-50 via-slate-50 to-slate-100 dark:from-slate-800 dark:via-slate-900 dark:to-slate-950 text-slate-500 dark:text-slate-400 p-6 text-center select-none ${className}`}
      >
        <div className="h-12 w-12 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center mb-2.5 text-teal-600 dark:text-teal-400">
          <Stethoscope className="h-6 w-6" />
        </div>
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 max-w-[20ch] truncate">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}>
      {!loaded ? (
        <div className="absolute inset-0 animate-pulse bg-slate-200/70 dark:bg-slate-800" aria-hidden="true" />
      ) : null}
      <img
        src={src}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
