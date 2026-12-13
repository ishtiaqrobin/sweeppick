import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";

const BOT_UA =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|lighthouse|pingdom|uptime/i;
const ASSET_EXT = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|map|json|xml|txt|woff2?|ttf|eot|pdf|zip)$/i;

/** Pure filter: should this 404 path be recorded? (unit-tested) */
export function shouldLogNotFound(path: string, userAgent?: string | null): boolean {
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (path.length > 300) return false;
  if (
    path.startsWith("/admin") ||
    path.startsWith("/api/") ||
    path.startsWith("/_next/") ||
    path.startsWith("/preview/")
  ) {
    return false;
  }
  if (ASSET_EXT.test(path)) return false;
  if (userAgent && BOT_UA.test(userAgent)) return false;
  return true;
}

export function normalizeNotFoundPath(path: string): string {
  const clean = path.split(/[?#]/)[0].toLowerCase();
  return clean.length > 1 ? clean.replace(/\/+$/, "") : clean;
}

/**
 * Single upsert; guarded so a missing table (pre-migration 0001) or any D1
 * hiccup never breaks the 404 response. Admin-only cost: one indexed write
 * per genuine human 404.
 */
export async function logNotFound(
  db: AppDatabase,
  rawPath: string,
  userAgent?: string | null
): Promise<void> {
  const path = normalizeNotFoundPath(rawPath);
  if (!shouldLogNotFound(path, userAgent)) return;
  const now = Math.floor(Date.now() / 1000);
  try {
    await db.run(sql`
      INSERT INTO not_found_log (path, hit_count, first_seen, last_seen)
      VALUES (${path}, 1, ${now}, ${now})
      ON CONFLICT(path) DO UPDATE SET
        hit_count = hit_count + 1,
        last_seen = excluded.last_seen
    `);
  } catch {
    // Table may not exist before migration 0001 — logging is best-effort.
  }
}
