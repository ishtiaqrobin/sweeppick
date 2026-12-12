import type { PostType, RoutePrefix } from "./constants";
import { SITE_DEFAULTS } from "./constants";

const POST_TYPE_TO_PREFIX: Record<PostType, RoutePrefix> = {
  roundup: "best",
  review: "reviews",
  comparison: "compare",
  howto: "how-to",
  buying_guide: "guides",
  troubleshooting: "troubleshooting",
  info: "guides",
  qa: "guides",
};

export function routePrefixForPostType(postType: PostType): RoutePrefix {
  return POST_TYPE_TO_PREFIX[postType] ?? "guides";
}

export function buildPostPath(post: { routePrefix: RoutePrefix; slug: string }): string {
  const cleanSlug = post.slug.replace(/^\/+|\/+$/g, "");
  return `/${post.routePrefix}/${cleanSlug}`;
}

export function buildPostUrl(
  post: { routePrefix: RoutePrefix; slug: string },
  siteUrl: string = SITE_DEFAULTS.defaultUrl
): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}${buildPostPath(post)}`;
}

export function buildCategoryPath(slug: string): string {
  return `/category/${slug.replace(/^\/+|\/+$/g, "")}`;
}

export function buildCategoryUrl(slug: string, siteUrl: string = SITE_DEFAULTS.defaultUrl): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}${buildCategoryPath(slug)}`;
}

