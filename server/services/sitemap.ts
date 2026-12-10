import type { Request } from "express";
import { listArticles, listDoctors, listServices } from "../store";

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function resolveSiteUrl(req: Request): string {
  const configured = process.env.SITE_URL?.trim();
  if (configured && configured !== "http://localhost:3000") {
    return configured.replace(/\/+$/, "");
  }
  const proto = (req.headers["x-forwarded-proto"] as string | undefined) || req.protocol || "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function generateSitemapXml(req: Request): Promise<string> {
  const baseUrl = resolveSiteUrl(req);
  const [services, doctors, articles] = await Promise.all([
    listServices(true),
    listDoctors(true),
    listArticles(true)
  ]);

  const staticPaths = [
    "",
    "/services",
    "/doctors",
    "/gallery",
    "/booking",
    "/booking/track",
    "/blog",
    "/faq",
    "/about",
    "/contact",
    "/pricing",
    "/insurance",
    "/assistant",
    "/privacy",
    "/terms"
  ];

  const urls: Array<{ loc: string; lastmod?: string; priority: string }> = staticPaths.map((p) => ({
    loc: `${baseUrl}${p || "/"}`,
    priority: p === "" ? "1.0" : "0.8"
  }));

  for (const srv of services) {
    urls.push({
      loc: `${baseUrl}/services/${encodeURIComponent(srv.slug)}`,
      priority: "0.8"
    });
  }

  for (const doc of doctors) {
    urls.push({
      loc: `${baseUrl}/doctors/${encodeURIComponent(doc.slug)}`,
      priority: "0.7"
    });
  }

  for (const art of articles) {
    urls.push({
      loc: `${baseUrl}/blog/${encodeURIComponent(art.slug)}`,
      lastmod: art.updatedAt || art.publishedAt,
      priority: "0.7"
    });
  }

  const entries = urls
    .map((u) => {
      const lastmodTag = u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod.slice(0, 10))}</lastmod>` : "";
      return `  <url>\n    <loc>${escapeXml(u.loc)}</loc>${lastmodTag}\n    <priority>${u.priority}</priority>\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`;
}

export function generateRobotsTxt(req: Request): string {
  const baseUrl = resolveSiteUrl(req);
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /portal",
    "Disallow: /api",
    `Sitemap: ${baseUrl}/sitemap.xml`
  ].join("\n");
}
