import GallerySection from "../components/gallery/GallerySection";
import { useClinic } from "../context/ClinicContext";

export default function GalleryPage() {
  const { data, loading } = useClinic();
  const cases = data?.gallery ?? [];

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        <div className="h-10 w-72 mx-auto rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-96 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="py-4">
      <GallerySection cases={cases} headingLevel="h1" />
    </div>
  );
}
