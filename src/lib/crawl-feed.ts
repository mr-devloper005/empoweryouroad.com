/**
 * Crawl-path data for article sites: the homepage "Latest articles" list, the paginated
 * archive, the related-articles block and the paginated sitemap.
 *
 * Why this file exists: Google was finding our articles only through the sitemap.
 * The homepage showed 5-11 articles, the archive showed the newest 30 with no pagination,
 * and articles linked to 1-2 others. So ~97% of articles had no internal link at all.
 * Everything here asks the master panel for one page at a time (`/feed?page=N`,
 * `/sitemap-feed?page=N`), so no request ever pulls the 1000-post bulk feed.
 */
import type { SitePost } from "@/lib/site-connector";

const API_BASE = process.env.NEXT_PUBLIC_MASTER_PANEL_URL || process.env.NEXT_PUBLIC_MASTER_API_URL;
const SITE_CODE = process.env.NEXT_PUBLIC_SITE_CODE;
const TIMEOUT_MS = 8000;

/** The canonical article URL prefix. `/articles/<slug>` is only a 308 to this. */
export const ARTICLE_BASE_PATH = "/article";
export const ARCHIVE_PAGE_SIZE = 30;

export const articleHref = (slug: string) => `${ARTICLE_BASE_PATH}/${slug}`;

export const archiveHref = (page: number) =>
  page <= 1 ? ARTICLE_BASE_PATH : `${ARTICLE_BASE_PATH}?page=${page}`;

const publicUrl = (path: string) => {
  if (!API_BASE || !SITE_CODE) return null;
  return `${API_BASE.replace(/\/$/, "")}/api/v1/public/${SITE_CODE}${path}`;
};

async function getJson<T>(path: string, revalidateSeconds: number): Promise<T | null> {
  const url = publicUrl(path);
  if (!url) return null;
  try {
    const response = await fetch(url, {
      next: { revalidate: revalidateSeconds },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as { success?: boolean; data?: T };
    return json?.success ? (json.data ?? null) : null;
  } catch {
    return null;
  }
}

type FeedData = {
  posts?: SitePost[];
  pagination?: { page: number; hasNextPage: boolean; hasPrevPage: boolean };
};

const cleanPosts = (posts: SitePost[] | undefined) =>
  (posts || []).filter((post) => typeof post?.slug === "string" && post.slug.trim() && post.title);

/** One archive page of articles, newest first. */
export async function fetchArticlePage(page: number, limit = ARCHIVE_PAGE_SIZE) {
  const params = new URLSearchParams({
    task: "article",
    view: "card",
    limit: String(limit),
    page: String(Math.max(1, Math.floor(page))),
  });
  const data = await getJson<FeedData>(`/feed?${params}`, 120);
  return {
    posts: cleanPosts(data?.posts),
    hasNextPage: Boolean(data?.pagination?.hasNextPage),
  };
}

/** The newest articles, for the homepage list. Short cache so a new post shows within minutes. */
export async function fetchLatestArticles(limit = 20) {
  return (await fetchArticlePage(1, limit)).posts;
}

export type SitemapIndexData = {
  total: number;
  tasks: Array<{ task: string; total: number }>;
  chunks: Array<{ task: string; page: number; count: number }>;
};

export async function fetchSitemapIndexData(revalidateSeconds = 600) {
  return getJson<SitemapIndexData>("/sitemap-index", revalidateSeconds);
}

export async function fetchSitemapChunk(task: string, page: number) {
  const params = new URLSearchParams({ task, page: String(page) });
  return getJson<{ posts: Array<{ slug: string; lastModified: string }> }>(
    `/sitemap-feed?${params}`,
    600
  );
}

/** Real number of published articles, from the sitemap plan (the feed's `total` is only a lookahead). */
export async function fetchArticleTotal() {
  const index = await fetchSitemapIndexData();
  return index?.tasks?.find((entry) => entry.task === "article")?.total ?? 0;
}

export async function fetchArchiveTotalPages() {
  const total = await fetchArticleTotal();
  return total > 0 ? Math.ceil(total / ARCHIVE_PAGE_SIZE) : 0;
}

const postCategory = (post: SitePost) => {
  const content = post.content && typeof post.content === "object" ? (post.content as Record<string, unknown>) : {};
  return typeof content.category === "string" ? content.category.trim() : "";
};

const slugHash = (value: string) => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash;
};

/**
 * 4-6 other articles for the end of an article.
 *
 * Half come from the same category (newest first). The other half come from an older
 * archive page picked by hashing the slug, so the links spread across the whole archive
 * instead of every article pointing at the same newest six. The pick is stable per slug,
 * so the block does not change between crawls. Never includes the article itself and
 * never repeats a slug.
 */
export async function fetchRelatedArticles(currentSlug: string, category?: string, limit = 6): Promise<SitePost[]> {
  const picked: SitePost[] = [];
  const seen = new Set<string>([currentSlug]);
  const take = (posts: SitePost[], max: number) => {
    for (const post of posts) {
      if (picked.length >= max) return;
      if (seen.has(post.slug)) continue;
      seen.add(post.slug);
      picked.push(post);
    }
  };

  const half = Math.ceil(limit / 2);
  const cleanCategory = String(category || "").trim();
  if (cleanCategory) {
    const params = new URLSearchParams({ task: "article", view: "card", limit: String(half + 4), category: cleanCategory });
    const data = await getJson<FeedData>(`/feed?${params}`, 300);
    take(
      cleanPosts(data?.posts).filter((post) => !postCategory(post) || postCategory(post) === cleanCategory),
      half
    );
  }

  const totalPages = await fetchArchiveTotalPages();
  if (totalPages > 1) {
    const deepPage = 2 + (slugHash(currentSlug) % (totalPages - 1));
    const deep = await fetchArticlePage(deepPage, ARCHIVE_PAGE_SIZE);
    const offset = slugHash(`${currentSlug}:offset`) % Math.max(1, deep.posts.length);
    take([...deep.posts.slice(offset), ...deep.posts.slice(0, offset)], limit);
  }

  if (picked.length < limit) take(await fetchLatestArticles(limit + 6), limit);
  return picked;
}
