import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateCategory, listCategories } from "@/db/queries/categories";
import { categories, postCategories, redirects } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { slugify } from "@/lib/slug";
import { createCategoryInputSchema } from "@/lib/validators";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const rows = await listCategories(auth.db);

  // Additive fields: postCount for the categories page, postIds so the
  // posts list can filter by category client-side.
  const links = await auth.db
    .select({ postId: postCategories.postId, categoryId: postCategories.categoryId })
    .from(postCategories);
  const postIdsByCategory = new Map<number, number[]>();
  for (const link of links) {
    const list = postIdsByCategory.get(link.categoryId) ?? [];
    list.push(link.postId);
    postIdsByCategory.set(link.categoryId, list);
  }

  return NextResponse.json({
    categories: rows.map((row) => {
      const postIds = postIdsByCategory.get(row.id) ?? [];
      return { ...row, postCount: postIds.length, postIds };
    }),
  });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = createCategoryInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid category input.", 422, parsed.error.flatten());
  }

  const created = await getOrCreateCategory(auth.db, parsed.data);
  revalidatePath("/");
  revalidatePath(`/category/${created.slug}`);
  revalidatePath("/sitemap.xml");

  return NextResponse.json({ category: created }, { status: 201 });
}

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === "" ? null : value));

const updateCategorySchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(2).max(100).optional(),
  slug: z.string().trim().min(1).max(120).optional(),
  description: nullableText(500),
  seoTitle: nullableText(120),
  seoDescription: nullableText(300),
  sortOrder: z.number().int().optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid category input.", 422, parsed.error.flatten());
  }
  const input = parsed.data;

  const existing = await auth.db
    .select()
    .from(categories)
    .where(eq(categories.id, input.id))
    .get();
  if (!existing) {
    return apiError("NOT_FOUND", "Category not found.", 404);
  }

  let newSlug = existing.slug;
  if (input.slug !== undefined) {
    newSlug = slugify(input.slug);
    if (!newSlug) {
      return apiError("VALIDATION_ERROR", "Slug must contain letters or numbers.", 422);
    }
    // Category URLs live under /category/[slug], so post-route reserved
    // slugs (guides, troubleshooting, ...) are safe here and allowed.
    if (newSlug !== existing.slug) {
      const clash = await auth.db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.slug, newSlug), ne(categories.id, input.id)))
        .get();
      if (clash) {
        return apiError(
          "VALIDATION_ERROR",
          `Slug "${newSlug}" is already used by another category.`,
          422
        );
      }
    }
  }

  const updated = await auth.db
    .update(categories)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      slug: newSlug,
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.seoTitle !== undefined ? { seoTitle: input.seoTitle } : {}),
      ...(input.seoDescription !== undefined ? { seoDescription: input.seoDescription } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    })
    .where(eq(categories.id, input.id))
    .returning()
    .get();

  if (!updated) {
    return apiError("NOT_FOUND", "Category not found.", 404);
  }

  const slugChanged = newSlug !== existing.slug;
  if (slugChanged) {
    const fromPath = `/category/${existing.slug}`;
    const toPath = `/category/${newSlug}`;
    // Renaming back to a previous slug would create a redirect loop
    // (old → new → old); drop any redirect that starts at the new path.
    await auth.db.delete(redirects).where(eq(redirects.fromPath, toPath));
    await auth.db
      .insert(redirects)
      .values({
        fromPath,
        toPath,
        statusCode: 301,
        createdAt: Math.floor(Date.now() / 1000),
      })
      .onConflictDoUpdate({
        target: redirects.fromPath,
        set: { toPath, statusCode: 301 },
      });
  }

  revalidatePath("/");
  revalidatePath(`/category/${existing.slug}`);
  if (slugChanged) {
    revalidatePath(`/category/${newSlug}`);
  }
  revalidatePath("/sitemap.xml");

  return NextResponse.json({ category: updated, slugChanged });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return apiError("VALIDATION_ERROR", "Valid category id is required.", 422);
  }

  await auth.db.delete(categories).where(eq(categories.id, id));
  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  return NextResponse.json({ ok: true });
}
