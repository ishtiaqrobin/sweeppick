import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { categories, clickEvents, posts, redirects } from "@/db/schema";
import { buildCategoryPath, buildPostPath } from "./routes";
import { currentUnixSeconds } from "./utils";

/**
 * Admin dashboard / safety-center insights: content-health widgets, outbound
 * click analytics, broken internal-link scanning, the recent-404 log and the
 * last IndexNow ping.
 *
 * The pure helpers (normalizeInternalPath, extractInternalHrefs,
 * findBrokenInternalLinks, countMissingItems) take plain rows so they can be
 * unit-tested without D1. The query helpers take the drizzle db handle and
 * keep every scan bounded with LIMIT.
 *
 * `not_found_log` and `site_meta` are added by a separate migration and are
 * deliberately NOT in the drizzle schema yet: they are only touched through
 * raw sql`` inside try/catch, so deploying this code before the migration
 * degrades to "unavailable / no ping recorded" instead of erroring.
 */

// ---------------------------------------------------------------------------
// Broken internal links (pure)
// ---------------------------------------------------------------------------

/** Static public routes that are always valid internal link targets. */
export const STATIC_KNOWN_PATHS: readonly string[] = [
  "/",
  "/about",
  "/how-we-research",
  "/how-we-test",
  "/editorial-policy",
  "/affiliate-disclosure",
  "/privacy-policy",
  "/terms",
  "/contact",
  "/search",
  "/rss.xml",
  "/sitemap.xml",
  "/llms.txt",
];

/**
 * Normalizes an internal href for comparison: strips the #fragment and
 * ?query, removes trailing slashes (except the root "/"), and percent-decodes
 * when possible. Returns null for anything that is not a single-slash
 * internal path (external URLs, protocol-relative //host, mailto:, #anchors).
 */
export function normalizeInternalPath(href: string): string | null {
  const trimmed = href.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  const withoutFragment = trimmed.split("#", 1)[0] ?? "";
  const withoutQuery = withoutFragment.split("?", 1)[0] ?? "";
  let path = withoutQuery;
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the raw path if it contains a malformed escape sequence.
  }
  if (path.length > 1) path = path.replace(/\/+$/, "");
  return path === "" ? "/" : path;
}

/** Extracts normalized, de-duplicated internal hrefs (href="/...") from HTML. */
export function extractInternalHrefs(contentHtml: string): string[] {
  const hrefs = new Set<string>();
  const pattern = /href\s*=\s*(?:"(\/[^"]*)"|'(\/[^']*)')/gi;
  for (const match of contentHtml.matchAll(pattern)) {
    const raw = match[1] ?? match[2] ?? "";
    const normalized = normalizeInternalPath(raw);
    if (normalized) hrefs.add(normalized);
  }
  return [...hrefs];
}

export interface BrokenLinkPost {
  id: number;
  title: string;
  contentHtml: string;
}

export interface BrokenInternalLink {
  postId: number;
  title: string;
  href: string;
}

/**
 * Reports every internal href in `posts` whose normalized path is not in
 * `knownPaths` (known paths are normalized the same way before comparison).
 * One entry per (post, href) pair, in post order.
 */
export function findBrokenInternalLinks(
  postsToScan: BrokenLinkPost[],
  knownPaths: Set<string>
): BrokenInternalLink[] {
  const known = new Set<string>();
  for (const path of knownPaths) {
    const normalized = normalizeInternalPath(path);
    if (normalized) known.add(normalized);
  }
  const broken: BrokenInternalLink[] = [];
  for (const post of postsToScan) {
    for (const href of extractInternalHrefs(post.contentHtml)) {
      if (!known.has(href)) {
        broken.push({ postId: post.id, title: post.title, href });
      }
    }
  }
  return broken;
}

export interface BrokenLinkReport {
  broken: BrokenInternalLink[];
  total: number;
  scannedPosts: number;
}

/**
 * Scans published posts (bounded) for internal links that resolve to no
 * known route. Known routes: published+scheduled post paths, category paths,
 * the static public routes, and existing redirect fromPaths.
 */
export async function getBrokenInternalLinkReport(
  db: AppDatabase
): Promise<BrokenLinkReport> {
  const [published, knownPosts, categoryRows, redirectRows] = await Promise.all([
    db
      .select({
        id: posts.id,
        title: posts.title,
        routePrefix: posts.routePrefix,
        slug: posts.slug,
        contentHtml: posts.contentHtml,
      })
      .from(posts)
      .where(eq(posts.status, "published"))
      .orderBy(desc(posts.updatedAt))
      .limit(300),
    db
      .select({ routePrefix: posts.routePrefix, slug: posts.slug })
      .from(posts)
      .where(inArray(posts.status, ["published", "scheduled"]))
      .limit(1000),
    db.select({ slug: categories.slug }).from(categories).limit(200),
    db.select({ fromPath: redirects.fromPath }).from(redirects).limit(500),
  ]);

  const knownPaths = new Set<string>(STATIC_KNOWN_PATHS);
  for (const post of knownPosts) knownPaths.add(buildPostPath(post));
  for (const category of categoryRows) knownPaths.add(buildCategoryPath(category.slug));
  for (const redirect of redirectRows) knownPaths.add(redirect.fromPath);

  const broken = findBrokenInternalLinks(published, knownPaths);
  return { broken, total: broken.length, scannedPosts: published.length };
}

// ---------------------------------------------------------------------------
// Dashboard content health (pure counts + bounded queries)
// ---------------------------------------------------------------------------

export interface MissingItemsRow {
  seoDescription: string | null;
  featuredImageUrl: string | null;
  featuredImageAlt: string | null;
  faqJson: string | null;
  contentHtml: string;
}

export interface MissingItemsCounts {
  scanned: number;
  missingSeoDescription: number;
  /** No featured image at all. */
  missingFeaturedImage: number;
  /** Featured image set but alt text empty. */
  missingFeaturedAlt: number;
  missingFaq: number;
  missingInternalLinks: number;
}

function isBlank(value: string | null | undefined): boolean {
  return !value || value.trim() === "";
}

function hasFaq(faqJson: string | null): boolean {
  if (isBlank(faqJson)) return false;
  try {
    const parsed: unknown = JSON.parse(faqJson as string);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    // Unparseable FAQ JSON renders as no FAQ — count it as missing.
    return false;
  }
}

/** Counts missing SEO/FAQ/image/internal-link items across the given rows. */
export function countMissingItems(rows: MissingItemsRow[]): MissingItemsCounts {
  const counts: MissingItemsCounts = {
    scanned: rows.length,
    missingSeoDescription: 0,
    missingFeaturedImage: 0,
    missingFeaturedAlt: 0,
    missingFaq: 0,
    missingInternalLinks: 0,
  };
  for (const row of rows) {
    if (isBlank(row.seoDescription)) counts.missingSeoDescription += 1;
    if (isBlank(row.featuredImageUrl)) {
      counts.missingFeaturedImage += 1;
    } else if (isBlank(row.featuredImageAlt)) {
      counts.missingFeaturedAlt += 1;
    }
    if (!hasFaq(row.faqJson)) counts.missingFaq += 1;
    if (!/href\s*=\s*["']\/(?!\/)/i.test(row.contentHtml)) {
      counts.missingInternalLinks += 1;
    }
  }
  return counts;
}

export interface DashboardHealth {
  nextScheduled: Array<{
    id: number;
    title: string;
    slug: string;
    routePrefix: string;
    publishedAt: number | null;
  }>;
  stale: Array<{
    id: number;
    title: string;
    slug: string;
    routePrefix: string;
    updatedAt: number;
  }>;
  missing: MissingItemsCounts;
}

const STALE_AFTER_DAYS = 90;
const MISSING_SCAN_LIMIT = 500;

/** Next scheduled posts, stale published posts, and missing-item counts. */
export async function getDashboardHealth(
  db: AppDatabase,
  nowSec: number = currentUnixSeconds()
): Promise<DashboardHealth> {
  const staleBefore = nowSec - STALE_AFTER_DAYS * 86_400;
  const [nextScheduled, stale, missingRows] = await Promise.all([
    db
      .select({
        id: posts.id,
        title: posts.title,
        slug: posts.slug,
        routePrefix: posts.routePrefix,
        publishedAt: posts.publishedAt,
      })
      .from(posts)
      .where(and(eq(posts.status, "scheduled"), gt(posts.publishedAt, nowSec)))
      .orderBy(asc(posts.publishedAt))
      .limit(5),
    db
      .select({
        id: posts.id,
        title: posts.title,
        slug: posts.slug,
        routePrefix: posts.routePrefix,
        updatedAt: posts.updatedAt,
      })
      .from(posts)
      .where(and(eq(posts.status, "published"), lt(posts.updatedAt, staleBefore)))
      .orderBy(asc(posts.updatedAt))
      .limit(5),
    db
      .select({
        seoDescription: posts.seoDescription,
        featuredImageUrl: posts.featuredImageUrl,
        featuredImageAlt: posts.featuredImageAlt,
        faqJson: posts.faqJson,
        contentHtml: posts.contentHtml,
      })
      .from(posts)
      .where(inArray(posts.status, ["published", "scheduled", "draft"]))
      .orderBy(desc(posts.updatedAt))
      .limit(MISSING_SCAN_LIMIT),
  ]);

  return { nextScheduled, stale, missing: countMissingItems(missingRows) };
}

// ---------------------------------------------------------------------------
// Click analytics
// ---------------------------------------------------------------------------

export interface ClickAnalytics {
  rangeDays: number;
  totalClicks: number;
  byPost: Array<{ postId: number; title: string | null; clicks: number }>;
  byAsin: Array<{ asin: string; clicks: number }>;
  byPlacement: Array<{ placement: string; clicks: number }>;
}

/** Outbound-click aggregation over the last `rangeDays` days (7 or 30). */
export async function getClickAnalytics(
  db: AppDatabase,
  rangeDays: number,
  nowSec: number = currentUnixSeconds()
): Promise<ClickAnalytics> {
  const since = nowSec - rangeDays * 86_400;
  const clicks = count();
  const [totalRow, byPost, byAsin, byPlacement] = await Promise.all([
    db
      .select({ c: count() })
      .from(clickEvents)
      .where(gte(clickEvents.clickedAt, since))
      .get(),
    db
      .select({ postId: clickEvents.postId, title: posts.title, clicks })
      .from(clickEvents)
      .leftJoin(posts, eq(posts.id, clickEvents.postId))
      .where(and(gte(clickEvents.clickedAt, since), isNotNull(clickEvents.postId)))
      .groupBy(clickEvents.postId, posts.title)
      .orderBy(desc(clicks))
      .limit(10),
    db
      .select({ asin: clickEvents.asin, clicks })
      .from(clickEvents)
      .where(and(gte(clickEvents.clickedAt, since), isNotNull(clickEvents.asin)))
      .groupBy(clickEvents.asin)
      .orderBy(desc(clicks))
      .limit(10),
    db
      .select({ placement: clickEvents.placement, clicks })
      .from(clickEvents)
      .where(and(gte(clickEvents.clickedAt, since), isNotNull(clickEvents.placement)))
      .groupBy(clickEvents.placement)
      .orderBy(desc(clicks))
      .limit(10),
  ]);

  return {
    rangeDays,
    totalClicks: totalRow?.c ?? 0,
    byPost: byPost.flatMap((row) =>
      row.postId === null ? [] : [{ postId: row.postId, title: row.title, clicks: row.clicks }]
    ),
    byAsin: byAsin.flatMap((row) =>
      row.asin ? [{ asin: row.asin, clicks: row.clicks }] : []
    ),
    byPlacement: byPlacement.flatMap((row) =>
      row.placement ? [{ placement: row.placement, clicks: row.clicks }] : []
    ),
  };
}

// ---------------------------------------------------------------------------
// Recent 404s (not_found_log — raw SQL, pre-migration safe)
// ---------------------------------------------------------------------------

export interface NotFoundRow {
  path: string;
  hitCount: number;
  firstSeen: number | null;
  lastSeen: number | null;
}

export interface NotFoundReport {
  rows: NotFoundRow[];
  /** True when not_found_log does not exist yet (migration pending). */
  unavailable: boolean;
}

export async function getRecentNotFound(db: AppDatabase): Promise<NotFoundReport> {
  try {
    const rows = await db.all<{
      path: string;
      hit_count: number;
      first_seen: number | null;
      last_seen: number | null;
    }>(sql`
      SELECT path, hit_count, first_seen, last_seen
      FROM not_found_log
      ORDER BY hit_count DESC, last_seen DESC
      LIMIT 50
    `);
    return {
      rows: rows.map((row) => ({
        path: row.path,
        hitCount: row.hit_count,
        firstSeen: row.first_seen,
        lastSeen: row.last_seen,
      })),
      unavailable: false,
    };
  } catch {
    return { rows: [], unavailable: true };
  }
}

/**
 * Deletes one not_found_log entry. Returns "missing-table" when the table
 * does not exist yet so callers can treat dismiss/create-redirect cleanup as
 * a no-op instead of an error pre-migration.
 */
export async function deleteNotFoundEntry(
  db: AppDatabase,
  path: string
): Promise<"deleted" | "missing-table"> {
  try {
    await db.run(sql`DELETE FROM not_found_log WHERE path = ${path}`);
    return "deleted";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/no such table/i.test(message)) return "missing-table";
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Last IndexNow ping (site_meta — raw SQL, pre-migration safe)
// ---------------------------------------------------------------------------

export interface IndexNowLastPing {
  url: string | null;
  status: number | null;
  ok: boolean | null;
  /** Epoch milliseconds, normalized from seconds/ms/ISO input. */
  atMs: number | null;
}

function normalizeEpochMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    // Seconds vs milliseconds: current epoch seconds are ~1.7e9, ms ~1.7e12.
    return value > 1e11 ? value : value * 1000;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

/** Reads site_meta['indexnow_last'] ({url,status,ok,at} JSON); null if none. */
export async function getIndexNowLastPing(
  db: AppDatabase
): Promise<IndexNowLastPing | null> {
  try {
    const rows = await db.all<{ value: string | null }>(sql`
      SELECT value FROM site_meta WHERE key = 'indexnow_last' LIMIT 1
    `);
    const raw = rows[0]?.value;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    return {
      url: typeof record.url === "string" ? record.url : null,
      status: typeof record.status === "number" ? record.status : null,
      ok: typeof record.ok === "boolean" ? record.ok : null,
      atMs: normalizeEpochMs(record.at),
    };
  } catch {
    // Table missing (pre-migration) or malformed JSON: no ping to show.
    return null;
  }
}
