import sanitizeHtml from "sanitize-html";

export function sanitizeHtmlContent(dirtyHtml: string): string {
  if (!dirtyHtml) return "";
  return sanitizeHtml(dirtyHtml, {
    allowedTags: [
      "h2", "h3", "h4", "p", "br", "strong", "em", "u", "s",
      "ul", "ol", "li", "blockquote", "a", "img", "hr", "span", "div", "table", "thead", "tbody", "tr", "th", "td"
    ],
    allowedAttributes: {
      a: ["href", "target", "rel", "class", "dir"],
      img: ["src", "alt", "class"],
      "*": ["class", "dir"]
    },
    allowedSchemes: ["http", "https", "mailto", "tel", "data"],
    disallowedTagsMode: "discard"
  });
}

