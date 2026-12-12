import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createDb, getCloudflareEnv } from "@/db";
import { publishDueScheduledPosts } from "@/db/queries/posts";
import { apiError } from "@/lib/api-auth";
import { sha256Hex, timingSafeEqualHex } from "@/lib/auth";
import { SITE_DEFAULTS } from "@/lib/constants";
import { pingIndexNow } from "@/lib/indexnow";
import { buildPostPath, buildPostUrl } from "@/lib/routes";

export async function POST(request: Request) {
  const env = await getCloudflareEnv();
  if (!env.CRON_SECRET) {
    return apiError("INTERNAL", "CRON_SECRET is not configured.", 500);
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const tokenHash = await sha256Hex(token);
  const secretHash = await sha256Hex(env.CRON_SECRET);

  if (!token || !timingSafeEqualHex(tokenHash, secretHash)) {
    return apiError("UNAUTHORIZED", "Invalid cron token.", 401);
  }

  const db = createDb(env.DB);
  let body: { task?: string; paths?: string[] } = {};
  try {
    body = (await request.json()) as { task?: string; paths?: string[] };
  } catch {
    // empty body allowed
  }

  const newlyPublished = await publishDueScheduledPosts(db);
  const siteUrl = env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
  const publishedUrls: string[] = [];

  for (const post of newlyPublished) {
    const postPath = buildPostPath({ routePrefix: post.routePrefix, slug: post.slug });
    revalidatePath(postPath);
    publishedUrls.push(
      buildPostUrl({ routePrefix: post.routePrefix, slug: post.slug }, siteUrl)
    );
  }

  if (newlyPublished.length > 0) {
    revalidatePath("/");
    revalidatePath("/sitemap.xml");
    revalidatePath("/rss.xml");
  }

  if (Array.isArray(body.paths)) {
    for (const p of body.paths) {
      if (typeof p === "string" && p.startsWith("/")) {
        revalidatePath(p);
      }
    }
  }

  if (publishedUrls.length > 0 && env.INDEXNOW_KEY) {
    await pingIndexNow(publishedUrls, {
      siteUrl,
      indexNowKey: env.INDEXNOW_KEY,
    });
  }

  return NextResponse.json({
    ok: true,
    publishedCount: newlyPublished.length,
    revalidatedPaths: body.paths ?? [],
  });
}

