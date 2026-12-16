import type { Metadata } from "next";
import type { RoutePrefix } from "./constants";
import { SITE_DEFAULTS } from "./constants";
import { buildPostUrl } from "./routes";

export interface SeoPostInput {
  title: string;
  slug: string;
  routePrefix: RoutePrefix;
  excerpt?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  noindex?: number | boolean | null;
  ogImageUrl?: string | null;
  featuredImageUrl?: string | null;
  featuredImageAlt?: string | null;
  publishedAt?: number | null;
  updatedAt: number;
  authorName?: string | null;
}

export interface SeoSiteInput {
  siteName: string;
  siteUrl: string;
}

export function truncateText(text: string, maxLength: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLength) return cleaned;
  const sliced = cleaned.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function withBrandSuffix(title: string, siteName: string, maxLength = 65): string {
  const suffix = ` | ${siteName}`;
  let base = title.replace(/\s+/g, " ").trim();
  const escaped = siteName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const trailing = new RegExp(`\\s*\\|\\s*${escaped}\\s*$`, "i");
  while (trailing.test(base)) base = base.replace(trailing, "").trim();
  const room = Math.max(maxLength - suffix.length, 1);
  return `${truncateText(base, room)}${suffix}`;
}

export function buildCanonicalUrl(path: string, siteUrl: string = SITE_DEFAULTS.defaultUrl): string {
  const base = siteUrl.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath === "/" ? "" : cleanPath.replace(/\/+$/, "")}`;
}

export function buildPostMetadata(
  post: SeoPostInput,
  site: SeoSiteInput = { siteName: SITE_DEFAULTS.siteName, siteUrl: SITE_DEFAULTS.defaultUrl }
): Metadata {
  const canonical =
    post.canonicalUrl?.trim() ||
    buildPostUrl({ routePrefix: post.routePrefix, slug: post.slug }, site.siteUrl);

  const title = withBrandSuffix(post.seoTitle?.trim() || post.title, site.siteName, 65);
  const description = truncateText(
    post.seoDescription?.trim() || post.excerpt?.trim() || post.title,
    155
  );

  const ogImageUrl = post.ogImageUrl?.trim() || post.featuredImageUrl;
  const ogImages = ogImageUrl
    ? [
        {
          url: ogImageUrl,
          alt: post.featuredImageAlt || post.title,
          width: 1200,
          height: 630,
        },
      ]
    : undefined;

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "article",
      url: canonical,
      siteName: site.siteName,
      title,
      description,
      images: ogImages,
      publishedTime: post.publishedAt
        ? new Date(post.publishedAt * 1000).toISOString()
        : undefined,
      modifiedTime: new Date(post.updatedAt * 1000).toISOString(),
      authors: [post.authorName || SITE_DEFAULTS.defaultAuthor],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImageUrl ? [ogImageUrl] : undefined,
    },
    robots: post.noindex
      ? { index: false, follow: true }
      : { index: true, follow: true },
  };
}

