import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getOrCreateCategory, listCategories } from "@/db/queries/categories";
import { categories } from "@/db/schema";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { slugify } from "@/lib/slug";
import { createCategoryInputSchema } from "@/lib/validators";

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const rows = await listCategories(auth.db);
  return NextResponse.json({ categories: rows });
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

export async function PATCH(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: { id?: number; name?: string; slug?: string; description?: string; sortOrder?: number };
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  if (!body.id || !Number.isInteger(body.id)) {
    return apiError("VALIDATION_ERROR", "Category id is required.", 422);
  }

  const updated = await auth.db
    .update(categories)
    .set({
      ...(body.name ? { name: body.name.trim() } : {}),
      ...(body.slug ? { slug: slugify(body.slug) } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
    })
    .where(eq(categories.id, body.id))
    .returning()
    .get();

  if (!updated) {
    return apiError("NOT_FOUND", "Category not found.", 404);
  }

  revalidatePath("/");
  revalidatePath(`/category/${updated.slug}`);
  return NextResponse.json({ category: updated });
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

