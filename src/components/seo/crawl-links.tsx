/**
 * Server-rendered crawl links: plain <a href> elements in the first HTML response, so
 * Googlebot can follow them without running JavaScript. Every link points straight at
 * the canonical /article/<slug> URL (never the /articles/<slug> 308).
 */
import type { SitePost } from "@/lib/site-connector";
import {
  archiveHref,
  articleHref,
  fetchArchiveTotalPages,
  fetchLatestArticles,
  fetchRelatedArticles,
} from "@/lib/crawl-feed";

const sectionClass = "mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8";
const headingClass = "text-xl font-semibold tracking-tight";
const linkClass = "underline-offset-4 hover:underline";

function ArticleLinkList({ posts }: { posts: SitePost[] }) {
  return (
    <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
      {posts.map((post) => (
        <li key={post.slug} className="leading-snug">
          <a href={articleHref(post.slug)} className={linkClass}>
            {post.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** "Latest articles" for the homepage: the 20 newest, refreshed every couple of minutes. */
export async function LatestArticlesSection({ limit = 20 }: { limit?: number }) {
  const posts = await fetchLatestArticles(limit);
  if (!posts.length) return null;
  return (
    <section aria-labelledby="latest-articles-heading" className={sectionClass}>
      <h2 id="latest-articles-heading" className={headingClass}>
        Latest articles
      </h2>
      <ArticleLinkList posts={posts} />
      <p className="mt-6">
        <a href={archiveHref(2)} className={linkClass}>
          Browse all articles →
        </a>
      </p>
    </section>
  );
}

/** "Related articles" at the end of an article: 4-6 other articles on the same site. */
export async function RelatedArticlesSection({ slug, category }: { slug: string; category?: string }) {
  const posts = await fetchRelatedArticles(slug, category, 6);
  if (!posts.length) return null;
  return (
    <section aria-labelledby="related-articles-heading" className={sectionClass}>
      <h2 id="related-articles-heading" className={headingClass}>
        Related articles
      </h2>
      <ArticleLinkList posts={posts} />
    </section>
  );
}

const pageWindow = (current: number, total: number) => {
  const pages = new Set<number>([1, total]);
  for (let page = current - 3; page <= current + 3; page += 1) {
    if (page >= 1 && page <= total) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
};

/**
 * Previous / Next and numbered page links for the archive. Following "Next" from page 1
 * reaches the oldest article on the site.
 */
export async function ArchivePagination({ page, hasNextPage }: { page: number; hasNextPage?: boolean }) {
  const totalPages = Math.max(await fetchArchiveTotalPages(), page + (hasNextPage ? 1 : 0), 1);
  if (totalPages <= 1) return null;
  const pages = pageWindow(page, totalPages);
  return (
    <nav aria-label="Article archive pages" className={`${sectionClass} flex flex-wrap items-center gap-3 text-sm`}>
      {page > 1 ? (
        <a href={archiveHref(page - 1)} rel="prev" className={linkClass}>
          ← Previous
        </a>
      ) : null}
      {pages.map((value, index) => (
        <span key={value} className="flex items-center gap-3">
          {index > 0 && value - pages[index - 1] > 1 ? <span aria-hidden="true">…</span> : null}
          {value === page ? (
            <span aria-current="page" className="font-semibold">
              {value}
            </span>
          ) : (
            <a href={archiveHref(value)} className={linkClass}>
              {value}
            </a>
          )}
        </span>
      ))}
      {page < totalPages ? (
        <a href={archiveHref(page + 1)} rel="next" className={linkClass}>
          Next →
        </a>
      ) : null}
    </nav>
  );
}

export const parseArchivePage = (value: unknown) => {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Math.floor(Number(raw));
  return Number.isFinite(page) && page > 1 ? page : 1;
};
