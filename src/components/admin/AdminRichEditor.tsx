import ReactQuill from "react-quill-new";

interface AdminRichEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

const QUILL_MODULES = {
  toolbar: [
    [{ header: [2, 3, false] }],
    ["bold", "italic", "underline", "blockquote"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link", "clean"]
  ]
};

export default function AdminRichEditor({
  value,
  onChange,
  placeholder = "متن خود را بنویسید..."
}: AdminRichEditorProps) {
  return (
    <div dir="rtl" className="rounded-xl overflow-hidden">
      <ReactQuill
        theme="snow"
        value={value}
        onChange={onChange}
        modules={QUILL_MODULES}
        placeholder={placeholder}
      />
    </div>
  );
}
