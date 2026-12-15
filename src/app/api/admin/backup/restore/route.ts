import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { updateSiteSettings } from "@/db/queries/settings";
import {
  categories,
  manualProducts,
  media,
  postCategories,
  posts,
  redirects,
} from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import {
  backupFileSchema,
  MAX_BACKUP_BYTES,
  planMerge,
  previewBackup,
} from "@/lib/backup-restore";
import { processPostHtml } from "@/lib/post-processor";
import { buildPostPath } from "@/lib/routes";

/**
 * Backup restore — MERGE ONLY (no destructive replace, nothing is deleted).
 * Upserts by natural key: category slug, product ASIN, post prefix+slug,
 * media r2Key (reference rows only; R2 files are untouched), redirect
 * fromPath. Post-category links are remapped through natural keys and
 * merged. Settings apply from a whitelist (Amazon tags included — the UI
 * warns in its confirm modal; indexnowKey/secrets never restore).
 * tagChangeLog is an audit trail and is not imported.
 */

const PRODUCT_FIELDS = [
  "asinUk", "asinCa", "title", "brand", "model", "imageUrl", "imageAlt",
  "specsJson", "suctionPa", "navigationType", "obstacleAvoidance", "mopType",
  "dockFunctionsJson", "batteryMinutes", "dustbinMl", "waterTankMl",
  "heightCm", "noiseDb", "floorTypesJson", "petHairSuitability",
  "appVoiceSupport", "ourRating", "ourVerdict", "prosJson", "consJson",
  "bestFor",
] as const;

function safeJsonArray(raw: string | null | undefined): string {
  if (!raw) return "[]";
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? JSON.stringify(parsed) : "[]";
  } catch {
    return "[]";
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const rawText = await request.text();
  if (rawText.length > MAX_BACKUP_BYTES) {
    return apiError(
      "VALIDATION_ERROR",
      `Backup file too large (max ${Math.round(MAX_BACKUP_BYTES / 1024 / 1024)} MB).`,
      422
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return apiError("VALIDATION_ERROR", "Backup file is not valid JSON.", 422);
  }

  const parsed = backupFileSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Backup file does not match the Sweep Pick export format.",
      422,
      parsed.error.flatten()
    );
  }

  const backup = parsed.data;
  const plan = planMerge(backup);
  const db = auth.db;
  const nowSec = Math.floor(Date.now() / 1000);
  const result = {
    categoriesUpserted: 0,
    productsUpserted: 0,
    postsInserted: 0,
    postsUpdated: 0,
    mediaRefsInserted: 0,
    redirectsUpserted: 0,
    linksMerged: 0,
    settingsApplied: false,
  };

  // Categories first (posts link to them), remapping parent by old id.
  const categoryIdBySlug = new Map<string, number>();
  for (const cat of backup.data.categories) {
    const slug = cat.slug.toLowerCase();
    const values = {
      name: cat.name,
      slug,
      description: cat.description ?? null,
      seoTitle: cat.seoTitle ?? null,
      seoDescription: cat.seoDescription ?? null,
      sortOrder: cat.sortOrder ?? 0,
    };
    const row = await db
      .insert(categories)
      .values({ ...values, createdAt: cat.createdAt ?? nowSec })
      .onConflictDoUpdate({ target: categories.slug, set: values })
      .returning({ id: categories.id })
      .get();
    categoryIdBySlug.set(slug, row.id);
    result.categoriesUpserted += 1;
  }
  for (const cat of backup.data.categories) {
    if (!cat.parentId) continue;
    const parentSlug = plan.categorySlugByOldId.get(cat.parentId);
    const parentId = parentSlug ? categoryIdBySlug.get(parentSlug) : undefined;
    const ownId = categoryIdBySlug.get(cat.slug.toLowerCase());
    if (parentId && ownId && parentId !== ownId) {
      await db.update(categories).set({ parentId }).where(eq(categories.id, ownId));
    }
  }

  // Products (catalog) upsert by ASIN.
  for (const product of backup.data.manualProducts) {
    const record = product as Record<string, unknown>;
    const values: Record<string, unknown> = { asin: product.asin.toUpperCase() };
    for (const field of PRODUCT_FIELDS) {
      if (record[field] !== undefined) values[field] = record[field];
    }
    values.updatedAt = nowSec;
    await db
      .insert(manualProducts)
      .values({ ...values, createdAt: nowSec } as typeof manualProducts.$inferInsert)
      .onConflictDoUpdate({
        target: manualProducts.asin,
        set: values as Partial<typeof manualProducts.$inferInsert>,
      });
    result.productsUpserted += 1;
  }

  // Posts upsert by (routePrefix, slug); content reprocessed so text/TOC/
  // word count stay consistent and HTML is re-sanitized on the way in.
  const postIdByKey = new Map<string, number>();
  const touchedPaths: string[] = [];
  for (const post of backup.data.posts) {
    const slug = post.slug.toLowerCase();
    const processed = processPostHtml(post.contentHtml);
    const values = {
      title: post.title,
      slug,
      postType: post.postType,
      routePrefix: post.routePrefix,
      excerpt: post.excerpt ?? null,
      contentHtml: processed.contentHtml,
      contentText: processed.contentText,
      tocJson: JSON.stringify(processed.toc),
      faqJson: safeJsonArray(post.faqJson),
      productsJson: safeJsonArray(post.productsJson),
      howToStepsJson: safeJsonArray(post.howToStepsJson),
      status: post.status,
      publishedAt: post.publishedAt ?? null,
      updatedAt: nowSec,
      featuredImageUrl: post.featuredImageUrl ?? null,
      featuredImageAlt: post.featuredImageAlt ?? null,
      youtubeVideoId: post.youtubeVideoId ?? null,
      seoTitle: post.seoTitle ?? null,
      seoDescription: post.seoDescription ?? null,
      focusKeyword: post.focusKeyword ?? null,
      canonicalUrl: post.canonicalUrl ?? null,
      noindex: post.noindex ? 1 : 0,
      ogImageUrl: post.ogImageUrl ?? null,
      rating: post.rating ?? null,
      verdictSummary: post.verdictSummary ?? null,
      authorName: post.authorName ?? null,
      wordCount: processed.wordCount,
      readingTimeMin: processed.readingTimeMin,
      sourceSoftware: post.sourceSoftware ?? "manual",
    };

    const existingRow = await db
      .select({ id: posts.id })
      .from(posts)
      .where(and(eq(posts.routePrefix, post.routePrefix), eq(posts.slug, slug)))
      .get();

    if (existingRow) {
      await db.update(posts).set(values).where(eq(posts.id, existingRow.id));
      postIdByKey.set(`${post.routePrefix}/${slug}`, existingRow.id);
      result.postsUpdated += 1;
    } else {
      const inserted = await db
        .insert(posts)
        .values({ ...values, createdAt: post.createdAt ?? nowSec })
        .returning({ id: posts.id })
        .get();
      postIdByKey.set(`${post.routePrefix}/${slug}`, inserted.id);
      result.postsInserted += 1;
    }
    touchedPaths.push(buildPostPath({ routePrefix: post.routePrefix, slug }));
  }

  // Post-category links merged (existing links are kept, never removed).
  for (const link of plan.links) {
    const postId = postIdByKey.get(link.postKey);
    const categoryId = categoryIdBySlug.get(link.categorySlug);
    if (!postId || !categoryId) continue;
    await db
      .insert(postCategories)
      .values({ postId, categoryId })
      .onConflictDoNothing();
    result.linksMerged += 1;
  }

  // Media reference rows only — files in R2 are not touched.
  for (const item of backup.data.media) {
    const inserted = await db
      .insert(media)
      .values({
        r2Key: item.r2Key,
        url: item.url,
        filename: item.filename,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        width: item.width ?? null,
        height: item.height ?? null,
        altText: item.altText ?? null,
        createdAt: item.createdAt ?? nowSec,
      })
      .onConflictDoNothing({ target: media.r2Key })
      .returning({ id: media.id })
      .all();
    if (inserted.length > 0) result.mediaRefsInserted += 1;
  }

  for (const redirect of backup.data.redirects) {
    await db
      .insert(redirects)
      .values({
        fromPath: redirect.fromPath,
        toPath: redirect.toPath,
        statusCode: redirect.statusCode ?? 301,
        createdAt: redirect.createdAt ?? nowSec,
      })
      .onConflictDoUpdate({
        target: redirects.fromPath,
        set: { toPath: redirect.toPath, statusCode: redirect.statusCode ?? 301 },
      });
    result.redirectsUpserted += 1;
  }

  if (plan.settingsPatch) {
    await updateSiteSettings(
      db,
      plan.settingsPatch as Parameters<typeof updateSiteSettings>[1],
      nowSec
    );
    result.settingsApplied = true;
  }

  revalidatePath("/", "layout");
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");
  for (const path of touchedPaths.slice(0, 100)) revalidatePath(path);

  return NextResponse.json({ ok: true, preview: previewBackup(backup), result });
}
