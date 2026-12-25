import { fetchSitemapChunk } from "@/lib/crawl-feed";

import { BASE_URL, STATIC_SITEMAP_PATHS, renderUrlset, taskRoutes, xmlResponse } from "../shared";

/**
 * One sitemap chunk: /sitemap/static.xml, /sitemap/article-1.xml, /sitemap/article-2.xml ...
 * lastmod is each post's real updatedAt from the master panel, not the time this ran.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

const EXCLUDED_SLUG_PREFIXES = ["example-", "test-"];

const parseChunkId = (raw: string): { task: string; page: number } | null => {
  const split = raw.lastIndexOf("-");
  if (split <= 0) return null;
  const task = raw.slice(0, split).trim().toLowerCase();
  const page = Number(raw.slice(split + 1));
  if (!task || !Number.isInteger(page) || page < 1) return null;
  return { task, page };
};

export async function GET(_request: Request, context: { params: Promise<{ chunk: string }> }) {
  const { chunk } = await context.params;
  const id = String(chunk || "").trim().replace(/\.xml$/i, "");

  if (id === "static") {
    return xmlResponse(
      renderUrlset(STATIC_SITEMAP_PATHS.map((path) => ({ loc: `${BASE_URL}${path === "/" ? "" : path}` })))
    );
  }

  // An unknown chunk is a 404 rather than an empty <urlset>, so a stale index entry
  // shows up in Search Console instead of quietly reporting zero URLs.
  const parsed = parseChunkId(id);
  const route = parsed ? taskRoutes().get(parsed.task) : undefined;
  if (!parsed || !route || parsed.task === "comment") return new Response("Not found", { status: 404 });

  const data = await fetchSitemapChunk(parsed.task, parsed.page);
  if (!data || !data.posts?.length) return new Response("Not found", { status: 404 });

  const seen = new Set<string>();
  const entries = data.posts
    .filter((post) => {
      const slug = typeof post.slug === "string" ? post.slug.trim().toLowerCase() : "";
      return slug && !EXCLUDED_SLUG_PREFIXES.some((prefix) => slug.startsWith(prefix));
    })
    .map((post) => {
      const date = new Date(post.lastModified);
      return {
        loc: `${BASE_URL}${route}/${post.slug}`,
        lastmod: Number.isNaN(date.getTime()) ? undefined : date.toISOString(),
      };
    })
    .filter((entry) => (seen.has(entry.loc) ? false : (seen.add(entry.loc), true)));

  return xmlResponse(renderUrlset(entries));
}
