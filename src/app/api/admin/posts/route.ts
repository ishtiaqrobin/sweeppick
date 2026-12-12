import { desc, eq, like, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createProcessedPost } from "@/db/queries/posts";
import { posts } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { SITE_DEFAULTS, type PostStatus } from "@/lib/constants";
import { pingIndexNow } from "@/lib/indexnow";
import { buildPostPath, buildPostUrl } from "@/lib/routes";
import { createPostInputSchema } from "@/lib/validators";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status") as PostStatus | null;
  const q = searchParams.get("q")?.trim();

  const conditions = [];
  if (statusParam && ["draft", "scheduled", "published", "archived"].includes(statusParam)) {
    conditions.push(eq(posts.status, statusParam));
  }
  if (q) {
    conditions.push(like(posts.title, `%${q}%`));
  }

  const rows = await auth.db
    .select({
      id: posts.id,
      title: posts.title,
      slug: posts.slug,
      postType: posts.postType,
      routePrefix: posts.routePrefix,
      status: posts.status,
      publishedAt: posts.publishedAt,
      updatedAt: posts.updatedAt,
      wordCount: posts.wordCount,
      sourceSoftware: posts.sourceSoftware,
    })
    .from(posts)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(posts.updatedAt), desc(posts.id))
    .limit(200);

  return NextResponse.json({ posts: rows });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = createPostInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Post validation failed.",
      422,
      parsed.error.flatten()
    );
  }

  const created = await createProcessedPost(auth.db, {
    ...parsed.data,
    sourceSoftware: "manual",
  });

  if (created.status === "published") {
    const postPath = buildPostPath({ routePrefix: created.routePrefix, slug: created.slug });
    revalidatePath("/");
    revalidatePath(postPath);
    revalidatePath("/sitemap.xml");
    revalidatePath("/rss.xml");

    const siteUrl = auth.env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
    if (auth.env.INDEXNOW_KEY) {
      await pingIndexNow(
        [buildPostUrl({ routePrefix: created.routePrefix, slug: created.slug }, siteUrl)],
        { siteUrl, indexNowKey: auth.env.INDEXNOW_KEY }
      );
    }
  }

  return NextResponse.json({ post: created }, { status: 201 });
}

