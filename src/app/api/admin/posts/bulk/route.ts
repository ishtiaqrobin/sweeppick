import { inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { posts } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { POST_STATUSES } from "@/lib/constants";
import { buildPostPath } from "@/lib/routes";

const bulkPostsSchema = z
  .object({
    ids: z.array(z.number().int().positive()).min(1).max(200),
    action: z.enum(["status", "delete"]),
    status: z.enum(POST_STATUSES).optional(),
  })
  .refine((value) => value.action !== "status" || value.status !== undefined, {
    message: "status is required when action is \"status\".",
    path: ["status"],
  });

/**
 * POST /api/admin/posts/bulk
 * Body: { ids: number[] (1–200), action: "status" | "delete", status? }
 *
 * Publishing stamps publishedAt only where it is still null, so
 * re-publishing an already-published post keeps its original date.
 * Category links cascade on delete via the post_categories FK.
 */
export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = bulkPostsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid bulk request.", 422, parsed.error.flatten());
  }

  const ids = Array.from(new Set(parsed.data.ids));
  const nowSec = Math.floor(Date.now() / 1000);

  // Capture public paths before mutating so each affected page (not just
  // home/sitemap) is revalidated.
  const affected = await auth.db
    .select({ id: posts.id, routePrefix: posts.routePrefix, slug: posts.slug })
    .from(posts)
    .where(inArray(posts.id, ids));

  let count = 0;
  if (parsed.data.action === "delete") {
    const deleted = await auth.db
      .delete(posts)
      .where(inArray(posts.id, ids))
      .returning({ id: posts.id });
    count = deleted.length;
  } else {
    const status = parsed.data.status!;
    const updated = await auth.db
      .update(posts)
      .set({
        status,
        updatedAt: nowSec,
        ...(status === "published"
          ? { publishedAt: sql`coalesce(${posts.publishedAt}, ${nowSec})` }
          : {}),
      })
      .where(inArray(posts.id, ids))
      .returning({ id: posts.id });
    count = updated.length;
  }

  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");
  for (const row of affected) {
    revalidatePath(buildPostPath({ routePrefix: row.routePrefix, slug: row.slug }));
  }

  return NextResponse.json({ ok: true, count });
}
