import { z } from "zod";
import { POST_STATUSES, POST_TYPES, ROUTE_PREFIXES } from "./constants";

/**
 * Backup restore (merge-only): validates an exported Sweep Pick JSON backup
 * (GET /api/admin/backup shape) and plans a non-destructive merge —
 * upsert by natural key (category slug, product ASIN, post prefix+slug,
 * media r2Key, redirect fromPath), never delete anything.
 * Secrets are never imported: apiKeys/adminUsers/sessions are not in the
 * export, and settings indexnowKey is excluded on restore.
 */

export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

const nullableString = (max: number) => z.string().max(max).nullable().optional();
const nullableNumber = z.number().nullable().optional();

export const backupCategorySchema = z.object({
  id: z.number().int(),
  name: z.string().min(1).max(200),
  slug: z.string().min(1).max(200),
  description: nullableString(2000),
  seoTitle: nullableString(300),
  seoDescription: nullableString(1000),
  parentId: z.number().int().nullable().optional(),
  sortOrder: z.number().int().optional().default(0),
  createdAt: z.number().int().optional(),
});

export const backupPostSchema = z.object({
  id: z.number().int(),
  title: z.string().min(1).max(500),
  slug: z.string().min(1).max(300),
  postType: z.enum(POST_TYPES),
  routePrefix: z.enum(ROUTE_PREFIXES),
  excerpt: nullableString(2000),
  contentHtml: z.string().max(2_000_000),
  faqJson: nullableString(500_000),
  productsJson: nullableString(500_000),
  howToStepsJson: nullableString(500_000),
  status: z.enum(POST_STATUSES),
  publishedAt: z.number().int().nullable().optional(),
  createdAt: z.number().int().optional(),
  featuredImageUrl: nullableString(1000),
  featuredImageAlt: nullableString(500),
  youtubeVideoId: nullableString(50),
  seoTitle: nullableString(300),
  seoDescription: nullableString(1000),
  focusKeyword: nullableString(300),
  canonicalUrl: nullableString(1000),
  noindex: z.number().int().optional().default(0),
  ogImageUrl: nullableString(1000),
  rating: nullableNumber,
  verdictSummary: nullableString(3000),
  authorName: nullableString(300),
  sourceSoftware: z.enum(["manual", "sweeppick_writer"]).optional().default("manual"),
});

export const backupProductSchema = z
  .object({
    asin: z.string().regex(/^[A-Z0-9]{10}$/i),
    title: z.string().min(1).max(500),
  })
  .passthrough();

export const backupMediaSchema = z.object({
  id: z.number().int().optional(),
  r2Key: z.string().min(1).max(500),
  url: z.string().min(1).max(1000),
  filename: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().min(0),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
  altText: nullableString(500),
  createdAt: z.number().int().optional(),
});

export const backupRedirectSchema = z.object({
  fromPath: z.string().min(1).max(500),
  toPath: z.string().min(1).max(500),
  statusCode: z.number().int().optional().default(301),
  createdAt: z.number().int().optional(),
});

export const backupSettingsSchema = z
  .object({
    siteName: z.string().max(200).optional(),
    tagline: nullableString(500),
    logoUrl: nullableString(1000),
    amazonTagUs: z.string().max(100).optional(),
    amazonTagUk: z.string().max(100).optional(),
    amazonTagCa: z.string().max(100).optional(),
    affiliateMode: z.enum(["active", "disabled"]).optional(),
    onelinkEnabled: z.number().int().optional(),
    youtubeChannelUrl: nullableString(1000),
    authorName: z.string().max(200).optional(),
    authorBio: nullableString(3000),
    authorAvatarUrl: nullableString(1000),
    disclosureText: z.string().max(1000).optional(),
    // indexnowKey intentionally not accepted: secrets never restore.
  })
  .passthrough();

export const backupFileSchema = z.object({
  exportedAt: z.string().optional(),
  version: z.string().optional(),
  data: z.object({
    siteSettings: z.array(backupSettingsSchema).max(5).optional().default([]),
    categories: z.array(backupCategorySchema).max(1000).optional().default([]),
    posts: z.array(backupPostSchema).max(5000).optional().default([]),
    postCategories: z
      .array(z.object({ postId: z.number().int(), categoryId: z.number().int() }))
      .max(20000)
      .optional()
      .default([]),
    manualProducts: z.array(backupProductSchema).max(5000).optional().default([]),
    media: z.array(backupMediaSchema).max(10000).optional().default([]),
    redirects: z.array(backupRedirectSchema).max(5000).optional().default([]),
    // tagChangeLog is an audit trail — counted in preview, never imported.
    tagChangeLog: z.array(z.unknown()).optional().default([]),
  }),
});

export type BackupFile = z.infer<typeof backupFileSchema>;

export interface BackupPreview {
  posts: number;
  categories: number;
  products: number;
  mediaRefs: number;
  redirects: number;
  postCategoryLinks: number;
  hasSettings: boolean;
  amazonTags: { us: string; uk: string; ca: string } | null;
  exportedAt: string | null;
}

export function previewBackup(backup: BackupFile): BackupPreview {
  const settings = backup.data.siteSettings[0];
  return {
    posts: backup.data.posts.length,
    categories: backup.data.categories.length,
    products: backup.data.manualProducts.length,
    mediaRefs: backup.data.media.length,
    redirects: backup.data.redirects.length,
    postCategoryLinks: backup.data.postCategories.length,
    hasSettings: Boolean(settings),
    amazonTags: settings
      ? {
          us: settings.amazonTagUs ?? "",
          uk: settings.amazonTagUk ?? "",
          ca: settings.amazonTagCa ?? "",
        }
      : null,
    exportedAt: backup.exportedAt ?? null,
  };
}

export interface MergePlan {
  /** Old category id → slug (natural key used to remap links). */
  categorySlugByOldId: Map<number, string>;
  /** Old post id → "prefix/slug" natural key. */
  postKeyByOldId: Map<number, string>;
  /** Deduplicated post→category links as natural keys. */
  links: Array<{ postKey: string; categorySlug: string }>;
  /** Settings fields safe to apply (secrets stripped). */
  settingsPatch: Record<string, unknown> | null;
}

const SETTINGS_WHITELIST = [
  "siteName",
  "tagline",
  "logoUrl",
  "amazonTagUs",
  "amazonTagUk",
  "amazonTagCa",
  "affiliateMode",
  "onelinkEnabled",
  "youtubeChannelUrl",
  "authorName",
  "authorBio",
  "authorAvatarUrl",
  "disclosureText",
] as const;

export function planMerge(backup: BackupFile): MergePlan {
  const categorySlugByOldId = new Map(
    backup.data.categories.map((c) => [c.id, c.slug.toLowerCase()])
  );
  const postKeyByOldId = new Map(
    backup.data.posts.map((p) => [p.id, `${p.routePrefix}/${p.slug.toLowerCase()}`])
  );

  const seen = new Set<string>();
  const links: MergePlan["links"] = [];
  for (const link of backup.data.postCategories) {
    const postKey = postKeyByOldId.get(link.postId);
    const categorySlug = categorySlugByOldId.get(link.categoryId);
    if (!postKey || !categorySlug) continue;
    const dedupeKey = `${postKey}|${categorySlug}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    links.push({ postKey, categorySlug });
  }

  let settingsPatch: Record<string, unknown> | null = null;
  const settings = backup.data.siteSettings[0];
  if (settings) {
    settingsPatch = {};
    for (const field of SETTINGS_WHITELIST) {
      if (settings[field] !== undefined) settingsPatch[field] = settings[field];
    }
    if (Object.keys(settingsPatch).length === 0) settingsPatch = null;
  }

  return { categorySlugByOldId, postKeyByOldId, links, settingsPatch };
}
