import React, { useState, useMemo, useRef } from "react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { Sparkles, Loader2, Image as ImageIcon } from "lucide-react";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  adminToken: string | null;
}

const LOCAL_GALLERY_ASSETS = [
  { label: "فضای کلینیک دیجیتال", url: "/images/hero-clinic-interior.jpg" },
  { label: "مشاوره و اسکن سه‌بعدی", url: "/images/about-dentist-consultation.jpg" },
  { label: "ایمپلنت و لمینت سرامیکی", url: "/images/service-cosmetic-implant.jpg" },
  { label: "ارتودنسی و الاینر شفاف", url: "/images/service-orthodontics-care.jpg" },
  { label: "بخش استریلیزاسیون کلاس B", url: "/images/dental-sterilization-suite.jpg" },
];

export default function RichTextEditor({ value, onChange, adminToken }: RichTextEditorProps) {
  const quillRef = useRef<ReactQuill>(null);
  const [aiLoading, setAiLoading] = useState<"refine" | "continue" | null>(null);
  const [tone, setTone] = useState("علمی و تخصصی");
  const [showImagePicker, setShowImagePicker] = useState(false);

  const modules = useMemo(
    () => ({
      toolbar: [
        [{ header: [2, 3, 4, false] }],
        ["bold", "italic", "underline", "blockquote"],
        [{ list: "ordered" }, { list: "bullet" }],
        [{ align: [] }],
        ["link", "clean"],
      ],
    }),
    []
  );

  const handleAiAssist = async (mode: "refine" | "continue") => {
    if (!value.trim()) {
      toast.warning("لطفاً ابتدا متنی در ویرایشگر بنویسید.");
      return;
    }
    setAiLoading(mode);
    try {
      const res = await apiFetch<{ content: string }>("/api/articles/generate", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify({ mode, tone, existingContent: value }),
      });
      if (res.content) {
        onChange(mode === "refine" ? res.content : `${value}\n${res.content}`);
        toast.success(mode === "refine" ? "متن با هوش مصنوعی بازنویسی شد." : "ادامه متن اضافه شد.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دستیار نگارش.");
    } finally {
      setAiLoading(null);
    }
  };

  const insertImageAtCursor = (url: string) => {
    const editor = quillRef.current?.getEditor();
    if (editor) {
      const range = editor.getSelection(true);
      editor.insertEmbed(range ? range.index : editor.getLength(), "image", url);
    } else {
      onChange(`${value}<p><img src="${url}" alt="تصویر مقاله" /></p>`);
    }
    setShowImagePicker(false);
  };

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            aria-label="لحن ویرایش هوشمند"
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs font-bold"
          >
            <option value="علمی و تخصصی">علمی و تخصصی</option>
            <option value="صمیمی و قابل فهم برای بیمار">صمیمی و عمومی</option>
          </select>

          <button
            type="button"
            disabled={aiLoading !== null}
            onClick={() => void handleAiAssist("refine")}
            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
          >
            {aiLoading === "refine" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>بازنویسی علمی</span>
          </button>

          <button
            type="button"
            disabled={aiLoading !== null}
            onClick={() => void handleAiAssist("continue")}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
          >
            {aiLoading === "continue" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>ادامه متن</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowImagePicker((v) => !v)}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
        >
          <ImageIcon className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          <span>درج تصویر کلینیک</span>
        </button>
      </div>

      {showImagePicker && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {LOCAL_GALLERY_ASSETS.map((asset) => (
            <button
              key={asset.url}
              type="button"
              onClick={() => insertImageAtCursor(asset.url)}
              className="p-2 rounded-lg bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:border-teal-600 text-center"
            >
              {asset.label}
            </button>
          ))}
        </div>
      )}

      <div className="dentflow-quill">
        <ReactQuill ref={quillRef} theme="snow" value={value} onChange={onChange} modules={modules} />
      </div>
    </div>
  );
}
