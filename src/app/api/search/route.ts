import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { searchPublicPostsFts } from "@/db/queries/posts";
import { buildPostPath } from "@/lib/routes";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const db = await getDb();
    const rows = await searchPublicPostsFts(db, q, 20);
    return NextResponse.json({
      results: rows.map((r) => ({
        id: r.id,
        title: r.title,
        path: buildPostPath({ routePrefix: r.routePrefix, slug: r.slug }),
        routePrefix: r.routePrefix,
        excerpt: r.excerpt,
        featuredImageUrl: r.featuredImageUrl,
        publishedAt: r.publishedAt,
      })),
    });
  } catch {
    return NextResponse.json({ results: [] });
  }
}

