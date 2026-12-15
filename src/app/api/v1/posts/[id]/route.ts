import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { updateProcessedPost } from "@/db/queries/posts";
import { categories, postCategories, posts } from "@/db/schema";
import { apiError, requireV1BearerAuth } from "@/lib/api-auth";
import { SITE_DEFAULTS } from "@/lib/constants";
import { pingIndexNow } from "@/lib/indexnow";
import { buildPostPath, buildPostUrl } from "@/lib/routes";
import { updatePostInputSchema } from "@/lib/validators";

/**
 * Writer API read-back + update for a single post (Bearer auth).
 * Mirrors the admin GET/PATCH semantics: same processing, slug 301s,
 * revision snapshot, revalidation and IndexNow on publish.
 */

function parsePostId(id: string): number | null {
  const postId = Number(id);
  return Number.isInteger(postId) && postId > 0 ? postId : null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireV1BearerAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const postId = parsePostId(id);
  if (!postId) return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);

  const post = await auth.db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!post) return apiError("NOT_FOUND", "Post not found.", 404);

  const catRows = await auth.db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(postCategories)
    .innerJoin(categories, eq(categories.id, postCategories.categoryId))
    .where(eq(postCategories.postId, postId));

  const siteUrl = auth.env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
  return NextResponse.json({
    post,
    categories: catRows.map((c) => c.name),
    categoryIds: catRows.map((c) => c.id),
    url: buildPostUrl({ routePrefix: post.routePrefix, slug: post.slug }, siteUrl),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireV1BearerAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const postId = parsePostId(id);
  if (!postId) return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return apiError("VALIDATION_ERROR", "Payload must be a JSON object.", 422);
  }

  // Same aliases as POST /api/v1/posts: content, productsJson, faqJson.
  const normalized = { ...(rawBody as Record<string, unknown>) };
  if (!normalized.contentHtml && typeof normalized.content === "string") {
    normalized.contentHtml = normalized.content;
  }
  if (!normalized.products && typeof normalized.productsJson === "string") {
    try {
      normalized.products = JSON.parse(normalized.productsJson);
    } catch {
      normalized.products = [];
    }
  }
  if (!normalized.faqs && typeof normalized.faqJson === "string") {
    try {
      normalized.faqs = JSON.parse(normalized.faqJson);
    } catch {
      normalized.faqs = [];
    }
  }
  if (!normalized.howToSteps && typeof normalized.howToStepsJson === "string") {
    try {
      normalized.howToSteps = JSON.parse(normalized.howToStepsJson);
    } catch {
      normalized.howToSteps = [];
    }
  }

  const parsed = updatePostInputSchema.safeParse(normalized);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Post update validation failed.",
      422,
      parsed.error.flatten()
    );
  }

  const updated = await updateProcessedPost(auth.db, postId, parsed.data);
  if (!updated) return apiError("NOT_FOUND", "Post not found.", 404);

  const postPath = buildPostPath({ routePrefix: updated.routePrefix, slug: updated.slug });
  revalidatePath("/");
  revalidatePath(postPath);
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");

  const siteUrl = auth.env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
  const fullUrl = buildPostUrl(
    { routePrefix: updated.routePrefix, slug: updated.slug },
    siteUrl
  );
  if (updated.status === "published" && auth.env.INDEXNOW_KEY) {
    await pingIndexNow([fullUrl], { siteUrl, indexNowKey: auth.env.INDEXNOW_KEY }, auth.db);
  }

  return NextResponse.json({
    id: updated.id,
    slug: updated.slug,
    routePrefix: updated.routePrefix,
    status: updated.status,
    url: fullUrl,
    post: updated,
  });
}
