/** Shared bits for the sitemap index (/sitemap.xml) and its chunks (/sitemap/<id>.xml). */
import { SITE_CONFIG } from "@/lib/site-config";

export const BASE_URL = SITE_CONFIG.baseUrl.replace(/\/$/, "");

/** Only canonical section URLs that answer 200. `/articles` is a 308 to `/article`, so it is not listed. */
export const STATIC_SITEMAP_PATHS = ["/", "/article"];

/** Task -> URL prefix, for the tasks this site actually serves. */
export const taskRoutes = () =>
  new Map<string, string>(
    Object.entries(SITE_CONFIG.taskViews)
      .filter(([, route]) => typeof route === "string" && route.trim())
      .map(([task, route]) => [String(task).toLowerCase(), String(route)])
  );

export const escapeXml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export type UrlEntry = { loc: string; lastmod?: string };

export const renderUrlset = (entries: UrlEntry[]): string => {
  const body = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n` +
        (entry.lastmod ? `    <lastmod>${entry.lastmod}</lastmod>\n` : "") +
        `  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
};

export const xmlResponse = (body: string) =>
  new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=900, stale-while-revalidate=900",
    },
  });
