export const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "best",
  "reviews",
  "compare",
  "how-to",
  "guides",
  "troubleshooting",
  "category",
  "search",
  "about",
  "contact",
  "affiliate-disclosure",
  "privacy-policy",
  "terms",
  "how-we-test",
  "how-we-research",
  "editorial-policy",
  "llms.txt",
  "sitemap",
  "sitemap.xml",
  "robots",
  "robots.txt",
  "rss",
  "rss.xml",
  "manifest",
  "manifest.webmanifest",
  "favicon.ico",
  "_next",
  "static",
  "cdn-cgi",
]);

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.trim().toLowerCase());
}

