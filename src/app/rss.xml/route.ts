import { NextResponse } from "next/server";
import { createDb, getCloudflareEnv } from "@/db";
import { listPublicPosts } from "@/db/queries/posts";
import { getOrCreateSiteSettings } from "@/db/queries/settings";
import { SITE_DEFAULTS } from "@/lib/constants";
import { buildPostUrl } from "@/lib/routes";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  let siteName: string = SITE_DEFAULTS.siteName;
  let tagline: string = SITE_DEFAULTS.tagline;
  let siteUrl: string = SITE_DEFAULTS.defaultUrl;
  let recentPosts: Awaited<ReturnType<typeof listPublicPosts>> = [];

  try {
    const env = await getCloudflareEnv();
    siteUrl = env.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl;
    const db = createDb(env.DB);
    const [settings, rows] = await Promise.all([
      getOrCreateSiteSettings(db),
      listPublicPosts(db, { limit: 30 }),
    ]);
    siteName = settings.siteName || SITE_DEFAULTS.siteName;
    tagline = settings.tagline || SITE_DEFAULTS.tagline;
    recentPosts = rows;
  } catch {
    // empty feed fallback
  }

  const base = siteUrl.replace(/\/+$/, "");
  const itemsXml = recentPosts
    .map((p) => {
      const url = buildPostUrl({ routePrefix: p.routePrefix, slug: p.slug }, base);
      const pubDate = new Date((p.publishedAt || p.updatedAt) * 1000).toUTCString();
      return `
    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escapeXml(p.excerpt || p.title)}</description>
    </item>`;
    })
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(siteName)}</title>
    <link>${escapeXml(base)}</link>
    <description>${escapeXml(tagline)}</description>
    <language>en-us</language>${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=1800",
    },
  });
}

