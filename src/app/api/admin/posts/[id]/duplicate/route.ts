import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { postCategories, posts } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { resolveUniqueSlug } from "@/lib/slug";

/**
 * POST /api/admin/posts/{id}/duplicate
 *
 * Copies a post as a new draft: title gets " (Copy)", the slug gets
 * "-copy" (then "-copy-2", "-copy-3", … via resolveUniqueSlug) within the
 * same route prefix, category links are copied, and publish/view state is
 * reset. The canonical URL is cleared so the copy never canonicalizes to
 * the original.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { id: idParam } = await context.params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    return apiError("VALIDATION_ERROR", "Valid post id is required.", 422);
  }

  const source = await auth.db.select().from(posts).where(eq(posts.id, id)).get();
  if (!source) {
    return apiError("NOT_FOUND", "Post not found.", 404);
  }

  const siblingSlugs = await auth.db
    .select({ slug: posts.slug })
    .from(posts)
    .where(eq(posts.routePrefix, source.routePrefix));
  const slug = resolveUniqueSlug(
    `${source.slug}-copy`,
    siblingSlugs.map((row) => row.slug)
  );

  const nowSec = Math.floor(Date.now() / 1000);
  // Spread the source row so fields added to the schema later are copied
  // too; only identity/publish state is overridden below.
  const { id: _sourceId, ...copyable } = source;
  void _sourceId;
  const created = await auth.db
    .insert(posts)
    .values({
      ...copyable,
      title: `${source.title} (Copy)`,
      slug,
      status: "draft",
      publishedAt: null,
      canonicalUrl: null,
      viewCount: 0,
      createdAt: nowSec,
      updatedAt: nowSec,
    })
    .returning()
    .get();

  const links = await auth.db
    .select({ categoryId: postCategories.categoryId })
    .from(postCategories)
    .where(eq(postCategories.postId, id));
  if (links.length > 0) {
    await auth.db.insert(postCategories).values(
      links.map((link) => ({
        postId: created.id,
        categoryId: link.categoryId,
      }))
    );
  }

  return NextResponse.json({ post: created }, { status: 201 });
}
