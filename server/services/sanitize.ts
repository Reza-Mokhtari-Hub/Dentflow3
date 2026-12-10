import DOMPurify from "isomorphic-dompurify";

export function sanitizeHtmlContent(dirtyHtml: string): string {
  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: [
      "h2", "h3", "h4", "p", "br", "strong", "em", "u", "s",
      "ul", "ol", "li", "blockquote", "a", "img", "hr", "span", "div", "table", "thead", "tbody", "tr", "th", "td"
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "src", "alt", "class", "dir"],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"]
  });
}
