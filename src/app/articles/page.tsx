import { SITE_CONFIG } from "@/lib/site-config";
import { parseArchivePage } from "@/components/seo/crawl-links";
import { TaskListPage } from "@/components/tasks/task-list-page";
import { buildTaskMetadata } from "@/lib/seo";
import { taskPageMetadata } from "@/config/site.content";

export const revalidate = 3;

export async function generateMetadata({ searchParams }: { searchParams?: Promise<{ page?: string }> | { page?: string } }) {
  const page = parseArchivePage((await searchParams)?.page);
  const meta = await buildTaskMetadata("article", {
    path: "/article",
    title: taskPageMetadata.article.title,
    description: taskPageMetadata.article.description,
  });
  if (page <= 1) return meta;
  const canonical = `${SITE_CONFIG.baseUrl.replace(/\/$/, "")}/article?page=${page}`;
  return {
    ...meta,
    title: `${taskPageMetadata.article.title} - Page ${page}`,
    alternates: { ...(meta.alternates || {}), canonical, languages: { "en-IN": canonical } },
    openGraph: { ...(meta.openGraph || {}), url: canonical },
  };
}

export default async function ArticlesPage({
  searchParams,
}: {
  searchParams?: Promise<{ category?: string; page?: string }>;
}) {
  const params = await searchParams;
  return <TaskListPage task="article" category={params?.category} page={parseArchivePage(params?.page)} />;
}
