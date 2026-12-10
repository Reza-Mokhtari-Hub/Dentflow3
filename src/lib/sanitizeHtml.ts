import DOMPurify from "dompurify";

export function sanitizeHtml(dirtyHtml: string): string {
  return DOMPurify.sanitize(dirtyHtml, {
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
