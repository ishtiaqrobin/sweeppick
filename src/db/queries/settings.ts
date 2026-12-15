import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { siteSettings, type SiteSettingsRecord } from "@/db/schema";
import { SITE_DEFAULTS } from "@/lib/constants";

export async function getOrCreateSiteSettings(
  db: AppDatabase,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<SiteSettingsRecord> {
  const existing = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).get();
  if (existing) return existing;

  const inserted = await db
    .insert(siteSettings)
    .values({
      id: 1,
      siteName: SITE_DEFAULTS.siteName,
      tagline: SITE_DEFAULTS.tagline,
      amazonTagUs: "",
      amazonTagUk: "",
      amazonTagCa: "",
      affiliateMode: "active",
      onelinkEnabled: 1,
      authorName: SITE_DEFAULTS.defaultAuthor,
      disclosureText: SITE_DEFAULTS.defaultDisclosure,
      updatedAt: nowSec,
    })
    .returning()
    .get();

  return inserted;
}

/**
 * Read-only settings for public/ISR rendering: never writes during a
 * render (getOrCreate's insert has no place in a cache regeneration).
 * Returns null pre-seed; callers fall back to SITE_DEFAULTS.
 */
export async function getSiteSettings(
  db: AppDatabase
): Promise<SiteSettingsRecord | null> {
  const existing = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).get();
  return existing ?? null;
}

export async function updateSiteSettings(
  db: AppDatabase,
  patch: Partial<Omit<typeof siteSettings.$inferInsert, "id">>,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<SiteSettingsRecord> {
  await getOrCreateSiteSettings(db, nowSec);
  const updated = await db
    .update(siteSettings)
    .set({ ...patch, updatedAt: nowSec })
    .where(eq(siteSettings.id, 1))
    .returning()
    .get();
  return updated;
}

