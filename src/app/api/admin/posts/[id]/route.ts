import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { updateProcessedPost } from "@/db/queries/posts";
import { categories, postCategories, posts } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { SITE_DEFAULTS } from "@/lib/constants";
import { pingIndexNow } from "@/lib/indexnow";
import { buildPostPath, buildPostUrl } from "@/lib/routes";
import { updatePostInputSchema } from "@/lib/validators";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);
  }

  const post = await auth.db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!post) {
    return apiError("NOT_FOUND", "Post not found.", 404);
  }

  const catRows = await auth.db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(postCategories)
    .innerJoin(categories, eq(categories.id, postCategories.categoryId))
    .where(eq(postCategories.postId, postId));

  return NextResponse.json({
    post,
    categories: catRows.map((c) => c.name),
    categoryIds: catRows.map((c) => c.id),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = updatePostInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Post update validation failed.",
      422,
      parsed.error.flatten()
    );
  }

  const updated = await updateProcessedPost(auth.db, postId, parsed.data);
  if (!updated) {
    return apiError("NOT_FOUND", "Post not found.", 404);
  }

  const postPath = buildPostPath({ routePrefix: updated.routePrefix, slug: updated.slug });
  revalidatePath("/");
  revalidatePath(postPath);
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");

  if (updated.status === "published" && auth.env.INDEXNOW_KEY) {
    const siteUrl = auth.env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
    await pingIndexNow(
      [buildPostUrl({ routePrefix: updated.routePrefix, slug: updated.slug }, siteUrl)],
      { siteUrl, indexNowKey: auth.env.INDEXNOW_KEY }
    );
  }

  return NextResponse.json({ post: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);
  }

  const existing = await auth.db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!existing) {
    return apiError("NOT_FOUND", "Post not found.", 404);
  }

  await auth.db.delete(posts).where(eq(posts.id, postId));
  revalidatePath("/");
  revalidatePath(buildPostPath({ routePrefix: existing.routePrefix, slug: existing.slug }));
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");

  return NextResponse.json({ ok: true });
}

