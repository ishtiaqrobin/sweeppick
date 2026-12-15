import { and, asc, count, desc, eq, inArray, lte, or, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  categories,
  postCategories,
  postRevisions,
  posts,
  redirects,
  type CategoryRecord,
  type PostRecord,
  type PostRevisionRecord,
} from "@/db/schema";
import type { PostStatus, PostType, RoutePrefix } from "@/lib/constants";
import { processPostHtml, type FaqItem } from "@/lib/post-processor";
import { buildPostPath, routePrefixForPostType } from "@/lib/routes";
import type { HowToStep } from "@/lib/post-template";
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

export interface PopularPostItem {
  post: PostRecord;
  categoryName: string | null;
}

/** Popular published posts with their first category name (sidebar). */
export async function listPopularPostsWithCategory(
  db: AppDatabase,
  limit = 5,
  excludePostId?: number
): Promise<PopularPostItem[]> {
  const popular = await listPopularPosts(db, limit + (excludePostId ? 1 : 0));
  const filtered = popular.filter((p) => p.id !== excludePostId).slice(0, limit);
  if (filtered.length === 0) return [];
  const rows = await db
    .select({ postId: postCategories.postId, categoryName: categories.name })
    .from(postCategories)
    .innerJoin(categories, eq(categories.id, postCategories.categoryId))
    .where(inArray(postCategories.postId, filtered.map((p) => p.id)))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  const firstCategory = new Map<number, string>();
  for (const row of rows) {
    if (!firstCategory.has(row.postId)) firstCategory.set(row.postId, row.categoryName);
  }
  return filtered.map((post) => ({ post, categoryName: firstCategory.get(post.id) ?? null }));
}

export interface CategoryWithPostCount {
  category: CategoryRecord;
  postCount: number;
}

/** All categories with publicly-visible post counts (sidebar browse list). */
export async function listCategoriesWithPostCounts(
  db: AppDatabase,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<CategoryWithPostCount[]> {
  const rows = await db
    .select({ category: categories, postCount: count(posts.id) })
    .from(categories)
    .leftJoin(postCategories, eq(postCategories.categoryId, categories.id))
    .leftJoin(
      posts,
      and(eq(posts.id, postCategories.postId), isPostPubliclyVisibleCondition(nowSec))
    )
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return rows.map((r) => ({ category: r.category, postCount: Number(r.postCount) }));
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
  howToSteps?: HowToStep[];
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
      howToStepsJson: JSON.stringify(input.howToSteps ?? []),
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

export const MAX_POST_REVISIONS = 10;

/**
 * Snapshot the current version of a post into post_revisions and prune to
 * the last MAX_POST_REVISIONS. Guarded: if migration 0002 has not been
 * applied yet, updates must keep working (history just stays empty).
 */
export async function snapshotPostRevision(
  db: AppDatabase,
  current: PostRecord,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<void> {
  try {
    await db.insert(postRevisions).values({
      postId: current.id,
      title: current.title,
      slug: current.slug,
      excerpt: current.excerpt,
      contentHtml: current.contentHtml,
      status: current.status,
      wordCount: current.wordCount,
      createdAt: nowSec,
    });
    await db.run(sql`
      DELETE FROM post_revisions
      WHERE post_id = ${current.id}
        AND id NOT IN (
          SELECT id FROM post_revisions
          WHERE post_id = ${current.id}
          ORDER BY created_at DESC, id DESC
          LIMIT ${MAX_POST_REVISIONS}
        )
    `);
  } catch {
    // post_revisions missing pre-migration — never block a post update.
  }
}

export async function listPostRevisions(
  db: AppDatabase,
  postId: number
): Promise<Array<Omit<PostRevisionRecord, "contentHtml">>> {
  return db
    .select({
      id: postRevisions.id,
      postId: postRevisions.postId,
      title: postRevisions.title,
      slug: postRevisions.slug,
      excerpt: postRevisions.excerpt,
      status: postRevisions.status,
      wordCount: postRevisions.wordCount,
      createdAt: postRevisions.createdAt,
    })
    .from(postRevisions)
    .where(eq(postRevisions.postId, postId))
    .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id))
    .limit(MAX_POST_REVISIONS);
}

export async function getPostRevision(
  db: AppDatabase,
  postId: number,
  revisionId: number
): Promise<PostRevisionRecord | undefined> {
  return db
    .select()
    .from(postRevisions)
    .where(and(eq(postRevisions.id, revisionId), eq(postRevisions.postId, postId)))
    .get();
}

/**
 * Publish date after an update. The editor sends publishedAt: null for a
 * blank date field, so an explicit null must not leave a published post
 * dateless (it would vanish from the calendar/sitemap dates): publishing
 * with no date means "now", scheduling with no date means +1h (matching
 * createProcessedPost). Drafts/archived may stay dateless.
 */
export function resolveNextPublishedAt(
  patchPublishedAt: number | null | undefined,
  currentPublishedAt: number | null,
  nextStatus: PostStatus,
  nowSec: number
): number | null {
  const requested =
    patchPublishedAt !== undefined ? patchPublishedAt : currentPublishedAt;
  if (requested) return requested;
  if (nextStatus === "published") return nowSec;
  if (nextStatus === "scheduled") return nowSec + 3600;
  return null;
}

export async function updateProcessedPost(
  db: AppDatabase,
  postId: number,
  patch: Partial<CreateOrUpdatePostParams>,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<PostRecord | null> {
  const current = await db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!current) return null;

  // Revision history: snapshot the PREVIOUS version before overwriting.
  // Covers admin editor, writer API and calendar reschedule (all funnel
  // through this function). Restore also goes through here, so restoring
  // snapshots the pre-restore version first.
  await snapshotPostRevision(db, current, nowSec);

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
  const nextPublishedAt = resolveNextPublishedAt(
    patch.publishedAt,
    current.publishedAt,
    nextStatus,
    nowSec
  );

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
      ...(patch.howToSteps !== undefined
        ? { howToStepsJson: JSON.stringify(patch.howToSteps) }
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

