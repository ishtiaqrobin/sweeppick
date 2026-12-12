import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { posts, siteSettings, tagChangeLog } from "@/db/schema";
import type { AffiliateMode } from "./constants";
import { extractAsin, isValidAsin } from "./amazon-link";

export interface PreviewReplaceResult {
  postsAffected: number;
  linksAffected: number;
  sampleSlugs: string[];
}

export interface LinkHealthReport {
  totalAmazonLinks: number;
  withTag: number;
  withoutTag: number;
  invalidAsinLinks: string[];
}

function countTagMatches(text: string, tag: string): number {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`tag(?:=|%3D)${escaped}(?=[&"'\\s]|$)`, "gi");
  return (text.match(regex) || []).length;
}

function replaceTagInText(text: string, oldTag: string, newTag: string): string {
  const escaped = oldTag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text
    .replace(new RegExp(`(tag=)${escaped}(?=[&"'\\s]|$)`, "gi"), `$1${newTag}`)
    .replace(new RegExp(`(tag%3D)${escaped}(?=[&"'\\s%]|$)`, "gi"), `$1${newTag}`);
}

export async function previewTagReplace(
  db: AppDatabase,
  oldTag: string
): Promise<PreviewReplaceResult> {
  const allPosts = await db
    .select({
      id: posts.id,
      slug: posts.slug,
      contentHtml: posts.contentHtml,
      productsJson: posts.productsJson,
    })
    .from(posts);

  let postsAffected = 0;
  let linksAffected = 0;
  const sampleSlugs: string[] = [];

  for (const post of allPosts) {
    const htmlMatches = countTagMatches(post.contentHtml, oldTag);
    const jsonMatches = post.productsJson ? countTagMatches(post.productsJson, oldTag) : 0;
    const total = htmlMatches + jsonMatches;

    if (total > 0) {
      postsAffected += 1;
      linksAffected += total;
      if (sampleSlugs.length < 10) {
        sampleSlugs.push(post.slug);
      }
    }
  }

  return { postsAffected, linksAffected, sampleSlugs };
}

export async function bulkReplaceTag(
  db: AppDatabase,
  oldTag: string,
  newTag: string,
  userId?: number | null,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<{ affectedPosts: number; logId: number }> {
  const allPosts = await db.select().from(posts);
  let affectedPosts = 0;

  for (const post of allPosts) {
    const nextHtml = replaceTagInText(post.contentHtml, oldTag, newTag);
    const nextProducts = post.productsJson
      ? replaceTagInText(post.productsJson, oldTag, newTag)
      : post.productsJson;

    if (nextHtml !== post.contentHtml || nextProducts !== post.productsJson) {
      await db
        .update(posts)
        .set({
          contentHtml: nextHtml,
          productsJson: nextProducts,
          updatedAt: nowSec,
        })
        .where(eq(posts.id, post.id));
      affectedPosts += 1;
    }
  }

  // Also update site_settings if any tag matches oldTag
  const currentSettings = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).get();
  if (currentSettings) {
    const updates: Partial<typeof siteSettings.$inferInsert> = { updatedAt: nowSec };
    let changed = false;
    if (currentSettings.amazonTagUs === oldTag) {
      updates.amazonTagUs = newTag;
      changed = true;
    }
    if (currentSettings.amazonTagUk === oldTag) {
      updates.amazonTagUk = newTag;
      changed = true;
    }
    if (currentSettings.amazonTagCa === oldTag) {
      updates.amazonTagCa = newTag;
      changed = true;
    }
    if (changed) {
      await db.update(siteSettings).set(updates).where(eq(siteSettings.id, 1));
    }
  }

  const insertedLog = await db
    .insert(tagChangeLog)
    .values({
      oldTag,
      newTag,
      mode: "bulk_replace",
      affected: affectedPosts,
      createdAt: nowSec,
      createdBy: userId ?? null,
    })
    .returning({ id: tagChangeLog.id })
    .get();

  return { affectedPosts, logId: insertedLog?.id ?? 0 };
}

export async function toggleAffiliateMode(
  db: AppDatabase,
  mode: AffiliateMode,
  userId?: number | null,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<{ mode: AffiliateMode; logId: number }> {
  await db
    .update(siteSettings)
    .set({ affiliateMode: mode, updatedAt: nowSec })
    .where(eq(siteSettings.id, 1));

  const logEntry = await db
    .insert(tagChangeLog)
    .values({
      oldTag: mode === "disabled" ? "active" : "disabled",
      newTag: mode,
      mode: mode === "disabled" ? "emergency_disable" : "emergency_enable",
      affected: 0,
      createdAt: nowSec,
      createdBy: userId ?? null,
    })
    .returning({ id: tagChangeLog.id })
    .get();

  return { mode, logId: logEntry?.id ?? 0 };
}

export async function undoTagChange(
  db: AppDatabase,
  logId: number,
  userId?: number | null,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<{ restored: boolean }> {
  const entry = await db.select().from(tagChangeLog).where(eq(tagChangeLog.id, logId)).get();
  if (!entry) return { restored: false };

  if (entry.mode === "emergency_disable") {
    await toggleAffiliateMode(db, "active", userId, nowSec);
    return { restored: true };
  }

  if (entry.mode === "emergency_enable") {
    await toggleAffiliateMode(db, "disabled", userId, nowSec);
    return { restored: true };
  }

  if (entry.mode === "bulk_replace" && entry.oldTag && entry.newTag) {
    await bulkReplaceTag(db, entry.newTag, entry.oldTag, userId, nowSec);
    return { restored: true };
  }

  return { restored: false };
}

export async function getLinkHealthReport(db: AppDatabase): Promise<LinkHealthReport> {
  const allPosts = await db
    .select({ slug: posts.slug, contentHtml: posts.contentHtml })
    .from(posts);

  let totalAmazonLinks = 0;
  let withTag = 0;
  let withoutTag = 0;
  const invalidAsinLinks: string[] = [];

  const linkRegex = /href=(["'])([^"']*amazon\.(?:com|co\.uk|ca)[^"']*)\1/gi;

  for (const post of allPosts) {
    let match: RegExpExecArray | null;
    linkRegex.lastIndex = 0;
    while ((match = linkRegex.exec(post.contentHtml)) !== null) {
      const href = match[2];
      totalAmazonLinks += 1;
      if (/[?&]tag(?:=|%3D)[^&"'\s]+/i.test(href)) {
        withTag += 1;
      } else {
        withoutTag += 1;
      }

      const asin = extractAsin(href);
      if ((/\/dp\/|\/gp\/product\//i.test(href) && !asin) || (asin && !isValidAsin(asin))) {
        if (invalidAsinLinks.length < 25) {
          invalidAsinLinks.push(`${post.slug}: ${href}`);
        }
      }
    }
  }

  return { totalAmazonLinks, withTag, withoutTag, invalidAsinLinks };
}

export async function getRecentTagChangeLogs(db: AppDatabase, limit = 20) {
  return db.select().from(tagChangeLog).orderBy(desc(tagChangeLog.createdAt)).limit(limit);
}

