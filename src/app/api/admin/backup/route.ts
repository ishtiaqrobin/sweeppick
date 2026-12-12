import { NextResponse } from "next/server";
import {
  categories,
  manualProducts,
  media,
  postCategories,
  posts,
  redirects,
  siteSettings,
  tagChangeLog,
} from "@/db/schema";
import { requireAdminApi } from "@/lib/api-auth";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const [
    settingsRows,
    categoryRows,
    postRows,
    postCatRows,
    productRows,
    mediaRows,
    redirectRows,
    tagLogRows,
  ] = await Promise.all([
    auth.db.select().from(siteSettings),
    auth.db.select().from(categories),
    auth.db.select().from(posts),
    auth.db.select().from(postCategories),
    auth.db.select().from(manualProducts),
    auth.db.select().from(media),
    auth.db.select().from(redirects),
    auth.db.select().from(tagChangeLog),
  ]);

  const snapshot = {
    exportedAt: new Date().toISOString(),
    version: "1.0.0",
    data: {
      siteSettings: settingsRows,
      categories: categoryRows,
      posts: postRows,
      postCategories: postCatRows,
      manualProducts: productRows,
      media: mediaRows,
      redirects: redirectRows,
      tagChangeLog: tagLogRows,
    },
  };

  const filename = `sweeppick-backup-${new Date().toISOString().slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

