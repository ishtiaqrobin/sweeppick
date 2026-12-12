import type { PostType, RoutePrefix } from "./constants";
import { routePrefixForPostType } from "./routes";
import { isReservedSlug } from "./reserved-slugs";

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

/**
 * Strips redundant route prefixes from slugs so URLs stay crisp:
 * - roundup (/best/*): "best-robot-vacuums" -> "robot-vacuums"
 * - howto (/how-to/*): "how-to-map-your-home" -> "map-your-home"
 * - review (/reviews/*): "example-vacuum-x1-review" -> "example-vacuum-x1"
 */
export function normalizePostSlug(rawSlugOrTitle: string, postType: PostType): string {
  let base = slugify(rawSlugOrTitle);
  const prefix: RoutePrefix = routePrefixForPostType(postType);

  if (prefix === "best" && base.startsWith("best-")) {
    const stripped = base.slice("best-".length);
    if (stripped.length >= 3) base = stripped;
  } else if (prefix === "how-to" && base.startsWith("how-to-")) {
    const stripped = base.slice("how-to-".length);
    if (stripped.length >= 3) base = stripped;
  } else if (prefix === "reviews" && base.endsWith("-review")) {
    const stripped = base.slice(0, -"-review".length);
    if (stripped.length >= 3) base = stripped;
  } else if (prefix === "guides" && base.endsWith("-guide") && base.startsWith("guide-")) {
    const stripped = base.slice("guide-".length);
    if (stripped.length >= 3) base = stripped;
  }

  if (!base) {
    base = "post";
  }

  if (isReservedSlug(base)) {
    base = `${base}-post`;
  }

  return base;
}

export function resolveUniqueSlug(baseSlug: string, existingSlugs: Iterable<string>): string {
  const taken = new Set(Array.from(existingSlugs, (s) => s.toLowerCase()));
  const normalizedBase = baseSlug.toLowerCase();

  if (!taken.has(normalizedBase) && !isReservedSlug(normalizedBase)) {
    return normalizedBase;
  }

  let counter = 2;
  while (counter < 10_000) {
    const candidate = `${normalizedBase}-${counter}`;
    if (!taken.has(candidate) && !isReservedSlug(candidate)) {
      return candidate;
    }
    counter += 1;
  }

  return `${normalizedBase}-${Date.now()}`;
}

