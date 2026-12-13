import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getPostRevision,
  listPostRevisions,
  updateProcessedPost,
} from "@/db/queries/posts";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { buildPostPath } from "@/lib/routes";

async function parsePostId(context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const postId = Number(id);
  return Number.isInteger(postId) && postId > 0 ? postId : null;
}

/** List revision snapshots (metadata only, newest first, max 10). */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const postId = await parsePostId(context);
  if (!postId) return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);

  try {
    const revisions = await listPostRevisions(auth.db, postId);
    return NextResponse.json({ revisions });
  } catch {
    // post_revisions missing until migration 0002 is applied.
    return NextResponse.json({ revisions: [], migrationPending: true });
  }
}

const restoreSchema = z.object({
  revisionId: z.number().int().positive(),
  /** "view" returns the snapshot content read-only; "restore" applies it. */
  action: z.enum(["view", "restore"]).default("restore"),
});

/**
 * View or restore a revision. Restore goes through updateProcessedPost, so
 * the current version is snapshotted first (restore is itself undoable),
 * content is re-sanitized/reprocessed, slug uniqueness and 301 redirects
 * are handled, and only title/slug/excerpt/content/status revert — SEO
 * fields, products, FAQs and categories keep their current values.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const postId = await parsePostId(context);
  if (!postId) return apiError("VALIDATION_ERROR", "Invalid post ID.", 422);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }
  const parsed = restoreSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Revision request validation failed.", 422);
  }

  let revision;
  try {
    revision = await getPostRevision(auth.db, postId, parsed.data.revisionId);
  } catch {
    return apiError(
      "INTERNAL",
      "Revisions table missing — apply migration 0002_post_revisions.sql first.",
      500
    );
  }
  if (!revision) return apiError("NOT_FOUND", "Revision not found.", 404);

  if (parsed.data.action === "view") {
    return NextResponse.json({ revision });
  }

  const updated = await updateProcessedPost(auth.db, postId, {
    title: revision.title,
    slug: revision.slug,
    excerpt: revision.excerpt,
    contentHtml: revision.contentHtml,
    status: revision.status,
  });
  if (!updated) return apiError("NOT_FOUND", "Post not found.", 404);

  revalidatePath("/");
  revalidatePath(buildPostPath({ routePrefix: updated.routePrefix, slug: updated.slug }));
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");

  return NextResponse.json({ post: updated });
}
