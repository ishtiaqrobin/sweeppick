import type { MetadataRoute } from "next";
import { createDb, getCloudflareEnv } from "@/db";
import { listCategories } from "@/db/queries/categories";
import { listPublicPosts } from "@/db/queries/posts";
import { SITE_DEFAULTS } from "@/lib/constants";
import { buildCategoryUrl, buildPostUrl } from "@/lib/routes";

// Always render fresh: the sitemap is tiny, and a stale ISR copy would bake in
// the wrong base URL if NEXT_PUBLIC_SITE_URL changes between deployments.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let siteUrl: string = SITE_DEFAULTS.defaultUrl;
  let publishedPosts: Awaited<ReturnType<typeof listPublicPosts>> = [];
  let allCategories: Awaited<ReturnType<typeof listCategories>> = [];

  try {
    const env = await getCloudflareEnv();
    siteUrl = env.NEXT_PUBLIC_SITE_URL || siteUrl;
    const db = createDb(env.DB);
    [publishedPosts, allCategories] = await Promise.all([
      listPublicPosts(db, { limit: 100 }),
      listCategories(db),
    ]);
  } catch {
    // Graceful empty fallback if DB is uninitialized
  }

  const base = siteUrl.replace(/\/+$/, "");
  const staticPaths = [
    { path: "", priority: 1.0 },
    { path: "/about", priority: 0.5 },
    { path: "/how-we-research", priority: 0.7 },
    { path: "/editorial-policy", priority: 0.4 },
    { path: "/affiliate-disclosure", priority: 0.3 },
    { path: "/privacy-policy", priority: 0.3 },
    { path: "/terms", priority: 0.3 },
    { path: "/contact", priority: 0.4 },
  ];

  return [
    ...staticPaths.map((s) => ({
      url: `${base}${s.path}`,
      lastModified: new Date(),
      priority: s.priority,
    })),
    ...allCategories.map((c) => ({
      url: buildCategoryUrl(c.slug, base),
      lastModified: new Date(c.createdAt * 1000),
      priority: 0.8,
    })),
    ...publishedPosts.filter((p) => !p.noindex).map((p) => ({
      url: buildPostUrl({ routePrefix: p.routePrefix, slug: p.slug }, base),
      lastModified: new Date(p.updatedAt * 1000),
      priority: p.routePrefix === "best" ? 0.95 : 0.85,
    })),
  ];
}
