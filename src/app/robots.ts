import type { MetadataRoute } from "next";
import { getCloudflareEnv } from "@/db";
import { SITE_DEFAULTS } from "@/lib/constants";

// Render per-request so the sitemap/host URLs always reflect the deployed
// NEXT_PUBLIC_SITE_URL instead of a build-time value.
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  let siteUrl: string = SITE_DEFAULTS.defaultUrl;
  try {
    const env = await getCloudflareEnv();
    siteUrl = env.NEXT_PUBLIC_SITE_URL || siteUrl;
  } catch {
    // fall back to the default when the Cloudflare context is unavailable
  }
  const base = siteUrl.replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api", "/search"],
      },
      // AI assistants/crawlers are welcome on public content (see /llms.txt).
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "ClaudeBot",
          "Claude-User",
          "PerplexityBot",
          "Google-Extended",
          "CCBot",
        ],
        allow: "/",
        disallow: ["/admin", "/api", "/search"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
