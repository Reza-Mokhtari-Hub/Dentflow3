import DOMPurify from "dompurify";

function inlineMarkdownToHtml(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function normalizeMarkdownIfNeeded(input: string): string {
  const trimmed = (input || "").trim();
  if (!trimmed) return "";

  const looksLikeHtml = /^\s*<(p|h[1-6]|div|ul|ol|blockquote|section|article|table)\b/i.test(trimmed);
  if (looksLikeHtml) return trimmed;

  const hasMarkdown =
    /(^|\n)\s{0,3}#{1,6}\s+/.test(trimmed) ||
    /(^|\n)\s*[-*]\s+/.test(trimmed) ||
    /(^|\n)\s*\d+\.\s+/.test(trimmed) ||
    /\*\*[^*]+\*\*/.test(trimmed);

  if (!hasMarkdown) {
    // Plain multi-line text without HTML tags
    if (!/<[a-z][\s\S]*>/i.test(trimmed)) {
      return trimmed
        .split(/\n{2,}/)
        .map((p) => `<p>${inlineMarkdownToHtml(p.trim()).replace(/\n/g, "<br/>")}</p>`)
        .join("");
    }
    return trimmed;
  }

  const lines = trimmed.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      closeList();
      const level = Math.min(4, Math.max(2, hMatch[1].length));
      out.push(`<h${level}>${inlineMarkdownToHtml(hMatch[2].trim())}</h${level}>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      if (listType !== "ul") {
        closeList();
        listType = "ul";
        out.push("<ul>");
      }
      out.push(`<li>${inlineMarkdownToHtml(ulMatch[1].trim())}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (listType !== "ol") {
        closeList();
        listType = "ol";
        out.push("<ol>");
      }
      out.push(`<li>${inlineMarkdownToHtml(olMatch[1].trim())}</li>`);
      continue;
    }

    const bqMatch = line.match(/^>\s+(.*)$/);
    if (bqMatch) {
      closeList();
      out.push(`<blockquote>${inlineMarkdownToHtml(bqMatch[1].trim())}</blockquote>`);
      continue;
    }

    closeList();
    out.push(`<p>${inlineMarkdownToHtml(line)}</p>`);
  }

  closeList();
  return out.join("\n");
}

export function sanitizeHtml(dirtyHtml: string): string {
  const prepared = normalizeMarkdownIfNeeded(dirtyHtml);
  return DOMPurify.sanitize(prepared, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "h2",
      "h3",
      "h4",
      "ul",
      "ol",
      "li",
      "blockquote",
      "a",
      "img",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "hr",
      "span",
      "div"
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "src", "alt", "title", "class", "dir"],
    ALLOW_DATA_ATTR: false
  });
}
