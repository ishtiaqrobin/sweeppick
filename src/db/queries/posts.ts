import { and, desc, eq, lte, or, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  categories,
  postCategories,
  posts,
  redirects,
  type PostRecord,
} from "@/db/schema";
import type { PostStatus, PostType, RoutePrefix } from "@/lib/constants";
import { processPostHtml, type FaqItem } from "@/lib/post-processor";
import { buildPostPath, routePrefixForPostType } from "@/lib/routes";
import type { SchemaProductItem } from "@/lib/schema-jsonld";
import { normalizePostSlug, resolveUniqueSlug } from "@/lib/slug";
import {
  filterExistingCategoryIds,
  getOrCreateCategory,
  setPostCategoryLinks,
} from "./categories";

export function isPostPubliclyVisibleCondition(nowSec: number = Math.floor(Date.now() / 1000)) {
  return or(
    eq(posts.status, "published"),
    and(eq(posts.status, "scheduled"), lte(posts.publishedAt, nowSec))
  );
}

export async function getPublicPostByPrefixAndSlug(
  db: AppDatabase,
  routePrefix: RoutePrefix,
  slug: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<PostRecord | undefined> {
  return db
    .select()
    .from(posts)
    .where(
      and(
        eq(posts.routePrefix, routePrefix),
        eq(posts.slug, slug.toLowerCase()),
        isPostPubliclyVisibleCondition(nowSec)
      )
    )
    .get();
}

export async function listPublicPosts(
  db: AppDatabase,
  options: {
    routePrefix?: RoutePrefix;
    limit?: number;
    offset?: number;
    nowSec?: number;
  } = {}
): Promise<PostRecord[]> {
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const limit = Math.min(options.limit ?? 20, 100);
  const offset = options.offset ?? 0;

  const condition = options.routePrefix
    ? and(eq(posts.routePrefix, options.routePrefix), isPostPubliclyVisibleCondition(nowSec))
    : isPostPubliclyVisibleCondition(nowSec);

  return db
    .select()
    .from(posts)
    .where(condition)
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(limit)
    .offset(offset);
}

/** Most-viewed published posts (view_count), newest first as tie-breaker. */
export async function listPopularPosts(
  db: AppDatabase,
  limit = 6,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<PostRecord[]> {
  return db
    .select()
    .from(posts)
    .where(isPostPubliclyVisibleCondition(nowSec))
    .orderBy(desc(posts.viewCount), desc(posts.publishedAt), desc(posts.id))
    .limit(Math.min(limit, 50));
}

export async function listPublicPostsByCategorySlug(
  db: AppDatabase,
  categorySlug: string,
  limit = 30,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<PostRecord[]> {
  const rows = await db
    .select({ post: posts })
    .from(posts)
    .innerJoin(postCategories, eq(postCategories.postId, posts.id))
    .innerJoin(categories, eq(categories.id, postCategories.categoryId))
    .where(and(eq(categories.slug, categorySlug.toLowerCase()), isPostPubliclyVisibleCondition(nowSec)))
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(limit);

  return rows.map((r) => r.post);
}

export interface CreateOrUpdatePostParams {
  title: string;
  slug?: string;
  postType: PostType;
  contentHtml: string;
  excerpt?: string | null;
  categories?: string[];
  /** Exact category IDs (admin editor). Takes precedence over name-based `categories`. */
  categoryIds?: number[];
  featuredImageUrl?: string | null;
  featuredImageAlt?: string | null;
  youtubeVideoId?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  focusKeyword?: string | null;
  canonicalUrl?: string | null;
  noindex?: boolean;
  ogImageUrl?: string | null;
  status?: PostStatus;
  publishedAt?: number | null;
  rating?: number | null;
  verdictSummary?: string | null;
  authorName?: string | null;
  products?: SchemaProductItem[];
  faqs?: FaqItem[];
  sourceSoftware?: "manual" | "sweeppick_writer";
}

async function resolveExistingCategoryIds(
  db: AppDatabase,
  requestedIds: number[]
): Promise<number[]> {
  if (requestedIds.length === 0) return [];
  const rows = await db.select({ id: categories.id }).from(categories);
  return filterExistingCategoryIds(
    requestedIds,
    rows.map((r) => r.id)
  );
}

export async function createProcessedPost(
  db: AppDatabase,
  input: CreateOrUpdatePostParams,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<PostRecord> {
  const routePrefix = routePrefixForPostType(input.postType);
  const baseSlug = normalizePostSlug(input.slug || input.title, input.postType);

  const existingInPrefix = await db
    .select({ slug: posts.slug })
    .from(posts)
    .where(eq(posts.routePrefix, routePrefix));

  const uniqueSlug = resolveUniqueSlug(
    baseSlug,
    existingInPrefix.map((r) => r.slug)
  );

  const processed = processPostHtml(input.contentHtml);
  const status: PostStatus = input.status ?? "draft";
  const publishedAt =
    status === "published"
      ? input.publishedAt ?? nowSec
      : status === "scheduled"
        ? input.publishedAt ?? nowSec + 3600
        : input.publishedAt ?? null;

  const created = await db
    .insert(posts)
    .values({
      title: input.title.trim(),
      slug: uniqueSlug,
      postType: input.postType,
      routePrefix,
      excerpt: input.excerpt?.trim() || processed.contentText.slice(0, 220),
      contentHtml: processed.contentHtml,
      contentText: processed.contentText,
      tocJson: JSON.stringify(processed.toc),
      faqJson: JSON.stringify(input.faqs ?? []),
      productsJson: JSON.stringify(input.products ?? []),
      status,
      publishedAt,
      createdAt: nowSec,
      updatedAt: nowSec,
      featuredImageUrl: input.featuredImageUrl ?? null,
      featuredImageAlt: input.featuredImageAlt ?? null,
      youtubeVideoId: input.youtubeVideoId?.trim() || null,
      seoTitle: input.seoTitle?.trim() || null,
      seoDescription: input.seoDescription?.trim() || null,
      focusKeyword: input.focusKeyword?.trim() || null,
      canonicalUrl: input.canonicalUrl?.trim() || null,
      noindex: input.noindex ? 1 : 0,
      ogImageUrl: input.ogImageUrl?.trim() || null,
      rating: input.rating ?? null,
      verdictSummary: input.verdictSummary?.trim() || null,
      authorName: input.authorName?.trim() || null,
      wordCount: processed.wordCount,
      readingTimeMin: processed.readingTimeMin,
      sourceSoftware: input.sourceSoftware ?? "manual",
    })
    .returning()
    .get();

  if (input.categoryIds !== undefined) {
    await setPostCategoryLinks(
      db,
      created.id,
      await resolveExistingCategoryIds(db, input.categoryIds)
    );
  } else if (input.categories && input.categories.length > 0) {
    const categoryIds: number[] = [];
    for (const catNameOrSlug of input.categories) {
      const cat = await getOrCreateCategory(db, { name: catNameOrSlug }, nowSec);
      categoryIds.push(cat.id);
    }
    await setPostCategoryLinks(db, created.id, categoryIds);
  }

  return created;
}

export async function updateProcessedPost(
  db: AppDatabase,
  postId: number,
  patch: Partial<CreateOrUpdatePostParams>,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<PostRecord | null> {
  const current = await db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!current) return null;

  const nextPostType = patch.postType ?? current.postType;
  const nextRoutePrefix = routePrefixForPostType(nextPostType);

  let nextSlug = current.slug;
  if (patch.slug !== undefined || patch.postType !== undefined) {
    const desiredBase = normalizePostSlug(patch.slug || current.slug, nextPostType);
    if (desiredBase !== current.slug || nextRoutePrefix !== current.routePrefix) {
      const existingInPrefix = await db
        .select({ id: posts.id, slug: posts.slug })
        .from(posts)
        .where(eq(posts.routePrefix, nextRoutePrefix));

      nextSlug = resolveUniqueSlug(
        desiredBase,
        existingInPrefix.filter((r) => r.id !== postId).map((r) => r.slug)
      );
    }
  }

  const processed =
    patch.contentHtml !== undefined ? processPostHtml(patch.contentHtml) : null;

  const nextStatus = patch.status ?? current.status;
  const nextPublishedAt =
    patch.publishedAt !== undefined
      ? patch.publishedAt
      : nextStatus === "published" && !current.publishedAt
        ? nowSec
        : current.publishedAt;

  const updated = await db
    .update(posts)
    .set({
      title: patch.title !== undefined ? patch.title.trim() : current.title,
      slug: nextSlug,
      postType: nextPostType,
      routePrefix: nextRoutePrefix,
      excerpt:
        patch.excerpt !== undefined ? patch.excerpt : current.excerpt,
      ...(processed
        ? {
            contentHtml: processed.contentHtml,
            contentText: processed.contentText,
            tocJson: JSON.stringify(processed.toc),
            wordCount: processed.wordCount,
            readingTimeMin: processed.readingTimeMin,
          }
        : {}),
      ...(patch.faqs !== undefined ? { faqJson: JSON.stringify(patch.faqs) } : {}),
      ...(patch.products !== undefined
        ? { productsJson: JSON.stringify(patch.products) }
        : {}),
      status: nextStatus,
      publishedAt: nextPublishedAt,
      updatedAt: nowSec,
      ...(patch.featuredImageUrl !== undefined
        ? { featuredImageUrl: patch.featuredImageUrl }
        : {}),
      ...(patch.featuredImageAlt !== undefined
        ? { featuredImageAlt: patch.featuredImageAlt }
        : {}),
      ...(patch.youtubeVideoId !== undefined
        ? { youtubeVideoId: patch.youtubeVideoId || null }
        : {}),
      ...(patch.seoTitle !== undefined ? { seoTitle: patch.seoTitle } : {}),
      ...(patch.seoDescription !== undefined
        ? { seoDescription: patch.seoDescription }
        : {}),
      ...(patch.focusKeyword !== undefined ? { focusKeyword: patch.focusKeyword } : {}),
      ...(patch.canonicalUrl !== undefined ? { canonicalUrl: patch.canonicalUrl } : {}),
      ...(patch.noindex !== undefined ? { noindex: patch.noindex ? 1 : 0 } : {}),
      ...(patch.ogImageUrl !== undefined ? { ogImageUrl: patch.ogImageUrl } : {}),
      ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
      ...(patch.verdictSummary !== undefined
        ? { verdictSummary: patch.verdictSummary }
        : {}),
      ...(patch.authorName !== undefined ? { authorName: patch.authorName } : {}),
    })
    .where(eq(posts.id, postId))
    .returning()
    .get();

  // Auto-record 301 redirect if public URL changed on a published post
  const oldPath = buildPostPath({ routePrefix: current.routePrefix, slug: current.slug });
  const newPath = buildPostPath({ routePrefix: updated.routePrefix, slug: updated.slug });
  if (oldPath !== newPath && current.status === "published") {
    await db
      .insert(redirects)
      .values({
        fromPath: oldPath,
        toPath: newPath,
        statusCode: 301,
        createdAt: nowSec,
      })
      .onConflictDoUpdate({
        target: redirects.fromPath,
        set: { toPath: newPath, statusCode: 301 },
      });
  }

  // categoryIds (exact IDs from the admin editor) wins over name-based
  // categories: resolving a name via slug always returns the FIRST row
  // with that slug, so duplicate names (e.g. two "Guides") could never be
  // reassigned correctly. An explicit empty array clears all links.
  if (patch.categoryIds !== undefined) {
    await setPostCategoryLinks(
      db,
      postId,
      await resolveExistingCategoryIds(db, patch.categoryIds)
    );
  } else if (patch.categories !== undefined) {
    const categoryIds: number[] = [];
    for (const catName of patch.categories) {
      const cat = await getOrCreateCategory(db, { name: catName }, nowSec);
      categoryIds.push(cat.id);
    }
    await setPostCategoryLinks(db, postId, categoryIds);
  }

  return updated;
}

export async function publishDueScheduledPosts(
  db: AppDatabase,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<PostRecord[]> {
  const due = await db
    .select()
    .from(posts)
    .where(and(eq(posts.status, "scheduled"), lte(posts.publishedAt, nowSec)));

  if (due.length === 0) return [];

  for (const post of due) {
    await db
      .update(posts)
      .set({ status: "published", updatedAt: nowSec })
      .where(eq(posts.id, post.id));
  }

  return due.map((p) => ({ ...p, status: "published" }));
}

export async function searchPublicPostsFts(
  db: AppDatabase,
  rawQuery: string,
  limit = 20,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<Array<Pick<PostRecord, "id" | "title" | "slug" | "routePrefix" | "excerpt" | "featuredImageUrl" | "publishedAt">>> {
  const tokens = rawQuery
    .trim()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);

  if (tokens.length === 0) return [];

  const ftsMatch = tokens.map((t) => `"${t}"*`).join(" AND ");

  const rows = await db.all<{
    id: number;
    title: string;
    slug: string;
    route_prefix: RoutePrefix;
    excerpt: string | null;
    featured_image_url: string | null;
    published_at: number | null;
  }>(sql`
    SELECT p.id, p.title, p.slug, p.route_prefix, p.excerpt, p.featured_image_url, p.published_at
    FROM posts_fts f
    JOIN posts p ON p.id = f.rowid
    WHERE posts_fts MATCH ${ftsMatch}
      AND (p.status = 'published' OR (p.status = 'scheduled' AND p.published_at <= ${nowSec}))
    ORDER BY bm25(posts_fts)
    LIMIT ${limit}
  `);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    routePrefix: r.route_prefix,
    excerpt: r.excerpt,
    featuredImageUrl: r.featured_image_url,
    publishedAt: r.published_at,
  }));
}

