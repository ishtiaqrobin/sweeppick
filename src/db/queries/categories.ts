import { asc, eq, like } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { categories, postCategories, type CategoryRecord } from "@/db/schema";
import { slugify } from "@/lib/slug";

export async function listCategories(
  db: AppDatabase,
  searchQuery?: string
): Promise<CategoryRecord[]> {
  if (searchQuery?.trim()) {
    return db
      .select()
      .from(categories)
      .where(like(categories.name, `%${searchQuery.trim()}%`))
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }
  return db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function getCategoryBySlug(
  db: AppDatabase,
  slug: string
): Promise<CategoryRecord | undefined> {
  return db.select().from(categories).where(eq(categories.slug, slug.toLowerCase())).get();
}

export async function getOrCreateCategory(
  db: AppDatabase,
  input: {
    name: string;
    slug?: string;
    description?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
    parentId?: number | null;
    sortOrder?: number;
  },
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<CategoryRecord> {
  let cleanSlug = slugify(input.slug || input.name);
  if (!cleanSlug) cleanSlug = "general";
  // /category/[slug] namespace: reserved post-route slugs are allowed.

  const existing = await getCategoryBySlug(db, cleanSlug);
  if (existing) return existing;

  const created = await db
    .insert(categories)
    .values({
      name: input.name.trim(),
      slug: cleanSlug,
      description: input.description ?? null,
      seoTitle: input.seoTitle ?? null,
      seoDescription: input.seoDescription ?? null,
      parentId: input.parentId ?? null,
      sortOrder: input.sortOrder ?? 0,
      createdAt: nowSec,
    })
    .returning()
    .get();

  return created;
}

export async function setPostCategoryLinks(
  db: AppDatabase,
  postId: number,
  categoryIds: number[]
): Promise<void> {
  await db.delete(postCategories).where(eq(postCategories.postId, postId));
  const uniqueIds = Array.from(new Set(categoryIds));
  if (uniqueIds.length === 0) return;

  await db.insert(postCategories).values(
    uniqueIds.map((categoryId) => ({
      postId,
      categoryId,
    }))
  );
}


/**
 * Keep only category IDs that actually exist (deduped, order preserved).
 * Used when the admin editor submits categoryIds: unknown/stale IDs are
 * dropped instead of creating FK violations or phantom links.
 */
export function filterExistingCategoryIds(
  requestedIds: number[],
  existingIds: Iterable<number>
): number[] {
  const existing = new Set(existingIds);
  return Array.from(new Set(requestedIds)).filter((id) => existing.has(id));
}
