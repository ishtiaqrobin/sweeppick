import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArticleLayout } from "@/components/public/article-layout";
import { getCloudflareEnv, createDb } from "@/db";
import {
  getPublicPostByPrefixAndSlug,
  listCategoriesWithPostCounts,
  listPopularPostsWithCategory,
  listPublicPosts,
  listPublicPostsByCategorySlug,
} from "@/db/queries/posts";
import { findRedirectByPath } from "@/db/queries/products";
import { getOrCreateSiteSettings } from "@/db/queries/settings";
import { categories, postCategories } from "@/db/schema";
import { SITE_DEFAULTS, type RoutePrefix } from "./constants";
import { buildPostMetadata } from "./seo";
import { logNotFound } from "./not-found-log";
import { headers } from "next/headers";

export async function buildIntentPostMetadata(
  routePrefix: RoutePrefix,
  slug: string
): Promise<Metadata> {
  try {
    const env = await getCloudflareEnv();
    const db = createDb(env.DB);
    const post = await getPublicPostByPrefixAndSlug(db, routePrefix, slug);
    if (!post) {
      return { title: "Not Found", robots: { index: false, follow: false } };
    }
    const settings = await getOrCreateSiteSettings(db);
    const siteUrl = env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;

    return buildPostMetadata(post, {
      siteName: settings.siteName || SITE_DEFAULTS.siteName,
      siteUrl,
    });
  } catch {
    return { title: SITE_DEFAULTS.siteName };
  }
}

export async function renderIntentPostPage(routePrefix: RoutePrefix, slug: string) {
  const env = await getCloudflareEnv();
  const db = createDb(env.DB);
  const post = await getPublicPostByPrefixAndSlug(db, routePrefix, slug);

  if (!post) {
    // Zero-overhead 301/302 redirect lookup ONLY when slug is missing!
    const requestedPath = `/${routePrefix}/${slug.toLowerCase()}`;
    const redir = await findRedirectByPath(db, requestedPath);
    if (redir) {
      if (redir.statusCode === 301) {
        permanentRedirect(redir.toPath);
      }
      redirect(redir.toPath);
    }
    await logNotFound(db, requestedPath, (await headers()).get("user-agent"));
    notFound();
  }

  const settings = await getOrCreateSiteSettings(db);
  const siteUrl = env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;

  const catRow = await db
    .select({ category: categories })
    .from(postCategories)
    .innerJoin(categories, eq(categories.id, postCategories.categoryId))
    .where(eq(postCategories.postId, post.id))
    .get();

  const primaryCategory = catRow?.category ?? null;

  let relatedPosts = primaryCategory
    ? await listPublicPostsByCategorySlug(db, primaryCategory.slug, 4)
    : await listPublicPosts(db, { routePrefix, limit: 4 });

  relatedPosts = relatedPosts.filter((p) => p.id !== post.id).slice(0, 3);

  const [popularPosts, browseCategories] = await Promise.all([
    listPopularPostsWithCategory(db, 5, post.id),
    listCategoriesWithPostCounts(db),
  ]);

  return (
    <ArticleLayout
      post={post}
      settings={settings}
      primaryCategory={primaryCategory}
      relatedPosts={relatedPosts}
      popularPosts={popularPosts}
      browseCategories={browseCategories}
      siteUrl={siteUrl}
    />
  );
}

