import { fetchSitemapIndexData } from "@/lib/crawl-feed";

import { BASE_URL, escapeXml, taskRoutes, xmlResponse } from "../sitemap/shared";

/**
 * /sitemap.xml is a <sitemapindex>: one static chunk plus one chunk per 5,000 posts per
 * task, so every published article is listed (the old sitemap stopped at the newest 1,000).
 *
 * Plain route handlers, not Next's app/sitemap.ts convention: with generateSitemaps()
 * Next 16.1.6 serves the chunks but answers 404 at /sitemap.xml, and a custom
 * sitemap.xml route beside it fails the build.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const index = await fetchSitemapIndexData(300);
  const routes = taskRoutes();
  const ids = [
    "static",
    ...(index?.chunks || [])
      .filter((chunk) => routes.has(chunk.task.toLowerCase()) && chunk.task !== "comment")
      .map((chunk) => `${chunk.task.toLowerCase()}-${chunk.page}`),
  ];

  const entries = ids
    .map((id) => `  <sitemap>\n    <loc>${escapeXml(`${BASE_URL}/sitemap/${id}.xml`)}</loc>\n  </sitemap>`)
    .join("\n");

  return xmlResponse(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>\n`
  );
}
